"""NFL: se lee la línea EN VIVO de DraftKings (casa 200 de ESPN), nunca la de antes del partido (casa 100)."""
import os
import sys

R = os.path.join(os.path.dirname(__file__), "..", "scripts")
sys.path[:0] = [R, os.path.join(R, "nfl")]
import vivo_nfl as V  # noqa: E402

pre = {"provider": {"id": "100", "name": "DraftKings"}, "overUnder": 53.5, "spread": 8.5, "homeTeamOdds": {}, "awayTeamOdds": {}}
viva = {"provider": {"id": "200", "name": "DraftKings - Live Odds"}, "overUnder": 62.5, "spread": 19.5, "overOdds": -114.0, "underOdds": -115.0,
        "homeTeamOdds": {"moneyLine": 3500, "spreadOdds": -126.0, "current": {"pointSpread": {"american": "+19.5"}}},
        "awayTeamOdds": {"spreadOdds": -105.0, "current": {"pointSpread": {"american": "-19.5"}}}}
r = V.leer_dk_vivo({"items": [pre, viva]}, "2026-12-26T23:50:00Z")
assert (r["total"], r["spreadHome"], r["mlHome"], r["mlAway"]) == (62.5, 19.5, 36.0, None), r
assert (r["over"], r["under"], r["spreadHomeOdds"], r["spreadAwayOdds"]) == (1.877, 1.87, 1.794, 1.952), r
assert V.leer_dk_vivo({"items": [pre]}, "x") is None and V.leer_dk_vivo(None, "x") is None
del viva["homeTeamOdds"]["current"]
assert V.leer_dk_vivo({"items": [viva]}, "x")["spreadHome"] == 19.5          # con la línea de la visita
del viva["awayTeamOdds"]["current"]
assert V.leer_dk_vivo({"items": [viva]}, "x")["spreadHome"] == 19.5          # con "spread"
g = {"id": "1", "home": "IND", "away": "CIN"}
from datetime import datetime, timedelta, timezone  # noqa: E402
hora = lambda m: (datetime.now(timezone.utc) - timedelta(minutes=m)).strftime("%Y-%m-%dT%H:%M:%SZ")  # noqa: E731
assert V.fila_registro(g, {"linesLive": dict(r, t=hora(1))}, "x")[-2:] == [62.5, 19.5]
assert V.fila_registro(g, {"linesLive": dict(r, t=hora(5))}, "x")[-2:] == [None, None]      # vieja: no se guarda
print("✓ NFL: DraftKings en vivo")
