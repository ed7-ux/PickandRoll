"""NHL: la fórmula de Python y la de la app dan lo mismo, el análisis no se contradice y los datos se leen bien (sin internet)."""
import copy, json, math, os, random, subprocess, sys, tempfile
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
sys.path[:0] = [os.path.join(ROOT, "scripts", "nhl"), os.path.join(ROOT, "scripts")]
sys.argv = ["x", tempfile.mkdtemp()]
import nhl_model as M  # noqa: E402
import update_nhl as C  # noqa: E402
import vivo_nhl as V  # noqa: E402

R0 = json.load(open(os.path.join(ROOT, "data", "nhl_ratings.json")))
assert len(R0["teams"]) == 32
rg = random.Random(7)

# 1) Python = JavaScript
casos = [[rg.uniform(1.8, 4.2), rg.uniform(1.8, 4.2), rg.randint(0, 4), rg.randint(0, 4), rg.choice([0, 333, 1200, 2400, 3150, 3490, 3590])] for _ in range(40)]
js = "const N=require(process.argv[1]);const L=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(JSON.stringify(L.map(c=>{const v=N._final(...c);return [N._gana(v),N._mas(v,5.5),N._mas(v,6),N._por(v,1.5),N._por(v,-1.5),...N._medias(v),v.e]})))"
J = json.loads(subprocess.run(["node", "-e", js, os.path.join(ROOT, "js", "nhl.js")], input=json.dumps(casos), capture_output=True, text=True, check=True).stdout)
for c, j in zip(casos, J):
    Q, e = M.final(*c); p = [M.gana(Q), M.p_mas(Q, 5.5), M.p_mas(Q, 6), M.p_local_por(Q, 1.5), M.p_local_por(Q, -1.5), *M.medias(Q), e]
    assert all(abs(x - y) < 1e-6 for x, y in zip(p, j)), (c, p, j)
    assert abs(sum(Q.values()) - 1) < 1e-9

# 2) antes del partido: nuestra parte pesa 25% y el resto es el casino
L = {"total": 5.5, "over": 1.8, "under": 2.05, "spreadHome": -1.5, "spreadHomeOdds": 2.8, "spreadAwayOdds": 1.46, "mlHome": 1.676, "mlAway": 2.24}
m = M.analiza(copy.deepcopy(R0), "MTL", "CBJ", "2026-12-29", L); pm = M.justo(1.676, 2.24)
assert min(pm, m["sola"][0]) - .005 <= m["pWinHome"] <= max(pm, m["sola"][0]) + .005 and m["pCoverHome"] < m["pWinHome"] and .15 < m["ot"] < .3
for x in m["per"]:
    assert abs(sum(x["w"]) - 1) < .01
assert abs(sum(x["g"][0] + x["g"][1] for x in m["per"]) + m["ot"] - m["exp"]) < .12
for d in ({"total": 6.5, "over": None, "under": None, "spreadHome": None, "mlHome": None, "mlAway": None}, {"total": None, "mlHome": 1.2, "mlAway": 5.0, "spreadHome": 1.5}):
    x = M.analiza(copy.deepcopy(R0), "VAN", "CAR", "2026-12-29", d); assert 0 < x["pWinHome"] < 1 and 4 < x["exp"] < 8

# 3) descansos: sin contradicciones, con y sin Kalshi
for _ in range(400):
    a, h, per = rg.randint(0, 5), rg.randint(0, 5), rg.choice([1, 2]); Q, _e = M.final(m["lh"], m["la"], h, a, 1200 * per)
    ru = lambda p: round(min(.97, max(.03, p + rg.gauss(0, .06))), 3)  # noqa: E731
    K = {"win": {"MTL": ru(M.gana(Q))}, "total": [[a + h + k + .5, ru(M.p_mas(Q, a + h + k + .5)), rg.choice([10, 900, 9000])] for k in range(5)],
         "spread": [[t, x, ru(M.p_local_por(Q, x) if t == "MTL" else 1 - M.p_local_por(Q, -x)), 4000] for t in ("MTL", "CBJ") for x in (1.5, 2.5)]} if rg.random() < .8 else None
    d = M.descanso(m, "MTL", "CBJ", h, a, per, K, L); hw = d["win"][0] == "MTL"
    assert .5 <= d["win"][1] <= 1 and .5 <= d["tot"][2] <= 1 and .5 <= d["sp"][2] <= 1 and d["tot"][0] > a + h or K
    if d["sp"][0] == d["win"][0] and d["sp"][1] < 0:
        assert d["sp"][2] <= d["win"][1] + .002                    # ganar por 2 no puede ser más fácil que ganar
    if d["sp"][0] != d["win"][0]:
        assert d["sp"][1] > 0, d                                   # el que no gana solo se marca con goles a favor
    v = d["val"]
    if v:
        assert 1.7 <= v["odds"] <= 2.2 and .029 <= v["p"] - v["kp"] <= .121
        assert v["k"] != "T" or v["o"] == (d["tot"][1] == "o"); assert v["k"] != "H" or v["tm"] == d["sp"][0]; assert v["k"] != "G" or v["tm"] == d["win"][0]

