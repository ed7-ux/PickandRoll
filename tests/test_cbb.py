"""Básquet colegial: lectura de ESPN, Kalshi, análisis, congelado, calificación y vivo, con datos simulados."""
import json, os, sys, tempfile, time
from datetime import datetime, timedelta, timezone
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
sys.path[:0] = [os.path.join(ROOT, "scripts", "cbb")]
import update_cbb as C, cbb_model as M
import kalshi as K

T = {"150": ("DUKE", "Duke", "2", 3), "153": ("UNC", "North Carolina", "2", 11), "2305": ("KU", "Kansas", "8", 8), "96": ("UK", "Kentucky", "23", 14),
     "2608": ("SMC", "Saint Mary's", "29", 99), "2449": ("NDSU", "North Dakota State", "49", 99), "356": ("ILL", "Illinois", "7", 1), "248": ("HOU", "Houston", "8", 2),
     "2540": ("UCSB", "UC Santa Barbara", "9", 99), "2116": ("UCF", "UCF", "8", 99)}
COL = {"150": "00539B", "153": "7BAFD4", "2305": "0051BA", "96": "0033A0", "2608": "D50032", "2449": "0A5640", "356": "E84A27", "248": "C92A39", "2540": "004D9F", "2116": "BA9B37"}


def evento(i, a, h, dt, state="pre", s=(0, 0), per=0, clk="", tname="STATUS_SCHEDULED", lq=None, sp=-3.5, tot=145.5):
    def lado(t, k, p, q):
        ab, n, cf, rk = T[t]
        return {"homeAway": k, "score": str(p), "curatedRank": {"current": rk}, "records": [{"type": "total", "summary": "10-2"}], "linescores": [{"value": v} for v in q],
                "team": {"id": t, "abbreviation": ab, "location": n, "shortDisplayName": n.replace("North Dakota State", "N Dakota St"), "displayName": n, "conferenceId": cf, "color": COL[t], "alternateColor": "FFFFFF"}}
    lq = lq or ([], [])
    sg = lambda v: f"{v:+g}"
    od = [{"provider": {"name": "Draft Kings"}, "overUnder": tot, "spread": sp, "total": {"over": {"close": {"line": f"o{tot}", "odds": "-110"}, "open": {"line": f"o{tot + 2}"}}, "under": {"close": {"line": f"u{tot}", "odds": "-110"}}},
           "pointSpread": {"home": {"close": {"line": sg(sp), "odds": "-112"}, "open": {"line": sg(sp + 1)}}, "away": {"close": {"line": sg(-sp), "odds": "-108"}}},
           "moneyline": {"home": {"close": {"odds": "-160"}, "open": {"odds": "-140"}}, "away": {"close": {"odds": "+135"}, "open": {"odds": "+120"}}}}] if state == "pre" else None
    st = {"period": per, "displayClock": clk, "type": {"state": state, "completed": state == "post", "name": tname, "shortDetail": ""}}
    c = {"neutralSite": False, "conferenceCompetition": True, "status": st, "venue": {"fullName": "Arena"}, "competitors": [lado(h, "home", s[1], lq[1]), lado(a, "away", s[0], lq[0])]}
    if od:
        c["odds"] = od
    return {"id": i, "date": dt.strftime("%Y-%m-%dT%H:%MZ"), "season": {"type": 2}, "status": st, "competitions": [c]}


def fecha(e):
    return (datetime.strptime(e["date"], "%Y-%m-%dT%H:%MZ") - timedelta(hours=5)).strftime("%Y%m%d")


ahora = datetime.now(timezone.utc)
FASE = {"n": 0}


