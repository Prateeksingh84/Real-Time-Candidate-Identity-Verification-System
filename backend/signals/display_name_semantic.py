"""
Display Name Semantic Signal
Analyzes whether a participant's display name looks like a real human name,
a device name, a nickname/handle, or something else entirely.
"""

import re

from config import settings
from models import MeetingState, SignalScore
from .base import BaseSignalAnalyzer

_DEVICE_KEYWORDS = [
    "macbook", "iphone", "ipad", "windows", "android", "laptop",
    "desktop", "tablet", "pc", "chromebook", "surface", "galaxy",
    "pixel", "airpods", "echo", "fire", "roku", "nest", "home",
    "iMac", "macpro", "macmini", "airbook",
]

_GENERIC_HANDLES = [
    "user", "guest", "attendee", "participant", "anonymous",
    "unknown", "test", "demo", "admin", "host",
]

# Regex for email-like strings
_EMAIL_PATTERN = re.compile(r"[@\.]")
# Regex for number-heavy strings
_NUMBER_HEAVY = re.compile(r"\d{3,}")


def _looks_like_device(name: str) -> bool:
    lower = name.lower()
    return any(kw in lower for kw in _DEVICE_KEYWORDS)


def _looks_like_generic_handle(name: str) -> bool:
    lower = name.lower().strip()
    return lower in _GENERIC_HANDLES or re.match(r"^[a-z]{1,3}\d*$", lower) is not None


def _looks_like_real_name(name: str) -> bool:
    """
    Heuristic: a real name typically has:
    - 2+ words
    - Title case (or all caps for initials)
    - No special characters except hyphens (for hyphenated names)
    - No numbers
    """
    parts = name.strip().split()
    if len(parts) < 2:
        return False
    if _NUMBER_HEAVY.search(name):
        return False
    if _EMAIL_PATTERN.search(name):
        return False
    # Check title case (at least the first word)
    first_word = parts[0]
    return len(first_word) > 1 and first_word[0].isupper()


class DisplayNameSemanticSignal(BaseSignalAnalyzer):
    """
    Classifies participant display names into categories:
    - Real human name → high candidate probability
    - Device name → very low (they're hiding behind a device label)
    - Nickname/handle → medium-low
    - Email-like → low
    - Generic placeholder → very low

    This signal works best early in the meeting when other signals have
    insufficient data.
    """

    @property
    def signal_name(self) -> str:
        return "display_name_semantic"

    @property
    def weight(self) -> float:
        return settings.weight_display_name_semantic

    def analyze(self, meeting_state: MeetingState, participant_id: str) -> SignalScore:
        """Classify participant display name and assign candidate probability."""
        participant = meeting_state.participants.get(participant_id)
        if not participant:
            return self._unavailable("Participant not found")

        name = participant.display_name.strip()

        if not name:
            return self._make_score(0.10, "Empty display name")

        # Device name check (highest priority)
        if _looks_like_device(name):
            return self._make_score(
                0.05,
                f"'{name}' looks like a device name — participant joined using a device label",
            )

        # Email-like check
        if _EMAIL_PATTERN.search(name):
            return self._make_score(
                0.20,
                f"'{name}' contains email-like characters — possibly auto-filled from account",
            )

        # Number-heavy check
        if _NUMBER_HEAVY.search(name):
            return self._make_score(
                0.15,
                f"'{name}' contains many numbers — likely an ID, not a real name",
            )

        # Generic placeholder
        if _looks_like_generic_handle(name):
            return self._make_score(
                0.20,
                f"'{name}' looks like a generic handle or placeholder",
            )

        # Single short word (possible nickname)
        if len(name.split()) == 1:
            if len(name) <= 3:
                return self._make_score(
                    0.25,
                    f"'{name}' is a very short single word — likely a nickname or initials",
                )
            # Single name that starts with uppercase — could be a first name only
            if name[0].isupper():
                return self._make_score(
                    0.55,
                    f"'{name}' is a single capitalized word — could be a first name or nickname",
                )

        # Looks like a real multi-part human name
        if _looks_like_real_name(name):
            parts = name.split()
            has_middle = len(parts) >= 3
            score = 0.85 if has_middle else 0.80
            return self._make_score(
                score,
                f"'{name}' looks like a real human name "
                f"({'with middle name/initial' if has_middle else '2-word name'})",
            )

        # Fallback: mixed signals
        return self._make_score(
            0.50,
            f"'{name}' has ambiguous formatting — could be real name or alias",
        )
