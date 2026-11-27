"""Eko-Chat documents: the project's O&M manuals and warranties as passages a question can be answered from.

What already exists is a per-project CATALOGUE of PDF records kept in FIN (main.load_documents: families of equipment, each with an O&M and a warranty
record) that the dashboard shows as links. Nothing read their text. This module does the rest, and nothing else:

  extract_pages   the text of each page of a PDF (pypdf); a PDF with no text layer (a scan) is reported, never guessed at
  chunk_pages     page-bound passages of about CHUNK_CHARS, each with its page and the nearest heading above it (the section reference)
  search          BM25 keyword retrieval over the chosen documents' passages, with a short list of trade synonyms (warranty ~ guarantee, interval ~ frequency);
                  no embeddings and no vector database: the corpus is a handful of manuals per project, which keywords and a stop list serve
  family_matches  the dashboard's own rule (tags, codes, types, names; widgets.js docMatch) for which document family an equipment item belongs to

Pure: no FIN, no network, no import of eko_chat or main. The caller (main.py) downloads the PDFs through the signed-in FIN session, passes only ONE
project's documents in, and keeps the index per project, so another project's text can never be retrieved. Nothing here writes an answer: it returns
passages with their document and page, and what the passages do not say is reported as not found.
"""
from __future__ import annotations

import io
import math
import re
from typing import Any, Iterable, Optional

CHUNK_CHARS = 900
MAX_PAGES = 600
MAX_PASSAGES = 4
MIN_COVERAGE = 0.34            # a passage must hold this share of the question's content words, or it does not answer it
SNIPPET_CHARS = 600

STOP = frozenset("""a an the of to in on for and or is are was were be been what which who when where how does do did can could should would will shall
this that these those it its with from by as at about into than then there their them they you your our we i me my please tell show give find get
say says said manual manuals document documents""".split())
# words that mean the same thing in an O&M manual; a question using one finds a passage using another (half weight)
SYNONYMS = [frozenset(g.split()) for g in (
    "warranty guarantee warrantee",
    "maintenance service servicing inspection maintain",
    "interval frequency frequently often schedule periodic periodically every period",
    "replace replacement change renew exchange",
    "troubleshoot troubleshooting fault problem diagnose diagnostic symptom remedy",
    "operating operation operational operate",
    "expire expiry expiration validity valid term end",
    "clean cleaning",
    "lubricate lubrication grease")]
_HEADING = re.compile(r"^(?:\d+(?:\.\d+)*[.)]?\s+[A-Za-z].{2,70}|[A-Z][A-Z0-9 &/,()\-]{3,70})$")


class DocError(Exception):
    """A document that cannot be read; the message is safe to show."""


# ─── PDF → pages → passages ──────────────────────────────────────────────────

def extract_pages(data: bytes) -> list[str]:
    """The text of each page (1 string per page). Raises DocError for an unreadable, encrypted or text-less PDF."""
    try:
        from pypdf import PdfReader
    except ImportError:
        raise DocError("The PDF reader (pypdf) is not installed on the backend.")
    try:
        reader = PdfReader(io.BytesIO(data))
        if reader.is_encrypted and not reader.decrypt(""):
            raise DocError("The document is password-protected.")
        pages = []
        for page in list(reader.pages)[:MAX_PAGES]:
            try:
                pages.append((page.extract_text() or "").strip())
            except Exception:                      # one bad page does not lose the others
                pages.append("")
    except DocError:
        raise
    except Exception:
        raise DocError("The file is not a readable PDF.")
    if not any(pages):
        raise DocError("The PDF has no text layer (it may be a scan), so it cannot be searched.")
    return pages


