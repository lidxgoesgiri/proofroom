"""Every quote must exist verbatim in its source section; otherwise the fact is rejected."""

from app.run.ingest import Section


def find_section(sections: list[Section], doc: str, location: str) -> Section | None:
    for s in sections:
        if s.doc == doc and s.location.lower() == (location or "").strip().lower():
            return s
    return None


def locate(sections: list[Section], doc: str, location: str, quote: str) -> Section | None:
    """Section holding the exact quote. Falls back to any section of the same doc if the location is off."""
    if not quote or not quote.strip():
        return None
    s = find_section(sections, doc, location)
    if s and quote in s.text:
        return s
    return next((s for s in sections if s.doc == doc and quote in s.text), None)
