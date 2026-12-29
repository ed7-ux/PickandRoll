"""Pick&Roll · Kalshi de Fútbol en vivo en la VPS -> <carpeta>/.fut_vivo.json (scripts/cbb/vivo_cbb.py lo publica dentro de cbb_vivo.json).

El marcador lo pide la app directo a ESPN; aquí se leen las cuotas de DraftKings y los precios de Kalshi mientras hay partidos y se hace el análisis de
medio tiempo, que se actualiza durante el descanso y queda fijo al empezar el 2º tiempo.
"""
import os, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import update_fut as C  # noqa: E402

OUT_DIR = sys.argv[1] if len(sys.argv) > 1 else "/var/www/pickroll"
OUT, PID = os.path.join(OUT_DIR, ".fut_vivo.json"), "/tmp/pickroll-fut-vivo.pid"


def ya_corre():
    try:
        p = int(open(PID).read().strip())
        if p == os.getpid():
            return False
        os.kill(p, 0); return True
    except Exception:  # noqa: BLE001
        return False


def en_juego(D, now):
    """Partidos entre 2 min antes de empezar y 2 h 15 min después, sin terminar"""
    return [g for g in D.get("games") or [] if g.get("state") != "post" and -120 <= now - C.ts(g["utc"]) <= 8100]


def en_descanso(g):
    return g["state"] == "in" and (g["tname"] or "").upper().endswith("HALFTIME")


def medios(D, G, K, H, t, dk=None):
    """H: {id: análisis de medio tiempo}. G: partidos en juego según el último archivo; K: precios de Kalshi."""
    por = {}
    for g in G:
        if g.get("model"):
            por.setdefault((g["lg"], g["utc"][:10].replace("-", "")), {})[g["id"]] = g
    for (lg, dia), L in por.items():
        for gid, x in C.tablero(lg, [dia], {}).items():
            if gid not in L:
                continue
            h = H.get(gid)
            if en_descanso(x) and not (h or {}).get("fijo"):
                e = C.resumen(lg, gid)["eq"]; ro = [(e.get(x[k]) or {}).get("ro") or 0 for k in ("home", "away")]; ti = [(e.get(x[k]) or {}).get("s") for k in ("home", "away")]; ti = ti if None not in ti and sum(ti) else [None, None]      # tiros del 1er tiempo
                H[gid] = dict(C.M.descanso(L[gid]["model"], x["sh"], x["sa"], ro, K.get(gid), ti), t=t, dk=(dk or {}).get(gid) or (h or {}).get("dk"), sp=(K.get(gid) or {}).get("sp"))      # con las cuotas de ese momento
            elif h and not h.get("fijo") and (x["state"] == "post" or x["period"] >= 2 and not en_descanso(x)):
                h["fijo"] = True
    ids = {g["id"] for g in D.get("games") or []}
    return {k: v for k, v in H.items() if k in ids}


def main():
    if ya_corre():
        return
    with open(PID, "w") as f:
        f.write(str(os.getpid()))
    src = [os.path.join(HERE, f) for f in ("vivo_fut.py", "update_fut.py", "fut_model.py")]; ver = [os.path.getmtime(f) for f in src]; t0 = time.time(); V = C.load(OUT, {})
    while time.time() - t0 < 6 * 3600:
        espera = 60
        try:
            if [os.path.getmtime(f) for f in src] != ver:
                break
            D = C.load(C.OUT, {}); G = en_juego(D, time.time())
            if G:
                k, espera, H, dk = {}, 20, V.get("half") or {}, C.dks_vivo(G)
                try:
                    k = C.kalshi(G, D["teams"], vivo=True)
                except Exception as e:  # noqa: BLE001  (sin Kalshi el medio tiempo sale igual)
                    print("Fútbol vivo: Kalshi", type(e).__name__, e, flush=True)
                try:
                    H = medios(D, G, k, H, C.U.now_iso(), dk)
                except Exception as e:  # noqa: BLE001
                    print("Fútbol vivo: medio tiempo", type(e).__name__, e, flush=True)
                if k or dk or V.get("dk") or H != (V.get("half") or {}):
                    V = {"updated": C.U.now_iso() if k else V.get("updated"), "games": k or V.get("games") or {}, "half": H, "dk": dk}
                    C.escribe(OUT, V)
        except OSError:
            break
        except Exception as e:  # noqa: BLE001  (un fallo no lo detiene)
            print("Fútbol vivo:", type(e).__name__, e, flush=True)
        time.sleep(espera)
    try:
        os.remove(PID)
    except OSError:
        pass


if __name__ == "__main__":
    main()
