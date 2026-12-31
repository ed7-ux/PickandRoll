#!/usr/bin/env python3
"""Marcador NBA rápido (VPS). Corre aparte del ciclo de cuotas para que el reloj no se atrase.

Cada ~5 s, con partido en juego, lee el marcador de ESPN y deja nba_marcador.json (menos de 2 KB):
  {"updated": iso, "marcador": {gid: {"s", "n", "p", "c", "h", "a", "qh", "qa"}}, "ligas": {"t": iso, "nba", "nfl", "nhl", "cbb", "fut", "ten"}}
"ligas" = cuántos partidos hay en vivo en cada una (el punto rojo de los botones de la app); se escribe también sin NBA.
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
ULT = [0]                                                        # última escritura del marcador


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


def lee(nombre):
    try:
        with open(os.path.join(OUT, nombre), encoding="utf-8") as f:
            return json.load(f)
    except Exception:  # noqa: BLE001
        return {}


def en_vivo(d, now):
    """Partidos en juego de un archivo en vivo; si el archivo se quedó viejo (más de 10 min), ninguno."""
    try:
        t = datetime.strptime(d["updated"][:19], "%Y-%m-%dT%H:%M:%S").replace(tzinfo=timezone.utc)
        return sum(g.get("state") == "in" for g in (d.get("games") or {}).values()) if now - t < timedelta(minutes=10) else 0
    except Exception:  # noqa: BLE001
        return 0


def futbol(now):
    """Fútbol no tiene marcador en la VPS: cuenta los que empezaron hace menos de 2 h y no aparecen terminados."""
    try:
        with open(os.path.join(os.path.dirname(U.OUT_FILE), "futbol.json"), encoding="utf-8") as f:
            G = json.load(f)["games"]
        return sum(g.get("state") != "post" and 0 <= (now - datetime.strptime(g["utc"][:16], "%Y-%m-%dT%H:%M").replace(tzinfo=timezone.utc)).total_seconds() < 6900 for g in G)
    except Exception:  # noqa: BLE001
        return 0


def ligas(M, now):
    c = lee("cbb_vivo.json")
    return {"nba": sum(m.get("s") == "in" for m in M.values()), "nfl": en_vivo(lee("nfl_vivo.json"), now), "nhl": en_vivo(c.get("nhl") or {}, now), "cbb": en_vivo(c, now), "fut": futbol(now), "ten": en_vivo(c.get("ten") or {}, now)}


def escribe(d):
    tmp = FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(d, f, separators=(",", ":"))
    os.replace(tmp, FILE)


def pon_ligas(M, now):
    """Actualiza solo "ligas", sin tocar la hora del marcador de la NBA."""
    d = lee("nba_marcador.json"); d.setdefault("updated", "2000-01-01T00:00:00Z"); d.setdefault("marcador", {})
    d["ligas"] = dict(ligas(M, now), t=now.strftime("%Y-%m-%dT%H:%M:%SZ")); escribe(d)


def vuelta(src, games, prev, now):
    M = U.marcador(src, games, now, {"marcador": prev})
    if M != prev or not os.path.exists(FILE) or now.timestamp() - ULT[0] > 20:
        d = {"updated": now.strftime("%Y-%m-%dT%H:%M:%SZ"), "marcador": M}; L = lee("nba_marcador.json").get("ligas")
        if L:
            d["ligas"] = L
        escribe(d); ULT[0] = now.timestamp()
    return M


def main():
    if ya_corre():
        return
    with open(PID, "w") as f:
        f.write(str(os.getpid()))
    v0, src, prev, games, t_g, t_l = version(), U.EspnSource(), {}, [], 0, 0
    U.log = lambda *a, **k: None
    while version() == v0:
        espera = LIBRE
        try:
            if time.time() - t_g > 60:
                games, t_g = partidos(), time.time()
            now = datetime.now(timezone.utc)
            if en_ventana(games, prev, now):
                prev, espera = vuelta(src, games, prev, now), CADA
            else:
                prev = {k: m for k, m in prev.items() if m.get("s") != "in"}
            if time.time() - t_l > 45:
                pon_ligas(prev, now); t_l = time.time()
        except Exception:  # noqa: BLE001  (un fallo de red no lo detiene)
            espera = CADA * 2
        time.sleep(espera)


if __name__ == "__main__":
    main()
