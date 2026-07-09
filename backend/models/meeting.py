"""
Sherlock Pydantic Data Models
Domain models for meetings, participants, events, and signals.
"""

from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import Any, Optional
from uuid import UUID, uuid4

from pydantic import BaseModel, Field


# ---------------------------------------------------------------------------
# Enums
# ---------------------------------------------------------------------------

class ParticipantRole(str, Enum):
    UNKNOWN = "unknown"
    CANDIDATE = "candidate"
    INTERVIEWER = "interviewer"
    OBSERVER = "observer"


class ConfidenceLevel(str, Enum):
    HIGH = "high"          # >= 0.70 → "Identified"
    MEDIUM = "medium"      # >= 0.40 → "Likely"
    LOW = "low"            # < 0.40  → "Uncertain"


class EventType(str, Enum):
    PARTICIPANT_JOIN = "participant_join"
    PARTICIPANT_LEAVE = "participant_leave"
    PARTICIPANT_NAME_CHANGE = "participant_name_change"
    CAMERA_ON = "camera_on"
    CAMERA_OFF = "camera_off"
    SCREEN_SHARE_START = "screen_share_start"
    SCREEN_SHARE_STOP = "screen_share_stop"
    SPEAKING_START = "speaking_start"
    SPEAKING_STOP = "speaking_stop"
    TRANSCRIPT_UPDATE = "transcript_update"
    MEETING_START = "meeting_start"
    MEETING_END = "meeting_end"
    SIGNAL_UPDATE = "signal_update"
    CANDIDATE_IDENTIFIED = "candidate_identified"


# ---------------------------------------------------------------------------
# Core Entities
# ---------------------------------------------------------------------------

class Participant(BaseModel):
    """Represents a single meeting participant."""
    participant_id: str
    display_name: str
    join_time: datetime = Field(default_factory=datetime.utcnow)
    leave_time: Optional[datetime] = None
    is_active: bool = True
    camera_on: bool = False
    is_screen_sharing: bool = False
    is_speaking: bool = False
    total_speaking_seconds: float = 0.0
    speaking_sessions: int = 0
    name_history: list[str] = Field(default_factory=list)  # track name changes
    # Visual state for UI rendering
    is_speaking: bool = False
    camera_on: bool = False


class CandidateMetadata(BaseModel):
    """External metadata about the expected candidate."""
    name: str
    email: Optional[str] = None
    calendar_title: Optional[str] = None
    scheduled_time: Optional[datetime] = None
    interviewer_names: list[str] = Field(default_factory=list)
    job_title: Optional[str] = None
    company: Optional[str] = None
    candidate_photo_url: Optional[str] = None       # uploaded photo/Aadhar path
    candidate_resume_filename: Optional[str] = None  # uploaded resume filename


class TranscriptLine(BaseModel):
    timestamp: datetime
    participant_id: str
    participant_name: str
    text: str

class MeetingState(BaseModel):
    """Live snapshot of a meeting session."""
    meeting_id: str = Field(default_factory=lambda: str(uuid4()))
    platform: str = "google_meet"
    start_time: datetime = Field(default_factory=datetime.utcnow)
    participants: dict[str, Participant] = Field(default_factory=dict)
    candidate_metadata: Optional[CandidateMetadata] = None
    transcript_segments: list[dict[str, Any]] = Field(default_factory=list)
    recent_transcripts: list[TranscriptLine] = Field(default_factory=list)
    events: list["MeetingEvent"] = Field(default_factory=list)
    join_order: list[str] = Field(default_factory=list)  # participant_id ordered by join


class MeetingEvent(BaseModel):
    """An atomic event that occurred during a meeting."""
    event_id: str = Field(default_factory=lambda: str(uuid4()))
    event_type: EventType
    timestamp: datetime = Field(default_factory=datetime.utcnow)
    participant_id: Optional[str] = None
    data: dict[str, Any] = Field(default_factory=dict)


# ---------------------------------------------------------------------------
# Signal & Confidence Models
# ---------------------------------------------------------------------------

class SignalScore(BaseModel):
    """Score produced by a single signal analyzer for one participant."""
    signal_name: str
    score: float = Field(ge=0.0, le=1.0)
    weight: float = Field(ge=0.0)
    explanation: str = ""
    is_available: bool = True  # False if signal couldn't be computed


class ParticipantConfidence(BaseModel):
    """Aggregated confidence result for a single participant."""
    participant_id: str
    display_name: str
    overall_confidence: float = Field(ge=0.0, le=1.0)
    confidence_level: ConfidenceLevel = ConfidenceLevel.LOW
    signal_scores: list[SignalScore] = Field(default_factory=list)
    llm_reasoning: Optional[str] = None
    llm_explanation_short: Optional[str] = None
    is_candidate: bool = False
    last_updated: datetime = Field(default_factory=datetime.utcnow)


class IdentificationResult(BaseModel):
    """Full result emitted to the frontend via WebSocket."""
    meeting_id: str
    timestamp: datetime = Field(default_factory=datetime.utcnow)
    participants: list[ParticipantConfidence] = Field(default_factory=list)
    top_candidate: Optional[ParticipantConfidence] = None
    system_status: str = "running"  # running | identified | uncertain
    event_log: list[dict[str, Any]] = Field(default_factory=list)
    raw_state: Optional[MeetingState] = None


# ---------------------------------------------------------------------------
# API Request/Response Models
# ---------------------------------------------------------------------------

class StartMeetingRequest(BaseModel):
    """Payload to start a new mock meeting session."""
    scenario_id: str = "happy_path"
    candidate_name: str = "John Smith"
    candidate_email: Optional[str] = "john.smith@example.com"
    interviewer_names: list[str] = Field(default_factory=lambda: ["Sarah Connor", "Mike Johnson"])
    platform: str = "google_meet"
    speed_multiplier: float = Field(default=1.0, ge=0.1, le=10.0)
    candidate_resume_filename: Optional[str] = None
    candidate_photo_url: Optional[str] = None


class ManualOverrideRequest(BaseModel):
    """Allow manual override of candidate identification."""
    meeting_id: str
    participant_id: str
    reason: str = ""

class FeedbackRequest(BaseModel):
    """Payload for continuous learning feedback."""
    true_candidate_id: str