# 4) reloj que sube o que baja, y descansos de verdad
g = lambda p, c, n="STATUS_IN_PROGRESS": {"state": "in", "period": p, "clock": c, "tname": n}  # noqa: E731
sb = 0; o = None
for c in ("1:00", "1:20", "2:05", "3:00"):
    x = g(1, c); sb = V.sentido(x, o); o = dict(x, sb=sb)
assert sb == 3 and V.faltan(g(1, "3:00"), sb) == 2400 + 1020
sb = 0; o = None
for c in ("19:00", "18:30", "18:00"):
    x = g(3, c); sb = V.sentido(x, o); o = dict(x, sb=sb)
assert sb == -2 and V.faltan(g(3, "18:00"), sb) == 1080 and V.faltan(g(1, "0:00", "STATUS_END_PERIOD"), 0) == 2400
assert V.en_descanso(g(1, "0:00", "STATUS_END_PERIOD")) and not V.en_descanso(g(3, "0:00", "STATUS_END_PERIOD")) and not V.en_descanso(g(2, "0:00"))
pl = lambda t, s: {"team": {"id": t}, "strength": {"abbreviation": s}}  # noqa: E731
assert V.jugada_pp({"plays": [pl("10", "power-play")]}, "10") == "h" and V.jugada_pp({"plays": [pl("10", "short-handed")]}, "10") == "a" and V.jugada_pp({"plays": [pl("29", "power-play"), pl("10", "even-strength")]}, "10") is None

# 4b) ¿quién gana cada periodo? La app da lo mismo que Python antes del partido, y en juego respeta lo que ya pasó
js = "const N=require(process.argv[1]);console.log(JSON.stringify([[0,1,2].map(i=>N._gPer({lh:3.1,la:2.7},0,0,0,0,0,i)),N._gPer({lh:3,la:3},3,2,1,1,2390,1),N._gPer({lh:3,la:3},2,2,2,2,2395,1),[[0,0,0],[2,1,0],[1,1,2]].map(([h,a,k])=>N._gPer({lh:3,la:3},2+h,2+a,2,2,2200,1).marca(k))]))"
J = json.loads(subprocess.run(["node", "-e", js, os.path.join(ROOT, "js", "nhl.js")], capture_output=True, text=True, check=True).stdout)
for x, y in zip(J[0], M.resumen(3.1, 2.7, {})["per"]):
    assert abs(sum(x) - 1) < 1e-9 and all(abs(a - b) < .02 for a, b in zip(x, y["w"])), (x, y)
assert J[1][0] > .97 and J[2][1] > .97, J
assert J[3] == [[0, 1], [1, 2], [2, 1]], J[3]      # [visita, local]: respeta los goles que ya van y el lado elegido

# 5) Kalshi por la clave del partido (visitante + local), aunque escriba distinto a un equipo
import kalshi as K0  # noqa: E402
mk = lambda ev, t, s=None, b=.5: {"event_ticker": ev, "ticker": ev + "-" + t, "floor_strike": s, "yes_bid_dollars": str(b - .01), "yes_ask_dollars": str(b + .01), "volume_fp": "900"}  # noqa: E731
K0._markets = lambda s: {"KXNHLGAME": [mk("KXNHLGAME-26DEC29CBJMTL", "MTL", b=.58), mk("KXNHLGAME-26DEC29TORANA", "TOR", b=.4), mk("KXNHLGAME-26DEC29TORANA", "ANA", b=.6), mk("KXNHLGAME-26DEC30LAKSJS", "LAK", b=.55), mk("KXNHLGAME-26DEC30XXXYYY", "XXX")],
                         "KXNHLSPREAD": [mk("KXNHLSPREAD-26DEC29CBJMTL", "MTL2", 1.5, .35)], "KXNHLTOTAL": [mk("KXNHLTOTAL-26DEC29CBJMTL", "6", 5.5, .54)]}[s]
