"""Pick&Roll · NHL en vivo en la VPS -> <carpeta>/.nhl_vivo.json (scripts/cbb/vivo_cbb.py lo publica dentro de cbb_vivo.json).

Marcador, tiros, power play, porteros y Kalshi durante los partidos, y el análisis de los dos descansos.
Lo lanza scripts/nfl/vivo_nfl.py y sigue solo; se reinicia cuando cambia el código.
"""
import os, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import update_nhl as C  # noqa: E402
import nhl_model as M  # noqa: E402

U = C.U
OUT_DIR = sys.argv[1] if len(sys.argv) > 1 else "/var/www/pickroll"
OUT = os.path.join(OUT_DIR, ".nhl_vivo.json")
PID = "/tmp/pickroll-nhl-vivo.pid"
CAMPOS = ("state", "done", "sh", "sa", "period", "clock", "tname", "detail", "lq")


def ya_corre():
    try:
        p = int(open(PID).read().strip())
        if p == os.getpid():
            return False
        os.kill(p, 0); return True
    except Exception:  # noqa: BLE001
        return False


def reloj(c):
    c = str(c or "").strip()
    try:
        if ":" in c:
            a, b = c.split(":"); return float(a or 0) * 60 + float(b or 0)
        return float(c or 0)
    except ValueError:
        return 0.0


def sentido(x, o):
    """El reloj de hockey puede contar hacia arriba o hacia abajo: se ve comparando dos lecturas del mismo periodo. +: sube, −: baja."""
    v = (o or {}).get("sb") or 0
    if o and o.get("state") == x["state"] == "in" and o.get("period") == x["period"]:
        d = reloj(x["clock"]) - reloj(o.get("clock"))
        if 2 <= abs(d) <= 240:
            v = max(-3, min(3, v + (1 if d > 0 else -1)))
    return v


def en_descanso(g):
    """Descanso de verdad después del 1er o 2º periodo (no el corte antes de la prórroga)."""
    n = (g["tname"] or "").upper()
    return g["period"] in (1, 2) and ("END_PERIOD" in n or "INTERMISSION" in n or "HALFTIME" in n)


def faltan(g, sb):
    """Segundos de tiempo normal que faltan."""
    if g["period"] > 3:
        return 0
    c = min(1200, reloj(g["clock"])); c = 1200 - c if sb > 0 else c
    return (3 - max(1, g["period"])) * 1200 + (0 if en_descanso(g) else c)


def jugada_pp(j, home_id):
    """Quién tiene un jugador más, según las últimas jugadas de ESPN: "h", "a" o None."""
    for p in reversed(j.get("plays") or []):
        s = str((p.get("strength") or {}).get("abbreviation") or "").lower(); t = str((p.get("team") or {}).get("id") or "")
        if not s or not t:
            continue
        if "power" in s:
            return "h" if t == home_id else "a"
        if "short" in s:
            return "a" if t == home_id else "h"
        return None
    return None


def main():
    if ya_corre():
        return
    with open(PID, "w") as f:
        f.write(str(os.getpid()))
    src = [os.path.join(HERE, f) for f in ("vivo_nhl.py", "update_nhl.py", "nhl_model.py", "nhl_params.json")]
    ver = [os.path.getmtime(f) for f in src]
    t0, tk, tr, tb = time.time(), 0, 0, 0
    V = C.load(OUT, {})
    while time.time() - t0 < 6 * 3600:
        try:
            if [os.path.getmtime(f) for f in src] != ver:
                break
        except OSError:
            break
        espera = 300
        try:
            B = C.load(C.OUT, {}); by = {g["id"]: g for g in B.get("games") or [] if g.get("model")}
            now = time.time(); prevG = V.get("games") or {}
            juega = [g for g in by.values() if -6 * 3600 < C.ts(g["utc"]) - now < 3600 and not (prevG.get(g["id"]) or {}).get("done")]
            if juega:
                espera = 60
                G = C.tablero(sorted({C.dia_et(C.ts(g["utc"])).strftime("%Y%m%d") for g in juega}), {})
                t = U.now_iso(); out = {"updated": t, "games": {}, "half": V.get("half") or {}, "reg": V.get("reg") or {}, "kalshiUpdated": V.get("kalshiUpdated")}
                vivos = []
                for gid in by:
                    g = G.get(gid); o = prevG.get(gid)
                    if not g:
                        if o:
                            out["games"][gid] = o
                        continue
                    x = {k: g[k] for k in CAMPOS}; x["t"] = t; x["sb"] = sentido(x, o)
                    if g["state"] == "pre":
                        x.update({k: g[k] for k in ("lines", "gk") if g[k]})
                    for k in ("kalshi", "kalshiLive", "box", "ppl"):
                        if (o or {}).get(k):
                            x[k] = o[k]
                    out["games"][gid] = x
                    if g["state"] == "in":
                        vivos.append(g)
                if vivos:
                    espera = 15
                if now - tk > (45 if vivos else 300):
                    tk = now
                    kal = C.kalshi([dict(g, state=(G.get(g["id"]) or g)["state"]) for g in juega])
                    if kal:
                        out["kalshiUpdated"] = U.now_iso()
                    for gid, k in kal.items():
                        e = out["games"].get(gid)
                        if e and e["state"] in ("pre", "in"):
                            e["kalshi" if e["state"] == "pre" else "kalshiLive"] = dict(k, t=U.now_iso())
                if vivos and now - tb > 40:                          # tiros, power play y porteros
                    tb = now
                    for g in vivos:
                        j = U.get(f"{C.SITE}/summary?event={g['id']}", tries=1, timeout=12) or {}; b = C.de_caja(j)
                        if b:
                            hid = next((str((x.get("team") or {}).get("id")) for x in (j.get("boxscore") or {}).get("teams") or [] if x.get("homeAway") == "home"), "")
                            out["games"][g["id"]].update(box=b, ppl=jugada_pp(j, hid))
                for g in vivos:
                    h, e = out["half"].setdefault(g["id"], {}), out["games"][g["id"]]; med = en_descanso(g); m = by[g["id"]]
                    if med and not (h.get(str(g["period"])) or {}).get("fijo"):
                        k = e.get("kalshiLive"); k = k if k and now - C.ts(k["t"]) < 240 else None
                        h[str(g["period"])] = dict(M.descanso(m["model"], m["home"], m["away"], g["sh"], g["sa"], g["period"], k, m.get("lines") or {}), t=t, eq=(k or {}).get("team"))
                    for p in ("1", "2"):
                        if p in h and (g["period"] > int(p)):
                            h[p]["fijo"] = True
                if vivos and now - tr > 235:
                    tr = now
                    for g in vivos:
                        K = out["games"][g["id"]].get("kalshiLive")
                        if K and g["period"] <= 3:
                            a, s = M.lineas(K, g["home"])
                            out["reg"].setdefault(g["id"], []).append([t, round(faltan(g, out["games"][g["id"]]["sb"])), g["sh"], g["sa"], a and a[0], a and a[1], s and s[0], s and s[1], (K.get("win") or {}).get(g["home"])])
                lim = now - 50 * 60
                out["reg"] = {k: r for k, r in ((k, [r for r in v if C.ts(r[0]) > lim]) for k, v in out["reg"].items()) if r}
                out["half"] = {k: v for k, v in out["half"].items() if k in by and v}
                C.escribe(OUT, out); V = out
        except Exception as e:  # noqa: BLE001  (un fallo no lo detiene)
            print("NHL vivo:", type(e).__name__, e, flush=True)
        time.sleep(espera)
    try:
        os.remove(PID)
    except OSError:
        pass


if __name__ == "__main__":
    main()
