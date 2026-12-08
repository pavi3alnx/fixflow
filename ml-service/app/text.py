import re
import unicodedata

LABELS = ("ELECTRICAL", "PLUMBING", "HVAC", "FURNITURE", "NETWORK", "CLEANING", "OTHER")


def normalize(text: str) -> str:
    """Retain negations, numbers and technical terms; normalize Unicode and spaces."""
    return " ".join(unicodedata.normalize("NFKC", text).casefold().split())


def tokens(text: str) -> set[str]:
    return set(re.findall(r"\w+", normalize(text)))
