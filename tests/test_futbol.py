"""Fútbol: la fórmula de Python y la de la app dan lo mismo, el análisis no se contradice y el actualizador lee, congela, califica y aprende (sin internet)."""
import copy, json, os, random, subprocess, sys, tempfile, time
from datetime import datetime, timedelta, timezone
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
sys.path[:0] = [os.path.join(ROOT, "scripts", "futbol")]
import fut_model as M  # noqa: E402
import update_fut as C  # noqa: E402
rg = random.Random(5)

# 1) Python = JavaScript
cs = [[rg.uniform(.05, 3), rg.uniform(.05, 3), rg.randint(0, 3), rg.randint(0, 3), rg.choice([2.5, 3, 4.5]), rg.randint(0, 90), rg.randint(0, 2), rg.randint(0, 2)] for _ in range(60)]
js = "const F=require(process.argv[1]);const L=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(JSON.stringify(L.map(c=>{const T=F._tabla(...c.slice(0,4)),q=F._tres(T),w=q.indexOf(Math.max(...q)),o=F._mas(T,c[4])>=.5,b=F._ambos(T)>=.5;return [...q,F._mas(T,c[4]),F._ambos(T),...F._quedan(...c.slice(5)),...F._esperado(T,w,o,c[4],b)]})))"
J = json.loads(subprocess.run(["node", "-e", js, os.path.join(ROOT, "js", "futbol.js")], input=json.dumps(cs), capture_output=True, text=True, check=True).stdout)
for c, j in zip(cs, J):
    T = M.tabla(*c[:4]); q = M.tres(T); o, b = M.mas(T, c[4]), M.ambos(T); x = M.esperado(T, q.index(max(q)), o >= .5, c[4], b >= .5)
    assert all(abs(u - v) < 1e-9 for u, v in zip([*q, o, b, *M.quedan(*c[5:]), *x[:2]], j)), (c, j)

# 1b) medio tiempo: Python = JavaScript, y ninguna selección contradice el final esperado
cs = []
for _ in range(150):
    sh, sa = rg.choice([0, 0, 1, 1, 2, 3]), rg.choice([0, 0, 0, 1, 1, 2]); m = {"mh": rg.uniform(.5, 2.8), "ma": rg.uniform(.4, 2.5)}; T = M.tabla(m["mh"] * rg.uniform(.35, .7), m["ma"] * rg.uniform(.35, .7), sh, sa); van = sh + sa
    K = rg.choice([None, {"win": M.tres(T)}, {"win": M.tres(T), "total": [[van + .5 + i, round(M.mas(T, van + .5 + i), 3), 900] for i in range(4)], "si": .4}]); cs.append([m, sh, sa, [rg.randint(0, 1), 0], K, rg.choice([[None, None], [rg.randint(0, 14), rg.randint(0, 14)]])])
