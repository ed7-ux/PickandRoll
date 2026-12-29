"""Pick&Roll · Fútbol (estudio): baja los tiros de cada partido con su minuto, para medir si ayudan al análisis del medio tiempo. La app no usa nada de esto.

Uso: python3 bajar_tiros.py eng.1 20250801-20260531,20260801-20261229 salida.json.gz
"""
import gzip, json, sys
from concurrent.futures import ThreadPoolExecutor

import bajar_historial as B


def tiros(i):
    s = B.get(f"{B.SITE}/summary?event={i}&lang=en") or {}
    c = ((s.get("header") or {}).get("competitions") or [{}])[0]
    if not ((c.get("status") or {}).get("type") or {}).get("completed"):
        return None
    id_ = {n: x["team"]["id"] for x in c["competitors"] for n in (x["team"].get("displayName"), x["team"].get("name"), x["team"].get("shortDisplayName")) if n}; out = []
    for x in s.get("commentary") or []:
        p = x.get("play") or {}; t = (p.get("type") or {}).get("type") or ""
        if "shot" in t or "goal" in t or "penalty" in t or "red" in t:
            q = p.get("team") or {}; out.append([(p.get("period") or {}).get("number"), (p.get("clock") or {}).get("value"), q.get("id") or id_.get(q.get("displayName")) or q.get("displayName"), t, (x.get("text") or "")[:170]])
    return {"id": i, "n": len(s.get("commentary") or []), "t": out}


def main():
    I = B.ids(); print(len(I), "partidos", flush=True)
    def uno(i):
        try:
            return tiros(i)
        except Exception as e:  # noqa: BLE001
            print(i, type(e).__name__, e); return None
    with ThreadPoolExecutor(6) as ex:
        G = [r for r in ex.map(uno, I) if r]
    with gzip.open(B.SALIDA, "wt", encoding="utf-8") as f:
        json.dump(G, f, separators=(",", ":"), ensure_ascii=False)
    print(len(G), "terminados ·", sum(1 for g in G if g["t"]), "con tiros por minuto")


if __name__ == "__main__":
    main()
