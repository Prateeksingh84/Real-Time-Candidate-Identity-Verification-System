"""
Sherlock FastAPI Application
Main entry point with REST endpoints and WebSocket server.
"""

import asyncio
import json
import logging
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Any, Optional

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from config import settings
from engine.orchestrator import SignalOrchestrator
from models import (
    IdentificationResult,
    ManualOverrideRequest,
    MeetingState,
    StartMeetingRequest,
    FeedbackRequest,
)
from simulator.meeting_sim import MeetingSimulator
from simulator.scenarios import SCENARIOS

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Global state
# ---------------------------------------------------------------------------

# Active meeting sessions: meeting_id → MeetingState
_active_sessions: dict[str, MeetingState] = {}
# Active simulators: meeting_id → MeetingSimulator
_active_simulators: dict[str, MeetingSimulator] = {}
# WebSocket connections: meeting_id → list of connected clients
_ws_connections: dict[str, list[WebSocket]] = {}
# Latest identification result per meeting
_latest_results: dict[str, IdentificationResult] = {}


# ---------------------------------------------------------------------------
# Connection Managers
# ---------------------------------------------------------------------------

class ConnectionManager:
    """Manages WebSocket connections for streaming AI updates."""
    def __init__(self):
        self.active_connections: dict[str, list[WebSocket]] = {}

    async def connect(self, meeting_id: str, websocket: WebSocket):
        await websocket.accept()
        if meeting_id not in self.active_connections:
            self.active_connections[meeting_id] = []
        self.active_connections[meeting_id].append(websocket)

    def disconnect(self, meeting_id: str, websocket: WebSocket):
        if meeting_id in self.active_connections:
            self.active_connections[meeting_id].remove(websocket)
            if not self.active_connections[meeting_id]:
                del self.active_connections[meeting_id]

    async def broadcast(self, meeting_id: str, message: dict):
        if meeting_id in self.active_connections:
            # Create tasks to send to all clients concurrently
            tasks = []
            for connection in self.active_connections[meeting_id]:
                tasks.append(connection.send_json(message))
            if tasks:
                await asyncio.gather(*tasks, return_exceptions=True)

class SignalingManager:
    """Manages WebRTC signaling (offer/answer/ice-candidate) between peers."""
    def __init__(self):
        # meeting_id -> list of websockets
        self.rooms: dict[str, list[WebSocket]] = {}

    async def connect(self, meeting_id: str, websocket: WebSocket):
        await websocket.accept()
        if meeting_id not in self.rooms:
            self.rooms[meeting_id] = []
        self.rooms[meeting_id].append(websocket)

    def disconnect(self, meeting_id: str, websocket: WebSocket):
        if meeting_id in self.rooms:
            if websocket in self.rooms[meeting_id]:
                self.rooms[meeting_id].remove(websocket)
            if not self.rooms[meeting_id]:
                del self.rooms[meeting_id]

    async def broadcast_except(self, meeting_id: str, message: dict, sender: WebSocket):
        if meeting_id in self.rooms:
            for connection in self.rooms[meeting_id]:
                if connection != sender:
                    await connection.send_json(message)

manager = ConnectionManager()
orchestrator = SignalOrchestrator()


# ---------------------------------------------------------------------------
# App lifecycle
# ---------------------------------------------------------------------------

@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("🔍 Sherlock starting up...")
    yield
    logger.info("🔍 Sherlock shutting down...")