js = "const F=require(process.argv[1]);const L=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(JSON.stringify(L.map(c=>{const h=F._medio(...c),v=F._lee(h);return [h.rh,h.ra,h.L,v.w,v.o,v.x,v.hc,v.p,v.L,v.dc,v.eq]})))"
J = json.loads(subprocess.run(["node", "-e", js, os.path.join(ROOT, "js", "futbol.js")], input=json.dumps(cs), capture_output=True, text=True, check=True).stdout)
for c, (rh, ra, L, w, o, x, hc, p, Lp, dc, eq) in zip(cs, J):
    h = M.descanso(*c); assert abs(h["rh"] - rh) < .002 and abs(h["ra"] - ra) < .002 and h["L"] == L, (c, h, rh, ra, L)
    assert x[0] >= c[1] and x[1] >= c[2] and (0 if x[0] > x[1] else 1 if x[0] == x[1] else 2) == w and (x[0] + x[1] > Lp) == o and Lp > c[1] + c[2] and not (hc and dc) and (not hc or hc["p"] <= .7), (c, x, w, o, hc, dc)
    assert not hc or (hc["s"] * (x[0] - x[1]) + hc["l"] > 0 and hc["p"] >= .5 and p[w] >= .6), (c, hc); assert not dc or (dc["p"] >= .6 and w in (dc["s"], 1)), (c, dc)      # «gana o empata» en lugar de un hándicap repetido
    assert all(q is None or (q["p"] >= .5 and (x[i] > q["x"]) == q["o"] and q["x"] > c[1 + i]) for i, q in enumerate(eq)), (c, eq)      # la línea más pareja de cada equipo, sin contradecir el final
    if c[4]:
        assert max(abs(a - .3 * b - .7 * k) for a, b, k in zip(p, M.tres(M.tabla(*(max(.02, z * q) for z, q in zip((c[0]["mh"] * M.por_tiros(c[0]["mh"] * M.FRAC[45], c[5][0]), c[0]["ma"] * M.por_tiros(c[0]["ma"] * M.FRAC[45], c[5][1])), M.quedan(45, *c[3]))), c[1], c[2])), c[4]["win"])) < .06      # sigue a Kalshi

# 2) antes del partido: sigue a la cuota y no se contradice
FZ = os.path.join(ROOT, "data", "fut_fuerza"); RR = {f[:-5]: json.load(open(os.path.join(FZ, f))) for f in os.listdir(FZ)}; assert set(RR) == set(C.LIGAS) == set(C.K_SERIES)
ui = open(os.path.join(ROOT, "js", "futbol.js"), encoding="utf-8").read(); assert all(f'"{k}": ["' in ui for k in C.LIGAS)      # cada liga tiene nombre y bandera en la app
R = RR["eng.1"]; eqs = [t for t in R["E"]]
for _ in range(300):
    a, b = rg.sample(eqs, 2); T = M.tabla(rg.uniform(.5, 2.6), rg.uniform(.4, 2.4)); q = M.tres(T); L = {k: 1 / p / 1.05 for k, p in zip("hda", q)}; o = M.mas(T, 2.5); L.update(total=2.5, over=1 / o / 1.05, under=1 / (1 - o) / 1.05, cl=10.5, cmas=1.9, cmenos=1.8)
    m = M.analiza(R, a, b, L); h, v = m["marc"]; w = m["p"].index(max(m["p"])); assert abs(sum(m["p"]) - 1) < .003 and max(abs(x - y) for x, y in zip(m["p"], q)) < .12
    assert (0 if h > v else 1 if h == v else 2) == w and (h + v > 2.5) == (m["pOver"] >= .5), m
m = M.analiza(R, eqs[0], eqs[1], {}); assert abs(sum(m["p"]) - 1) < .003                                    # sin cuotas también da análisis
for i in list(R["J"])[:80]:
    mu = M.jugador(R, eqs[0], eqs[1], True, i, "F", "s"); p = [M.p_mas(mu, "s", n) for n in range(1, 6)]; assert p == sorted(p, reverse=True) and 0 < p[4] < p[0] < 1

# 3) el actualizador completo con un ESPN de mentira
tmp = tempfile.mkdtemp(); C.OUT, C.RAT, C.DIAS = (os.path.join(tmp, x) for x in ("futbol.json", "rat", "dias")); C.LIGAS = {"eng.1": "Premier League"}
now = datetime.now(timezone.utc).replace(second=0, microsecond=0); H, A = max(((t, sum(1 for j in R["J"].values() if j["e"] == t)) for t in eqs), key=lambda z: z[1])[0], next(t for t in eqs if sum(1 for j in R["J"].values() if j["e"] == t) > 15)
A = A if A != H else [t for t in eqs if t != H and sum(1 for j in R["J"].values() if j["e"] == t) > 15][0]
R0 = copy.deepcopy(R); R0["hasta"] = (now - timedelta(days=1)).strftime("%Y-%m-%d"); os.makedirs(C.RAT); RF = os.path.join(C.RAT, "eng.1.json"); json.dump(R0, open(RF, "w"))
E = {"state": "pre", "t": now + timedelta(minutes=50), "sh": 0, "sa": 0, "ali": True}
jug = {t: [i for i, j in R["J"].items() if j["e"] == t and j.get("q") != "G"][:14] for t in (H, A)}
def side(t, k, s):
    return {"id": t, "homeAway": k, "score": str(s), "team": {"id": t, "abbreviation": "AAA", "shortDisplayName": "Eq" + t, "color": "aa0000", "logo": "l"}, "records": [{"type": "total", "summary": "1-1-1"}]}
