"""
Meeting Simulator Scenarios
Five pre-built realistic scenarios that cover the main edge cases
Sherlock must handle in production.
"""

from datetime import datetime, timedelta
from typing import Any

from models import CandidateMetadata, EventType, MeetingEvent, MeetingState, Participant


def _make_event(
    event_type: EventType,
    participant_id: str,
    data: dict[str, Any] | None = None,
    offset_seconds: float = 0.0,
) -> MeetingEvent:
    """Helper to create a meeting event with a timestamp offset."""
    base = datetime(2025, 1, 15, 10, 0, 0)
    return MeetingEvent(
        event_type=event_type,
        timestamp=base + timedelta(seconds=offset_seconds),
        participant_id=participant_id,
        data=data or {},
    )


# ---------------------------------------------------------------------------
# SCENARIO 1: Happy Path — Candidate joins with correct name
# ---------------------------------------------------------------------------

def scenario_happy_path(candidate_name: str, interviewer_names: list[str]) -> dict:
    """
    Standard interview: candidate joins with their correct display name.
    Expected outcome: HIGH confidence within ~30 seconds.
    """
    interviewers = interviewer_names or ["Interviewer 1"]
    candidate = candidate_name or "Candidate"

    return {
        "scenario_id": "happy_path",
        "title": "✅ Happy Path — Correct Name",
        "description": "Candidate joins with their exact name from the calendar invite.",
        "candidate_metadata": CandidateMetadata(
            name=candidate,
            email=f"{candidate.lower().replace(' ', '.')}@gmail.com",
            interviewer_names=interviewers,
            job_title="Senior Software Engineer",
        ),
        "events": [
            # Interviewer joins first
            _make_event(EventType.PARTICIPANT_JOIN, "host-001", {"display_name": interviewers[0]}, 0),
            _make_event(EventType.CAMERA_ON, "host-001", {}, 2),
            # Candidate joins second
            _make_event(EventType.PARTICIPANT_JOIN, "cand-001", {"display_name": candidate}, 45),
            _make_event(EventType.CAMERA_ON, "cand-001", {}, 47),
            _make_event(EventType.PARTICIPANT_JOIN, "host-002", {"display_name": interviewers[1] if len(interviewers) > 1 else "Interviewer 2"}, 60),
            # Speaking starts
            _make_event(EventType.SPEAKING_START, "host-001", {"duration": 15}, 90),
            _make_event(EventType.SPEAKING_STOP, "host-001", {}, 105),
            _make_event(EventType.SPEAKING_START, "cand-001", {"duration": 45}, 110),
            _make_event(EventType.SPEAKING_STOP, "cand-001", {}, 155),
            _make_event(EventType.SPEAKING_START, "host-002", {"duration": 10}, 160),
            _make_event(EventType.SPEAKING_STOP, "host-002", {}, 170),
            _make_event(EventType.SPEAKING_START, "cand-001", {"duration": 60}, 175),
            
            
            
            _make_event(EventType.SPEAKING_STOP, "cand-001", {}, 235),
            _make_event(EventType.TRANSCRIPT_UPDATE, "cand-001", {
                "text": "Whoops, joined from my wife's phone, let me fix my name to John.",
                "participant_id": "cand-001"
            }, 120),

            _make_event(EventType.TRANSCRIPT_UPDATE, "host-001", {
                "text": "Is this John?",
                "participant_id": "host-001"
            }, 165),
            _make_event(EventType.TRANSCRIPT_UPDATE, "cand-001", {
                "text": "Yes, I usually go by Johnny or J in meetings.",
                "participant_id": "cand-001"
            }, 180),

            _make_event(EventType.TRANSCRIPT_UPDATE, "cand-001", {
                "text": "Sorry about my display name, I'm joining from my new work laptop.",
                "participant_id": "cand-001"
            }, 120),
            _make_event(EventType.TRANSCRIPT_UPDATE, "host-001", {
                "text": "No worries John, we can hear you perfectly.",
                "participant_id": "host-001"
            }, 165),

            _make_event(EventType.TRANSCRIPT_UPDATE, "cand-001", {
                "text": f"Hi, I'm {candidate.split()[0]}. Thanks for having me today!",
                "participant_id": "cand-001"
            }, 112),
            _make_event(EventType.TRANSCRIPT_UPDATE, "host-001", {
                "text": f"{candidate.split()[0]}, can you tell us about your background?",
                "participant_id": "host-001"
            }, 160),
        ],
        "participants": {
            "host-001": Participant(
                participant_id="host-001",
                display_name=interviewers[0],
                join_time=datetime(2025, 1, 15, 10, 0, 0),
                camera_on=True,
                total_speaking_seconds=25,
                speaking_sessions=2,
            ),
            "cand-001": Participant(
                participant_id="cand-001",
                display_name=candidate,
                join_time=datetime(2025, 1, 15, 10, 0, 45),
                camera_on=True,
                total_speaking_seconds=105,
                speaking_sessions=2,
            ),
            "host-002": Participant(
                participant_id="host-002",
                display_name=interviewers[1] if len(interviewers) > 1 else "Interviewer 2",
                join_time=datetime(2025, 1, 15, 10, 1, 0),
                camera_on=True,
                total_speaking_seconds=10,
                speaking_sessions=1,
            ),
        },
    }


