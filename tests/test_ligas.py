"""El punto rojo de los botones de liga: cuenta los partidos en vivo sin tocar el marcador de la NBA."""
import json, os, sys, tempfile
from datetime import datetime, timedelta, timezone
T = tempfile.mkdtemp(); sys.argv = ["x", T]
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "scripts"))
import marcador_nba as N  # noqa: E402
now = datetime(2026, 12, 30, 1, tzinfo=timezone.utc); iso = lambda m: (now - timedelta(minutes=m)).strftime("%Y-%m-%dT%H:%M:%SZ")  # noqa: E731
w = lambda f, d: json.dump(d, open(os.path.join(T, f), "w"))  # noqa: E731
G = lambda *s: {str(i): {"state": x} for i, x in enumerate(s)}  # noqa: E731
N.U.OUT_FILE = os.path.join(T, "nba.json"); N.pon_ligas({}, now); d = N.lee("nba_marcador.json"); assert d["marcador"] == {} and d["ligas"]["nfl"] == 0      # sin ningún archivo no falla
w("nfl_vivo.json", {"updated": iso(30), "games": G("in")})                                                      # viejo: no cuenta
w("cbb_vivo.json", {"updated": iso(1), "games": G("in", "in", "post"), "nhl": {"updated": iso(0), "games": G("in", "pre")}})
N.U.marcador = lambda s, g, n, p: {"a": {"s": "in"}, "b": {"s": "post"}}
M = N.vuelta(None, [], {}, now); N.pon_ligas(M, now); d = N.lee("nba_marcador.json")
assert d["ligas"] == {"nba": 1, "nfl": 0, "nhl": 1, "cbb": 2, "fut": 0, "ten": 0, "t": iso(0)} and d["updated"] == iso(0) and d["marcador"] == M
N.pon_ligas({}, now + timedelta(minutes=5)); assert N.lee("nba_marcador.json")["updated"] == iso(0)              # la hora del marcador NBA no cambia
N.vuelta(None, [], M, now + timedelta(seconds=30)); assert N.lee("nba_marcador.json")["ligas"]                    # el marcador no borra el conteo
w("futbol.json", {"games": [{"utc": iso(m), "state": s} for m, s in ((-10, "pre"), (30, "pre"), (100, "in"), (100, "post"), (200, "in"))]}); assert N.ligas({}, now)["fut"] == 2
print("ligas en vivo: OK")
