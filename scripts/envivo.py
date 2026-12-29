"""Rendimiento de la pestaña En vivo de la NBA: qué decía la app al terminar el 1er cuarto, en el medio tiempo y al terminar el 3º, y qué pasó.

Se guarda dentro de data/aciertos.json, en cada partido:
  "e": {"1": [...], "2": [...], "3": [...]}   cada pick: [mercado, lado, línea, prob, prob de Kalshi, r]   r: 1 acertó · 0 falló · 2 empate
  "fin": [visita, local] · "l": [total, hándicap del local] de antes del partido
  "q": [[q1..q4 visita], [q1..q4 local]]      puntos por cuarto (la app califica con esto el ganador de cada cuarto)
Mercados (core.js, nbaLive.picks): G ganador · H hándicap · T total · E puntos por equipo ("POR+" = Más, "POR-" = Menos).
"""
import json
import os

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
MAX = 720


def _seg(c):
    t = str(c or "0")
    try:
        if ":" in t:
            a, b = t.split(":")
            return int(float(a or 0)) * 60 + float(b or 0)
        return float(t)
    except ValueError:
        return 0.0


def momento(m):
    """Cuarto que acaba de terminar (1, 2 o 3) si el partido está en ese descanso; si no, None."""
    if not m or m.get("s") != "in":
        return None
    n, p, r = str(m.get("n") or ""), int(m.get("p") or 0), _seg(m.get("c"))
    if 2 < r < (300 if p > 4 else MAX):        # el reloj corre: ESPN dejó pegado «fin de cuarto» o «medio tiempo»
        return None
    if "HALFTIME" in n:
        return 2
    if "END_PERIOD" in n and p > 1 and r >= MAX:
        p -= 1
    elif not ("END_PERIOD" in n or r <= 0):
        return None
    return p if p in (1, 2, 3) else None


def calificar(p, hs, as_, home):
    k, lado, x = p[0], p[1], p[2]
    m, t = hs - as_, hs + as_
    if k == "G":
        d = m if lado == home else -m
    elif k == "H":
        d = (m if lado == home else -m) + x
    elif k == "T":
        d = t - x if lado == "o" else x - t
    else:
        pts = hs if lado[:-1] == home else as_
        d = pts - x if lado[-1] == "+" else x - pts
    return 2 if d == 0 else int(d > 0)


def _linea(x, live, gid):
    """Línea de antes del partido [total, hándicap del local]: con ella se calcula el ganador de cada cuarto."""
    L = (live.get("lines") or {}).get(gid) or {}
    if not x.get("l") and L.get("total") is not None and L.get("spreadHome") is not None:
        x["l"] = [L["total"], L["spreadHome"]]


def cerrar(x, hs, as_, qh, qa):
    x["fin"], x["q"] = [as_, hs], [qa or [], qh or []]
    for rows in (x.get("e") or {}).values():
        for r in rows:
            r[5] = calificar(r, hs, as_, x["home"])


def pendientes(G, now):
    """Respaldo: partidos que no se cerraron con el marcador en vivo se califican con el resultado del historial."""
    from datetime import datetime, timedelta
    falta = [k for k, x in G.items() if not x.get("fin") and now > datetime.fromisoformat(x["utc"].replace("Z", "+00:00")) + timedelta(hours=3)]
    if not falta:
        return False
    try:
        with open(os.path.join(ROOT, "data", "historial.json"), encoding="utf-8") as f:
            H = json.load(f).get("games") or {}
    except (OSError, ValueError):
        return False
    ch = False
    for gid in falta:
        h = H.get(gid) or {}
        r = h.get("res")
        if r and r.get("hs") is not None and r.get("as") is not None:
            _linea(G[gid], {"lines": {gid: h.get("lines") or {}}}, gid)
            q = r.get("q") or [[], []]
            cerrar(G[gid], r["hs"], r["as"], q[1], q[0])
            ch = True
    return ch


def run(live, res, now, log=print, data=None):
    """live: titulares.json · res: partidos de resultados.json (medio tiempo). Mientras dura el descanso se va actualizando."""
    import aciertos
    import corebridge
    propio = data is None
    data = aciertos._leer() if propio else data
    G, ch = data.get("games") or {}, False
    for gid, m in (live.get("marcador") or {}).items():
        x = G.get(gid)
        if not x:
            continue
        k = momento(m)
        if k:
            half = (res.get(gid) or {}).get("half") if k == 2 else None
            K = (live.get("kalshiLive") or {}).get(gid)
            if k == 2 and half and half.get("kal"):
                K = dict(half["kal"], team=half["kal"].get("team") or (K or {}).get("team") or [])     # la tarjeta del medio tiempo usa estas líneas
            rows = corebridge.call("envivo", dict(live, _e={"k": k, "h": m["h"], "a": m["a"], "half": half, "K": K}), gid,
                                   now.strftime("%Y-%m-%dT%H:%M:%SZ"), log=log)
            if rows:
                _linea(x, live, gid)
                x.setdefault("e", {})[str(k)] = [r + [None] for r in rows]
                ch = True
        elif m.get("s") == "post" and not x.get("fin"):
            _linea(x, live, gid)
            cerrar(x, m["h"], m["a"], m.get("qh"), m.get("qa"))
            ch = True
            log(f"   en vivo: calificado {x['away']} @ {x['home']}")
    if ch and propio:
        aciertos._guardar(data, now)
    return ch
