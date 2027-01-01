"""Total por equipo de Kalshi en Colegial, NFL y NHL: se pide solo con partidos en juego y cada línea queda con su equipo (sin internet)."""
import os, sys
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
sys.path[:0] = [os.path.join(ROOT, "scripts", x) for x in ("", "nfl", "nhl", "cbb")]
import kalshi as K  # noqa: E402
import update_nfl as NF, update_nhl as NH, update_cbb as CB  # noqa: E402,E401
PED = []
def mk(ser, tail, c, s, p, n=""):  # noqa: E302
    return {"event_ticker": f"{ser}-{tail}", "ticker": f"{ser}-{tail}-{c}", "yes_sub_title": n, "floor_strike": s, "yes_bid_dollars": str(p - .01), "yes_ask_dollars": str(p + .01), "volume_fp": "900"}
def prueba(M, ser, tail, a, h, games, llama, na="", nh=""):  # noqa: E302
    X = {ser + "GAME": [mk(ser + "GAME", tail, a, None, .4, na), mk(ser + "GAME", tail, h, None, .6, nh)], ser + "TEAMTOTAL": [mk(ser + "TEAMTOTAL", tail, f"{h}{i}", i - .5, 1 - i / 10) for i in range(1, 9)] + [mk(ser + "TEAMTOTAL", tail, f"{a}3", 2.5, .45)]}
    def m(s):
        PED.append(s); return X.get(s, [])
    K._markets = m; M.time.sleep = lambda s: None
    for est in ("pre", "in"):
        PED.clear(); g = games(est); t = (llama(g)[g["id"]]).get("team"); assert (ser + "TEAMTOTAL" in PED) == (est == "in") == bool(t), (ser, est, PED, t)
    assert [r[:3] for r in t if r[0] == g["away"]] == [[g["away"], 2.5, .45]] and [r[1] for r in t if r[0] == g["home"]] == [2.5, 3.5, 4.5, 5.5, 6.5], t
U = "2026-12-30T00:10Z"  # noqa: E305
prueba(NF, "KXNFL", "26DEC29KCBUF", "KC", "BUF", lambda e: {"id": "1", "home": "BUF", "away": "KC", "state": e, "utc": U}, lambda g: NF.kalshi([g]))
prueba(NH, "KXNHL", "26DEC29CBJMTL", "CBJ", "MTL", lambda e: {"id": "1", "home": "MTL", "away": "CBJ", "state": e, "utc": U}, lambda g: NH.kalshi([g]))
# ganador de cada periodo de la NHL, con empate: solo en juego
T_ = "26DEC29CBJMTL"; _X = {"KXNHLGAME": [mk("KXNHLGAME", T_, "MTL", None, .6)], "KXNHL2P": [mk("KXNHL2P", T_, c, None, p) for c, p in (("MTL", .4), ("CBJ", .3), ("TIE", .3))]}
K._markets = lambda s: _X.get(s, [])
_g = lambda e: [{"id": "1", "home": "MTL", "away": "CBJ", "state": e, "utc": U}]  # noqa: E731
assert NH.kalshi(_g("in"))["1"]["per"] == {"2": {"MTL": .4, "CBJ": .3, "x": .3}} and "per" not in NH.kalshi(_g("pre"))["1"]
TM = {"7": {"loc": "Duke", "short": "Duke", "ab": "DUKE"}, "8": {"loc": "Kansas", "short": "Kansas", "ab": "KU"}}
prueba(CB, "KXNCAAMB", "26DEC29KUDUKE", "KU", "DUKE", lambda e: {"id": "1", "home": "7", "away": "8", "state": e, "utc": U}, lambda g: CB.kalshi([g], TM), "Kansas", "Duke")
print("✓ Kalshi: total por equipo en Colegial, NFL y NHL")
