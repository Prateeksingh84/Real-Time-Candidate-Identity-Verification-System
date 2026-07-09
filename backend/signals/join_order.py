"""
Join Order Signal
Candidates typically join a meeting as the 2nd or 3rd participant.
The first participant is usually the interviewer setting up the call,
and late joiners tend to be observers.
"""

from datetime import datetime, timedelta, timezone

from config import settings
from models import MeetingState, SignalScore
from .base import BaseSignalAnalyzer

# Score by 1-indexed join position
_POSITION_SCORES = {
    1: 0.40,   # First joiner: likely the interviewer setting up
    2: 0.85,   # Second joiner: most likely the candidate
    3: 0.70,   # Third joiner: still plausible candidate
    4: 0.45,   # Fourth joiner: getting unlikely
    5: 0.25,   # Fifth+: very likely observer
}
_DEFAULT_LATE_SCORE = 0.15


class JoinOrderSignal(BaseSignalAnalyzer):
    """
    Evaluates a participant's join position as a signal for candidate identification.

    Rationale: In real interviews, the interviewer typically sets up the room first,
    and the candidate joins second or third. Late joiners (position 4+) are usually
    observers, additional interviewers, or support staff.
    """

    @property
    def signal_name(self) -> str:
        return "join_order"

    @property
    def weight(self) -> float:
        return settings.weight_join_order

    def analyze(self, meeting_state: MeetingState, participant_id: str) -> SignalScore:
        """Compute join-order score for participant."""
        participant = meeting_state.participants.get(participant_id)
        if not participant:
            return self._unavailable("Participant not found")

        join_order = meeting_state.join_order
        if not join_order or participant_id not in join_order:
            return self._unavailable("Join order not yet established")

        position = join_order.index(participant_id) + 1  # 1-indexed
        total_participants = len(join_order)

        base_score = _POSITION_SCORES.get(position, _DEFAULT_LATE_SCORE)

        # Adjust score based on total group size
        # In a large group, 2nd place is still a good signal
        # But in a 2-person meeting, 2nd is the only option for candidate
        if total_participants == 2 and position == 2:
            base_score = max(base_score, 0.70)

        # Early-join bonus: joined within 5 min of meeting start
        early_bonus = 0.0
        meeting_start = meeting_state.start_time
        join_time = participant.join_time
        # Ensure both are timezone-aware or both naive
        if meeting_start.tzinfo is None and join_time.tzinfo is not None:
            join_time = join_time.replace(tzinfo=None)
        elif meeting_start.tzinfo is not None and join_time.tzinfo is None:
            join_time = join_time.replace(tzinfo=timezone.utc)

        if (join_time - meeting_start) <= timedelta(minutes=5):
            early_bonus = 0.10

        final_score = min(1.0, base_score + early_bonus)
        early_note = " (joined within 5 min of start)" if early_bonus > 0 else ""

        explanation = (
            f"Joined as participant #{position} of {total_participants} total{early_note}. "
            f"Position score: {base_score:.0%}"
        )

        return self._make_score(final_score, explanation)
