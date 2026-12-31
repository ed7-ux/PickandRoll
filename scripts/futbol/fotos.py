"""Fotos y números de camiseta de los jugadores de Fútbol: data/fut_fotos/<liga>.json

1) ESPN da la plantilla: número, fecha de nacimiento y, a veces, la foto.
2) Si ESPN no tiene foto, se busca en Wikidata al futbolista con la MISMA fecha de nacimiento y el mismo nombre,
   y su foto libre de Wikimedia Commons (se guarda autor y licencia, porque hay que darles crédito).
Cada equipo se revisa cada 7 días. Si algo falla, la app muestra la camiseta con su número.
"""
import html, json, os, re, sys, time, unicodedata
from datetime import datetime, timezone
from urllib.parse import unquote

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DIR = os.path.join(ROOT, "data", "fut_fotos")
UA = {"User-Agent": "PickandRollBot/1.0 (https://github.com/ed7-ux/PickandRoll) python-requests"}
DIAS, TOPE = 7 * 86400, 300                       # cada cuánto se revisa un equipo; segundos por vuelta


def fichas(s):
    s = str(s or "").translate(str.maketrans({"ø": "o", "Ø": "o", "đ": "d", "Đ": "d", "ł": "l", "Ł": "l", "ı": "i", "ß": "ss", "æ": "ae", "Æ": "ae", "ð": "d", "þ": "th"}))
    s = "".join(c for c in unicodedata.normalize("NFD", s) if not unicodedata.combining(c)).lower()
    return frozenset(re.findall(r"[a-z0-9]+", re.sub(r"['’`]", "", s)))


def mismo(a, b):
    """¿Es el mismo nombre? Uno contiene al otro completo (con 2 palabras o más) o son iguales."""
    a, b = fichas(a), fichas(b)
    return bool(a and b) and (a == b or (min(len(a), len(b)) >= 2 and (a <= b or b <= a)))


def empareja(jug, filas):
    """jug: {id: {n, d}} · filas: [{p, d, l, e, m}] de Wikidata → {id: archivo de Commons}. Con dos candidatos, ninguno."""
    out = {}
    for i, j in jug.items():
        ex = {f["p"]: f["m"] for f in filas if f.get("e") == i}
        c = ex or {f["p"]: f["m"] for f in filas if f["d"] == j["d"] and mismo(j["n"], f["l"])}
        if len(c) == 1:
            out[i] = next(iter(c.values()))
    return out


def lee_plantilla(d):
    """{id: {n, d, j, e}} de la plantilla de ESPN"""
    L, out = d.get("athletes") or [], {}
    for a in [x for g in L for x in (g.get("items") or [g])]:
        if a.get("id"):
            out[str(a["id"])] = {"n": a.get("displayName") or a.get("fullName") or "", "d": str(a.get("dateOfBirth") or "")[:10], "j": str(a.get("jersey") or ""), "e": (a.get("headshot") or {}).get("href")}
    return out


def limpio(s):
    s = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", str(s or "")))).strip()
    return s if len(s) <= 48 else s[:47].rstrip() + "…"


def lee_commons(d):
    """{archivo: [url, autor, licencia, página]}: sin licencia clara no se usa"""
    q, out = d.get("query") or {}, {}
    nom = {x["to"]: x["from"] for x in q.get("normalized") or []}
    for p in (q.get("pages") or {}).values():
        ii = (p.get("imageinfo") or [{}])[0]; m = ii.get("extmetadata") or {}; lic = limpio((m.get("LicenseShortName") or {}).get("value"))
        if ii.get("thumburl") and lic:
            out[nom.get(p["title"], p["title"])[5:]] = [ii["thumburl"], limpio((m.get("Artist") or {}).get("value")) or "Wikimedia Commons", lic, ii.get("descriptionurl") or ""]
    return out


def wikidata(S, jug, oficio="Q937857"):
    fechas = sorted({j["d"] for j in jug.values() if re.fullmatch(r"\d{4}-\d\d-\d\d", j["d"])})
    if not fechas:
        return []
    q = ("SELECT ?p ?d ?l ?e ?m WHERE{VALUES ?d{" + " ".join(f'"{f}T00:00:00Z"^^xsd:dateTime' for f in fechas) + "} ?p wdt:P569 ?d; wdt:P106 wd:" + oficio + "; wdt:P18 ?m."
         " {?p rdfs:label ?l} UNION {?p skos:altLabel ?l} FILTER(LANG(?l) IN('en','es','pt','mul')) OPTIONAL{?p wdt:P3681 ?e}}")
    r = S.post("https://query.wikidata.org/sparql", data={"query": q, "format": "json"}, timeout=60); r.raise_for_status()
    return [{"p": x["p"]["value"], "d": x["d"]["value"][:10], "l": x["l"]["value"], "e": (x.get("e") or {}).get("value"), "m": unquote(x["m"]["value"].rsplit("/", 1)[-1])} for x in r.json()["results"]["bindings"]]


def commons(S, arch):
    out, arch = {}, sorted(set(arch))
    for k in range(0, len(arch), 40):
        r = S.post("https://commons.wikimedia.org/w/api.php", data={"action": "query", "format": "json", "prop": "imageinfo", "iiprop": "url|extmetadata", "iiextmetadatafilter": "Artist|LicenseShortName", "iiurlwidth": 250, "titles": "|".join("File:" + a for a in arch[k:k + 40])}, timeout=40); r.raise_for_status()
        out.update(lee_commons(r.json()))
    return out


def main():
    import requests
    S = requests.Session(); S.headers.update(UA); t0 = time.time()
    D = json.load(open(os.path.join(ROOT, "data", "futbol.json"))); os.makedirs(DIR, exist_ok=True); B = {}; n = f = 0
    for lg, t in sorted({(g["lg"], g[k]) for g in D["games"] if g.get("pl") for k in ("home", "away")}):
        p = os.path.join(DIR, lg + ".json")
        if lg not in B:
            try:
                B[lg] = json.load(open(p))
            except Exception:  # noqa: BLE001
                B[lg] = {}
        if time.time() - (B[lg].get(t) or {}).get("t", 0) < DIAS:
            continue
        if time.time() - t0 > TOPE:
            break
        try:
            r = S.get(f"https://site.api.espn.com/apis/site/v2/sports/soccer/{lg}/teams/{t}/roster", timeout=25); r.raise_for_status(); J = lee_plantilla(r.json())
            if not J:
                continue
            A = empareja({i: j for i, j in J.items() if not j["e"]}, wikidata(S, J)); C = commons(S, A.values()) if A else {}
        except Exception as x:  # noqa: BLE001  (se intenta en la siguiente vuelta)
            print("   fotos", lg, t, type(x).__name__, str(x)[:90]); time.sleep(3); continue
        E = {}
        for i, j in J.items():
            o = {"j": j["j"]} if j["j"] else {}
            if j["e"]:
                o["f"] = [j["e"]]
            elif C.get(A.get(i)):
                o["f"] = C[A[i]]
            if o:
                E[i] = o
        B[lg][t] = {"t": int(time.time()), "p": E}; n += len(J); f += sum("f" in o for o in E.values())
        json.dump(B[lg], open(p + ".tmp", "w"), ensure_ascii=False, separators=(",", ":")); os.replace(p + ".tmp", p); time.sleep(1.5)
    if n:
        print(f"   Fotos de Fútbol: {f} de {n} jugadores revisados · {datetime.now(timezone.utc):%H:%M}")


if __name__ == "__main__":
    sys.exit(main())
