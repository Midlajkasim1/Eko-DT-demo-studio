"""A "_last_his" history key keeps each hour's last reading (a totalizer), others keep the hour's mean."""
from datetime import datetime

from fin_client import aggregate_and_restructure


def rows():
    return [{"date": datetime(2026, 11, 25, 1, m), "value": v} for m, v in ((0, 10.0), (15, 10.5), (30, 11.0), (45, 12.0))]


def test_last_sample_keeps_the_hours_last_reading():
    day = aggregate_and_restructure(rows(), last_sample=True)["2026"]["november"]["november 25"]
    assert day["1 am"] == "12.0"


def test_default_is_still_the_hours_mean():
    day = aggregate_and_restructure(rows())["2026"]["november"]["november 25"]
    assert day["1 am"] == "10.88"
