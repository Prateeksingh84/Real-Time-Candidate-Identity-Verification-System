"""
Meeting Simulator
Replays pre-built scenario events in real-time, producing a live
stream of meeting events that drive the Sherlock identification engine.
"""

import asyncio
import logging
from datetime import datetime, timezone
from typing import Any, AsyncGenerator, Callable, Optional

from models import (
    EventType,
    MeetingEvent,
    MeetingState,
    Participant,
)
from .scenarios import get_scenario

logger = logging.getLogger(__name__)


class MeetingSimulator:
    """
    Simulates a live video meeting by replaying pre-recorded event sequences.

    Events are emitted at configurable speed. The simulator maintains a live
    MeetingState that evolves as events fire, mimicking how a real meeting
    integration would update participant state.

    Usage:
        sim = MeetingSimulator()
        async for state in sim.run("happy_path", candidate_name="Jane Doe"):
            # state is updated MeetingState at each event
            process(state)
    """

    def __init__(self, speed_multiplier: float = 1.0):
        """
        Args:
            speed_multiplier: 1.0 = real-time, 5.0 = 5x faster, etc.
        """
        self.speed_multiplier = speed_multiplier
        self._running = False
        self._current_state: Optional[MeetingState] = None

    async def run(
        self,
        scenario_id: str,
        candidate_name: str = "John Smith",
        interviewer_names: Optional[list[str]] = None,
        candidate_resume_filename: Optional[str] = None,
        candidate_photo_url: Optional[str] = None,
        on_event: Optional[Callable[[MeetingState, MeetingEvent], Any]] = None,
    ) -> AsyncGenerator[MeetingState, None]:
        """
        Run a scenario and yield updated MeetingState after each event.

        Args:
            scenario_id: Which scenario to run.
            candidate_name: Expected candidate name for metadata.
            interviewer_names: Known interviewer names.
            candidate_resume_filename: Optional uploaded resume filename.
            candidate_photo_url: Optional uploaded photo URL.
            on_event: Optional callback fired on each event.

        Yields:
            Updated MeetingState after each event is applied.
        """
        scenario = get_scenario(scenario_id, candidate_name, interviewer_names)
        self._running = True

        # Initialize meeting state from scenario
        metadata = scenario["candidate_metadata"]
        if candidate_resume_filename:
            metadata.candidate_resume_filename = candidate_resume_filename
        if candidate_photo_url:
            metadata.candidate_photo_url = candidate_photo_url

        state = MeetingState(candidate_metadata=metadata)

        # Pre-load initial participant state
        for pid, participant in scenario["participants"].items():
            # Reset to a clean initial state (no speaking time yet — it accumulates)
            initial = Participant(
                participant_id=pid,
                display_name=participant.display_name,
                join_time=datetime.now(tz=timezone.utc),
                camera_on=False,
                is_screen_sharing=False,
                is_speaking=False,
                total_speaking_seconds=0.0,
                speaking_sessions=0,
                name_history=participant.name_history[:],
            )
            state.participants[pid] = initial

        self._current_state = state

        # Yield the initial state so the orchestrator knows about the participants immediately
        yield state

        # Sort events by timestamp offset
        events = sorted(scenario["events"], key=lambda e: e.timestamp)

        # Calculate time between events relative to first event
        if not events:
            return

        first_ts = events[0].timestamp
        prev_ts = first_ts

        for event in events:
            if not self._running:
                break

            # Calculate real-time delay
            delta_seconds = (event.timestamp - prev_ts).total_seconds()
            if delta_seconds > 0:
                sleep_time = delta_seconds / self.speed_multiplier
                await asyncio.sleep(min(sleep_time, 3.0))  # Cap at 3s for demo
            prev_ts = event.timestamp

            # Apply event to state
            state = self._apply_event(state, event)
            state.events.append(event)

            if on_event:
                await on_event(state, event) if asyncio.iscoroutinefunction(on_event) else on_event(state, event)

            logger.debug(
                f"[{scenario_id}] Event: {event.event_type.value} "
                f"for participant {event.participant_id}"
            )

            yield state

        # Final state after all events
        self._running = False

    def _apply_event(self, state: MeetingState, event: MeetingEvent) -> MeetingState:
        """
        Mutate MeetingState based on event type.

        This mirrors what a real meeting webhook integration would do
        when receiving participant events from Google Meet, Teams, or Zoom.
        """
        pid = event.participant_id
        if pid is None:
            return state

        match event.event_type:
            case EventType.PARTICIPANT_JOIN:
                display_name = event.data.get("display_name", f"Participant-{pid[:8]}")
                if pid not in state.participants:
                    participant = Participant(
                        participant_id=pid,
                        display_name=display_name,
                        join_time=datetime.now(tz=timezone.utc),
                        is_active=True,
                    )
                    state.participants[pid] = participant
                else:
                    state.participants[pid].display_name = display_name
                    state.participants[pid].is_active = True

                if pid not in state.join_order:
                    state.join_order.append(pid)

            case EventType.PARTICIPANT_LEAVE:
                if pid in state.participants:
                    state.participants[pid].is_active = False
                    state.participants[pid].leave_time = datetime.now(tz=timezone.utc)

            case EventType.PARTICIPANT_NAME_CHANGE:
                if pid in state.participants:
                    old_name = event.data.get("old_name", state.participants[pid].display_name)
                    new_name = event.data.get("new_name", old_name)
                    # Track name history
                    if old_name not in state.participants[pid].name_history:
                        state.participants[pid].name_history.append(old_name)
                    state.participants[pid].display_name = new_name

            case EventType.CAMERA_ON:
                if pid in state.participants:
                    state.participants[pid].camera_on = True

            case EventType.CAMERA_OFF:
                if pid in state.participants:
                    state.participants[pid].camera_on = False

            case EventType.SCREEN_SHARE_START:
                if pid in state.participants:
                    state.participants[pid].is_screen_sharing = True

            case EventType.SCREEN_SHARE_STOP:
                if pid in state.participants:
                    state.participants[pid].is_screen_sharing = False

            case EventType.SPEAKING_START:
                if pid in state.participants:
                    state.participants[pid].is_speaking = True
                    state.participants[pid].speaking_sessions += 1

            case EventType.SPEAKING_STOP:
                if pid in state.participants:
                    duration = event.data.get("duration", 0)
                    state.participants[pid].is_speaking = False
                    state.participants[pid].total_speaking_seconds += duration

            case EventType.TRANSCRIPT_UPDATE:
                text = event.data.get("text", "")
                speaker_id = event.data.get("participant_id", pid)
                state.transcript_segments.append({
                    "participant_id": speaker_id,
                    "text": text,
                    "timestamp": datetime.now(tz=timezone.utc).isoformat(),
                })
                # Add to UI recent transcripts
                from models.meeting import TranscriptLine
                speaker_name = state.participants.get(speaker_id).display_name if speaker_id in state.participants else "Unknown"
                state.recent_transcripts.append(TranscriptLine(
                    timestamp=datetime.now(tz=timezone.utc),
                    participant_id=speaker_id,
                    participant_name=speaker_name,
                    text=text
                ))
                # Keep only last 100 segments
                if len(state.transcript_segments) > 100:
                    state.transcript_segments = state.transcript_segments[-100:]
                if len(state.recent_transcripts) > 50:
                    state.recent_transcripts = state.recent_transcripts[-50:]

        return state

    def stop(self) -> None:
        """Stop the simulator."""
        self._running = False

    @property
    def current_state(self) -> Optional[MeetingState]:
        """Get the current meeting state."""
        return self._current_state
