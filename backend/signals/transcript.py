"""
Transcript Mention Signal
Detects when a participant's name is mentioned in the transcript,
which strongly suggests they are being spoken to — i.e., the candidate.
"""

import re
from typing import Any

from rapidfuzz import fuzz

from config import settings
from models import MeetingState, SignalScore
from .base import BaseSignalAnalyzer

_RECENT_SEGMENTS = 30  # how many recent transcript segments to scan
_MENTION_THRESHOLD = 75  # fuzzy score for a "mention" to count


class TranscriptMentionSignal(BaseSignalAnalyzer):
    """
    Analyzes the meeting transcript to find direct mentions of the participant's
    name, which indicates they are being addressed (typically as the candidate).

    Example: If the transcript says "John, can you walk us through your experience?"
    and participant John Smith is the one who answers, this is a strong signal.
    """

    @property
    def signal_name(self) -> str:
        return "transcript_mention"

    @property
    def weight(self) -> float:
        return settings.weight_transcript

    def analyze(self, meeting_state: MeetingState, participant_id: str) -> SignalScore:
        """Compute transcript mention score for participant."""
        participant = meeting_state.participants.get(participant_id)
        if not participant:
            return self._unavailable("Participant not found")

        candidate_meta = meeting_state.candidate_metadata
        if not candidate_meta or not candidate_meta.name:
            return self._unavailable("No candidate name for mention detection")

        segments = meeting_state.transcript_segments
        if not segments:
            return self._unavailable("No transcript data yet")

        # Scan recent segments
        recent = segments[-_RECENT_SEGMENTS:]
        total_segments = len(recent)

        candidate_first_name = candidate_meta.name.split()[0] if candidate_meta.name else ""
        candidate_full_name = candidate_meta.name
        participant_name = participant.display_name

        # Also check participant's historical names
        all_participant_names = [participant_name] + participant.name_history
        all_participant_first_names = [n.split()[0] for n in all_participant_names if n]

        direct_mentions = 0  # Times someone called THIS person's name
        response_follows = 0  # Times candidate name was mentioned, then this participant spoke next

        for i, segment in enumerate(recent):
            text = segment.get("text", "")
            speaker_id = segment.get("participant_id", "")

            # Check if this segment (from another speaker) mentions this participant
            if speaker_id != participant_id:
                # Check for mentions of participant's names
                for pname in all_participant_first_names + all_participant_names:
                    if pname and fuzz.partial_ratio(pname.lower(), text.lower()) >= _MENTION_THRESHOLD:
                        direct_mentions += 1
                        # Check if participant speaks next
                        if i + 1 < len(recent):
                            next_seg = recent[i + 1]
                            if next_seg.get("participant_id") == participant_id:
                                response_follows += 1
                        break

        if total_segments == 0:
            return self._unavailable("No transcript segments")

        mention_rate = direct_mentions / total_segments
        response_boost = response_follows * 0.15
        score = min(0.95, mention_rate * 3.0 + response_boost)

        # If there are no mentions at all, give a low-neutral score
        if direct_mentions == 0:
            score = 0.15

        explanation = (
            f"Name mentioned {direct_mentions} times in last {total_segments} transcript segments. "
            f"Responded after being addressed: {response_follows} times."
        )

        return self._make_score(score, explanation)