def get(u, **k):
    if "/scoreboard" in u:
        d = u.split("dates=")[1]
        if d != E["t"].strftime("%Y%m%d"):
            return {"leagues": [{"calendar": [(now + timedelta(days=x)).strftime("%Y-%m-%dT08:00Z") for x in range(-2, 9)]}], "events": []}
        ty = {"pre": ("STATUS_SCHEDULED", False), "in": ("STATUS_SECOND_HALF", False), "post": ("STATUS_FULL_TIME", True)}[E["state"]]; ml = lambda x: {"close": {"odds": x}, "open": {"odds": x}}  # noqa: E731
        return {"leagues": [{}], "events": [{"id": "77", "date": E["t"].strftime("%Y-%m-%dT%H:%MZ"), "competitions": [{"competitors": [side(H, "home", E["sh"]), side(A, "away", E["sa"])], "status": {"period": 2, "displayClock": "58'", "type": {"state": E["state"], "name": ty[0], "completed": ty[1]}},
                "odds": [{"overUnder": 2.5, "moneyline": {"home": ml("+110"), "away": ml("+230"), "draw": ml("+250")}, "total": {"over": {"close": {"odds": "-120"}, "open": {"line": "o2.5", "odds": "-110"}}, "under": {"close": {"odds": "+100"}, "open": {"odds": "-110"}}}}]}]}]}
    if "/summary" in u:
        ros = lambda t: [{"starter": n < 11, "subbedIn": n == 11 and E["state"] == "post", "subbedOut": n == 0 and E["state"] == "post", "athlete": {"id": i, "displayName": "J" + i}, "position": {"abbreviation": "G" if n == 10 else "F" if n < 11 else "SUB"}, "plays": [{"substitution": True, "clock": {"displayValue": "60'"}}] if n in (0, 11) else [], "stats": [{"name": "totalShots", "value": 2}, {"name": "totalGoals", "value": 1 if n == 0 else 0}]} for n, i in enumerate(jug[t])]  # noqa: E731
        st = lambda c: [{"name": k, "displayValue": str(v)} for k, v in (("totalShots", 12), ("shotsOnTarget", 4), ("wonCorners", c), ("possessionPct", 50.5), ("yellowCards", 1), ("redCards", 0))]  # noqa: E731
        return {"boxscore": {"teams": [{"team": {"id": H}, "statistics": st(7)}, {"team": {"id": A}, "statistics": st(5)}] if E["state"] == "post" else []}, "rosters": [{"team": {"id": t}, "roster": ros(t) if E["ali"] else []} for t in (H, A)]}
    if "/propBets" in u:
        r = lambda i: {"$ref": f"http://x/athletes/{i}?lang=en"}  # noqa: E731
        return {"pageCount": 1, "items": [{"type": {"id": "152"}, "current": {"over": {"decimal": 1.7}}}, {"type": {"id": "152"}, "current": {"over": {"decimal": 2.1}}}, {"type": {"id": "257"}, "current": {"over": {"decimal": 1.8}, "target": {"value": 10.5}}}, {"type": {"id": "257"}, "current": {"over": {"decimal": 1.95}, "target": {"value": 10.5}}},
                {"type": {"id": "266"}, "athlete": r(jug[H][0]), "current": {"over": {"decimal": 1.8}, "target": {"value": 3}}}, {"type": {"id": "266"}, "athlete": r(jug[H][0]), "current": {"over": {"decimal": 1.3}, "target": {"value": 2}}}, {"type": {"id": "257"}, "current": {"over": {"decimal": 1.3}, "target": {"value": 8.5}}}, {"type": {"id": "257"}, "current": {"over": {"decimal": 3.3}, "target": {"value": 8.5}}}, {"type": {"id": "230"}, "athlete": r(jug[H][0]), "current": {"over": {"decimal": 2.9}}}]}
    return {}
