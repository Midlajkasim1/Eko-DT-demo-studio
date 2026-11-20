"""Eko-Chat periods: the dates and periods a history question names, and the comparison of two of them.

Pure text and dates: no FIN, no network, no clock of its own (the caller passes the site's wall clock, so a project's timezone decides what "today" is).

A period is written as a SPEC string, which is what travels in a tool argument:
  today | yesterday | this_week | last_week | this_month | last_month      relative to the site clock
  YYYY-MM-DD                                                                one day
  MM-DD    --DD                                                             a day whose year (or month) the question left out
  A..B                                                                      an inclusive range of two of the day forms above
`resolve()` turns a spec into an hour-aligned interval [start, end) and raises PeriodError (a sentence to ask the user) when the spec cannot be read
without guessing: a day with no month, a date that has not happened yet this year, a range backwards.

A period that is still open (it includes the current hour) ends at the last COMPLETE hour: a partial hour is never counted as a whole one. To compare
an open period fairly, equivalent() gives the previous period of the SAME length (this month so far against the same number of hours of last month).
"""
from __future__ import annotations

import calendar
import re
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Optional

MONTHS = {m: i for i, names in enumerate(
    [("january", "jan"), ("february", "feb"), ("march", "mar"), ("april", "apr"), ("may",), ("june", "jun"), ("july", "jul"),
     ("august", "aug"), ("september", "sep", "sept"), ("october", "oct"), ("november", "nov"), ("december", "dec")], 1) for m in names}
MONTH_NAMES = [calendar.month_name[i] for i in range(1, 13)]
RELATIVE = ("today", "yesterday", "this_week", "last_week", "this_month", "last_month")
MAX_DAYS = 366


class PeriodError(ValueError):
    """The period cannot be read without guessing; the message is the one short question (or statement) for the user."""


