"""Aciertos de la app en Props: al empezar cada partido se guarda, para cada jugador con línea de
DraftKings, el lado que marca la app (Más o Menos) en Puntos, Rebotes, Asistencias, Triples, P+R y P+R+A
(el mismo cálculo de la pestaña Props: core.js con Node). Al terminar se califican solas.

Archivo: data/aciertos.json
  {"updated": iso, "games": {gid: {"date", "utc", "home", "away", "done",
      "p": [[pid, k, línea, "o"/"u", prob, cuota, hizo, r], ...]}}}   r: 1 acertó · 0 falló · -1 no jugó
      "v": [[pid, k, línea, "o"/"u", prob, prob. de Kalshi, hizo, r, llevaba], ...]   lo que decía la app EN VIVO al medio tiempo
Se guardan 45 días.
"""
import json
import os
from datetime import timedelta, datetime

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
FILE = os.path.join(ROOT, "data", "aciertos.json")
COL = {"PTS": [1], "REB": [2], "AST": [3], "FG3M": [4], "PR": [1, 2], "PRA": [1, 2, 3]}


def _leer():
    try:
        with open(FILE, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {"games": {}}


def _guardar(data, now):
    data["updated"] = now.strftime("%Y-%m-%dT%H:%M:%SZ")
    with open(FILE, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))


def _calificar(rows, ps):
    """Pone "hizo" y el resultado (1 acertó, 0 falló, -1 no jugó) en las posiciones 6 y 7."""
    for row in rows:
        pid, k, line, side = row[0], row[1], row[2], row[3]
        r = ps.get(pid)
        extra = row[8:]
        if not r or r[0] <= 0:
            row[6:] = [None, -1] + extra
            continue
        v = sum(r[i] for i in COL[k])
        row[6:] = [v, 1 if (v > line if side == "o" else v < line) else 0] + extra


def en_vivo(live, cajas, now, log=print, data=None):
    """Al medio tiempo: guarda una vez por partido lo que dice la app en las props en vivo (las que siguen sin decidirse).
    cajas: {gid: {"ps": {pid: [MIN, PTS, REB, AST, 3PT, STL, BLK, PF]}, "h", "a"}}. Usa la línea de antes del partido."""
    propio = data is None
    data = _leer() if propio else data
    n = 0
    for gid, bx in cajas.items():
        x = (data.get("games") or {}).get(gid)
        if not x or x.get("v") or not x.get("p"):
            continue
        import corebridge
        rows = corebridge.call("propslive", dict(live or {}, _box=bx, _lin=[r[:3] for r in x["p"]], _casa=1), gid, now.strftime("%Y-%m-%dT%H:%M:%SZ"), log=log)
        if not rows or not rows.get("v"):
            continue
        if rows.get("w"):       # contra la línea de Kalshi del medio tiempo: [pid, k, línea, lado con ventaja, prob, Kalshi, hizo, r, llevaba]
            x["w"] = [r[:6] + [None, None, r[6]] for r in rows["w"]]
        rows = rows["v"]
        x["v"] = [[pid, k, ln, sd, p, pk, None, None, cur] for pid, k, ln, sd, p, pk, cur in rows]
        n += 1
        log(f"   aciertos en vivo: {len(rows)} props al medio tiempo de {x['away']} @ {x['home']}")
    if n and propio:
        _guardar(data, now)
    return n


def run(live, games, now, log=print):
    data = _leer()
    G = data.setdefault("games", {})
    changed = False
    # 1) guardar al empezar (hasta 90 min después), con las líneas finales antes del inicio
    for g in games:
        gid = g.get("id")
        if not gid or gid in G or not g.get("utc"):
            continue
        start = datetime.fromisoformat(g["utc"].replace("Z", "+00:00"))
        if not (start <= now <= start + timedelta(minutes=90)):
            continue
        import corebridge
        rows = corebridge.call("props", live, gid, now.strftime("%Y-%m-%dT%H:%M:%SZ"), log=log)
        if rows is None:
            log("   aciertos: núcleo no disponible, se intenta en la próxima revisión")
            continue
        G[gid] = {"date": (start - timedelta(hours=5)).strftime("%Y%m%d"), "utc": g["utc"],
                  "home": g["home"], "away": g["away"],
                  "p": [[x["pid"], x["k"], x["line"], x["side"], x["p"], x.get("odds")] for x in rows]}
        changed = True
        log(f"   aciertos: {len(rows)} props guardadas de {g['away']} @ {g['home']}")
    # 2) calificar: desde 2 h después del inicio, hasta 2 días
    from valor import _box
    for gid, x in G.items():
        if x.get("done") or not x.get("p"):
            continue
        start = datetime.fromisoformat(x["utc"].replace("Z", "+00:00"))
        if now < start + timedelta(hours=2) or now > start + timedelta(days=2):
            continue
        ps, done = _box(gid)
        if not done or ps is None:
            continue
        _calificar(x["p"], ps)
        _calificar(x.get("v") or [], ps)
        _calificar(x.get("w") or [], ps)
        x["done"] = True
        changed = True
        ok = sum(1 for r in x["p"] if r[7] == 1)
        n = sum(1 for r in x["p"] if r[7] in (0, 1))
        log(f"   aciertos: calificadas {x['away']} @ {x['home']} · {ok} de {n}")
    # Props en vivo del 22 al 25 de diciembre, reconstruidas con el historial de GitHub (antes no se guardaban)
    try:
        with open(os.path.join(ROOT, "data", "registro", "props_vivo_dic22-25.json"), encoding="utf-8") as f:
            for gid, rows in json.load(f).items():
                if gid in G and G[gid].get("done") and not G[gid].get("v"):
                    G[gid]["v"] = rows
                    changed = True
    except (OSError, ValueError):
        pass
    # Rendimiento de En vivo de los partidos anteriores al 26 de diciembre por la tarde (reconstruido igual)
    try:
        with open(os.path.join(ROOT, "data", "registro", "envivo_inicio.json"), encoding="utf-8") as f:
            for gid, y in json.load(f).items():
                if gid in G and not G[gid].get("fin"):
                    G[gid].update(y)
                    changed = True
    except (OSError, ValueError):
        pass
    import envivo
    changed = envivo.pendientes(G, now) or changed
    # 3) se guardan 45 días
    cut = (now - timedelta(days=45)).strftime("%Y%m%d")
    for gid in [k for k, v in G.items() if v.get("date", "99999999") < cut]:
        del G[gid]
        changed = True
    if changed:
        _guardar(data, now)
    return changed
