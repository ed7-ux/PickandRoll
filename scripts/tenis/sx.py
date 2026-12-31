"""Pick&Roll · Tenis: cuotas de SX Bet (casa donde los usuarios se apuestan entre sí). Solo lectura.

Llena lo que Kalshi no abrió: ganador de cada set, hándicap y total de juegos. La clave SX_API_KEY vive en los secretos de GitHub
(permiso: solo leer cuotas) y nunca se escribe en los registros. Sin clave, o si SX Bet falla, todo sigue como antes.
"""
import json, os, re, time, urllib.request

API, MIN_DINERO = "https://api.sx.bet", 50                      # menos de 50 USD disponibles en algún lado: el precio no es de fiar
TIPO = {52: "win", 202: "1", 203: "2", 201: "sp", 166: "total"}
_c = {"t": 0, "L": []}


def _pide(ruta, clave=None):
    q = urllib.request.Request(API + ruta, headers={"User-Agent": "PickandRoll", **({"x-sx-api-key": clave} if clave else {})})
    with urllib.request.urlopen(q, timeout=20) as r:
        return json.load(r).get("data") or {}


def mercados():
    """[(mercado, [cuota del primero, cuota del segundo])] con precio en los dos lados; se lee cada 10 min como mucho"""
    clave = os.environ.get("SX_API_KEY", "").strip()
    if not clave:
        return []
    if time.time() - _c["t"] > 600:
        M, sig = [], ""
        for _ in range(15):
            d = _pide("/markets/active?sportIds=6&pageSize=100" + (f"&paginationKey={sig}" if sig else "")); M += d.get("markets") or []; sig = d.get("nextKey")
            if not sig:
                break
        M = [m for m in M if m.get("type") in TIPO and (m["type"] not in (201, 166) or (m.get("line") or 0) % 1 == .5)]; P = {}
        for i in range(0, len(M), 100):
            for x in _pide("/orders-v3/odds/best?showTakerPerspective=true&marketHashes=" + ",".join(m["marketHash"] for m in M[i:i + 100]), clave).get("bestOdds") or []:
                P[x["marketHash"]] = x
            time.sleep(.6)
        L = []
        for m in M:
            c = [cuota((P.get(m["marketHash"]) or {}).get(k)) for k in ("outcomeOne", "outcomeTwo")]
            if all(c) and .97 < 1 / c[0] + 1 / c[1] < 1.15:
                L.append((m, c))
        _c.update(t=time.time(), L=L, h=time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()))
    return _c["L"]


def cuota(o):
    """Lo que paga hoy ese lado, o None si no hay dinero suficiente"""
    if not o or int(o.get("size") or 0) < MIN_DINERO * 1e6:
        return None
    p = int(o["percentageOdds"]) / 1e20
    return round(1 / p, 3) if .02 < p < .98 else None


def leer(L, g, mismo):
    """Lo mismo que kalshi() para un partido, más q: las cuotas tal cual, [la de a (o Más), la de b (o Menos)]"""
    o, q = {}, {}
    for m, c in L:
        n = m.get("teamOneName") or "", m.get("teamTwoName") or ""; t = TIPO[m["type"]]
        es = 0 if mismo(n[0], g["a"]) and mismo(n[1], g["b"]) else 1 if mismo(n[0], g["b"]) and mismo(n[1], g["a"]) else None
        if es is None:
            continue
        uno = m.get("outcomeOneName") or ""; p = (1 / c[0]) / (1 / c[0] + 1 / c[1])
        if t == "total":
            if uno.lower().startswith("over"):
                o.setdefault(t, []).append([m["line"], round(p, 3), 0]); q.setdefault(t, {})[str(float(m["line"]))] = c
            continue
        if not uno.startswith(n[0]):                            # el primer lado debe ser el primer jugador
            continue
        p, d = (p, c) if es == 0 else (1 - p, c[::-1]); p = round(p, 3)
        if t == "sp":                                          # el primero da o recibe L juegos: cubre si su diferencia + L > 0
            x = float(-m["line"] if es == 0 else m["line"]); o.setdefault(t, []).append([x, p, 0]); q.setdefault(t, {})[str(x)] = d
        elif t == "win":
            o[t], q[t] = p, d
        else:
            o.setdefault("set", {})[t] = p; q.setdefault("set", {})[t] = d
    for k in ("total", "sp"):
        if k in o:
            o[k] = sorted(sorted(o[k], key=lambda r: abs(r[1] - .5))[:6])
    return o, q