@dataclass(frozen=True)
class Period:
    start: datetime            # first hour, inclusive
    end: datetime              # last COMPLETE hour's end, exclusive (an open period stops at the current hour)
    label: str                 # "November 17, 2026", "this month so far", "last month"
    spec: str
    open: bool = False         # includes the current, incomplete hour: it is not counted

    @property
    def hours(self) -> int:
        return max(0, int((self.end - self.start).total_seconds() // 3600))

    @property
    def last_day(self) -> datetime:
        return (self.end - timedelta(hours=1)).replace(hour=0) if self.end > self.start else self.start


def _day(text: str) -> str:
    return f"{text:%B} {text.day}, {text.year}"


def _floor(now: datetime) -> datetime:
    return now.replace(minute=0, second=0, microsecond=0)


def _month_start(d: datetime, back: int = 0) -> datetime:
    i = d.year * 12 + d.month - 1 - back
    return datetime(i // 12, i % 12 + 1, 1)


def _one(part: str, now: datetime, year: Optional[int] = None) -> datetime:
    """One day form of a spec as a midnight."""
    today = now.replace(hour=0, minute=0, second=0, microsecond=0)
    m = re.fullmatch(r"(\d{4})-(\d{2})-(\d{2})", part)
    if m:
        try:
            return datetime(int(m[1]), int(m[2]), int(m[3]))
        except ValueError:
            raise PeriodError(f"{part} is not a real date.")
    m = re.fullmatch(r"(\d{2})-(\d{2})", part)
    if m:
        mo, d = int(m[1]), int(m[2])
        try:
            found = datetime(year or now.year, mo, d)
        except ValueError:
            raise PeriodError(f"{MONTH_NAMES[mo - 1]} {d} is not a real date in {year or now.year}. Which month and year do you mean?")
        if found > today and year is None:
            raise PeriodError(f"{MONTH_NAMES[mo - 1]} {d} has not happened yet this year. Which year do you mean?")
        return found
    m = re.fullmatch(r"--(\d{2})", part)
    if m:
        d = int(m[1])
        if d <= today.day and 1 <= d:
            return today.replace(day=d)
        raise PeriodError(f"Which month do you mean for day {d}? Please name the month, and the year if it is not this one.")
    raise PeriodError("I could not read that date. Write it like November 17 or 2026-11-17.")


def resolve(spec: str, now: datetime) -> Period:
    """The interval a spec names, on the site clock `now`. Raises PeriodError."""
    if not isinstance(spec, str) or not spec:
        raise PeriodError("Which period do you mean?")
    cur = _floor(now)
    today = cur.replace(hour=0)
    if spec in RELATIVE:
        if spec == "today":
            return Period(today, cur, "today so far", spec, True)
        if spec == "yesterday":
            return Period(today - timedelta(days=1), today, "yesterday", spec)
        if spec == "this_week":
            return Period(today - timedelta(days=today.weekday()), cur, "this week so far", spec, True)
        if spec == "last_week":
            mon = today - timedelta(days=today.weekday())
            return Period(mon - timedelta(days=7), mon, "last week", spec)
        if spec == "this_month":
            return Period(_month_start(today), cur, "this month so far", spec, True)
        return Period(_month_start(today, 1), _month_start(today), "last month", spec)
    a, _, b = spec.partition("..")
    first = _one(a, now)
    if b:
        year = first.year if re.fullmatch(r"\d{2}-\d{2}", b) else None
        last = _one(b, now, year)
        if last < first:
            raise PeriodError("The range ends before it starts. Please give the earlier date first.")
        if (last - first).days + 1 > MAX_DAYS:
            raise PeriodError("That range is longer than a year. Please ask for a shorter period.")
        label = f"{_day(first)} to {_day(last)}"
    else:
        last, label = first, _day(first)
    if first > today:
        raise PeriodError(f"{_day(first)} is in the future.")
    end = last + timedelta(days=1)
    is_open = end > cur
    return Period(first, min(end, cur), label + (" so far" if is_open else ""), spec, is_open)


def equivalent(a: Period, spec: str, now: datetime) -> Period:
    """The previous period of the same length as `a`: yesterday's hours so far for today, last week's days so far for this week, and the same number of
    hours from the start of last month for this month (never past the end of that month; `capped` says so in its label)."""
    if a.spec == "today":
        start, end = a.start - timedelta(days=1), a.end - timedelta(days=1)
        return Period(start, end, "yesterday, same hours", "yesterday")
    if a.spec == "this_week":
        return Period(a.start - timedelta(days=7), a.end - timedelta(days=7), "last week, same days and hours", "last_week")
    if a.spec == "this_month":
        start = _month_start(a.start, 1)
        end = start + (a.end - a.start)
        capped = end > a.start
        return Period(start, min(end, a.start), "last month, same days and hours" + (" (last month is shorter)" if capped else ""), "last_month")
    return resolve(spec, now)


# ─── The words of a question → specs ─────────────────────────────────────────

_MON = "(" + "|".join(sorted(MONTHS, key=len, reverse=True)) + ")"
_ORD = r"(?:st|nd|rd|th)?"
_YEAR = r"(?:,? (20\d\d))?"
# "november 17", "november 17th, 2026", "17 november", "17th of november 2026", "2026-11-17", "the 17th"
_DATE = (r"(?:" + _MON + r"\.? (\d{1,2})" + _ORD + _YEAR + r"|(?:the )?(\d{1,2})" + _ORD + r" (?:of )?" + _MON + r"\.?" + _YEAR +
         r"|(20\d\d)-(\d\d)-(\d\d)|the (\d{1,2})" + _ORD + r"(?! of))")
_REL = r"(today|yesterday|this week|last week|previous week|this month|last month|previous month)(?:'s)?"
_TOKEN = re.compile(r"\b(?:" + _DATE + r"|" + _REL + r")\b")
_TAIL = re.compile(r"\s*(to|until|through|-|and)\s+(?:the )?(?:" + _MON + r"\.? )?(\d{1,2})" + _ORD + r"\b(?!:)")


def _spec_of(m: re.Match) -> str:
    g = m.groups()
    if g[0]:                                                        # month day [year]
        mo, d, y = MONTHS[g[0]], int(g[1]), g[2]
    elif g[4]:                                                      # day month [year]
        mo, d, y = MONTHS[g[4]], int(g[3]), g[5]
    elif g[6]:                                                      # ISO
        return f"{g[6]}-{g[7]}-{g[8]}"
    elif g[9]:                                                      # the 17th
        return f"--{int(g[9]):02d}"
    else:
        rel = g[10].replace("previous", "last").replace(" ", "_")
        return rel
    return f"{int(y)}-{mo:02d}-{d:02d}" if y else f"{mo:02d}-{d:02d}"


def specs_in(text: str) -> list[str]:
    """The period specs a normalised (lower-case) question names, in the order written. A range written with from/between, or "nov 1 to nov 10" /
    "nov 1 to 10", is one spec A..B; "nov 17 and nov 20" is two specs."""
    found, pos = [], 0
    while True:
        m = _TOKEN.search(text, pos)
        if not m:
            return found
        spec, pos = _spec_of(m), m.end()
        tail = None if spec in RELATIVE else _TAIL.match(text, pos)
        if tail and (tail.group(1) != "and" or re.search(r"\b(?:from|between)$", text[:m.start()].rstrip())):
            month, day = tail.group(2), int(tail.group(3))
            if month:
                end = f"{MONTHS[month]:02d}-{day:02d}"
            elif spec.startswith("--"):
                end = f"--{day:02d}"
            else:                                                   # "november 1 to 10": the month of the start
                end = f"{spec.split('-')[-2]}-{day:02d}"
            spec, pos = f"{spec}..{end}", tail.end()
        found.append(spec)
