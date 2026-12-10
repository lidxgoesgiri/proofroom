"""Fact keywords in English and French. One dictionary shared by the prefilter, the prompt, the regex extractor and
the keyword check of the verifier, so all four agree on what a fact is called."""

import re

KEYWORDS: dict[str, list[str]] = {
    "mrr": [r"\bMRR\b", r"monthly recurring revenue", r"revenu mensuel r[ée]current"],
    "arr": [r"\bARR\b", r"annual recurring revenue", r"run[- ]rate", r"revenu annuel r[ée]current"],
    "revenue": [r"\brevenues?\b", r"\bsales\b", r"chiffre d'affaires", r"\bCA\b"],
    "cash": [r"\bcash\b", r"bank balance", r"in the bank", r"tr[ée]sorerie"],
    "net_burn": [r"net burn", r"burn net", r"burn rate", r"\bburn\b", r"consommation de tr[ée]sorerie"],
    "runway_months": [r"\brunway\b", r"months of runway", r"mois de tr[ée]sorerie"],
    "headcount": [r"headcount", r"\bteam\b", r"employees", r"\bFTEs?\b", r"we are now", r"\bpeople\b",
                  r"effectif", r"salari[ée]s", r"collaborateurs", r"personnes", r"[ée]quipe"],
    "paying_customers": [r"paying customers", r"\bcustomers\b", r"clients payants", r"\bclients\b", r"\blogos\b"],
    "growth_mom": [r"\bMoM\b", r"month[- ]over[- ]month", r"\bgrowth\b", r"croissance mensuelle", r"monthly growth"],
    "round_size": [r"\braising\b", r"\braise\b", r"\bround\b", r"\bseed\b", r"lev[ée]e(?: de fonds)?",
                   r"tour de table", r"\blever\b"],
    "pre_money": [r"pr[ée][- ]money", r"\bvaluation\b", r"valorisation"],
    "founder_ownership": [r"founders? own", r"founders? hold", r"founder ownership",
                          r"fondateurs d[ée]tiennent", r"fondateurs poss[èe]dent"],
    "option_pool": [r"option pool", r"\bESOP\b", r"\bBSPCE\b", r"pool d'options"],
    "fully_diluted_shares": [r"fully diluted shares", r"fully diluted", r"enti[èe]rement dilu[ée]"],
    "arpa": [r"\bARPA\b", r"\bARPU\b", r"average revenue per (?:account|customer)", r"panier moyen"],
}
_COMPILED = [(fact, re.compile(p, re.I)) for fact, pats in KEYWORDS.items() for p in pats]
_BY_FACT = {fact: re.compile("|".join(pats), re.I) for fact, pats in KEYWORDS.items()}


def spans(text: str) -> list[tuple[int, int, str]]:
    """Keyword matches as (start, end, fact); the longest wins where two overlap ("paying customers" > "customers")."""
    hits = sorted(((m.start(), m.end(), f) for f, rx in _COMPILED for m in rx.finditer(text)),
                  key=lambda h: -(h[1] - h[0]))
    taken = bytearray(len(text))
    out = []
    for s, e, f in hits:
        if not any(taken[s:e]):
            taken[s:e] = b"\x01" * (e - s)
            out.append((s, e, f))
    return out


def mentions(text: str, fact: str) -> bool:
    return bool(_BY_FACT[fact].search(text))


def any_fact(text: str) -> bool:
    return any(rx.search(text) for rx in _BY_FACT.values())


def prompt_glossary() -> str:
    """Plain-language names per key for the prompt (regex syntax stripped)."""
    def plain(p: str) -> str:
        return re.sub(r"\\b|\(\?:|\)|\?|\[([^\]])[^\]]*\]", lambda m: m.group(1) or "", p)

    return "\n".join(f"- {k}: " + ", ".join(plain(p) for p in pats[:4]) for k, pats in KEYWORDS.items())