app = FastAPI(
    title="Sherlock — Interview Candidate Identification API",
    description=(
        "Real-time AI system that identifies the interview candidate in live video meetings "
        "using multi-signal Bayesian fusion and LLM reasoning."
    ),
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# REST Endpoints
# ---------------------------------------------------------------------------

@app.get("/health")
async def health_check():
    """Health check endpoint."""
    return {
        "status": "ok",
        "timestamp": datetime.utcnow().isoformat(),
        "active_sessions": len(_active_sessions),
        "openai_configured": bool(settings.openai_api_key),
    }


@app.get("/scenarios")
async def list_scenarios():
    """List all available demo scenarios."""
    result = []
    for sid in SCENARIOS:
        from simulator.scenarios import get_scenario
        scenario = get_scenario(sid)
        result.append({
            "scenario_id": sid,
            "title": scenario.get("title", sid),
            "description": scenario.get("description", ""),
        })
    return {"scenarios": result}


@app.post("/meetings/start")
async def start_meeting(request: StartMeetingRequest):
    """
    Start a new meeting simulation session.

    Returns the meeting_id to use for WebSocket connection.
    """
    from simulator.scenarios import get_scenario

    # Validate scenario
    try:
        get_scenario(request.scenario_id, request.candidate_name, request.interviewer_names)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    # Create a new meeting state
    state = MeetingState(platform=request.platform)
    meeting_id = state.meeting_id

    _active_sessions[meeting_id] = state

    # Start the simulator in the background
    sim = MeetingSimulator(speed_multiplier=request.speed_multiplier)
    _active_simulators[meeting_id] = sim

    # Force initial evaluation so UI shows 'Waiting for meeting data...' instead of crashing or staying blank
    async def _init_state():
        result = await orchestrator.process(state)
        _latest_results[meeting_id] = result
        await manager.broadcast(meeting_id, _serialize_result(result))

    asyncio.create_task(_init_state())

    # Run simulation as background task
    asyncio.create_task(
        _run_simulation(
            meeting_id=meeting_id,
            scenario_id=request.scenario_id,
            candidate_name=request.candidate_name,
            interviewer_names=request.interviewer_names,
            candidate_resume_filename=request.candidate_resume_filename,
            candidate_photo_url=request.candidate_photo_url,
            sim=sim,
        )
    )

    logger.info(f"Meeting {meeting_id} started with scenario '{request.scenario_id}'")
    return {
        "meeting_id": meeting_id,
        "scenario_id": request.scenario_id,
        "websocket_url": f"ws://localhost:{settings.port}/ws/{meeting_id}",
        "status": "started",
    }


@app.get("/meetings/{meeting_id}/state")
async def get_meeting_state(meeting_id: str):
    """Get current meeting state and latest identification result."""
    if meeting_id not in _active_sessions:
        raise HTTPException(status_code=404, detail="Meeting not found")

    result = _latest_results.get(meeting_id)
    state = _active_sessions[meeting_id]

    return {
        "meeting_id": meeting_id,
        "participant_count": len(state.participants),
        "latest_result": result.model_dump() if result else None,
    }


@app.delete("/meetings/{meeting_id}")
async def stop_meeting(meeting_id: str):
    """Stop a meeting simulation."""
    if meeting_id not in _active_simulators:
        raise HTTPException(status_code=404, detail="Meeting not found")

    _active_simulators[meeting_id].stop()
    _active_sessions.pop(meeting_id, None)
    _active_simulators.pop(meeting_id, None)
    _latest_results.pop(meeting_id, None)

    return {"status": "stopped", "meeting_id": meeting_id}


@app.post("/meetings/{meeting_id}/trigger-llm")
async def trigger_llm(meeting_id: str):
    """Manually trigger LLM re-evaluation for all participants."""
    if meeting_id not in _active_sessions:
        raise HTTPException(status_code=404, detail="Meeting not found")

    orchestrator.trigger_llm_all(_active_sessions[meeting_id])
    state = _active_sessions[meeting_id]
    result = await orchestrator.process(state, force_llm=True)
    _latest_results[meeting_id] = result

    # Broadcast update
    await manager.broadcast(meeting_id, _serialize_result(result))
    return {"status": "llm_triggered", "meeting_id": meeting_id}


@app.post("/meetings/{meeting_id}/override")
async def manual_override(meeting_id: str, request: ManualOverrideRequest):
    """Manually override the candidate identification."""
    if meeting_id not in _active_sessions:
        raise HTTPException(status_code=404, detail="Meeting not found")

    state = _active_sessions[meeting_id]
    if request.participant_id not in state.participants:
        raise HTTPException(status_code=404, detail="Participant not found")

    # Log the override
    logger.info(
        f"Manual override: {request.participant_id} set as candidate. "
        f"Reason: {request.reason}"
    )
    return {"status": "override_applied", "participant_id": request.participant_id}

@app.post("/meetings/{meeting_id}/feedback")
async def meeting_feedback(meeting_id: str, request: FeedbackRequest):
    """
    Continuous Learning Feedback Endpoint.
    Receives ground truth about who the real candidate was, and dynamically
    tunes the Bayesian weights of the signal analyzers in real-time.
    """
    if meeting_id not in _latest_results:
        raise HTTPException(status_code=404, detail="Meeting not found or no results yet")
        
    result = _latest_results[meeting_id]
    
    from engine.learning import learning_engine
    learning_engine.tune_weights(request.true_candidate_id, result)
    
    # Re-evaluate the current state with the newly tuned weights
    state = _active_sessions.get(meeting_id)
    if state:
        orchestrator.process_state(state)
        
    return {"status": "weights_tuned", "true_candidate_id": request.true_candidate_id}

# ---------------------------------------------------------------------------
# WebSocket Endpoint
# ---------------------------------------------------------------------------

@app.websocket("/ws/{meeting_id}")
async def websocket_endpoint(websocket: WebSocket, meeting_id: str):
    """
    WebSocket endpoint for real-time identification updates.

    Clients connect here to receive live confidence score updates
    as the meeting progresses.
    """
    await manager.connect(meeting_id, websocket)

    # Send current state immediately upon connection
    if meeting_id in _latest_results:
        await websocket.send_json(_serialize_result(_latest_results[meeting_id]))

    try:
        while True:
            # Keep connection alive; updates are pushed by the simulator
            try:
                data = await asyncio.wait_for(websocket.receive_text(), timeout=30.0)
                # Handle client messages (e.g., manual triggers)
                msg = json.loads(data)
                if msg.get("action") == "trigger_llm":
                    orchestrator.trigger_llm_all(_active_sessions.get(meeting_id, MeetingState()))
                elif msg.get("action") == "transcript":
                    state = _active_sessions.get(meeting_id)
                    if state:
                        from models import EventType, MeetingEvent
                        from models.meeting import TranscriptLine
                        text = msg.get("data", {}).get("text", "")
                        pid = "cand-001" # Real user is always candidate in this demo
                        
                        # Add to transcripts
                        state.transcript_segments.append({
                            "participant_id": pid,
                            "text": text,
                            "timestamp": datetime.now(tz=timezone.utc).isoformat(),
                        })
                        
                        speaker_name = state.participants.get(pid).display_name if pid in state.participants else "Candidate"
                        state.recent_transcripts.append(TranscriptLine(
                            timestamp=datetime.now(tz=timezone.utc),
                            participant_id=pid,
                            participant_name=speaker_name,
                            text=text
                        ))
                        
                        # Trigger a fast re-evaluation on transcript
                        result = await orchestrator.process(state)
                        _latest_results[meeting_id] = result
                        await manager.broadcast(meeting_id, _serialize_result(result))
                elif msg.get("action") == "name_change":
                    state = _active_sessions.get(meeting_id)
                    if state:
                        from models import EventType, MeetingEvent
                        data = msg.get("data", {})
                        pid = data.get("participant_id", "cand-001")
                        old_name = data.get("old_name", "")
                        new_name = data.get("new_name", "")
                        
                        # Apply to state
                        if pid in state.participants:
                            p = state.participants[pid]
                            p.name_history.append((old_name, datetime.now(tz=timezone.utc)))
                            p.display_name = new_name
                        
                        # Add to event log
                        state.event_log.append(MeetingEvent(
                            timestamp=datetime.now(tz=timezone.utc),
                            participant_id=pid,
                            event_type=EventType.PARTICIPANT_NAME_CHANGE,
                            data={"old_name": old_name, "new_name": new_name}
                        ))
                        
                        result = await orchestrator.process(state)
                        _latest_results[meeting_id] = result
                        await manager.broadcast(meeting_id, _serialize_result(result))
            except asyncio.TimeoutError:
                # Send ping to keep connection alive
                await websocket.send_json({"type": "ping", "timestamp": datetime.utcnow().isoformat()})
    except WebSocketDisconnect:
        manager.disconnect(meeting_id, websocket)
        logger.info(f"WebSocket disconnected for meeting {meeting_id}")

@app.websocket("/ws/signaling/{meeting_id}")
async def webrtc_signaling_endpoint(websocket: WebSocket, meeting_id: str):
    """
    WebSocket endpoint for WebRTC peer-to-peer signaling.
    Relays SDP offers, answers, and ICE candidates between peers in the same meeting.
    """
    await signaling_manager.connect(meeting_id, websocket)
    
    # Notify others that a new peer joined
    await signaling_manager.broadcast_except(
        meeting_id, 
        {"type": "peer_joined", "peer_id": id(websocket)}, 
        websocket
    )

    try:
        while True:
            data = await websocket.receive_text()
            msg = json.loads(data)
            # Broadcast signaling messages to other peers in the room
            await signaling_manager.broadcast_except(meeting_id, msg, websocket)
    except WebSocketDisconnect:
        signaling_manager.disconnect(meeting_id, websocket)
        await signaling_manager.broadcast_except(
            meeting_id, 
            {"type": "peer_left", "peer_id": id(websocket)}, 
            websocket
        )
        logger.info(f"Signaling WebSocket disconnected for meeting {meeting_id}")


# ---------------------------------------------------------------------------
# Internal: Simulation runner
# ---------------------------------------------------------------------------

async def _run_simulation(
    meeting_id: str,
    scenario_id: str,
    candidate_name: str,
    interviewer_names: list[str],
    sim: MeetingSimulator,
    candidate_resume_filename: Optional[str] = None,
    candidate_photo_url: Optional[str] = None,
) -> None:
    """
    Background task that drives the meeting simulator and broadcasts
    identification results to connected WebSocket clients.
    """
    try:
        async for state in sim.run(
            scenario_id, 
            candidate_name, 
            interviewer_names,
            candidate_resume_filename,
            candidate_photo_url,
        ):
            if meeting_id not in _active_sessions:
                break

            # Update session state
            _active_sessions[meeting_id] = state

            # Run signal processing
            result = await orchestrator.process(state)
            _latest_results[meeting_id] = result

            # Broadcast to all connected clients
            serialized = _serialize_result(result)
            await manager.broadcast(meeting_id, serialized)

        logger.info(f"Simulation complete for meeting {meeting_id}")

    except Exception as exc:
        logger.error(f"Simulation error for {meeting_id}: {exc}", exc_info=True)


def _serialize_result(result: IdentificationResult) -> dict[str, Any]:
    """Serialize IdentificationResult to a JSON-safe dict."""
    data = result.model_dump(mode='json')
    return {"type": "identification_update", "data": data}
