"""Fotos de los tenistas que salen en data/tenis.json -> data/ten_fotos.json {número de ESPN: {t, f: [url, autor, licencia, página]}}

1) La de ESPN, si la tiene. 2) Si no, la foto libre de Wikimedia Commons del tenista con el MISMO nombre y fecha de nacimiento (con su crédito).
Los menores de edad se quedan con su bandera. Cada jugador se revisa cada 14 días.
"""
import importlib.util, json, os, sys, time
from datetime import datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
_s = importlib.util.spec_from_file_location("fotos_futbol", os.path.join(ROOT, "scripts", "futbol", "fotos.py")); F = importlib.util.module_from_spec(_s); _s.loader.exec_module(F)
OUT, DIAS, TOPE = os.path.join(ROOT, "data", "ten_fotos.json"), 14 * 86400, 200


def mayor(nac, hoy=None):
    """Ya cumplió 18 (sin fecha de nacimiento no se sabe: no)"""
    try:
        n = datetime.strptime(nac, "%Y-%m-%d"); h = hoy or datetime.now(timezone.utc); return (h.year - n.year - ((h.month, h.day) < (n.month, n.day))) >= 18
    except (TypeError, ValueError):
        return False


def main():
    import requests
    S = requests.Session(); S.headers.update(F.UA); t0 = time.time()
    try:
        B = json.load(open(OUT))
    except Exception:  # noqa: BLE001
        B = {}
    D = json.load(open(os.path.join(ROOT, "data", "tenis.json"))); J = {}; falta = {}
    for g in D["games"]:
        for p in (g["a"], g["b"]):
            if p.get("e") and time.time() - (B.get(p["e"]) or {}).get("t", 0) > DIAS:
                falta[p["e"]] = (g["tour"], p["n"])
    if not falta:
        return
    n = 0
    for i, (tour, nom) in list(falta.items())[:60]:
        if time.time() - t0 > TOPE:
            break
        try:
            a = S.get(f"https://sports.core.api.espn.com/v2/sports/tennis/leagues/{tour}/athletes/{i}", timeout=15); a.raise_for_status(); a = a.json(); nac = str(a.get("dateOfBirth") or "")[:10]
            if not mayor(nac):
                B[i] = {"t": int(time.time())}; n += 1; continue
            u = f"https://a.espncdn.com/i/headshots/tennis/players/full/{i}.png"; r = S.head(u, timeout=10)
            if r.status_code == 200 and str(r.headers.get("content-type") or "").startswith("image"):
                B[i] = {"t": int(time.time()), "f": [u]}; n += 1
            elif r.status_code in (403, 404):
                J[i] = {"n": a.get("displayName") or nom, "d": nac}
        except Exception as x:  # noqa: BLE001  (se intenta en la siguiente vuelta)
            print("   foto", nom, type(x).__name__)
        time.sleep(.2)
    if J:
        try:
            A = F.empareja(J, F.wikidata(S, J, "Q10833314")); C = F.commons(S, A.values()) if A else {}
            for i in J:
                B[i] = {"t": int(time.time()), **({"f": C[A[i]]} if C.get(A.get(i)) else {})}; n += 1
        except Exception as x:  # noqa: BLE001
            print("   fotos: Wikimedia", type(x).__name__, str(x)[:90])
    if n:
        json.dump(B, open(OUT + ".tmp", "w"), ensure_ascii=False, separators=(",", ":")); os.replace(OUT + ".tmp", OUT); print(f"   Fotos de Tenis: {sum('f' in B[i] for i in falta if i in B)} de {len(falta)}")


if __name__ == "__main__":
    sys.exit(main())
