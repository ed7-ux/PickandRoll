"""Pick&Roll · Fútbol (estudio): baja los partidos de una liga de ESPN para medir la fórmula. La app no usa nada de esto.

Uso: python3 bajar_historial.py eng.1 20250801-20260531,20260801-20261229 salida.json.gz
Por partido: marcador, estadísticas de equipo, cada jugador (tiros, a puerta, goles, faltas, entró/salió) y las cuotas de DraftKings (partido y props).
"""
import gzip, json, sys, time
from concurrent.futures import ThreadPoolExecutor
from urllib.error import HTTPError
from urllib.request import Request, urlopen

LIGA, FECHAS, SALIDA = sys.argv[1:4]
CORE = f"https://sports.core.api.espn.com/v2/sports/soccer/leagues/{LIGA}"
SITE = f"https://site.api.espn.com/apis/site/v2/sports/soccer/{LIGA}"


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


def ids():
    out = []
    for f in FECHAS.split(","):
        p = 1
        while True:
            j = get(f"{CORE}/events?dates={f}&limit=100&page={p}") or {}
            out += [x["$ref"].split("/events/")[1].split("?")[0] for x in j.get("items") or []]
            if p >= (j.get("pageCount") or 1):
                break
            p += 1
    return list(dict.fromkeys(out))


def num(v):
    try:
        return round(float(v), 3)
    except (TypeError, ValueError):
        return v


def ref(d):
    return ((d or {}).get("$ref") or "").split("?")[0].rsplit("/", 1)[-1] or None


def lado(x):
    """Cuota de un lado: [decimal, línea]"""
    x = x or {}
    return [(x.get("over") or {}).get("decimal"), (x.get("target") or {}).get("value")]


def sin_enlaces(x):
    if isinstance(x, dict):
        return {k: sin_enlaces(v) for k, v in x.items() if k not in ("links", "link", "$ref", "logos", "provider", "tracking", "displayValue", "alternateDisplayValue", "fraction")}
    return [sin_enlaces(v) for v in x] if isinstance(x, list) else x


def partido(i):
    s = get(f"{SITE}/summary?event={i}&lang=en")
    c = (((s or {}).get("header") or {}).get("competitions") or [{}])[0]
    if not ((c.get("status") or {}).get("type") or {}).get("completed"):
        return None
    L = {x["homeAway"][0]: x for x in c["competitors"]}
    r = {"id": i, "utc": c.get("date"), "estado": c["status"]["type"].get("name"), "h": L["h"]["team"]["id"], "a": L["a"]["team"]["id"], "nh": L["h"]["team"].get("displayName"), "na": L["a"]["team"].get("displayName"),
         "gh": num(L["h"].get("score")), "ga": num(L["a"].get("score")), "ls": {k: [num(q.get("displayValue") or q.get("value")) for q in L[k].get("linescores") or []] for k in "ha"}}
    r["eq"] = {t["team"]["id"]: {x["name"]: num(x.get("displayValue")) for x in t.get("statistics") or []} for t in (s.get("boxscore") or {}).get("teams") or []}
    r["jug"] = []
    for t in s.get("rosters") or []:
        for p in t.get("roster") or []:
            a = p.get("athlete") or {}; subs = [(x.get("clock") or {}).get("displayValue") for x in p.get("plays") or [] if x.get("substitution")]
            r["jug"].append([t["team"]["id"], a.get("id"), a.get("displayName"), (p.get("position") or {}).get("abbreviation"), int(bool(p.get("starter"))), p.get("subbedIn") if not isinstance(p.get("subbedIn"), dict) else 1,
                             p.get("subbedOut") if not isinstance(p.get("subbedOut"), dict) else 1, subs, {x["name"]: num(x.get("value")) for x in p.get("stats") or [] if x.get("value")}])
    r["ev"] = [[(e.get("type") or {}).get("type"), (e.get("clock") or {}).get("displayValue"), (e.get("team") or {}).get("id"), [((q.get("athlete") or {}).get("id")) for q in e.get("participants") or []]] for e in s.get("keyEvents") or []]
    o = get(f"{CORE}/events/{i}/competitions/{i}/odds?limit=20") or {}
    r["odds"] = {ref(x.get("provider")): sin_enlaces(x) for x in o.get("items") or [] if ref(x.get("provider")) in ("100", "40", "58")}
    pb, tipos, p = [], {}, 1
    while True:
        j = get(f"{CORE}/events/{i}/competitions/{i}/odds/100/propBets?limit=1000&page={p}") or {}
        for x in j.get("items") or []:
            t = x.get("type") or {}; tipos[t.get("id")] = t.get("name"); cu, ab = x.get("current") or {}, x.get("open") or {}
            f = [t.get("id"), ref(x.get("athlete")), ref(x.get("team")), *lado(cu), *lado(ab), x.get("lastUpdated")]
            if cu.get("under"):
                f.append((cu["under"] or {}).get("decimal"))
            pb.append(f)
        if p >= (j.get("pageCount") or 1):
            break
        p += 1
    r["props"], r["tipos"] = pb, tipos
    return r


def main():
    I = ids(); print(len(I), "partidos en la lista", flush=True); G, T, fallos = [], {}, []
    def uno(i):
        try:
            return partido(i)
        except Exception as e:  # noqa: BLE001
            fallos.append(f"{i} {type(e).__name__}: {e}")
            return None
    with ThreadPoolExecutor(6) as ex:
        for n, r in enumerate(ex.map(uno, I), 1):
            if r:
                T.update(r.pop("tipos")); G.append(r)
            if n % 50 == 0:
                print(n, len(G), flush=True)
    G.sort(key=lambda x: x["utc"])
    with gzip.open(SALIDA, "wt", encoding="utf-8") as f:
        json.dump({"liga": LIGA, "tipos": T, "partidos": G}, f, separators=(",", ":"), ensure_ascii=False)
    print(len(G), "terminados ·", sum(1 for g in G if g["props"]), "con props ·", len(fallos), "fallos", fallos[:5])
    if not G:
        sys.exit(1)


if __name__ == "__main__":
    main()