# ---------------------------------------------------------------------------
# SCENARIO 2: Device Name — Candidate joins as "MacBook Pro"
# ---------------------------------------------------------------------------

def scenario_device_name(candidate_name: str, interviewer_names: list[str]) -> dict:
    """
    Candidate joins with their MacBook's default name.
    Tests device-name detection and other signals as compensatory evidence.
    """
    interviewers = interviewer_names or ["Interviewer 1"]
    candidate = candidate_name or "Candidate"

    return {
        "scenario_id": "device_name",
        "title": "💻 Device Name — Joins as 'MacBook Pro'",
        "description": "Candidate's device auto-fills their computer name. Name signal fails, but join order + speaking + behavioral compensate.",
        "candidate_metadata": CandidateMetadata(
            name=candidate,
            email=f"{candidate.lower().replace(' ', '.')}@gmail.com",
            interviewer_names=interviewers,
            job_title="Product Manager",
        ),
        "events": [
            _make_event(EventType.PARTICIPANT_JOIN, "host-001", {"display_name": interviewers[0]}, 0),
            _make_event(EventType.CAMERA_ON, "host-001", {}, 2),
            # Candidate joins as device name
            _make_event(EventType.PARTICIPANT_JOIN, "cand-001", {"display_name": "MacBook Pro"}, 30),
            _make_event(EventType.CAMERA_ON, "cand-001", {}, 32),
            # Observer joins silently
            _make_event(EventType.PARTICIPANT_JOIN, "obs-001", {"display_name": "Observer"}, 90),
            _make_event(EventType.SPEAKING_START, "host-001", {"duration": 20}, 120),
            _make_event(EventType.SPEAKING_STOP, "host-001", {}, 140),
            _make_event(EventType.SPEAKING_START, "cand-001", {"duration": 55}, 145),
            _make_event(EventType.SPEAKING_STOP, "cand-001", {}, 200),
            # Candidate eventually changes name mid-meeting
            _make_event(EventType.PARTICIPANT_NAME_CHANGE, "cand-001", {
                "old_name": "MacBook Pro",
                "new_name": candidate
            }, 240),
        ],
        "participants": {
            "host-001": Participant(
                participant_id="host-001",
                display_name=interviewers[0],
                join_time=datetime(2025, 1, 15, 10, 0, 0),
                camera_on=True,
                total_speaking_seconds=20,
                speaking_sessions=1,
            ),
            "cand-001": Participant(
                participant_id="cand-001",
                display_name="MacBook Pro",
                join_time=datetime(2025, 1, 15, 10, 0, 30),
                camera_on=True,
                total_speaking_seconds=55,
                speaking_sessions=1,
                name_history=[],
            ),
            "obs-001": Participant(
                participant_id="obs-001",
                display_name="Observer",
                join_time=datetime(2025, 1, 15, 10, 1, 30),
                camera_on=False,
                total_speaking_seconds=0,
                speaking_sessions=0,
            ),
        },
    }


