import pytest
from trips.services.risk import Level as L
from trips.services.ranking import Stretch, stretches, merge, miles_by_level, average_risk, RouteScore, rank, explain

def score(route_id, *, nt=0, sev=0, high=0, avg=0.0, secs=1000):
    miles = {L.LOW: 0, L.MODERATE: 0, L.HIGH: high, L.SEVERE: sev, L.NO_TRAVEL: nt}
    return RouteScore(route_id, miles, avg, secs)

def test_each_checkpoint_speaks_for_halfway_to_its_neighbours():
    s = stretches([0, 25, 50, 75, 100], [L.LOW, L.LOW, L.SEVERE, L.LOW, L.LOW], 100)
    assert (s[0].from_mile, s[0].to_mile) == (0, 12.5)
    assert (s[2].from_mile, s[2].to_mile, s[2].level) == (37.5, 62.5, L.SEVERE)
    assert s[4].to_mile == 100
    m = miles_by_level(s)
    assert m == {L.LOW: 75, L.MODERATE: 0, L.HIGH: 0, L.SEVERE: 25, L.NO_TRAVEL: 0}
    assert average_risk(m) == pytest.approx(0.75)

def test_uneven_last_piece():
    s = stretches([0, 50, 100, 120], [L.LOW] * 4, 120)
    assert [(x.from_mile, x.to_mile) for x in s] == [(0, 25), (25, 75), (75, 110), (110, 120)]

def test_merge_joins_equal_neighbours():
    s = stretches([0, 25, 50, 75, 100], [L.LOW, L.LOW, L.SEVERE, L.LOW, L.LOW], 100)
    assert merge(s) == [Stretch(0, 37.5, L.LOW), Stretch(37.5, 62.5, L.SEVERE), Stretch(62.5, 100, L.LOW)]

@pytest.mark.parametrize("a,b,winner", [
    (score("A", nt=10, secs=100), score("B", sev=100, secs=9000), "B"),      # No Travel first
    (score("A", sev=10), score("B", high=200), "B"),                          # then Severe
    (score("A", high=10, avg=0.1), score("B", avg=0.5), "B"),                 # then High
    (score("A", avg=0.30), score("B", avg=0.20), "B"),                        # then average risk
    (score("A", avg=0.204, secs=100), score("B", avg=0.201, secs=200), "A"),  # averages equal at 2 decimals
    (score("A", secs=200), score("B", secs=100), "B")])                       # then driving time
def test_ranking_order(a, b, winner):
    assert rank([a, b])[0].route_id == winner

def test_why_sentences():
    assert explain(rank([score("A", nt=10), score("B")])) == "Fewest No Travel miles: 0 versus 10 on Route A."
    assert explain(rank([score("A", sev=25), score("B")])) == "Fewest Severe miles: 0 versus 25 on Route A."
    assert explain(rank([score("A", high=120), score("B", high=54)])) == "Fewest High miles: 54 versus 120 on Route A."
    assert explain(rank([score("A", avg=0.30), score("B", avg=0.20)])) == "Lowest average risk: 0.20 versus 0.30 on Route A."
    assert explain(rank([score("A", secs=3600), score("B", secs=1800)])) == "Same weather risk as Route A, and 30 min faster."
    assert explain(rank([score("A"), score("B")])) == "Same weather risk and driving time as Route B."
    assert explain([score("A")]) == "Only one route was found."

@pytest.mark.parametrize("minutes,text", [(30, "30 min"), (59, "59 min"), (60, "1h"), (120, "2h"), (170, "2h 50m")])
def test_time_saved_reads_in_hours_and_minutes_from_an_hour(minutes, text):
    ranked = rank([score("A", secs=10_000 + minutes * 60), score("B", secs=10_000)])
    assert explain(ranked) == f"Same weather risk as Route A, and {text} faster."

def test_miles_tie_within_a_tenth_falls_through_to_driving_time():
    ranked = rank([score("A", sev=25.0, secs=2000), score("B", sev=25.0000001, secs=1000)])
    assert ranked[0].route_id == "B"
    assert explain(ranked) == "Same weather risk as Route A, and 17 min faster."

def test_miles_shown_to_one_decimal():
    assert explain(rank([score("A", sev=9.36234), score("B")])) == "Fewest Severe miles: 0 versus 9.4 on Route A."
