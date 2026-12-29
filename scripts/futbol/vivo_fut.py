"""Pick&Roll · Kalshi de Fútbol en vivo en la VPS -> <carpeta>/.fut_vivo.json (scripts/cbb/vivo_cbb.py lo publica dentro de cbb_vivo.json).

El marcador lo pide la app directo a ESPN; aquí solo se leen los precios de Kalshi mientras hay partidos.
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


def main():
    if ya_corre():
        return
    with open(PID, "w") as f:
        f.write(str(os.getpid()))
    src = [os.path.join(HERE, f) for f in ("vivo_fut.py", "update_fut.py", "fut_model.py")]; ver = [os.path.getmtime(f) for f in src]; t0 = time.time()
    while time.time() - t0 < 6 * 3600:
        espera = 60
        try:
            if [os.path.getmtime(f) for f in src] != ver:
                break
            D = C.load(C.OUT, {}); G = en_juego(D, time.time())
            if G:
                k = C.kalshi(G, D["teams"]); espera = 25
                if k:
                    C.escribe(OUT, {"updated": C.U.now_iso(), "games": k})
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