def chunk_pages(pages: Iterable[str], doc: dict) -> list[dict]:
    """Passages bound to one page each: {"doc", "kind", "ref", "family", "page", "section", "text"}. `section` is the nearest heading above (it may come
    from an earlier page); a passage never spans two pages, so its page reference is exact."""
    out, section = [], None
    for number, text in enumerate(pages, 1):
        buf: list[str] = []

        def flush():
            body = " ".join(buf).strip()
            if len(body) >= 40:
                out.append({"doc": doc["name"], "kind": doc.get("kind"), "ref": doc.get("ref"), "family": doc.get("family"), "page": number,
                            "section": section, "text": body})
            buf.clear()
        for line in (ln.strip() for ln in text.splitlines()):
            if not line:
                continue
            if _HEADING.match(line) and len(line.split()) <= 10:
                flush()
                section = line[:80]
                continue
            buf.append(line)
            if sum(len(x) + 1 for x in buf) >= CHUNK_CHARS:
                flush()
        flush()
    return out


# ─── Retrieval ───────────────────────────────────────────────────────────────

def _stem(w: str) -> str:
    if len(w) > 4 and w.endswith("ies"):
        return w[:-3] + "y"
    if len(w) > 3 and w.endswith("s") and not w.endswith("ss"):
        w = w[:-1]
    for suffix in ("ing", "ed"):
        if len(w) > len(suffix) + 3 and w.endswith(suffix):
            w = w[:-len(suffix)]
            break
    return w[:-1] if len(w) > 4 and w.endswith("e") else w       # change / changed / changing are one word


def tokens(text: str) -> list[str]:
    """Lower-case stemmed words; a hyphenated id such as AHU-03 is kept whole and also split."""
    out = []
    for raw in re.findall(r"[a-z0-9]+(?:[-_][a-z0-9]+)*", (text or "").lower().replace("&", " and ")):
        parts = [raw] + (re.split(r"[-_]", raw) if re.search(r"[-_]", raw) else [])
        out += [_stem(p) for p in parts if p not in STOP]
    return out


def query_terms(question: str, drop: Iterable[str] = ()) -> list[str]:
    """The content words of a question, without the equipment ids it names (those pick the documents, they are not words a manual contains)."""
    gone = {_stem(t) for d in drop for t in tokens(d)}
    seen: list[str] = []
    for t in tokens(question):
        if t not in gone and not re.fullmatch(r"\d+", t) and t not in seen:
            seen.append(t)
    return seen


def _expand(terms: list[str]) -> tuple[dict[str, float], dict[str, set]]:
    """(word -> weight, term -> the words that stand for it): the question's own words weigh 1, their synonyms half."""
    weights = {t: 1.0 for t in terms}
    stands: dict[str, set] = {t: {t} for t in terms}
    for t in terms:
        for group in SYNONYMS:
            stems = {_stem(w) for w in group}
            if t in stems:
                for w in stems:
                    weights.setdefault(w, 0.5)
                    stands[t].add(w)
    return weights, stands


def search(chunks: list[dict], question: str, drop: Iterable[str] = (), limit: int = MAX_PASSAGES) -> dict:
    """{"passages": [chunk + "score" + "matched"], "terms": [...], "found": bool}. found is False when the best passage holds too few of the question's own
    words (MIN_COVERAGE) to be an answer: the caller then says it could not find it instead of quoting the nearest text."""
    terms = query_terms(question, drop)
    if not terms or not chunks:
        return {"passages": [], "terms": terms, "found": False}
    weights, stands = _expand(terms)
    docs = [(c, tokens(c["text"] + " " + (c.get("section") or ""))) for c in chunks]
    n = len(docs)
    avg = sum(len(d) for _, d in docs) / n or 1
    df: dict[str, int] = {}
    for _, d in docs:
        for t in set(d):
            df[t] = df.get(t, 0) + 1
    scored = []
    for c, d in docs:
        counts: dict[str, int] = {}
        for t in d:
            counts[t] = counts.get(t, 0) + 1
        score, matched = 0.0, set()
        for t, w in weights.items():
            f = counts.get(t, 0)
            if not f:
                continue
            idf = math.log(1 + (n - df[t] + 0.5) / (df[t] + 0.5))
            score += w * idf * f * 2.5 / (f + 1.5 * (0.25 + 0.75 * len(d) / avg))
        matched = {t for t in terms if stands[t] & counts.keys()}       # a term is covered by itself or by a synonym of it
        if score > 0:
            scored.append((score, matched, c))
    scored.sort(key=lambda x: (-x[0], x[2]["doc"], x[2]["page"]))
    top = [dict(c, score=round(s, 2), matched=sorted(m)) for s, m, c in scored[:limit]]
    found = bool(scored) and len(scored[0][1]) / len(terms) >= MIN_COVERAGE
    return {"passages": top if found else [], "terms": terms, "found": found}


