#!/usr/bin/env python3
"""Pick&Roll · básquet colegial en vivo (VPS) -> <salida>/cbb_vivo.json

Lo arranca vivo_nfl.py (así no hay que tocar el servicio) y corre aparte, para no atrasar NBA ni NFL:
  - marcador de todos los partidos con línea: cada 15 s en juego, cada 60 s si falta poco, cada 5 min si no
  - Kalshi: cada 45 s en juego, cada 5 min antes
  - análisis del descanso: se rehace en el medio tiempo y se congela al empezar la segunda mitad
  - registro para medir nuestro modelo contra Kalshi: una foto cada 4 min
Se apaga solo si cambia el código (vuelve a arrancar con lo nuevo) o tras 6 horas.
"""
import json, os, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import update_cbb as C  # noqa: E402
U, M = C.U, C.M
OUT_DIR = sys.argv[1] if len(sys.argv) > 1 else "/var/www/pickroll"
OUT = os.path.join(OUT_DIR, "cbb_vivo.json")
PID = "/tmp/pickroll-cbb-vivo.pid"
CAMPOS = ("state", "done", "sh", "sa", "period", "clock", "tname", "detail", "lq")


def save(path, data):
    tmp = path + ".tmp"
    with open(tmp, "w") as f:
        json.dump(data, f, separators=(",", ":"), ensure_ascii=False)
    os.replace(tmp, path)


_otras = {"nhl": 0, "fut": 0, "ten": 0}


def con_nhl(V):
    """La NHL (scripts/nhl/vivo_nhl.py) Kalshi de Fútbol (scripts/futbol/vivo_fut.py) y Tenis (scripts/tenis/vivo_ten.py) viajan dentro de este archivo: así el servidor web no necesita otra ruta. True si algo cambió."""
    ch = False
    for k in _otras:
        p = os.path.join(OUT_DIR, f".{k}_vivo.json")
        try:
            m = os.path.getmtime(p)
            if m == _otras[k] or time.time() - m > 12 * 3600:
                continue
            V[k] = json.load(open(p)); _otras[k] = m; ch = True
        except Exception:  # noqa: BLE001  (sin ellas, Colegial sigue igual)
            continue
    return ch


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


def segundos(g):
    """Segundos de tiempo normal que faltan."""
    if g["period"] <= 1:
        return 1200 + min(1200, reloj(g["clock"]) if g["clock"] else 1200)
    return min(1200, reloj(g["clock"])) if g["period"] == 2 else 0


def en_descanso(g):
    """Medio tiempo de verdad: ESPN a veces deja pegado el aviso con el reloj de la segunda mitad ya corriendo."""
    c = reloj(g["clock"])
    if 2 < c < 1200:
        return False
    return "HALFTIME" in (g["tname"] or "").upper() or bool(g["period"] == 1 and g["clock"] and c == 0)


def cerca(K, g):
    """Línea principal de Kalshi: (total, p de Más), (x: local por más de x, p)."""
    t = min(K.get("total") or [], key=lambda r: abs(r[1] - .5), default=None)
    s = [(r[1], r[2]) if r[0] == g["home"] else (-r[1], 1 - r[2]) for r in K.get("spread") or []]
    return t, min(s, key=lambda r: abs(r[1] - .5), default=None)


def base(m):
    """Total y hándicap de antes; sin línea, lo que esperaba el análisis."""
    return m.get("total") or m["exp"], m["spreadHome"] if m.get("spreadHome") is not None else -m["margin"]


def descanso(g, m, K):
    L, S = base(m)
    v = M.vivo(1200, g["sh"], g["sa"], L, S)
    t, s = cerca(K or {}, g)
    lt, ls = (t[0] if t else L), (s[0] if s else -S)
    # Al descanso la línea de Kalshi ya trae mucha información: se promedia con la nuestra
    T = .5 * v["T"] + .5 * t[0] if t else v["T"]; Mg = .5 * v["M"] + .5 * s[0] if s else v["M"]
    w = dict(v, T=T, M=Mg)
    pw, po, pc = M.gana(Mg, v["sdM"]), M.p_mas(w, lt), M.p_local_por(w, ls)
    # Valor: cuota 1.7 a 2.2 en Kalshi con 3 a 12 puntos de ventaja y dinero de verdad, siempre del mismo lado que el análisis
    val, K = None, K or {}
    def tv(o, p, kp, vol):
        nonlocal val
        if (vol is None or vol >= 2000) and 0 < kp < 1 and 1.7 <= 1 / kp <= 2.2 and .03 <= p - kp <= .12 and (not val or p - kp > val["p"] - val["kp"]):
            val = dict(o, p=round(p, 3), kp=round(kp, 3), odds=round(1 / kp, 2))
    for r in K.get("total") or []:
        p, k, o = M.p_mas(w, r[0]), r[1], po >= .5
        tv({"k": "T", "o": o, "x": r[0]}, p if o else 1 - p, k if o else 1 - k, r[2] if len(r) > 2 else None)
    for r in K.get("spread") or []:
        if r[0] not in (g["home"], g["away"]):
            continue
        x, k = (r[1], r[2]) if r[0] == g["home"] else (-r[1], 1 - r[2]); p, o = M.p_local_por(w, x), pc >= .5
        tv({"k": "H", "tm": g["home"] if o else g["away"], "x": -x if o else x}, p if o else 1 - p, k if o else 1 - k, r[3] if len(r) > 3 else None)
    k = (K.get("win") or {}).get(g["home"] if pw >= .5 else g["away"])
    if k:
        tv({"k": "G", "tm": g["home"] if pw >= .5 else g["away"]}, max(pw, 1 - pw), k, None)
    # Precio de Kalshi de cada selección (ganador, hándicap, total), para mostrar la cuota
    kp = [round(k, 3) if k else None, round(s[1] if pc >= .5 else 1 - s[1], 3) if s else None, round(t[1] if po >= .5 else 1 - t[1], 3) if t else None]
    return {"val": val, "kp": kp, "h": g["sh"], "a": g["sa"], "T": round(T, 1), "M": round(Mg, 1),
            "win": [g["home"] if pw >= .5 else g["away"], round(max(pw, 1 - pw), 3)],
            "tot": [lt, "o" if po >= .5 else "u", round(max(po, 1 - po), 3)],
            "sp": [g["home"] if pc >= .5 else g["away"], -ls if pc >= .5 else ls, round(max(pc, 1 - pc), 3)],
            "k": bool(t or s), "t": U.now_iso(), "eq": K.get("team")}


