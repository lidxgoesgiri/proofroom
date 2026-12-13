"""Code-only prefilter: which Markdown lines go to the LLM, and which fit the per-call token budget."""

from app.extract import keywords
from app.normalize.money import find_tokens
from app.run.ingest import Line


def has_figure(text: str) -> bool:
    """A number plus a currency, percent or scale marker, or a fact keyword."""
    toks = find_tokens(text)
    return bool(toks) and (any(t.currency or t.percent or t.scaled for t in toks) or keywords.any_fact(text))


def select(lines: list[Line]) -> list[Line]:
    """A table row qualifies when its own numbers sit under a header that names a fact or a unit."""
    return [line for line in lines
            if has_figure(line.text) or (line.header and has_figure(f"{line.text} {line.header}"))]


def _header_row(line: Line) -> str:
    return f"# Table columns: {line.header}  (context only, not a source)"


def estimate_tokens(text: str) -> int:
    return int(len(text) / 4 * 1.2) + 1  # 1 token ~ 4 characters, plus a 20% margin


def render(lines: list[Line]) -> str:
    """Lines grouped under their slide title, one `line_id: text` per row."""
    out, title, header = [], None, ""
    for line in lines:
        if line.title != title:
            title, header = line.title, ""
            if title:
                out.append(f"# {title}  (context only, not a source)")
        if line.header != header:
            header = line.header
            if header:
                out.append(_header_row(line))
        out.append(f"[{line.id}] {line.text}")
    return "\n".join(out)


def fit(lines: list[Line], budget: int) -> tuple[list[Line], list[Line]]:
    """Keep lines within `budget` tokens. Lines with a fact keyword go first; document order is kept. Linear: each
    line costs its own rendered row, plus its slide title the first time that title is kept."""
    ranked = sorted(range(len(lines)), key=lambda i: (not keywords.any_fact(lines[i].text), i))
    keep: set[int] = set()
    titles: set[str] = set()
    used = 0
    for i in ranked:
        line = lines[i]
        cost = estimate_tokens(f"[{line.id}] {line.text}\n")
        if line.title and line.title not in titles:
            cost += estimate_tokens(f"# {line.title}  (context only, not a source)\n")
        if line.header and line.header not in titles:
            cost += estimate_tokens(_header_row(line) + "\n")
        if used + cost <= budget:
            used += cost
            keep.add(i)
            titles.update((line.title, line.header))
    return [lines[i] for i in sorted(keep)], [lines[i] for i in range(len(lines)) if i not in keep]
