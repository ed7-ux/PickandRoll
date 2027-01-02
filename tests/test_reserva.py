"""Cuotas de reserva: entran solo donde DraftKings no trae la línea, en el lado correcto, y sin clave o con error no cambian nada."""
import os, sys
sys.path[:0] = [os.path.join(os.path.dirname(__file__), "..", "scripts")]
import reserva as X
from datetime import datetime, timezone

T = datetime(2027, 1, 2, 20, tzinfo=timezone.utc).timestamp(); log = lambda *a: None  # noqa: E731
N = {"1": ["Alabama", "Alabama Crimson Tide"], "2": ["Kentucky", "Kentucky Wildcats"], "3": ["Alabama State", "Alabama State Hornets"], "4": ["Troy", "Troy Trojans"], "O": ["Senators"], "P": ["Penguins"], "L": ["Leeds United", "Leeds"], "E": ["Everton", "Everton"]}
nom = N.get
m = lambda t, a, b, c, L=None, uno=None, h=T: ({"type": t, "line": L, "gameTime": h, "teamOneName": a, "teamTwoName": b, "outcomeOneName": uno or a}, c)  # noqa: E731
A, K = "Alabama Crimson Tide", "Kentucky"
CBB = [m(226, A, K, [1.8, 2.1]), m(342, A, K, [1.9, 1.95], -1.5), m(342, A, K, [2.4, 1.6], -4.5), m(28, A, K, [1.92, 1.94], 150.5, "Over 150.5"), m(28, A, K, [1.5, 2.6], 144.5, "Over 144.5"), m(226, "Alabama State", "Troy", [3., 1.4])]
g = lambda i, h, a, L=None, u="2027-01-02T20:00Z": {"id": i, "home": h, "away": a, "utc": u, "state": "pre", "lines": L}  # noqa: E731

assert X.mercados(2) == [] and X.rellena([g("a", "1", "2")], "cbb", nom, log=log) == 0                                   # sin clave no se conecta
assert X.igual("Alabama", N["3"]) < 1 and X.igual("Alabama State", N["1"]) < 1 and X.igual("Alabama Crimson", N["1"]) == 1
assert X.igual("Ottawa Senators", N["O"]) < 1 and X.igual("Ottawa Senators", N["O"], True) == 1
orig = X.mercados; pidio = []; X.mercados = lambda l: (pidio.append(l), CBB)[1]
x = g("a", "1", "2"); assert X.rellena([x], "cbb", nom, log=log) == 1; L = x["lines"]
assert (L["mlHome"], L["mlAway"], L["spreadHome"], L["spreadHomeOdds"], L["spreadAwayOdds"], L["total"], L["over"], L["under"]) == (1.8, 2.1, -1.5, 1.9, 1.95, 150.5, 1.92, 1.94) and L["sx"] == ["gana", "hand", "total"] and L["open"] == {}, L
y = g("b", "2", "1"); X.rellena([y], "cbb", nom, log=log); L = y["lines"]; assert (L["mlHome"], L["spreadHome"], L["spreadHomeOdds"]) == (2.1, 1.5, 1.95), L      # el local es el otro
z = g("c", "3", "4"); X.rellena([z], "cbb", nom, log=log); assert z["lines"]["mlHome"] == 3. and z["lines"]["total"] is None, z                    # Alabama State no es Alabama
w = g("d", "1", "2", None, "2027-01-03T20:00Z"); assert X.rellena([w], "cbb", nom, log=log) == 0 and w["lines"] is None                    # otro día
DK = {"book": "DraftKings", "mlHome": 1.7, "mlAway": 2.2, "spreadHome": -2.5, "spreadHomeOdds": 1.9, "spreadAwayOdds": 1.9, "total": 149.5, "over": 1.9, "under": 1.9, "open": {}}
pidio.clear(); q = g("e", "1", "2", dict(DK)); assert X.rellena([q], "cbb", nom, log=log) == 0 and q["lines"] == DK and pidio == [2]            # completo: se consulta, pero no cambia nada
pidio.clear(); X.rellena([g("e", "1", "2")], "cbb", nom, log=log, consulta=False); assert not pidio
q = g("e", "1", "2", {**DK, "mlHome": None, "mlAway": None}); X.rellena([q], "cbb", nom, log=log); assert q["lines"]["mlHome"] == 1.8 and q["lines"]["total"] == 149.5 and q["lines"]["sx"] == ["gana"]
# hockey (con el apodo) y fútbol (gana, empate, pierde)
X.mercados = lambda l: [m(226, "Ottawa Senators", "Pittsburgh Penguins", [1.53, 2.83])]; h = g("h", "O", "P"); X.rellena([h], "nhl", nom, log=log); assert h["lines"]["mlHome"] == 1.53
X.mercados = lambda l: [m(1, "Leeds United", "Everton", [1.86, 2.14]), m(1, "Leeds United", "Everton", [3.7, 1.36], None, "Tie"), m(1, "Leeds United", "Everton", [5.09, 1.23], None, "Everton"), m(2, "Leeds United", "Everton", [2.15, 1.84], 2.5, "Over 2.5")]
f = g("f", "L", "E", {"si": 1.8}); X.rellena([f], "eng.1", nom, log=log); assert [f["lines"].get(k) for k in ("h", "d", "a", "total", "over", "under", "si")] == [1.86, 3.7, 5.09, 2.5, 2.15, 1.84, 1.8], f
# Liga saudita: cada casa escribe los nombres a su manera; ninguno se confunde con otro
import sys as _s; _s.path[:0] = [os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "scripts", "futbol")]
import update_fut as _C
_E = "Abha|Al Ahli|Al Diriyah|Al Ettifaq|Al Faisaly|Al Fateh|Al Fayha|Al Hazem|Al Hilal|Al Ittihad|Al Khaleej|Al Kholood|Al Nassr|Al Qadsiah|Al Riyadh|Al Shabab|Al Taawoun|Neom SC".split("|")
_K = "Abha|Al Ahli Saudi|Diriyah Club|Al-Ittifaq|Al-Faisaly|Al-Fateh|Al-Fayha|Al-Hazm|Al Hilal|Al-Ittihad|Al-Khaleej|Al-Kholood|Al Nassr|Al Qadsiah|Al-Riyadh|Al-Shabab|Al-Taawoun|AL Suqoor".split("|")
_S = {"Al-Nassr": "Al Nassr", "Al Hilal Riyadh": "Al Hilal", "Al Faisaly Harmah": "Al Faisaly", "Al-Riyadh SC": "Al Riyadh", "Al Diriyah": "Al Diriyah", "Al Shabab Riyadh": "Al Shabab", "Al Qadisiya Al Khubar": "Al Qadsiah", "Al-Khaleej Club Saihat": "Al Khaleej", "Al Kholood": "Al Kholood", "Al Ittihad Jeddah": "Al Ittihad", "Al Feiha": "Al Fayha", "Neom Sc": "Neom SC", "Al Fateh": "Al Fateh"}
for k, e in [*zip(_K, _E), *_S.items()]:
    assert [x for x in _E if _C.parecido(k, {"n": x, "short": x}) >= .72] == [e] == [x for x in _E if X.igual(k, [x, x]) == 1], (k, e)
