#!/usr/bin/env python3
"""Marcador NBA rápido (VPS). Corre aparte del ciclo de cuotas para que el reloj no se atrase.

Cada ~5 s, con partido en juego, lee el marcador de ESPN y deja nba_marcador.json (menos de 2 KB):
  {"updated": iso, "marcador": {gid: {"s", "n", "p", "c", "h", "a", "qh", "qa"}}}
Lo arranca scripts/nfl/vivo_nfl.py. Sin partidos solo revisa cada minuto. Si cambia el código, se apaga y lo relanzan nuevo.

Uso: python3 scripts/marcador_nba.py /var/www/pickroll
"""
import json
import os
import sys
import time
from datetime import datetime, timedelta, timezone

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import update_data as U  # noqa: E402

OUT = sys.argv[1] if len(sys.argv) > 1 else "/var/www/pickroll"
FILE = os.path.join(OUT, "nba_marcador.json")
PID = "/tmp/pickroll-nba-marcador.pid"
CADA, LIBRE = 5, 60


def ya_corre():
    try:
        p = int(open(PID).read().strip())
        os.kill(p, 0)
        return p != os.getpid()
    except Exception:  # noqa: BLE001
        return False


def version():
    return [os.path.getmtime(os.path.join(AQUI, f)) for f in ("marcador_nba.py", "update_data.py")]


def partidos():
    with open(U.OUT_FILE, encoding="utf-8") as f:
        return [g for g in json.load(f).get("today", []) if g.get("id") and g.get("utc")]


def en_ventana(games, prev, now):
    """¿Hay algún partido entre 5 min antes de empezar y 5 h después, sin terminar?"""
    for g in games:
        t = datetime.strptime(g["utc"][:16], "%Y-%m-%dT%H:%M").replace(tzinfo=timezone.utc)
        if t - timedelta(minutes=5) <= now <= t + timedelta(hours=5) and (prev.get(g["id"]) or {}).get("s") != "post":
            return True
    return False


def vuelta(src, games, prev, now):
    M = U.marcador(src, games, now, {"marcador": prev})
    if M != prev or not os.path.exists(FILE) or time.time() - os.path.getmtime(FILE) > 20:
        tmp = FILE + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump({"updated": now.strftime("%Y-%m-%dT%H:%M:%SZ"), "marcador": M}, f, separators=(",", ":"))
        os.replace(tmp, FILE)
    return M


def main():
    if ya_corre():
        return
    with open(PID, "w") as f:
        f.write(str(os.getpid()))
    v0, src, prev, games, t_g = version(), U.EspnSource(), {}, [], 0
    U.log = lambda *a, **k: None
    while version() == v0:
        espera = LIBRE
        try:
            if time.time() - t_g > 60:
                games, t_g = partidos(), time.time()
            now = datetime.now(timezone.utc)
            if en_ventana(games, prev, now):
                prev, espera = vuelta(src, games, prev, now), CADA
        except Exception:  # noqa: BLE001  (un fallo de red no lo detiene)
            espera = CADA * 2
        time.sleep(espera)


if __name__ == "__main__":
    main()
