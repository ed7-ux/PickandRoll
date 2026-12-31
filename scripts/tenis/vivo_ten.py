"""Pick&Roll · Tenis en vivo en la VPS -> <carpeta>/.ten_vivo.json (scripts/cbb/vivo_cbb.py lo publica dentro de cbb_vivo.json).

{updated, games: {id: {state, done, tname, s, w, v: lo que sale en ese momento, pt: puntos del juego, sv: quién saca}}, sets: {id: {n: análisis al terminar el set n}}}
El análisis de cada set se actualiza durante el cambio de set y queda fijo con el primer juego del siguiente.
"""
import os, sys, time
from datetime import datetime, timedelta, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import update_ten as C  # noqa: E402

OUT_DIR = sys.argv[1] if len(sys.argv) > 1 else "/var/www/pickroll"
OUT, PID = os.path.join(OUT_DIR, ".ten_vivo.json"), "/tmp/pickroll-ten-vivo.pid"


def ya_corre():
    try:
        p = int(open(PID).read().strip())
        if p == os.getpid():
            return False
        os.kill(p, 0); return True
    except Exception:  # noqa: BLE001
        return False


def cerca(D, now):
    """Partidos que pueden estar en juego: la hora de tenis es aproximada (esperan a que termine el anterior)"""
    return [g for g in D.get("games") or [] if g.get("model") and not g.get("done") and -1800 <= now - C.ts(g["utc"]) <= 30 * 3600]


def sigue(ant, x):
    """El marcador nunca retrocede"""
    f = lambda q: (2 if q["state"] == "post" else 1 if q["state"] == "in" else 0, sum(sum(z) > 0 for z in q["s"]), sum(map(sum, q["s"])))  # noqa: E731
    return not ant or f(x) >= f(ant)


def vuelta(D, V, T, K, t, KV=None):
    """Actualiza V con el marcador T (tablero de ESPN), el de Kalshi KV (con puntos y saque; manda si lo hay) y los precios K"""
    G, S = {}, V.setdefault("sets", {}); viejo = V.get("games") or {}
    for g in D.get("games") or []:
        x = T.get(g["id"]); k = (KV or {}).get(g.get("km")); pt = sv = None
        if k and k["state"] != "pre" and k["ids"][0] in (g.get("kid") or []):
            k = k if k["ids"][0] == g["kid"][0] else C.voltea(k); z = dict(k, a=g["a"], b=g["b"])
            if not x or not (x["state"] == "post" and k["state"] == "in") and sum(map(sum, k["s"])) >= sum(map(sum, x["s"])) - 1:
                x, pt, sv = z, k.get("pt"), k.get("sv")
        if not x or not g.get("model") or x["state"] == "pre":
            continue
        # el orden de los jugadores se queda como en el análisis
        if x["a"]["i"] != g["a"]["i"]:
            x = dict(x, a=x["b"], b=x["a"], s=[q[::-1] for q in x["s"]], w=None if x["w"] is None else 1 - x["w"])
        r = {k: x[k] for k in ("state", "done", "tname", "s", "w")}
        if not sigue(viejo.get(g["id"]), r):
            G[g["id"]] = viejo[g["id"]]; continue
        y = dict(g, s=x["s"]); v = C.momento(y, g["model"], K.get(g["id"]), pt, sv) if x["state"] == "in" else None
        if v:
            r["v"] = v
        if pt and x["state"] == "in":
            r["pt"], r["sv"] = pt, sv
        G[g["id"]] = r; h = S.setdefault(g["id"], {}); fin = [q for q in x["s"] if tuple(q) in C.M.FIN]; n = len(fin); jugando = len(x["s"]) > n and sum(x["s"][n]) > 0
        for k, q in h.items():
            if int(k) < n or jugando or x["state"] == "post":
                q["fijo"] = True
        if v and n and not jugando and not (h.get(str(n)) or {}).get("fijo"):
            h[str(n)] = dict(v, t=t, s=[list(q) for q in fin])
        if not h:
            S.pop(g["id"])
    ids = {g["id"] for g in D.get("games") or []}
    V["games"], V["sets"] = G, {k: v for k, v in S.items() if k in ids}


def main():
    if ya_corre():
        return
    with open(PID, "w") as f:
        f.write(str(os.getpid()))
    src = [os.path.join(HERE, f) for f in ("vivo_ten.py", "update_ten.py", "ten_model.py")]; ver = [os.path.getmtime(f) for f in src]; t0 = time.time(); V = C.load(OUT, {}); K, tk = {}, 0
    while time.time() - t0 < 6 * 3600:
        espera = 90
        try:
            if [os.path.getmtime(f) for f in src] != ver:
                break
            D = C.load(C.OUT, {}); L = cerca(D, time.time())
            if L:
                espera = 20; hoy = datetime.now(timezone.utc); T = C.tablero([hoy.strftime("%Y%m%d")], sorted({g["tour"] for g in L if g["id"][0] != "k"})); KV = C.en_vivo_k([g["km"] for g in L if g.get("km")]); vivos = [g for g in L if "in" in ((T.get(g["id"]) or {}).get("state"), (KV.get(g.get("km")) or {}).get("state"))]
                if not vivos:
                    espera = 60
                elif time.time() - tk > 45:
                    tk = time.time()
                    try:
                        K = C.precios(vivos)
                    except Exception as e:  # noqa: BLE001  (sin Kalshi todo sale igual)
                        K = {}; print("Tenis vivo: Kalshi", type(e).__name__, e, flush=True)
                if T or KV:
                    vuelta(D, V, T, K if time.time() - tk < 180 else {}, C.U.now_iso(), KV); V["updated"] = C.U.now_iso(); C.escribe(OUT, V)
        except OSError:
            break
        except Exception as e:  # noqa: BLE001  (un fallo no lo detiene)
            print("Tenis vivo:", type(e).__name__, e, flush=True)
        time.sleep(espera)
    try:
        os.remove(PID)
    except OSError:
        pass


if __name__ == "__main__":
    main()
