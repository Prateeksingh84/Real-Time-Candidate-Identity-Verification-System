"""
Behavioral Signal
Analyzes participant behavior patterns (camera usage, screen sharing)
to identify candidate-typical patterns.
"""

from config import settings
from models import MeetingState, SignalScore
from .base import BaseSignalAnalyzer


class BehavioralSignal(BaseSignalAnalyzer):
    """
    Evaluates behavioral signals like camera usage and screen sharing.

    Interview candidates typically:
    - Have their camera on (they want to make a good impression)
    - Don't screen-share at the start (interviewers or technical hosts do)
    - Are active participants who speak

    This signal is weaker and works best as a corroboration of stronger signals.
    """

    @property
    def signal_name(self) -> str:
        return "behavioral"

    @property
    def weight(self) -> float:
        return settings.weight_behavioral

    def analyze(self, meeting_state: MeetingState, participant_id: str) -> SignalScore:
        """Evaluate behavioral patterns for candidate likelihood."""
        participant = meeting_state.participants.get(participant_id)
        if not participant:
            return self._unavailable("Participant not found")

        raw_score = 0.0
        max_score = 5.0
        triggered_signals = []
        missing_signals = []

        # 1. Camera is currently on
        if participant.camera_on:
            raw_score += 2.0
            triggered_signals.append("camera is ON")
        else:
            missing_signals.append("camera is OFF")

        # 2. Not currently screen-sharing (candidates rarely screenshare at start)
        if not participant.is_screen_sharing:
            raw_score += 1.0
            triggered_signals.append("not screen-sharing")
        else:
            missing_signals.append("currently screen-sharing")

        # 3. Has spoken at least once (not a silent ghost)
        if participant.total_speaking_seconds > 0:
            raw_score += 1.0
            triggered_signals.append("has spoken during meeting")
        else:
            missing_signals.append("has not spoken yet")

        # 4. Active (didn't leave and rejoin repeatedly — interview candidates are stable)
        if participant.is_active:
            raw_score += 0.5
            triggered_signals.append("currently active in call")

        # 5. Moderate speaking sessions (not zero, not dozens like an interviewer)
        if 1 <= participant.speaking_sessions <= 10:
            raw_score += 0.5
            triggered_signals.append(f"{participant.speaking_sessions} speaking sessions (moderate)")

        score = raw_score / max_score
        triggered_str = "; ".join(triggered_signals) if triggered_signals else "none"
        missing_str = "; ".join(missing_signals) if missing_signals else "none"

        explanation = (
            f"Behavioral indicators ({raw_score:.1f}/{max_score:.1f}): "
            f"✓ {triggered_str}. "
            f"✗ {missing_str}." if missing_str != "none" else
            f"Behavioral indicators ({raw_score:.1f}/{max_score:.1f}): ✓ {triggered_str}."
        )

        return self._make_score(score, explanation)