# ---------------------------------------------------------------------------
# SCENARIO 3: Nickname — Candidate joins as "JD"
# ---------------------------------------------------------------------------

def scenario_nickname(candidate_name: str, interviewer_names: list[str]) -> dict:
    """
    Candidate joins using their nickname instead of full name.
    Tests phonetic + partial matching and LLM disambiguation.
    """
    interviewers = interviewer_names or ["Interviewer 1"]
    candidate = candidate_name or "Candidate"
    nickname = candidate.split()[0][0] + candidate.split()[-1][0] if len(candidate.split()) >= 2 else "JD"

    return {
        "scenario_id": "nickname",
        "title": "🎭 Nickname — Joins as Initials",
        "description": "Candidate uses their initials/nickname. Tests fuzzy matching + LLM disambiguation.",
        "candidate_metadata": CandidateMetadata(
            name=candidate,
            email=f"{candidate.lower().replace(' ', '.')}@gmail.com",
            interviewer_names=interviewers,
            job_title="Data Scientist",
        ),
        "events": [
            _make_event(EventType.PARTICIPANT_JOIN, "host-001", {"display_name": interviewers[0]}, 0),
            _make_event(EventType.CAMERA_ON, "host-001", {}, 2),
            _make_event(EventType.PARTICIPANT_JOIN, "cand-001", {"display_name": nickname}, 50),
            _make_event(EventType.CAMERA_ON, "cand-001", {}, 52),
            _make_event(EventType.PARTICIPANT_JOIN, "host-002", {"display_name": interviewers[1] if len(interviewers) > 1 else "Interviewer 2"}, 65),
            _make_event(EventType.SPEAKING_START, "host-001", {"duration": 18}, 90),
            _make_event(EventType.SPEAKING_STOP, "host-001", {}, 108),
            _make_event(EventType.TRANSCRIPT_UPDATE, "host-001", {
                "text": f"Great to meet you {candidate.split()[0]}! We'll start with some background questions.",
                "participant_id": "host-001"
            }, 115),
            _make_event(EventType.SPEAKING_START, "cand-001", {"duration": 75}, 120),
            _make_event(EventType.SPEAKING_STOP, "cand-001", {}, 195),
        ],
        "participants": {
            "host-001": Participant(
                participant_id="host-001",
                display_name=interviewers[0],
                join_time=datetime(2025, 1, 15, 10, 0, 0),
                camera_on=True,
                total_speaking_seconds=18,
                speaking_sessions=1,
            ),
            "cand-001": Participant(
                participant_id="cand-001",
                display_name=nickname,
                join_time=datetime(2025, 1, 15, 10, 0, 50),
                camera_on=True,
                total_speaking_seconds=75,
                speaking_sessions=1,
            ),
            "host-002": Participant(
                participant_id="host-002",
                display_name=interviewers[1] if len(interviewers) > 1 else "Interviewer 2",
                join_time=datetime(2025, 1, 15, 10, 1, 5),
                camera_on=True,
                total_speaking_seconds=5,
                speaking_sessions=1,
            ),
        },
    }


# ---------------------------------------------------------------------------
# SCENARIO 4: Multiple Observers — Candidate among 5 participants
# ---------------------------------------------------------------------------