def main():
    if ya_corre():
        return
    open(PID, "w").write(str(os.getpid()))
    src = [os.path.join(HERE, f) for f in ("vivo_cbb.py", "update_cbb.py", "cbb_model.py", "cbb_params.json")]
    ver = [os.path.getmtime(f) for f in src]
    t0, tk, tr = time.time(), 0, 0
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
            now = time.time()
            juega = [g for g in by.values() if -6 * 3600 < C.ts(g["utc"]) - now < 3600 and not (V.get("games", {}).get(g["id"]) or {}).get("done")]
            if juega:
                espera = 60
                G = C.tablero(sorted({C.dia_et(C.ts(g["utc"])).strftime("%Y%m%d") for g in juega}), {})
                t = U.now_iso(); prevG = V.get("games") or {}
                out = {"updated": t, "games": {}, "half": V.get("half") or {}, "reg": V.get("reg") or {}, "kalshiUpdated": V.get("kalshiUpdated")}
                vivos = []
                for gid, b in by.items():
                    g = G.get(gid)
                    if not g:
                        if prevG.get(gid):
                            out["games"][gid] = prevG[gid]
                        continue
                    x = {k: g[k] for k in CAMPOS}; x["t"] = t
                    if g["state"] == "pre" and g["lines"]:
                        x["lines"] = g["lines"]
                    for k in ("kalshi", "kalshiLive"):
                        if (prevG.get(gid) or {}).get(k):
                            x[k] = prevG[gid][k]
                    out["games"][gid] = x
                    if g["state"] == "in":
                        vivos.append(g)
                if vivos:
                    espera = 15
                if now - tk > (45 if vivos else 300):
                    tk = now
                    kal = C.kalshi([dict(g, state=(G.get(g["id"]) or g)["state"]) for g in juega], {k: dict(v, loc=v.get("loc") or v["short"]) for k, v in B["teams"].items()})
                    if kal:
                        out["kalshiUpdated"] = U.now_iso()
                    for gid, k in kal.items():
                        if gid in out["games"] and out["games"][gid]["state"] in ("pre", "in"):
                            out["games"][gid]["kalshi" if out["games"][gid]["state"] == "pre" else "kalshiLive"] = dict(k, t=U.now_iso())
                for g in vivos:
                    h, gid = out["half"].get(g["id"]), g["id"]
                    med = en_descanso(g)
                    if med and not (h or {}).get("fijo"):
                        out["half"][gid] = descanso(g, by[gid]["model"], out["games"][gid].get("kalshiLive"))
                    elif h and g["period"] >= 2 and not med:
                        h["fijo"] = True
                if vivos and now - tr > 235:
                    tr = now
                    for g in vivos:
                        K = out["games"][g["id"]].get("kalshiLive")
                        if not K or g["period"] > 2:
                            continue
                        tt, ss = cerca(K, g)
                        out["reg"].setdefault(g["id"], []).append([t, round(segundos(g)), g["sh"], g["sa"], tt and tt[0], tt and tt[1], ss and ss[0], ss and ss[1], (K.get("win") or {}).get(g["home"])])
                lim = now - 50 * 60
                out["reg"] = {k: r for k, r in ((k, [r for r in v if C.ts(r[0]) > lim]) for k, v in out["reg"].items()) if r}
                out["half"] = {k: v for k, v in out["half"].items() if k in by}
                for k in _otras:
                    if V.get(k):
                        out[k] = V[k]
                con_nhl(out); save(OUT, out); V = out
            elif con_nhl(V):
                V.setdefault("games", {}); save(OUT, V)
        except Exception as e:  # noqa: BLE001  (un fallo no lo detiene)
            print("Colegial vivo:", type(e).__name__, e, flush=True)
        fin = time.time() + espera
        while time.time() < fin:                                 # mientras espera, publica lo nuevo de la NHL
            time.sleep(min(5, max(.1, fin - time.time())))
            if con_nhl(V):
                try:
                    V.setdefault("games", {}); save(OUT, V)
                except Exception as e:  # noqa: BLE001
                    print("Colegial + NHL:", type(e).__name__, e, flush=True)
    try:
        os.remove(PID)
    except OSError:
        pass


if __name__ == "__main__":
    main()
