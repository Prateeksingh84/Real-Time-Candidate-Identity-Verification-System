"""
Role Exclusion Signal
Identifies and excludes known interviewers from candidate consideration.
If a participant's name matches a known interviewer, their candidate
probability drops to near zero.
"""

from rapidfuzz import fuzz

from config import settings
from models import MeetingState, SignalScore
from .base import BaseSignalAnalyzer

_INTERVIEWER_MATCH_THRESHOLD = 75  # fuzzy score above which we consider it a match


class RoleExclusionSignal(BaseSignalAnalyzer):
    """
    Excludes participants whose names match known interviewers from the calendar.

    This is a strong negative signal: if we know Sarah Connor is the interviewer
    and a participant's name matches, they are almost certainly not the candidate.
    """

    @property
    def signal_name(self) -> str:
        return "role_exclusion"

    @property
    def weight(self) -> float:
        return settings.weight_role_exclusion

    def analyze(self, meeting_state: MeetingState, participant_id: str) -> SignalScore:
        """Check if participant matches any known interviewer."""
        participant = meeting_state.participants.get(participant_id)
        if not participant:
            return self._unavailable("Participant not found")

        candidate_meta = meeting_state.candidate_metadata
        if not candidate_meta or not candidate_meta.interviewer_names:
            return self._make_score(
                0.70,
                "No interviewer list available — cannot exclude by role",
            )

        display_name = participant.display_name
        all_names = [display_name] + participant.name_history

        for name in all_names:
            for interviewer_name in candidate_meta.interviewer_names:
                # Try multiple fuzzy metrics
                w_ratio = fuzz.WRatio(name.lower(), interviewer_name.lower())
                token_sort = fuzz.token_sort_ratio(name.lower(), interviewer_name.lower())
                best = max(w_ratio, token_sort)

                if best >= _INTERVIEWER_MATCH_THRESHOLD:
                    return self._make_score(
                        0.02,
                        f"Display name '{name}' matches known interviewer "
                        f"'{interviewer_name}' (similarity: {best:.0f}%) — "
                        f"almost certainly NOT the candidate",
                    )

        return self._make_score(
            0.80,
            f"Not identified as any of the {len(candidate_meta.interviewer_names)} "
            f"known interviewers: {', '.join(candidate_meta.interviewer_names)}",
        )