def scenario_multiple_observers(candidate_name: str, interviewer_names: list[str]) -> dict:
    """
    Multiple silent observers and two interviewers alongside the candidate.
    Tests the system's ability to isolate the true candidate from a crowd.
    """
    interviewers = interviewer_names or ["Interviewer 1"]
    candidate = candidate_name or "Candidate"

    return {
        "scenario_id": "multiple_observers",
        "title": "👥 Multiple Observers — 5 Participants",
        "description": "HR observers, two interviewers, and the candidate. Tests behavioral isolation in a crowded meeting.",
        "candidate_metadata": CandidateMetadata(
            name=candidate,
            email=f"{candidate.lower().replace(' ', '.')}@gmail.com",
            interviewer_names=interviewers,
            job_title="Engineering Manager",
        ),
        "events": [
            _make_event(EventType.PARTICIPANT_JOIN, "host-001", {"display_name": interviewers[0]}, 0),
            _make_event(EventType.PARTICIPANT_JOIN, "host-002", {"display_name": interviewers[1] if len(interviewers) > 1 else "Interviewer 2"}, 10),
            _make_event(EventType.PARTICIPANT_JOIN, "obs-001", {"display_name": "HR Observer"}, 20),
            _make_event(EventType.PARTICIPANT_JOIN, "cand-001", {"display_name": candidate}, 35),
            _make_event(EventType.PARTICIPANT_JOIN, "obs-002", {"display_name": "Recruiter"}, 55),
            _make_event(EventType.CAMERA_ON, "host-001", {}, 5),
            _make_event(EventType.CAMERA_ON, "host-002", {}, 12),
            _make_event(EventType.CAMERA_ON, "cand-001", {}, 37),
            # Interviewers speak a lot
            _make_event(EventType.SPEAKING_START, "host-001", {"duration": 30}, 90),
            _make_event(EventType.SPEAKING_STOP, "host-001", {}, 120),
            _make_event(EventType.SPEAKING_START, "cand-001", {"duration": 60}, 125),
            _make_event(EventType.SPEAKING_STOP, "cand-001", {}, 185),
            _make_event(EventType.SPEAKING_START, "host-002", {"duration": 25}, 190),
            _make_event(EventType.SPEAKING_STOP, "host-002", {}, 215),
            _make_event(EventType.SPEAKING_START, "cand-001", {"duration": 80}, 220),
            _make_event(EventType.SPEAKING_STOP, "cand-001", {}, 300),
            _make_event(EventType.TRANSCRIPT_UPDATE, "host-001", {
                "text": f"{candidate.split()[0]}, can you describe your leadership style?",
                "participant_id": "host-001"
            }, 130),
        ],
        "participants": {
            "host-001": Participant(
                participant_id="host-001",
                display_name=interviewers[0],
                join_time=datetime(2025, 1, 15, 10, 0, 0),
                camera_on=True,
                total_speaking_seconds=55,
                speaking_sessions=3,
            ),
            "host-002": Participant(
                participant_id="host-002",
                display_name=interviewers[1] if len(interviewers) > 1 else "Interviewer 2",
                join_time=datetime(2025, 1, 15, 10, 0, 10),
                camera_on=True,
                total_speaking_seconds=25,
                speaking_sessions=1,
            ),
            "obs-001": Participant(
                participant_id="obs-001",
                display_name="HR Observer",
                join_time=datetime(2025, 1, 15, 10, 0, 20),
                camera_on=False,
                total_speaking_seconds=0,
                speaking_sessions=0,
            ),
            "cand-001": Participant(
                participant_id="cand-001",
                display_name=candidate,
                join_time=datetime(2025, 1, 15, 10, 0, 35),
                camera_on=True,
                total_speaking_seconds=140,
                speaking_sessions=2,
            ),
            "obs-002": Participant(
                participant_id="obs-002",
                display_name="Recruiter",
                join_time=datetime(2025, 1, 15, 10, 0, 55),
                camera_on=False,
                total_speaking_seconds=0,
                speaking_sessions=0,
            ),
        },
    }


# ---------------------------------------------------------------------------
# SCENARIO 5: Name Change Mid-Interview
# ---------------------------------------------------------------------------