def eventos():
    a = ahora - timedelta(minutes=70)
    if FASE["n"] == 0:
        return [evento("1", "150", "153", ahora + timedelta(minutes=2)), evento("2", "2305", "96", ahora + timedelta(minutes=2), sp=2.5, tot=162.5),
                evento("3", "2449", "2608", ahora + timedelta(hours=5), sp=-12.5, tot=138.5), evento("4", "356", "248", ahora + timedelta(hours=8), sp=-1.5, tot=141.5),
                evento("5", "2540", "2116", ahora + timedelta(minutes=2), sp=-6.5, tot=149.5)]
    return [evento("1", "150", "153", a, "in", (41, 36), 2, "14:22", "STATUS_IN_PROGRESS", ([33, 8], [30, 6])),
            evento("2", "2305", "96", a, "in", (38, 40), 1, "0:00", "STATUS_HALFTIME", ([38], [40])),
            evento("3", "2449", "2608", ahora + timedelta(hours=5), sp=-12.5, tot=137.5), evento("4", "356", "248", ahora + timedelta(hours=8), sp=-1.5, tot=141.5),
            evento("5", "2540", "2116", a, "post", (70, 82), 2, "0:00", "STATUS_FINAL", ([30, 40], [41, 41]))]


def get(url, **k):
    if "/scoreboard" in url:
        d = url.split("dates=")[1][:8]
        return {"events": [e for e in eventos() if fecha(e) == d]}
    if "/summary" in url:
        s = lambda h, fg: {"homeAway": h, "statistics": [{"name": "fieldGoalsMade-fieldGoalsAttempted", "displayValue": fg}, {"name": "threePointFieldGoalsMade-threePointFieldGoalsAttempted", "displayValue": "8-24"},  # noqa: E731
                                                                         {"name": "freeThrowsMade-freeThrowsAttempted", "displayValue": "14-20"}, {"name": "offensiveRebounds", "displayValue": "9"}, {"name": "totalTurnovers", "displayValue": "12"}]}
        return {"boxscore": {"teams": [s("away", "26-60"), s("home", "30-61")]}}
    return None


def mercados(serie):
    f = (ahora + timedelta(minutes=2) - timedelta(hours=5)).strftime("%y%b%d").upper(); f3 = (ahora + timedelta(hours=5) - timedelta(hours=5)).strftime("%y%b%d").upper()
    if FASE["n"]:
        f = (ahora - timedelta(minutes=70) - timedelta(hours=5)).strftime("%y%b%d").upper()
    out = []
    P = [(f + "DUKEUNC", "DUKE", "Duke", "UNC", "North Carolina", 3.5, 145.5), (f + "KUUK", "KU", "Kansas", "UK", "Kentucky", 2.5, 161.5), (f3 + "NDSUSMC", "NDSU", "North Dakota St.", "SMC", "Saint Mary's (CA)", 12.5, 138.5)]
    q = lambda p: {"yes_bid_dollars": str(round(p - .01, 2)), "yes_ask_dollars": str(round(p + .01, 2)), "volume_fp": "5000"}  # noqa: E731
    for ev, c1, n1, c2, n2, x, t in P:
        e = f"{serie}-{ev}"
        if serie.endswith("GAME"):
            out += [{"event_ticker": e, "ticker": f"{e}-{c1}", "yes_sub_title": n1, **q(.42)}, {"event_ticker": e, "ticker": f"{e}-{c2}", "yes_sub_title": n2, **q(.58)}]
        elif serie.endswith("SPREAD"):
            out += [{"event_ticker": e, "ticker": f"{e}-{c2}{int(x + d)}", "floor_strike": x + d, **q(.5 - d * .03)} for d in (-3, 0, 3)]
        else:
            out += [{"event_ticker": e, "ticker": f"{e}-{int(t + d)}", "floor_strike": t + d, **q(.51 - d * .025)} for d in (-3, 0, 3)]
    return out


