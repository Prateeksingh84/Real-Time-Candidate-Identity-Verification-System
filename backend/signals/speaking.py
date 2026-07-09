"""
Speaking Time Signal
Analyzes speech patterns to identify the candidate.
Candidates typically speak a moderate amount — more than silent observers,
but less than dominant interviewers who drive the conversation.
"""

from config import settings
from models import MeetingState, SignalScore
from .base import BaseSignalAnalyzer

# Minimum total meeting speaking time before this signal is reliable
_MIN_SPEAKING_DATA_SECONDS = 30.0


def _interpolate(x: float, x0: float, x1: float, y0: float, y1: float) -> float:
    """Linear interpolation between two points."""
    if x1 == x0:
        return y0
    return y0 + (y1 - y0) * (x - x0) / (x1 - x0)


def _fraction_to_score(fraction: float) -> float:
    """
    Map a speaking fraction (0.0–1.0) to a candidate probability score.

    Curve design:
    - 0.00–0.10: Very quiet → probably observer → 0.10
    - 0.10–0.20: Quiet → possible candidate → 0.40
    - 0.20–0.55: Moderate → candidate range → peaks at 0.90
    - 0.55–0.80: Dominant → probably interviewer → 0.50
    - 0.80–1.00: Very dominant → definitely interviewer → 0.10
    """
    if fraction < 0.10:
        return _interpolate(fraction, 0.0, 0.10, 0.05, 0.35)
    elif fraction < 0.20:
        return _interpolate(fraction, 0.10, 0.20, 0.35, 0.60)
    elif fraction < 0.38:
        return _interpolate(fraction, 0.20, 0.38, 0.60, 0.90)  # peak
    elif fraction < 0.55:
        return _interpolate(fraction, 0.38, 0.55, 0.90, 0.65)
    elif fraction < 0.80:
        return _interpolate(fraction, 0.55, 0.80, 0.65, 0.30)
    else:
        return _interpolate(fraction, 0.80, 1.00, 0.30, 0.05)


class SpeakingTimeSignal(BaseSignalAnalyzer):
    """
    Analyzes how much a participant speaks relative to the total speaking time.

    Candidates tend to occupy the 'active but not dominant' speaking range.
    This signal becomes more reliable as the interview progresses.
    """

    @property
    def signal_name(self) -> str:
        return "speaking_time"

    @property
    def weight(self) -> float:
        return settings.weight_speaking

    def analyze(self, meeting_state: MeetingState, participant_id: str) -> SignalScore:
        """Compute speaking pattern score for participant."""
        participant = meeting_state.participants.get(participant_id)
        if not participant:
            return self._unavailable("Participant not found")

        # Compute total speaking seconds across all active participants
        total_speaking = sum(
            p.total_speaking_seconds
            for p in meeting_state.participants.values()
            if p.is_active
        )

        if total_speaking < _MIN_SPEAKING_DATA_SECONDS:
            return self._unavailable(
                f"Only {total_speaking:.0f}s of speech recorded — need {_MIN_SPEAKING_DATA_SECONDS:.0f}s minimum"
            )

        speaking_fraction = participant.total_speaking_seconds / total_speaking
        base_score = _fraction_to_score(speaking_fraction)

        # Bonus: active participant who speaks in multiple sessions
        session_bonus = 0.0
        if participant.speaking_sessions >= 3:
            session_bonus = 0.08
        elif participant.speaking_sessions >= 2:
            session_bonus = 0.04

        final_score = min(1.0, base_score + session_bonus)
        session_note = (
            f" (+{session_bonus:.0%} multi-session bonus)" if session_bonus > 0 else ""
        )

        explanation = (
            f"Speaks {speaking_fraction:.0%} of meeting time "
            f"({participant.total_speaking_seconds:.0f}s across "
            f"{participant.speaking_sessions} sessions){session_note}"
        )

        return self._make_score(final_score, explanation)
