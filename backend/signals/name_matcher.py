"""
Name Matcher Signal
Uses fuzzy string matching + phonetic algorithms to compare participant
display names against the expected candidate name from metadata.
"""

import re
from typing import Optional

import jellyfish
from rapidfuzz import fuzz

from config import settings
from models import MeetingState, SignalScore
from .base import BaseSignalAnalyzer

# Display names that are clearly device names, not people
_DEVICE_PATTERNS = [
    "macbook", "iphone", "ipad", "windows", "android", "laptop",
    "desktop", "tablet", "pc", "chromebook", "surface", "galaxy",
    "pixel", "airpods", "echo", "alexa", "siri", "cortana",
    "kindle", "fire", "roku", "nest", "home",
]


def _is_device_name(name: str) -> bool:
    """Return True if the name looks like a device, not a person."""
    lower = name.lower().strip()
    return any(device in lower for device in _DEVICE_PATTERNS)


def _clean_name(name: str) -> str:
    """Strip punctuation and normalize whitespace."""
    return re.sub(r"\s+", " ", re.sub(r"[^\w\s]", " ", name)).strip()


def _phonetic_match(name_a: str, name_b: str) -> float:
    """
    Compare two names phonetically using Metaphone and Soundex.

    Returns 1.0 if both algorithms agree they sound the same, else 0.0.
    """
    try:
        meta_a = jellyfish.metaphone(name_a.split()[0]) if name_a else ""
        meta_b = jellyfish.metaphone(name_b.split()[0]) if name_b else ""
        sound_a = jellyfish.soundex(name_a.split()[0]) if name_a else ""
        sound_b = jellyfish.soundex(name_b.split()[0]) if name_b else ""
        return 1.0 if (meta_a == meta_b or sound_a == sound_b) else 0.0
    except Exception:
        return 0.0


class NameMatcherSignal(BaseSignalAnalyzer):
    """
    Compares participant display names against the expected candidate name
    using multiple fuzzy and phonetic matching algorithms.

    This is the highest-weight signal because a direct name match is
    a very strong indicator.
    """

    @property
    def signal_name(self) -> str:
        return "name_match"

    @property
    def weight(self) -> float:
        return settings.weight_name_match

    def analyze(self, meeting_state: MeetingState, participant_id: str) -> SignalScore:
        """Compute name-match score for participant against candidate metadata."""
        participant = meeting_state.participants.get(participant_id)
        if not participant:
            return self._unavailable("Participant not found")

        candidate_meta = meeting_state.candidate_metadata
        if not candidate_meta or not candidate_meta.name:
            return self._unavailable("No candidate name in metadata")

        # Collect all names this participant has used (current + history)
        names_to_check = [participant.display_name] + participant.name_history
        candidate_name = candidate_meta.name

        # Device name → immediate low score
        if _is_device_name(participant.display_name):
            return self._make_score(
                0.05,
                f"Display name '{participant.display_name}' looks like a device, not a person",
            )

        best_score = 0.0
        best_explanation = ""

        for name in names_to_check:
            if not name.strip():
                continue

            clean_name = _clean_name(name)
            clean_candidate = _clean_name(candidate_name)

            # --- Fuzzy algorithms ---
            w_ratio = fuzz.WRatio(clean_name, clean_candidate) / 100.0
            partial_ratio = fuzz.partial_ratio(clean_name, clean_candidate) / 100.0
            token_set_ratio = fuzz.token_set_ratio(clean_name, clean_candidate) / 100.0
            jaro_winkler = jellyfish.jaro_winkler_similarity(
                clean_name.lower(), clean_candidate.lower()
            )

            fuzz_score = max(w_ratio, partial_ratio, token_set_ratio, jaro_winkler)

            # --- Phonetic match bonus ---
            phonetic_match = _phonetic_match(clean_name, clean_candidate)
            combined = min(1.0, fuzz_score * 0.80 + phonetic_match * 0.20)

            if combined > best_score:
                best_score = combined
                algo = "WRatio" if w_ratio == fuzz_score else (
                    "partial_ratio" if partial_ratio == fuzz_score else "token_set_ratio"
                )
                phonetic_note = " + phonetic match" if phonetic_match == 1.0 else ""
                name_note = f" (from history: '{name}')" if name != participant.display_name else ""
                best_explanation = (
                    f"Best match: '{name}' vs '{candidate_name}' → "
                    f"{algo}={fuzz_score:.0%}{phonetic_note}{name_note}"
                )

        return self._make_score(best_score, best_explanation)