def correr(dirp):
    C.U.get = get; K._markets = mercados; C.time.sleep = lambda s: None
    os.makedirs(os.path.join(dirp, "data"), exist_ok=True)
    R = json.load(open(os.path.join(ROOT, "data", "cbb_ratings.json"))); json.dump(R, open(os.path.join(dirp, "data", "cbb_ratings.json"), "w"))
    C.ROOT = dirp; C.OUT, C.HIST, C.RAT = (os.path.join(dirp, "data", f) for f in ("cbb.json", "cbb_odds_hist.json", "cbb_ratings.json"))
    C.main(); A = json.load(open(C.OUT)); FASE["n"] = 1; C.main(); return A, json.load(open(C.OUT))


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as d:
        A, B = correr(d)
        a = {g["id"]: g for g in A["games"]}; b = {g["id"]: g for g in B["games"]}
        assert len(a) == 5 and len(b) == 5
        assert set(a["1"]["kalshi"]["win"]) == {"150", "153"} and len(a["1"]["kalshi"]["spread"]) == 3
        assert set(a["3"]["kalshi"]["win"]) == {"2449", "2608"}, "el equipo con otro nombre se reconoce por descarte"
        for i in ("1", "2", "5"):
            assert a[i]["model"] == b[i]["model"] and b[i]["lines"]["total"] == a[i]["lines"]["total"], "congelado al empezar"
        assert b["3"]["model"]["total"] == 137.5 and len(B["hist"]["3"]) == 3
        for g in a.values():
            m = g["model"]; assert abs(sum(m["mit"][0]["w"]) - 1) < .01 and m["mit"][0]["h"] + m["mit"][1]["h"] == round(m["pts"][0])
        reg = json.load(open(os.path.join(d, "data", "registro", f"cbb_{B['season']}.json"))); assert reg["5"]["f"] == [82, 70]
        dd = os.path.join(d, "data", "registro", "cbb_dias"); ind = json.load(open(os.path.join(dd, "indice.json"))); assert len(ind) == 1
        k = next(iter(ind)); q = json.load(open(os.path.join(dd, k + ".json"))); r = q["games"]["5"]
        assert list(q["games"]) == ["5"] and r["model"] == a["5"]["model"] and (r["sh"], r["sa"]) == (82, 70) and ind[k][2] == 1 and q["teams"]["2540"]["short"], "historial por día"
        otro = dict(b["5"], model=dict(b["5"]["model"], pWinHome=.01), sh=83); C.guardar_dias([otro], B["teams"], {"5": {"T": 1}})
        r = json.load(open(os.path.join(dd, k + ".json")))["games"]["5"]; assert r["model"] == a["5"]["model"] and r["sh"] == 83 and r["half"] == {"T": 1}, "el análisis guardado no cambia"
        m = {"pWinHome": .6, "pCoverHome": .4, "spreadHome": -3, "pOver": .5, "total": 150}
        assert C.aciertos({"model": m, "sh": 76, "sa": 74}) == (2, 2) and C.aciertos({"model": m, "sh": 80, "sa": 77}) == (2, 2) and C.aciertos({"model": m, "sh": 70, "sa": 72}) == (1, 3)
        R = json.load(open(C.RAT)); assert "5" in R["hechos"]
        import vivo_cbb as V
        t = {}; G = C.tablero(sorted({fecha(e) for e in eventos()}), t); g = G["2"]
        assert V.segundos(g) == 1200 and V.segundos(G["1"]) == 862
        d = lambda **k: V.en_descanso(dict({"tname": "STATUS_IN_PROGRESS", "clock": "", "period": 1}, **k))  # noqa: E731
        assert d(tname="STATUS_HALFTIME", clock="0:00") and d(clock="0:00") and d(tname="STATUS_HALFTIME", period=2, clock="20:00")
        assert not d(tname="STATUS_HALFTIME", period=2, clock="17:31") and not d(clock="3:10") and not d(period=2, clock="0:00")
        h = V.descanso(g, b["2"]["model"], a["2"]["kalshi"]); assert h["win"][0] in ("2305", "96") and .5 <= h["tot"][2] < 1
    v = M.vivo(0, 80, 78, 150, -3); assert round(v["T"]) == 158 and M.gana(v["M"], v["sdM"]) > .97
    v = M.vivo(1200, 35, 35, 145, -4); assert 140 < v["T"] < 155 and .5 < M.gana(v["M"], v["sdM"]) < .75
    print("básquet colegial: OK")
