"""Pick&Roll · Colegial (estudio): baja lo que pasó en el 1er tiempo de cada partido pasado (tiros, triples, tiros libres, pérdidas, rebotes y faltas de cada jugador)
con su línea de antes, para medir si ayuda al análisis del medio tiempo. La app no usa nada de esto.

Uso: python3 bajar_mitad.py 20251103-20260407,20261102-20261229 salida.json.gz
"""
import gzip, json, sys, time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from urllib.error import HTTPError
from urllib.request import Request, urlopen

SITE = "https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball"


def get(u, n=4):
    for i in range(n):
        try:
            with urlopen(Request(u, headers={"User-Agent": "Mozilla/5.0"}), timeout=40) as r:
                return json.load(r)
        except HTTPError as e:
            if e.code in (400, 404):
                return None
        except Exception:  # noqa: BLE001
            pass
        time.sleep(1.5 * (i + 1))
    return None


def partidos(rangos):
    out = {}
    for r in rangos.split(","):
        a, b = (datetime.strptime(x, "%Y%m%d") for x in r.split("-"))
        for i in range((b - a).days + 1):
            d = (a + timedelta(days=i)).strftime("%Y%m%d")
            for e in (get(f"{SITE}/scoreboard?dates={d}&groups=50&limit=500") or {}).get("events") or []:
                c = e["competitions"][0]
                if ((c.get("status") or {}).get("type") or {}).get("completed"):
                    out[e["id"]] = d
    return out


def uno(x):
    i, d = x
    try:
        s = get(f"{SITE}/summary?event={i}") or {}; c = s["header"]["competitions"][0]; o = {"id": i, "d": d, "n": bool(c.get("neutralSite")), "t": {}, "l": []}
        for z in c["competitors"]:
            o["t"][z["homeAway"]] = {"i": z["team"]["id"], "q": [int(float(q.get("displayValue") or q.get("value") or 0)) for q in z.get("linescores") or []], "c": Counter(), "f": Counter()}
        por = {t["i"]: t for t in o["t"].values()}
        for p in s.get("plays") or []:
            t = por.get(str((p.get("team") or {}).get("id")))
            if (p.get("period") or {}).get("number") != 1 or not t:
                continue
            ty = str((p.get("type") or {}).get("text") or ""); tx = str(p.get("text") or "").lower()
            t["c"]["|".join((ty, "1" if p.get("scoringPlay") else "0", "3" if "three point" in tx or p.get("pointsAttempted") == 3 else ""))] += 1
            if "foul" in ty.lower() or "foul" in tx:
                a = [((q.get("athlete") or {}).get("id")) for q in p.get("participants") or []]
                t["f"][str(a[0] if a else tx)] += 1
        for q in s.get("pickcenter") or []:
            o["l"].append([(q.get("provider") or {}).get("name"), q.get("overUnder"), q.get("spread")])
        for t in o["t"].values():
            t["f"] = sorted(t["f"].values(), reverse=True)
        return o
    except Exception as e:  # noqa: BLE001
        print(i, type(e).__name__, e); return None


def main():
    P = partidos(sys.argv[1]); print(len(P), "partidos", flush=True)
    with ThreadPoolExecutor(8) as ex:
        G = [r for r in ex.map(uno, P.items()) if r]
    with gzip.open(sys.argv[2], "wt", encoding="utf-8") as f:
        json.dump(G, f, separators=(",", ":"), ensure_ascii=False)
    con = [g for g in G if all(t["c"] for t in g["t"].values())]
    print(len(G), "bajados ·", len(con), "con jugadas ·", sum(1 for g in con if g["l"]), "con línea"); print(json.dumps(con[0])[:1500] if con else "")


if __name__ == "__main__":
    main()