C.U.get = get; C.time.sleep = lambda s: None
C.main(); d = json.load(open(C.OUT)); g = d["games"][0]
assert g["lines"]["h"] == 2.1 and g["lines"]["cl"] == 10.5 and g["lines"]["si"] == 1.7 and g["ali"] and g["state"] == "pre" and len(d["hist"]["77"]) == 2
p = next(x for x in g["pl"]["h"] if x["i"] == jug[H][0]); assert p["st"] == 2 and p["o"] == {"s": {"3": 1.8, "2": 1.3}, "g": 2.9} and sum(x["st"] == 2 for x in g["pl"]["h"]) == 11 and any(x["st"] == 0 for x in g["pl"]["h"])
antes = json.dumps(g["model"]); C.main(); assert len(json.load(open(C.OUT))["hist"]["77"]) == 2                 # si la cuota no cambia no se repite
E.update(state="in", sh=1); C.main(); g = json.load(open(C.OUT))["games"][0]; assert json.dumps(g["model"]) == antes and g["sh"] == 1      # congelado
E.update(state="post", sh=2, sa=1); C.main(); g = json.load(open(C.OUT))["games"][0]; assert json.dumps(g["model"]) == antes and g["box"]["h"]["c"] == 7 and g["box"]["h"]["pos"] == 51
assert next(x for x in g["pl"]["h"] if x["i"] == jug[H][0])["r"] == [60, 2, 0, 1] and next(x for x in g["pl"]["h"] if x["i"] == jug[H][12])["r"] is None if any(x["i"] == jug[H][12] for x in g["pl"]["h"]) else True
ind = json.load(open(os.path.join(C.DIAS, "indice.json"))); v = next(iter(ind.values()))["eng.1"]; assert v[1] == 4 and v[2] == 1
r2 = json.load(open(RF)); assert r2["hechos"][-1] == "77" and r2["J"][jug[H][0]]["u"][-1][1:] == [60, 1, 2, 0, 1]
C.main(); r3 = json.load(open(RF)); assert r3["J"][jug[H][0]] == r2["J"][jug[H][0]]               # no aprende dos veces
C.U.get = lambda *a, **k: None; C.main(); assert len(json.load(open(C.OUT))["games"]) == 1                      # ESPN caído: se queda lo último

# 3b) medio tiempo en la VPS: se actualiza en el descanso, queda fijo al empezar el 2º tiempo y ya no cambia
import vivo_fut as VF  # noqa: E402
G1 = {"id": "9", "lg": "eng.1", "utc": "2026-12-29T18:00Z", "home": "1", "away": "2", "model": {"mh": 1.5, "ma": 1.1}}; S9 = {"id": "9", "home": "1", "away": "2", "state": "in", "tname": "STATUS_FIRST_HALF", "period": 1, "sh": 0, "sa": 0}
C.tablero = lambda *a: {"9": dict(S9)}; C.resumen = lambda *a: {"eq": {"1": {"ro": 1}, "2": {"ro": 0}}, "jug": []}; D9 = {"games": [G1]}
assert VF.medios(D9, [G1], {}, {}, "t") == {}; S9.update(tname="STATUS_HALFTIME", sa=1); H9 = VF.medios(D9, [G1], {}, {}, "t1"); assert H9["9"]["a"] == 1 and not H9["9"].get("fijo") and H9["9"]["rh"] < H9["9"]["ra"] * 1.4
H9 = VF.medios(D9, [G1], {"9": {"win": [.1, .3, .6]}}, H9, "t2"); assert H9["9"]["k"] and H9["9"]["t"] == "t2"; S9.update(tname="STATUS_SECOND_HALF", period=2, sh=2); H9 = VF.medios(D9, [G1], {}, H9, "t3"); assert H9["9"]["fijo"] and H9["9"]["h"] == 0 and H9["9"]["t"] == "t2"

