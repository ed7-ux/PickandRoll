"""Baja UNA VEZ las líneas de props de temporadas pasadas (ESPN) para probar la fórmula. No lo usa la app.
Uso: python scripts/nfl/bajar_lineas.py 2026 salida.json
Salida: {id del partido: [[atleta, estadística, línea, línea de apertura, cuota Más, cuota Menos, apertura Más, apertura Menos, hora], ...]}"""
import csv
import io
import json
import re
import sys
from concurrent.futures import ThreadPoolExecutor

import requests

sys.path.insert(0, __file__.rsplit("/", 1)[0])
import update_nfl as U  # noqa: E402

JUEGOS = "https://github.com/nflverse/nflverse-data/releases/download/schedules/games.csv"


def dec(x):
    try:
        return round(float((x or {}).get("decimal") or (x or {}).get("value")), 3)
    except (TypeError, ValueError, AttributeError):
        return None


def partido(eid):
    for casa in ("100", "58"):
        items, page = [], 1
        while page <= 12:
            j = U.get(f"{U.CORE}/events/{eid}/competitions/{eid}/odds/{casa}/propBets?limit=1000&page={page}", tries=2) or {}
            items += j.get("items") or []
            if page >= int(j.get("pageCount") or 1):
                break
            page += 1
        F = {}
        for it in items:
            k = U.PROP_MAP.get(re.sub(r"\s*\(incl\. overtime\)", "", (it.get("type") or {}).get("name", "")).strip())
            m = re.search(r"/athletes/(\d+)", (it.get("athlete") or {}).get("$ref", ""))
            if not k or not m:
                continue
            c, o = it.get("current") or {}, it.get("open") or {}
            try:
                x = float((c.get("target") or {}).get("value"))
            except (TypeError, ValueError):
                continue
            cu = [dec(c.get("over")), dec(c.get("under")), dec(o.get("over")), dec(o.get("under"))]
            if casa == "58" and not any(cu):
                continue                                  # líneas alternas sin cuota
            r = F.setdefault((m.group(1), k, x), [int(m.group(1)), k, x, (o.get("target") or {}).get("value"), None, None, None, None, it.get("lastUpdated")])
            for i, v in enumerate(cu):
                r[4 + i] = r[4 + i] if v is None else v
        if F:
            return eid, casa, list(F.values())
    return eid, None, []


if __name__ == "__main__":
    temp, sal = sys.argv[1:3]
    G = [g["espn"] for g in csv.DictReader(io.StringIO(requests.get(JUEGOS, timeout=60).text)) if g["season"] == temp and g["home_score"] and g["espn"]]
    with ThreadPoolExecutor(4) as ex:
        R = {e: {"casa": c, "p": p} for e, c, p in ex.map(partido, G) if p}
    json.dump(R, open(sal, "w"), separators=(",", ":"))
    print(temp, "partidos", len(G), "con líneas", len(R), "líneas", sum(len(x["p"]) for x in R.values()))
