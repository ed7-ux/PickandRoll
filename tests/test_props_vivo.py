"""NFL: líneas de jugadores en vivo (casa 200 de ESPN)."""
import os
import sys

R = os.path.join(os.path.dirname(__file__), "..", "scripts")
sys.path[:0] = [R, os.path.join(R, "nfl")]
import vivo_nfl as V  # noqa: E402

it = lambda pid, n, v, t: {"athlete": {"$ref": f"http://x/athletes/{pid}?lang=en"}, "type": {"name": n + " (incl. overtime)"}, "lastUpdated": f"2026-12-28T{t}Z", "current": {"target": {"value": v}} if v is not None else {}}  # noqa: E731
r = V.leer_props_vivo({"items": [it(1, "Total Passing Yards", 169.5, "01:53"), it(1, "Total Passing Yards", 169.5, "01:53"), it(1, "Total Pass Completions", 18.5, "01:51"),
                                 it(2, "Total Rushing Yards", 95.5, "00:05"), it(3, "Total Tackles Plus Assists", 9.5, "01:53"), it(4, "Total Receiving Yards", None, "01:53"), {"team": {}, "type": {}}]})
assert r == {"1": {"PY": 169.5, "PC": 18.5}}, r          # ni las viejas, ni otros mercados, ni las que no traen línea
assert V.leer_props_vivo(None) == {} and V.leer_props_vivo({"items": []}) == {}
print("✓ NFL: líneas de jugadores en vivo")