assert not any(X.saudi(t) for t in ("Alabama", "Alavés", "Al", "Crystal Palace", "Atalanta", "Real Salt Lake", "Nashville SC", "América", "Alaska Nanooks", "Albany Great Danes"))
# Australia: dos de Sydney y dos de Melbourne en la misma liga
_E = "Adelaide United FC|Auckland FC|Brisbane Roar FC|Canberra United|Central Coast Mariners FC|Macarthur FC|Melbourne City FC|Melbourne Victory|Newcastle Jets|Perth Glory FC|Sydney FC|Wellington Phoenix|Western Sydney Wanderers FC".split("|")
_K = {"Adelaide": 0, "Auckland": 1, "Brisbane": 2, "Brisbane Roar": 2, "Canberra United": 3, "Central Coast": 4, "Macarthur": 5, "Melbourne City": 6, "Melbourne Victory": 7, "Newcastle": 8, "Perth": 9, "Sydney FC": 10, "Sydney": 10, "Wellington": 11, "Western Sydney Wanderers": 12, "Western Sydney": 12}
_S = {"Adelaide United": 0, "Auckland FC": 1, "Brisbane Roar FC": 2, "Central Coast Mariners": 4, "Macarthur FC": 5, "Melbourne City FC": 6, "Melbourne Victory FC": 7, "Newcastle Jets FC": 8, "Perth Glory FC": 9, "Sydney FC": 10, "Wellington Phoenix FC": 11, "Western Sydney Wanderers FC": 12}
for k, i in _K.items():
    assert [x for x in _E if _C.parecido(k, {"n": x, "short": x}) >= .72] == [_E[i]], k
for k, i in _S.items():
    assert [x for x in _E if X.igual(k, [x, x]) == 1] == [_E[i]], k
assert not any(X.quien(t) for t in ("Manchester City", "Wolverhampton Wanderers", "Newcastle United", "Aston Villa", "Bolton Wanderers"))
Z = X.mercados(1); X.mercados = lambda l: [m(1, "Leeds United", "Everton", [1.351, 3.704]), *Z]; f = g("f", "L", "E"); X.rellena([f], "eng.1", nom, log=log); assert f["lines"]["h"] == 1.86      # otro mercado del mismo equipo no se cuela
# si SX Bet falla se queda lo último que puso; si DraftKings vuelve, manda él
X.mercados = lambda l: (_ for _ in ()).throw(OSError("x")); v = g("a", "1", "2"); X.rellena([v], "cbb", nom, {"a": x}, log); assert v["lines"]["mlHome"] == 1.8 and v["lines"]["total"] == 150.5 and v["lines"]["sx"] == ["gana", "hand", "total"], v
v = g("a", "1", "2", dict(DK)); X.rellena([v], "cbb", nom, {"a": x}, log); assert v["lines"] == DK
v = g("a", "1", "2"); X.rellena([v], "cbb", nom, {"a": {"lines": DK}}, log); assert v["lines"] == DK                                     # ESPN las quitó un momento
assert X.rellena([g("u", "L", "E")], "mex.1", nom, log=log) == 0; X.mercados = orig
print("Reserva: bien")