# 4) Kalshi: reconoce a los equipos aunque escriba distinto y no los cruza
import kalshi as K0  # noqa: E402
mk = lambda tail, c, n, p, ser="GAME", s=None: {"event_ticker": f"KXEPL{ser}-{tail}", "ticker": f"KXEPL{ser}-{tail}-{c}", "yes_sub_title": n, "yes_bid_dollars": str(p - .01), "yes_ask_dollars": str(p + .01), "volume_fp": "900", "floor_strike": s}  # noqa: E731
D29 = "26DEC29"
X = {"KXEPLGAME": [mk(D29 + "EVEMCI", *z) for z in (("EVE", "Everton", .2), ("MCI", "Manchester City", .58), ("TIE", "Tie", .23))] + [mk(D29 + "TOTBRI", *z) for z in (("TOT", "Tottenham", .32), ("BRI", "Brighton", .42), ("TIE", "Tie", .27))] + [mk(D29 + "MUNNFO", *z) for z in (("MUN", "Manchester United", .5), ("NFO", "Nottingham Forest", .25), ("TIE", "Tie", .25))] + [mk(D29 + "AAABBB", *z) for z in (("AAA", "Otro Raro", .5), ("BBB", "Nadie Mas", .25), ("TIE", "Tie", .25))],
     "KXEPLTOTAL": [mk(D29 + "EVEMCI", "3", "Over 2.5", .57, "TOTAL", 2.5)], "KXEPLBTTS": [mk(D29 + "EVEMCI", "BTTS", "Both", .55, "BTTS")],
     "KXLIGAPORTUGALGAME": [mk(D29 + "GILGUI", *z) for z in (("GIL", "Vicente Barcelos", .4), ("GUI", "Guimaraes", .3), ("TIE", "Tie", .3))]}
K0._markets = lambda s: X.get(s, [])
TM = {str(i): {"n": n, "short": s} for i, (n, s) in enumerate((("Everton", "Everton"), ("Manchester City", "Man City"), ("Tottenham Hotspur", "Spurs"), ("Brighton & Hove Albion", "Brighton"), ("Manchester United", "Man Utd"), ("Nottingham Forest", "Nottm Forest"), ("Gil Vicente", "Gil Vicente"), ("Vitória de Guimarães", "Vitória"), ("Hull City", "Hull"), ("Leeds United", "Leeds")))}
GG = [{"id": f"k{i}", "lg": lg, "utc": "2026-12-29T20:15Z", "home": str(h), "away": str(a)} for i, (lg, h, a) in enumerate((("eng.1", 0, 1), ("eng.1", 2, 3), ("eng.1", 4, 5), ("eng.1", 8, 9), ("por.1", 6, 7)))]
dg = {}; k = C.kalshi(GG, TM, dg); assert set(k) == {"k0", "k1", "k2", "k4"}, (k, dg)
assert k["k0"]["win"][2] > .5 and k["k0"]["total"] == [[2.5, .57, 900]] and k["k0"]["si"] == .55 and k["k2"]["win"][0] == .5 and k["k4"]["win"][0] == .4 and dg["eng.1"]["faltan"] == ["Otro Raro / Nadie Mas"]
X["KXEPLSPREAD"] = [mk(D29 + "EVEMCI", "MCI2", "Man City wins by more than 1.5", .3, "SPREAD", 1.5), mk(D29 + "EVEMCI", "EVE2", "Everton wins by more than 1.5", .1, "SPREAD", 1.5)]
k = C.kalshi(GG[:1], TM, None, True); assert sorted(k["k0"]["sp"]) == [[-1.5, .7, 900], [1.5, .1, 900]] and "sp" not in C.kalshi(GG[:1], TM)["k0"], k