C.time.sleep = lambda s: None
G = [{"id": "1", "utc": "2026-12-30T00:00Z", "home": "MTL", "away": "CBJ"}, {"id": "2", "utc": "2026-12-30T03:00Z", "home": "ANA", "away": "TOR"}, {"id": "3", "utc": "2026-12-31T03:00Z", "home": "SJ", "away": "LA"}]
k = C.kalshi(G)
assert k["1"] == {"win": {"MTL": .58, "CBJ": .42}, "spread": [["MTL", 1.5, .35, 900]], "total": [[5.5, .54, 900]]} and k["2"]["win"] == {"TOR": .4, "ANA": .6} and k["3"]["win"]["LA"] == .55

# 6) aprende de un partido terminado: sin portería vacía, una sola vez y sin repetir lo que ya trae la semilla
def equipo(ab, i, lado, pts, per):
    return {"homeAway": lado, "score": str(pts), "team": {"id": i, "abbreviation": ab, "shortDisplayName": ab, "logo": "x"}, "linescores": [{"value": v} for v in per], "records": [{"name": "overall", "summary": "1-1-0"}]}
def evento(i, dia, h, a, ph, pa, per=3):
    return {"id": i, "date": dia, "season": {"type": 2}, "competitions": [{"competitors": [equipo("MTL", "10", "home", h, ph), equipo("CBJ", "29", "away", a, pa)], "status": {"period": per, "displayClock": "0:00", "type": {"state": "post", "completed": True, "name": "STATUS_FINAL"}}}]}
def resumen(sh, sa, gah, gaa):
    t = lambda i, l, s: {"team": {"id": i}, "homeAway": l, "statistics": [{"name": "shotsTotal", "displayValue": str(s)}, {"name": "powerPlayGoals", "displayValue": "1"}, {"name": "powerPlayOpportunities", "displayValue": "3"}, {"name": "faceoffPercent", "displayValue": "51.2"}]}  # noqa: E731
    p = lambda i, ga, s: {"team": {"id": i}, "statistics": [{"name": "goalies", "keys": ["goalsAgainst", "shotsAgainst", "saves", "timeOnIce"], "athletes": [{"athlete": {"shortName": "P. " + i}, "stats": [str(ga), str(s), str(s - ga), "60:00"]}]}]}  # noqa: E731
    return {"boxscore": {"teams": [t("29", "away", sa), t("10", "home", sh)], "players": [p("29", gaa, sh), p("10", gah, sa)]}}
EV = {"20261228": [evento("viejo", "2026-12-29T00:00Z", 5, 0, [2, 2, 1], [0, 0, 0])], "20261229": [evento("n1", "2026-12-30T00:00Z", 4, 2, [1, 1, 2], [1, 0, 1])]}
C.U.get = lambda url, **k: {"events": EV.get(url.split("dates=")[1][:8], [])} if "scoreboard" in url else resumen(30, 25, 2, 3)      # al visitante le metieron 3 con portero: 1 fue a portería vacía
from datetime import datetime, timezone  # noqa: E402
R = copy.deepcopy(R0); R["semilla"] = R["hasta"] = "2026-12-28"; R["hechos"] = []; visto = []; ap = M.aprende
M.aprende = lambda *x: (visto.append(x[1:]), ap(*x))[1]
assert C.aprender(R, datetime(2026, 12, 30, 5, tzinfo=timezone.utc)) == 1 and visto == [("MTL", "CBJ", 3, 2, 30, 25, "2026-12-29")] and C.aprender(R, datetime(2026, 12, 30, 5, tzinfo=timezone.utc)) == 0
b = C.caja("x"); assert b["h"]["s"] == 30 and b["a"]["gk"] == [["P. 29", 27, 30]] and b["h"]["fo"] == 51 and b["h"]["pp"] == [1, 3]
M.cambia_temporada(R, 2028); assert R["temporada"] == 2028 and all(x[4] is None for x in R["teams"].values())
print("NHL: OK")
