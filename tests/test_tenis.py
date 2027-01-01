"""Tenis: la fórmula, la lectura de ESPN y Kalshi, lo que se congela y el análisis al terminar cada set."""
import copy, json, os, sys, tempfile, time
from datetime import datetime, timedelta, timezone

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "scripts", "tenis"))
import ten_model as M  # noqa: E402
import update_ten as C  # noqa: E402
import vivo_ten as V  # noqa: E402

now = datetime.now(timezone.utc); iso = lambda h: (now + timedelta(hours=h)).strftime("%Y-%m-%dT%H:%MZ")  # noqa: E731


# ---- fórmula
for t, bo in (("atp", 3), ("atp", 5), ("wta", 3)):
    S = 2 * M.BASE[t, "H"] + M.PAR[t, bo][1]
    for p in (.08, .3, .5, .62, .9):
        m = M.previo(p, S, bo, t); E = M.estado(m, S, bo, t)
        assert abs(sum(E["dif"].values()) - 1) < 1e-6 and abs(E["p"] - p) < .004 and abs(sum(E["tot"].values()) - 1) < 1e-6 and abs(sum(E["fin"].values()) - 1) < 1e-6
        for se, van in (((), (0, 0)), (((6, 4),), (0, 0)), (((3, 6),), (2, 2)), (((6, 4), (2, 6)), (4, 5)), (((7, 6),), (6, 6))):
            E = M.estado(m, S, bo, t, se, van); L = M.pareja(E["tot"]); o = M.mas(E["tot"], L) >= .5; G = M.guion(E, bo // 2 + 1, se, van, L, o); J = [list(x) for x in se] + G; w = [sum(a > b for a, b in J), sum(b > a for a, b in J)]
            assert all(tuple(x) in M.FIN for x in J) and max(w) == bo // 2 + 1 and G[0][0] >= van[0] and G[0][1] >= van[1], (t, bo, p, se, van, G)
            assert (w[0] > w[1]) == (E["p"] >= .5) and (sum(map(sum, J)) > L) == o and (G[0][0] > G[0][1]) == (E["ps"] >= .5), ("se contradice", t, bo, p, se, van, G, L, o)
S = 2 * M.BASE["atp", "H"]; m = M.previo(.6, S, 3, "atp"); E = M.estado(m, S, 3, "atp")
for x, c in ((2.5, True), (2.5, False), (1.5, True)):
    G = M.guion(E, 2, L=22.5, o=True, H=(x, c)); assert (sum(a - b for a, b in G) > x) == c and sum(map(sum, G)) > 22.5, (x, c, G)
m = M.previo(.5, 2 * M.BASE["atp", "H"], 3, "atp"); a = M.estado(m, 1.3, 3, "atp", ((6, 1),))["p"]; b = M.estado(m, 1.3, 3, "atp", ((7, 6),))["p"]
assert a > b > .7, "ganar 6-1 dice más que ganar 7-6"
assert abs(M.estado(m, 1.3, 3, "atp", ((6, 4),), (0, 0), .5)["p"] - (.3 * M.estado(m, 1.3, 3, "atp", ((6, 4),))["p"] + .35)) < .004, "Kalshi pesa 70% en juego"
w, l = M.nuevo("A"), M.nuevo("B"); M.aprende(w, l, "H", "2027-01-01"); assert w["e"] > 1500 > l["e"] and w["s"]["H"][0] > 1500 and w["s"]["C"][0] == 1500 and w["f"][0] > 0 > l["f"][0]


assert abs(M.gana_juego(.62, 0, 0) - M.juego(.62)) < 1e-9 and M.gana_juego(.62, 3, 0) > .95 and M.gana_juego(.62, 4, 3) > M.gana_juego(.62, 3, 3) > M.gana_juego(.62, 3, 4) and M.gana_muerte(.5, 0, 0) == .5 and M.gana_muerte(.5, 6, 4) > .8
S = 2 * M.BASE["atp", "H"]; m = M.previo(.55, S, 3, "atp")
for se, van, pts, sv in (((), (3, 2), (0, 0), 0), (((6, 4),), (5, 4), (3, 1), 0), (((6, 4), (3, 6)), (5, 4), (3, 0), 0), (((6, 4),), (6, 6), (6, 5), 1), (((4, 6),), (4, 5), (1, 3), 0)):
    for meta in (None, .7):
        E = M.vivo(m, S, 3, "atp", se, van, pts, sv, meta); assert all(abs(sum(E[k].values()) - 1) < 1e-6 for k in ("D", "tot", "dif", "fin")) and 0 < E["p"] < 1
        L = M.pareja(E["tot"]) or min(E["tot"]) + .5; G = M.guion(E, 2, se, van, L, M.mas(E["tot"], L) >= .5); w = [sum(a > b for a, b in list(se) + [tuple(x) for x in G]), 0]; assert (w[0] == 2) == (E["p"] >= .5), (se, van, G, E["p"])
a, b = (M.vivo(m, S, 3, "atp", ((6, 4),), (5, 4), x, 0)["p"] for x in ((3, 0), (0, 3))); assert a > b + .04, "los puntos mueven el %"
assert abs(M.vivo(m, S, 3, "atp", ((6, 4),), (2, 2), (0, 0), 0, .8)["p"] - (.3 * M.vivo(m, S, 3, "atp", ((6, 4),), (2, 2), (0, 0), 0)["p"] + .56)) < .004


# ---- superficie
for n, f, s in (("Brisbane International", "2027-01-05", "H"), ("Roland Garros", "2027-05-25", "C"), ("Wimbledon", "2027-06-30", "G"), ("Stuttgart Open", "2027-04-15", "C"), ("Boss Open Stuttgart", "2027-06-10", "G"), ("Generali Open Kitzbuhel", "2027-07-22", "C"), ("US Open", "2027-08-31", "H"), ("Rio Open", "2027-02-18", "C")):
    assert C.superficie(n, "", f) == s, (n, C.superficie(n, "", f))


# ---- ESPN de mentira
def atl(i, n, p, s, w, o):
    return {"id": str(i), "type": "athlete", "order": o, "winner": w, "linescores": [{"value": float(x)} for x in s], "athlete": {"displayName": n, "shortName": n[0] + ". " + n.split()[-1], "flag": {"href": f"https://a.espncdn.com/i/teamlogos/countries/500/{p}.png"}}}


def par(i, h, est, a, b, s=(), bo=3, ronda="Round 1", slug="mens-singles"):
    fin = est == "post"; n = [sum(x > y for x, y in s), sum(y > x for x, y in s)]
    return {"id": str(i), "date": iso(h), "status": {"period": len(s), "type": {"name": {"pre": "STATUS_SCHEDULED", "in": "STATUS_IN_PROGRESS", "post": "STATUS_FINAL"}[est], "state": est, "completed": fin}}, "venue": {"fullName": "Melbourne, Australia"},
            "format": {"regulation": {"periods": 5}}, "round": {"displayName": ronda}, "type": {"slug": slug}, "competitors": [atl(*a, [x[0] for x in s], fin and n[0] > n[1], 1), atl(*b, [x[1] for x in s], fin and n[1] > n[0], 2)]}


SIN, ALC, ZVE, FRI = (1, "Jannik Sinner", "ita"), (2, "Carlos Alcaraz", "esp"), (3, "Alexander Zverev", "ger"), (4, "Taylor Fritz", "usa"); SAB, SWI = (5, "Aryna Sabalenka", "blr"), (6, "Iga Swiatek", "pol")
ATP = [par(10, 5, "pre", SIN, ALC, bo=5), par(11, -1, "in", ZVE, FRI, [(6, 4), (2, 3)], bo=5), par(12, -20, "post", SIN, FRI, [(6, 4), (6, 7), (6, 3), (6, 2)], bo=5), par(13, 3, "pre", ZVE, (99, "Tbd", "usa")), par(14, 4, "pre", ZVE, ALC, ronda="Qualifying 1st Round")]
WTA = [par(20, 6, "pre", SAB, SWI, slug="womens-singles")]
tab = lambda L, s: {"events": [{"id": "1-2027", "name": "Australian Open", "date": iso(-48), "groupings": [{"grouping": {"slug": s}, "competitions": L}]}, {"id": "9", "name": "Next Gen ATP Finals", "groupings": [{"grouping": {"slug": s}, "competitions": [par(77, 1, "pre", SIN, ALC)]}]}]}  # noqa: E731
RESP = {"atp": tab(ATP, "mens-singles"), "wta": tab(WTA, "womens-singles")}; C.U.get = lambda u, **k: copy.deepcopy(RESP["atp" if "/atp/" in u else "wta"]) if "tennis" in u else None
G = C.tablero(["20270118"]); assert set(G) == {"10", "11", "12", "14", "20"}, set(G)
assert G["11"]["s"] == [[6, 4], [2, 3]] and G["12"]["w"] == 0 and G["10"]["a"]["p"] == "ITA" and G["10"]["slam"] and G["10"]["bo"] == 5 and C.completo(G["12"]) and not C.completo(G["11"])


c = par(1, 1, "pre", SIN, ALC); assert C.leer(c, {"name": "Brisbane International"}, "mens-singles")["bo"] == 3 and C.leer(par(1, 1, "pre", SAB, SWI), {"name": "Australian Open"}, "womens-singles")["bo"] == 3 and C.leer(par(1, 1, "pre", SIN, ALC, ronda="Qualifying Final"), {"name": "Wimbledon"}, "mens-singles")["bo"] == 3, "a 5 sets solo los hombres en Grand Slam"
R = C.load(os.path.join(C.ROOT, "data", "ten_fuerza.json"), None)
for t in ("atp", "wta"):
    R[t]["j"] = {k: v for k, v in R[t]["j"].items() if k[0] != "e"}
for t, a, b in (("wta", "Catherine McNally", "Caty Mcnally"), ("wta", "Mariia Kozyreva", "Maria Kozyreva"), ("wta", "Ma YeXin", "Ye Xin Ma"), ("wta", "Anastasiia Sobolieva", "Anastasiya Soboleva"), ("atp", "Aleksandr Shevchenko", "Alexander Shevchenko"), ("atp", "SoonWoo Kwon", "Soon Woo Kwon"), ("atp", "Andres Martin", None), ("wta", "Serena Williams", None)):
    k = C.busca(R, C.indice(R, t), t, {"i": "x" + a, "n": a}); assert (R[t]["j"][k]["n"] if k else None) == b, (a, k and R[t]["j"][k]["n"])


# ---- Kalshi de mentira
import kalshi as K  # noqa: E402
fe = (now + timedelta(hours=5)).strftime("%y%b%d").upper(); mk = lambda ev, n, b, **k: dict({"event_ticker": ev, "ticker": ev + "-" + n[:3].upper(), "yes_sub_title": n, "yes_bid_dollars": f"{b - .01:.2f}", "yes_ask_dollars": f"{b + .01:.2f}", "volume_fp": "100"}, **k)  # noqa: E731
MK = {"KXATPMATCH": [mk(f"KXATPMATCH-{fe}ALCSIN", "Carlos Alcaraz", .4), mk(f"KXATPMATCH-{fe}ALCSIN", "Jannik Sinner", .6)], "KXATPSETWINNER": [mk(f"KXATPSETWINNER-{fe}ALCSIN-1", "Jannik Sinner", .57), mk(f"KXATPSETWINNER-{fe}ALCSIN-1", "Carlos Alcaraz", .43)],
      "KXATPGTOTAL": [mk(f"KXATPGTOTAL-{fe}ALCSIN", "x", .52, floor_strike=38.5), mk(f"KXATPGTOTAL-{fe}ALCSIN", "x", .4, floor_strike=40.5)],
      "KXATPGSPREAD": [mk(f"KXATPGSPREAD-{fe}ALCSIN", "Jannik Sinner -2.5 games", .5, floor_strike=2.5), mk(f"KXATPGSPREAD-{fe}ALCSIN", "Carlos Alcaraz -1.5 games", .37, floor_strike=1.5)]}
K._markets = lambda s: MK.get(s, []); C.time.sleep = lambda s: None
k = C.kalshi([G["10"], G["20"]]); assert k == {"10": {"win": .6, "set": {"1": .57}, "total": [[38.5, .52, 100], [40.5, .4, 100]], "sp": [[-1.5, .63, 100], [2.5, .5, 100]]}}, k


# ---- Polymarket de mentira: solo llena lo que falta, y solo si hay dinero
pmk = lambda t, S, b, d=2000, L=None: {"sportsMarketType": t, "line": L, "outcomes": json.dumps(S), "bestBid": b - .01, "bestAsk": b + .01, "liquidityNum": d}  # noqa: E731
EV = {"slug": "wta-x", "title": "Melbourne: Iga Swiatek vs. Aryna Sabalenka", "markets": [pmk("moneyline", ["Swiatek", "Sabalenka"], .45), pmk("tennis_match_totals", ["Over", "Under"], .52, L=21.5), pmk("tennis_match_totals", ["Over", "Under"], .3, d=22, L=23.5),
      pmk("tennis_game_handicap", ["Swiatek", "Sabalenka"], .55, L=1.5), pmk("tennis_first_set_winner", ["Swiatek", "Sabalenka"], .46), {**pmk("tennis_set_winner", ["Swiatek", "Sabalenka"], .4, L=2), "bestAsk": .7}]}
assert C.leer_pm(EV, G["20"]) == {"win": .55, "total": [[21.5, .52, 2000]], "sp": [[1.5, .45, 2000]], "set": {"1": .54}}, C.leer_pm(EV, G["20"])
assert C.leer_pm(EV, G["10"]) is None and C.leer_pm({"title": "UTR: A B vs. C D"}, G["20"]) is None
_g = C.U.get; C.U.get = lambda u, **k: [EV] if "polymarket" in u else _g(u, **k); k = C.precios([G["10"], G["20"]]); assert k["20"]["pm"] == ["win", "set", "total", "sp"] and "pm" not in k["10"], k; C.U.get = _g; C._pm.update(t=0, ev=[])
# ---- SX Bet de mentira: llena lo que falta con su cuota tal cual, en el orden de nuestros jugadores, y sin clave no hace nada
import sx as X  # noqa: E402
assert X.mercados() == [] and X.cuota({"percentageOdds": "50000000000000000000", "size": "10000000"}) is None and X.cuota({"percentageOdds": "50000000000000000000", "size": "90000000"}) == 2.0 and X.cuota(None) is None
sm = lambda t, c, L=None, n=("Iga Swiatek", "Aryna Sabalenka"): ({"type": t, "line": L, "teamOneName": n[0], "teamTwoName": n[1], "outcomeOneName": "Over 21.5" if t == 166 else n[0] + " x"}, c)  # noqa: E731
XL = [sm(52, [2.2, 1.7]), sm(202, [1.9, 1.8]), sm(201, [1.8, 1.9], 1.5), sm(166, [1.77, 1.84], 21.5), sm(52, [3., 1.3], None, ("Otra Persona", "Aryna Sabalenka"))]
o, q = X.leer(XL, G["20"], C.mismo); ab = C.mismo("Iga Swiatek", G["20"]["a"]); assert q["set"]["1"] == ([1.9, 1.8] if ab else [1.8, 1.9]) and list(q["sp"]) == ["-1.5" if ab else "1.5"] and q["total"] == {"21.5": [1.77, 1.84]} and (o["win"] < .5) == ab, (o, q)
X.mercados = lambda: XL; C.eventos_pm = lambda: []; k = C.precios([G["10"], G["20"]]); assert "sx" not in k["10"] or set(k["10"]["sx"]) <= {"set"}; assert set(k["20"]["sx"]) == {"win", "set", "total", "sp"}
mx = C.analiza(R, {t: C.indice(R, t) for t in ("atp", "wta")}, G["20"], k["20"]); assert mx["sx"]["total"] == [1.77, 1.84] and mx["sx"]["set"] == q["set"]["1"] and len(mx["sx"]["sp"]) == 2 and "ka" not in mx, mx
X.mercados = lambda: (_ for _ in ()).throw(OSError("x")); assert C.precios([G["10"]])["10"]["win"] == .6; X.mercados = lambda: []


# ---- la vuelta completa: se congela al empezar, no cambia después y se califica al terminar
# ---- marcador de Kalshi: puntos, ventaja, saque y final
LV = lambda q, st="live", p=(0, 0), sv="", ad="", win="", ms="2nd_set": {"competitor1_id": "u1", "competitor2_id": "u2", "competitor1_name": "Hubert Hurkacz", "competitor2_name": "Jerome Kym", "status": st, "match_status": ms, "server": sv, "advantage": ad, "winner": win, "competitor1_current_round_score": p[0], "competitor2_current_round_score": p[1], **{f"competitor{k}_round_scores": [{"score": x[k - 1]} for x in q] for k in (1, 2)}}  # noqa: E731
v = C.leer_vivo(LV([(6, 4), (2, 3)], p=(40, 40), sv="u2", ad="u1")); assert v["state"] == "in" and v["s"] == [[6, 4], [2, 3]] and v["pt"] == [50, 40] and v["sv"] == 1 and C.voltea(v)["pt"] == [40, 50] and C.voltea(v)["sv"] == 0 and C.voltea(v)["s"] == [[4, 6], [3, 2]]
v = C.leer_vivo(LV([(6, 4), (6, 3)], "closed", win="u1", ms="ended")); assert v["done"] and v["w"] == 0 and v["tname"] == "STATUS_FINAL"; assert C.leer_vivo(LV([(6, 4), (2, 3)], "closed", win="u2", ms="retired"))["tname"] == "STATUS_RETIRED" and C.leer_vivo(LV([], "not_started"))["state"] == "pre"

# ---- United Cup: ESPN no la trae, Kalshi sí
HU = {"id": "af34c5df-x", "start_date": iso(4) + "", "related_event_tickers": [f"KXATPMATCH-{fe}HURKYM"], "details": {"first_competitor_id": "u1", "second_competitor_id": "u2", "gender": "men", "tournament_name": "United Cup", "round": "Group E", "best_of": 3}}
HS = {"id": "bbbbbbbb-x", "start_date": iso(5), "related_event_tickers": [f"KXATPMATCH-{fe}ALCSIN"], "details": {"first_competitor_id": "c", "second_competitor_id": "s", "gender": "men", "tournament_name": "Australian Open", "best_of": 5}}
HI = {"id": "i", "start_date": iso(5), "related_event_tickers": ["KXITFMATCH-X"], "details": {"first_competitor_id": "q", "second_competitor_id": "r", "tournament_name": "M25 Bali"}}
idk = lambda m, i: dict(m, custom_strike={"tennis_competitor": i})  # noqa: E731
MK["KXATPMATCH"] = [idk(MK["KXATPMATCH"][0], "c"), idk(MK["KXATPMATCH"][1], "s"), idk(mk(f"KXATPMATCH-{fe}HURKYM", "Hubert Hurkacz", .68), "u1"), idk(mk(f"KXATPMATCH-{fe}HURKYM", "Jerome Kym", .32), "u2")]
base = C.U.get; VIVO = {}; C.U.get = lambda u, **k: {"milestones": [HU, HS, HI]} if "/milestones?" in u else {"live_datas": [{"milestone_id": a, "details": b} for a, b in VIVO.items()]} if "/live_data/" in u else base(u, **k)
assert [h["km"] for h in C.hitos()] == ["af34c5df-x", "bbbbbbbb-x"]
G2 = copy.deepcopy(G); C.con_kalshi(G2, {}); u = G2["kaf34c5df"]; assert set(G2) - set(G) == {"kaf34c5df"} and u["torneo"] == "United Cup" and u["a"]["n"] == "Hubert Hurkacz" and u["a"]["p"] == "POL" and u["a"]["c"] == "H. Hurkacz" and u["sup"] == "H" and u["bo"] == 3 and u["state"] == "pre"
G3 = copy.deepcopy(G); G3["10"].update(a=G["10"]["b"], b=G["10"]["a"]); C.con_kalshi(G3, {}); assert G3["10"]["kid"] == ["c", "s"]
assert G2["10"]["km"] == "bbbbbbbb-x" and G2["10"]["kid"] == ["s", "c"], "el de ESPN toma el marcador de Kalshi, en el orden de sus jugadores"
R = C.load(os.path.join(C.ROOT, "data", "ten_fuerza.json"), None); I2 = {t: C.indice(R, t) for t in ("atp", "wta")}; u["kalshi"] = C.kalshi([u])[u["id"]]; u["model"] = C.analiza(R, I2, u, u["kalshi"]); assert .6 < u["model"]["p"] < .76, u["model"]["p"]
R["atp"]["j"][C.busca(R, I2["atp"], "atp", {"i": "z", "n": "Hubert Hurkacz"})]["x"] = "2726"; C.identifica(R, I2, u); assert u["a"]["e"] == "2726" and u["a"]["p"] == "POL"
z = {"tour": "atp", "a": {"i": "kq", "n": "Aleksandr Shevchenko", "p": ""}, "b": {"i": "777", "n": "Nadie Conocido", "p": "MEX"}}; C.identifica(R, I2, z); assert z["a"]["p"] == "KAZ" and z["b"]["e"] == "777", z
VIVO["af34c5df-x"] = LV([(6, 4), (2, 3)], p=(40, 15), sv="u1"); X = {}; V.vuelta({"games": [u]}, X, {}, {}, "t", C.en_vivo_k(["af34c5df-x"])); r = X["games"]["kaf34c5df"]; assert r["pt"] == [40, 15] and r["sv"] == 0 and r["v"]["n"] == 2 and r["s"] == [[6, 4], [2, 3]]
VIVO["af34c5df-x"] = LV([(6, 4), (6, 3)], "closed", win="u1", ms="ended"); V.vuelta({"games": [u]}, X, {}, {}, "t", C.en_vivo_k(["af34c5df-x"])); r = X["games"]["kaf34c5df"]; assert r["done"] and r["w"] == 0 and "pt" not in r
C.U.get = base; C._hitos.update(t=time.time(), L=[])
T = tempfile.mkdtemp(); C.OUT, C.RAT, C.DIAS = os.path.join(T, "tenis.json"), os.path.join(T, "fuerza.json"), os.path.join(T, "dias"); R = C.load(os.path.join(C.ROOT, "data", "ten_fuerza.json"), None); assert R; R["hasta"] = (now - timedelta(days=2)).strftime("%Y-%m-%d"); R["hechos"] = []; R["t"] = 0; e0 = {j["n"]: j["e"] for j in R["atp"]["j"].values()}
C.escribe(C.RAT, R); C.main(); D = C.load(C.OUT, None); g = {x["id"]: x for x in D["games"]}; assert set(g) == {"10", "20"}, set(g)      # los que ya habían empezado sin análisis no salen
assert abs(g["10"]["model"]["p"] - .6) < .07 and g["10"]["model"]["L"] == 38.5 and g["10"]["model"]["kt"] == .52 and g["10"]["model"]["hc"][2] is not None and g["20"]["model"]["hc"][2] is None and g["20"]["model"]["kt"] is None and D["hist"]["10"][0][1] == .6
R2 = C.load(C.RAT, None); e1 = {j["n"]: j["e"] for j in R2["atp"]["j"].values()}; assert e1["Jannik Sinner"] > e0["Jannik Sinner"] and e1["Taylor Fritz"] < e0["Taylor Fritz"] and "12" in R2["hechos"] and len(R2["atp"]["j"]) == len(R["atp"]["j"]), "aprende sin duplicar jugadores"
antes = copy.deepcopy(g["10"]["model"])


def juega(s, est="in"):
    ATP[0] = par(10, -1, est, ALC, SIN, [x[::-1] for x in s], bo=5); RESP["atp"] = tab(ATP, "mens-singles"); W = C.tablero(["x"]); V.vuelta(C.load(C.OUT, None), X, W, {}, "t"); return X      # ESPN cambia el orden de los jugadores: no debe importar


X = {}; juega([(3, 2)]); assert X["games"]["10"]["s"] == [[3, 2]] and X["games"]["10"]["v"]["n"] == 1 and "10" not in X["sets"]
juega([(6, 4)]); h = X["sets"]["10"]["1"]; assert not h.get("fijo") and h["s"] == [[6, 4]] and h["n"] == 2 and h["g"][0] == [6, 4] and h["p"] > antes["p"]
juega([(6, 4), (0, 0)]); assert not X["sets"]["10"]["1"].get("fijo"); q = copy.deepcopy(X["sets"]["10"]["1"]); juega([(6, 4), (1, 0)]); assert X["sets"]["10"]["1"].get("fijo") and {**q, "fijo": True} == X["sets"]["10"]["1"], "queda fijo con el primer juego"
juega([(6, 4)]); assert X["games"]["10"]["s"] == [[6, 4], [1, 0]], "el marcador no retrocede"
juega([(6, 4), (6, 6)]); assert X["games"]["10"]["v"]["ms"] in ([7, 6], [6, 7]); juega([(6, 4), (7, 6)]); assert set(X["sets"]["10"]) == {"1", "2"} and X["sets"]["10"]["2"]["n"] == 3
C.U.get = lambda u, **k: copy.deepcopy(RESP["atp" if "/atp/" in u else "wta"]) if "tennis" in u else {"ten": X}
juega([(6, 4), (7, 6), (6, 3)], "post"); assert "v" not in X["games"]["10"] and all(z["fijo"] for z in X["sets"]["10"].values()); C.main(); D = C.load(C.OUT, None); g = {x["id"]: x for x in D["games"]}["10"]
assert g["model"] == antes and g["a"]["n"] == "Jannik Sinner" and g["w"] == 0 and g["s"] == [[6, 4], [7, 6], [6, 3]] and set(g["sets"]) == {"1", "2"}
ind = C.load(os.path.join(C.DIAS, "indice.json"), {}); assert list(ind.values()) == [[*C.aciertos(g), 1]], ind
ATP[0]["status"]["type"]["name"] = "STATUS_RETIRED"; assert not C.completo(C.leer(ATP[0], {"name": "Australian Open"}, "mens-singles")), "con retiro no se califica"
# ---- cuota aproximada: solo donde la casa no abrió el mercado, y sale de su ganador
k0 = {"win": .43}; g0 = dict(G["20"], kalshi=k0); I0 = {t: C.indice(R, t) for t in ("atp", "wta")}; m0 = C.analiza(R, I0, g0, k0); assert set(m0["ka"]) == {"set", "total", "sp"} and .43 < m0["ka"]["set"] < .5 and abs(m0["ka"]["total"] - .5) < .1, m0
# quién saca los juegos que faltan: cuenta directa, juego por juego, contra la fórmula
def _set(pa, pb, a, b, sv):
    if (a, b) in M.FIN:
        return float(a > b)
    if (a, b) == (6, 6):
        return (M.muerte(pa, pb) + 1 - M.muerte(pb, pa)) / 2
    w = M.juego(pa) if sv == 0 else 1 - M.juego(pb); return w * _set(pa, pb, a + 1, b, 1 - sv) + (1 - w) * _set(pa, pb, a, b + 1, 1 - sv)
for v_ in ((3, 5), (4, 5), (5, 4), (2, 3), (6, 5)):
    for sv_ in (0, 1):
        assert abs(M.gana_set(M.set_(.66, .62, v_, sv_)[0]) - _set(.66, .62, *v_, sv_)) < 1e-9, (v_, sv_)
m_ = M.previo(.6, 1.28, 3, "atp"); assert M.vivo(m_, 1.28, 3, "atp", (), (3, 5), (0, 0), 0)["ps"] < .16 < .9 < M.vivo(m_, 1.28, 3, "atp", (), (5, 3), (0, 0), 0)["ps"]
E0 = M.vivo(m0["m"], m0["S"], 3, "wta", (), (0, 0), None, None, .43, 1.); assert abs(E0["p"] - .43) < .005
k1 = {"win": .43, "set": {"1": .45}, "total": [[21.5, .5, 0]], "sp": [[-1.5, .5, 0]]}; assert "ka" not in C.analiza(R, I0, g0, k1) and "ka" not in C.analiza(R, I0, g0, None) and set(C.analiza(R, I0, g0, {"win": .43, "total": [[21.5, .5, 0]]})["ka"]) == {"set", "sp"}
for z in ([[6, 4]], [[6, 4], [2, 3]]):
    v0 = C.momento(dict(g0, s=z), m0, {"win": .7}); assert set(v0["ka"]) == {"set", "total", "sp"} and "ka" not in C.momento(dict(g0, s=z), m0)
print("Tenis: bien")
for x in (g["model"], *g["sets"].values()):                 # el hándicap nunca contradice el marcador esperado
    assert x["hc"] is None or (sum(a - b for a, b in x["g"]) > x["hc"][0]) == (x["hc"][1] >= .5)
print("Hándicap: bien")
import importlib.util  # noqa: E402
_s = importlib.util.spec_from_file_location("ft", os.path.join(C.HERE, "fotos.py")); FT = importlib.util.module_from_spec(_s); _s.loader.exec_module(FT)
h = datetime(2026, 12, 31, tzinfo=timezone.utc); assert FT.mayor("2005-08-05", h) and not FT.mayor("2009-03-01", h) and not FT.mayor("", h) and FT.mayor("2008-12-31", h) and not FT.mayor("2009-01-01", h)
print("Fotos: bien")