# 5) cuotas en vivo de DraftKings (respuesta real de Spurs 1-0 Brighton, minuto 12) y lo que enseña la app
tr = lambda i: {"$ref": f"http://x/teams/{i}?lang=en"}; it = lambda k, o, n=None, e=None: {"type": {"id": k}, "current": {"over": {"decimal": o}, **({"target": {"value": n}} if n is not None else {})}, **({"team": tr(e)} if e else {})}  # noqa: E731
cd = {"overUnder": 3.5, "overOdds": 101.0, "underOdds": -120.0, "drawOdds": {"moneyLine": 260.0}, "homeTeamOdds": {"moneyLine": -105, "spreadOdds": -120.0, "current": {"pointSpread": {"american": "-0.5"}}}, "awayTeamOdds": {"moneyLine": 275, "spreadOdds": -125.0}}
bs = [it("72", 1.49, 1.5), it("152", 1.2), it("152", 4.4), it("253", 1.99, 1.5, "331"), it("253", 1.2, .5, "331"), it("253", 1.78, 1.5, "331"), it("253", 4.25, .5, "331"), it("253", 1.47, 1.5, "367"), it("253", 2.57, 1.5, "367"), it("253", 9, 4.5, "367"),
      it("257", 1.68, 8.5), it("257", 2.1, 8.5), it("282", 1.83, e="331"), it("282", 1.27, e="367"), it("282", 1.28), dict(it("230", 4.4), athlete=tr("9"))]
q = C.dk_vivo(cd, bs, "367", "331"); assert q == {"g": [1.952, 3.6, 3.75], "sp": [-.5, 1.833, 1.8], "tot": [3.5, 2.01, 1.833], "dc": [1.27, 1.83], "si": [1.2, 4.4], "eq": {"a": {"1.5": [1.99, 1.78], "0.5": [1.2, 4.25]}, "h": {"1.5": [1.47, 2.57]}}, "c": {"8.5": [1.68, 2.1]}}, q
assert C.dk_vivo(None, None, "1", "2") is None and C.dk_vivo({"overUnder": 2.5}, [it("152", 1.5)], "1", "2") is None
js = """const P=require(process.argv[1])._pagan,q=JSON.parse(process.argv[2]),K={win:[.5,.25,.25],total:[[2.5,.6,9]],si:.4,sp:[[1.5,.2,9],[-1.5,.8,9]]},d=P(q,K),k=P(null,K),z=P(null,null),r=(x)=>x&&Math.round(x*100)/100;
console.log(JSON.stringify([d.gana(1),d.total(3.5,false),r(d.total(2.5,true)),d.hand(1,-.5),d.hand(-1,.5),d.hand(1,.5),r(d.hand(1,-1.5)),r(d.hand(-1,1.5)),r(d.hand(1,1.5)),d.equipo(1,1.5,false),d.equipo(0,2.5,true),d.ambos(true),d.esquinas(8.5,true),r(k.hand(1,.5)),r(k.hand(-1,.5)),r(k.gana(0)),k.esquinas(8.5,true),z.gana(0),z.hand(1,.5),z.total(2.5,true)]))"""
v = json.loads(subprocess.run(["node", "-e", js, os.path.join(ROOT, "js", "futbol.js"), json.dumps(q)], capture_output=True, text=True, check=True).stdout)
assert v == [3.6, 1.833, 1.67, 1.833, 1.8, 1.27, 5, 1.25, 1.25, 1.78, None, 1.2, 1.68, 1.33, 2, 2, None, None, None, None], v
print("Fútbol: OK")