def scenario_name_change(candidate_name: str, interviewer_names: list[str]) -> dict:
    """
    Candidate's name changes mid-interview (e.g., initially joined from wrong account).
    Tests the system's ability to track name history and update confidence.
    """
    interviewers = interviewer_names or ["Interviewer 1"]
    candidate = candidate_name or "Candidate"

    return {
        "scenario_id": "name_change",
        "title": "✏️ Name Change — Candidate Renames Mid-Interview",
        "description": "Candidate initially joins from a different account, then changes display name. Tests name history tracking.",
        "candidate_metadata": CandidateMetadata(
            name=candidate,
            email=f"{candidate.lower().replace(' ', '.')}@gmail.com",
            interviewer_names=interviewers,
            job_title="UX Designer",
        ),
        "events": [
            _make_event(EventType.PARTICIPANT_JOIN, "host-001", {"display_name": interviewers[0]}, 0),
            _make_event(EventType.CAMERA_ON, "host-001", {}, 2),
            # Candidate joins with wrong/old account name
            _make_event(EventType.PARTICIPANT_JOIN, "cand-001", {"display_name": "iPhone"}, 40),
            _make_event(EventType.CAMERA_ON, "cand-001", {}, 42),
            _make_event(EventType.SPEAKING_START, "host-001", {"duration": 20}, 90),
            _make_event(EventType.SPEAKING_STOP, "host-001", {}, 110),
            _make_event(EventType.SPEAKING_START, "cand-001", {"duration": 45}, 115),
            _make_event(EventType.SPEAKING_STOP, "cand-001", {}, 160),
            # Candidate changes name to their real name
            _make_event(EventType.PARTICIPANT_NAME_CHANGE, "cand-001", {
                "old_name": "iPhone",
                "new_name": candidate,
            }, 165),
            _make_event(EventType.SPEAKING_START, "cand-001", {"duration": 90}, 180),
            _make_event(EventType.SPEAKING_STOP, "cand-001", {}, 270),
            _make_event(EventType.TRANSCRIPT_UPDATE, "cand-001", {
                "text": f"Sorry about the name — I'm {candidate}. Let me fix that.",
                "participant_id": "cand-001"
            }, 166),
        ],
        "participants": {
            "host-001": Participant(
                participant_id="host-001",
                display_name=interviewers[0],
                join_time=datetime(2025, 1, 15, 10, 0, 0),
                camera_on=True,
                total_speaking_seconds=20,
                speaking_sessions=1,
            ),
            "cand-001": Participant(
                participant_id="cand-001",
                display_name="iPhone",
                join_time=datetime(2025, 1, 15, 10, 0, 40),
                camera_on=True,
                total_speaking_seconds=135,
                speaking_sessions=2,
                name_history=[],
            ),
        },
    }


# Registry of all scenarios
SCENARIOS = {
    "happy_path": scenario_happy_path,
    "device_name": scenario_device_name,
    "nickname": scenario_nickname,
    "multiple_observers": scenario_multiple_observers,
    "name_change": scenario_name_change,
}


def get_scenario(
    scenario_id: str,
    candidate_name: str = "John Smith",
    interviewer_names: list[str] | None = None,
) -> dict:
    """
    Retrieve a named scenario with customized candidate/interviewer details.

    Args:
        scenario_id: One of the SCENARIOS keys.
        candidate_name: The candidate's expected name.
        interviewer_names: List of known interviewer names.

    Returns:
        Scenario dict with events, participants, and metadata.

    Raises:
        ValueError: If scenario_id is not found.
    """
    if scenario_id not in SCENARIOS:
        raise ValueError(
            f"Unknown scenario '{scenario_id}'. "
            f"Available: {', '.join(SCENARIOS.keys())}"
        )
    return SCENARIOS[scenario_id](candidate_name, interviewer_names or ["Interviewer 1"])