def snippet(text: str, terms: Iterable[str], size: int = SNIPPET_CHARS) -> str:
    """The part of a passage around its first matching word, cut at word edges, with … where it is cut. Quoted as written: nothing is rephrased."""
    if len(text) <= size:
        return text
    low = text.lower()
    hits = [low.find(t) for t in terms if t and low.find(t) >= 0]
    start = max(0, (min(hits) if hits else 0) - size // 4)
    if start:
        start = text.rfind(" ", 0, start) + 1 or start
    end = min(len(text), start + size)
    if end < len(text):
        end = text.rfind(" ", start, end) if text.rfind(" ", start, end) > start else end
    return ("…" if start else "") + text[start:end].strip() + ("…" if end < len(text) else "")


# ─── Which documents belong to which equipment ───────────────────────────────

def _token_in(text: str, code: str) -> bool:
    # widgets.js docToken: a number may follow the code (FCU1-01), a letter may not (CUB); nothing alphanumeric before it (SCU).
    return bool(code) and re.search(r"(?:^|[^A-Z0-9])" + re.escape(code.upper()) + r"(?:[^A-Z]|$)", text.upper()) is not None


def family_matches(name: Any, etype: Any, tags: Iterable[Any], fam: dict) -> bool:
    """The dashboard's rule (widgets.js docMatch): the item's type or a tag is one of the family's tags, its name holds one of the family's codes as a whole
    token, its type holds a type fragment, or its name holds one of the family's names."""
    ident, kind = str(name or ""), str(etype or "").lower()
    tagset = {str(t).lower() for t in tags or []}
    if any(str(t).lower() == kind or str(t).lower() in tagset for t in fam.get("tags") or []):
        return True
    if any(_token_in(ident, c) for c in fam.get("codes") or []):
        return True
    if any(p and str(p).lower() in kind for p in fam.get("types") or []):
        return True
    return any(p and str(p).upper() in ident.upper() for p in fam.get("names") or [])


# Client rule (widgets.js DOC_ALIAS): AC documents also cover FCU and CU, ERV documents cover ERU. Used only when no family matches directly.
DOC_ALIAS = {"AC": ("FCU", "CU"), "ERV": ("ERU",)}


def family_alias_matches(name: Any, etype: Any, tags: Iterable[Any], fam: dict) -> bool:
    """widgets.js docAliasMatch: a family coded AC or ERV takes the aliased units by type, tag or id token (digits may follow: FCU1-A2)."""
    ident, kind = str(name or ""), str(etype or "").lower()
    tagset = {str(t).lower() for t in tags or []}
    own = [str(w).upper() for w in [*(fam.get("codes") or []), *(fam.get("tags") or [])]]
    return any(kind == a.lower() or a.lower() in tagset or _token_in(ident, a) for w in own for a in DOC_ALIAS.get(w, ()))


def families_in_text(text: str, families: list[dict]) -> list[dict]:
    """The families whose codes, tags, types or names the question writes out ("the cooling tower", "FCUs"): used when no equipment item is named."""
    low = (text or "").lower()
    out = []
    for fam in families:
        words = [*(fam.get("codes") or []), *(fam.get("tags") or []), *(fam.get("types") or []), *(fam.get("names") or []), fam.get("label") or ""]
        if any(w and re.search(r"(?<![a-z0-9])" + re.escape(str(w).lower()) + r"(?:s|es)?(?![a-z0-9])", low) for w in words):
            out.append(fam)
    return out
