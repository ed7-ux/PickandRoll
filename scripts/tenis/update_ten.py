"""Pick&Roll · Tenis -> data/tenis.json

  - partidos individuales (ATP, WTA y Grand Slams) de ayer a pasado mañana, de ESPN; los que no trae, como la United Cup, de Kalshi; sin clasificación previa ni dobles
  - análisis de antes del partido (ten_model.py) con el precio de Kalshi si lo hay; se congela al empezar y se califica al terminar (data/registro/ten_dias)
  - nivel de cada jugador, que aprende solo con cada resultado (data/ten_fuerza.json)
El marcador en vivo, con puntos y saque, lo lee scripts/tenis/vivo_ten.py.
"""
import difflib, json, os, re, sys, time, unicodedata
from datetime import datetime, timedelta, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path[:0] = [HERE, os.path.join(ROOT, "scripts", "nfl"), os.path.join(ROOT, "scripts")]
import update_nfl as U  # noqa: E402  (get, now_iso, log)
import ten_model as M  # noqa: E402

OUT, RAT = os.path.join(ROOT, "data", "tenis.json"), os.path.join(ROOT, "data", "ten_fuerza.json")
DIAS = os.path.join(ROOT, "data", "registro", "ten_dias")
SITE = "https://site.api.espn.com/apis/site/v2/sports/tennis"
log = U.log
SLAM = ("australian open", "roland garros", "french open", "wimbledon", "us open")
# Superficie: ESPN no la da. Se reconoce por el torneo; si es nuevo, por la época del año.
PASTO = "wimbledon|stuttgart|halle|terra wortmann|queen|hsbc championships|hertogenbosch|libema|mallorca|eastbourne|nottingham|birmingham|berlin|bad homburg|newport|ilkley|surbiton|lexus"
ARCILLA = ("roland garros|french open|monte.?carlo|madrid|rome|roma|italia|barcelona|munich|bmw open|estoril|houston|clay|marrakech|hassan|bucharest|tiriac|geneva|lyon|hamburg|bastad|nordea|gstaad|umag|kitzbuhel|generali|buenos aires|argentina open|rio open|"
           "rio de janeiro|santiago|chile open|cordoba|charleston|credit one|strasbourg|rabat|palermo|budapest|hungarian|iasi|unicredit|prague|livesport|bogota|colsanitas|rouen|parma|oeiras|sao paulo|contrexeville|bari|bastia")


def load(p, d):
    try:
        with open(p, encoding="utf-8") as f:
            return json.load(f)
    except Exception:  # noqa: BLE001
        return d


def escribe(p, d):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p + ".tmp", "w", encoding="utf-8") as f:
        json.dump(d, f, separators=(",", ":"), ensure_ascii=False)
    os.replace(p + ".tmp", p)


def ts(u):
    return datetime.strptime(u[:16], "%Y-%m-%dT%H:%M").replace(tzinfo=timezone.utc).timestamp()


def limpio(s):
    s = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode().lower()
    return " ".join(re.sub(r"[^a-z ]", " ", s.replace("'", "")).split())


def superficie(torneo, sede, fecha):
    s = limpio(torneo + " " + sede); md = fecha[5:10]
    if re.search(PASTO, s) and "06-01" <= md <= "07-20":
        return "G"
    if re.search(ARCILLA, s) and not ("indoor" in s or md > "10-01"):
        return "C"
    return "C" if "04-05" <= md <= "06-07" else "G" if "06-08" <= md <= "07-13" else "H"


# ---------------------------------------------------------------- partidos
def leer(c, ev, slug):
    """Un partido individual de ESPN, o None"""
    S = sorted(c.get("competitors") or [], key=lambda x: x.get("order") or 0)
    if len(S) != 2 or any(x.get("type") != "athlete" or not x.get("id") or not (x.get("athlete") or {}).get("displayName") or limpio(x["athlete"]["displayName"]) in ("tbd", "bye", "qualifier", "to be determined") for x in S):
        return None
    st = c.get("status") or {}; ty = st.get("type") or {}; v = c.get("venue") or {}; torneo = ev.get("name") or ""; slam = any(x in torneo.lower() for x in SLAM) and "wheelchair" not in torneo.lower()
    L = [[int(q.get("value") or 0) for q in x.get("linescores") or []] for x in S]; n = max(map(len, L)); s = [[(l + [0] * n)[i] for l in L] for i in range(n)]; gan = [bool(x.get("winner")) for x in S]
    return {"id": str(c["id"]), "tour": "atp" if slug == "mens-singles" else "wta", "tid": str(ev.get("id")), "torneo": torneo, "slam": slam, "sup": superficie(torneo, v.get("fullName") or "", c.get("date") or ev.get("date") or ""), "bo": 5 if slam and slug == "mens-singles" and not re.search(r"qualif", (c.get("round") or {}).get("displayName") or "", re.I) else 3,      # ESPN pone 5 sets a todos los de la ATP: solo son a 5 los hombres en un Grand Slam
            "utc": c.get("date"), "ronda": (c.get("round") or {}).get("displayName") or "", "state": ty.get("state"), "done": bool(ty.get("completed")), "tname": ty.get("name") or "", "hora": c.get("timeValid") is not False,
            "a": jugador(S[0]), "b": jugador(S[1]), "s": s, "w": 0 if gan[0] else 1 if gan[1] else None}


def jugador(x):
    a = x["athlete"]; f = (a.get("flag") or {}); n = a["displayName"]
    return {"i": str(x["id"]), "n": n, "c": a.get("shortName") or n, "p": re.sub(r"\W", "", (f.get("href") or "").rsplit("/", 1)[-1].split(".")[0])[:3].upper(), "sd": (x.get("curatedRank") or {}).get("current")}


def tablero(dias, tours=("atp", "wta")):
    """{id: partido}. Pedir un día trae el torneo completo, así que no se repite cada fecha"""
    out = {}
    for t in tours:
        for d in dias:
            j = U.get(f"{SITE}/{t}/scoreboard?dates={d}", tries=2, timeout=60) or {}
            for ev in j.get("events") or []:
                if re.search(r"next gen|exhibition|hopman|laver|kings|junior|wheelchair", ev.get("name") or "", re.I):
                    continue
                for g in ev.get("groupings") or []:
                    sl = (g.get("grouping") or {}).get("slug")
                    for c in g.get("competitions") or []:
                        k = (c.get("type") or {}).get("slug") or sl
                        if k in ("mens-singles", "womens-singles"):
                            x = leer(c, ev, k)
                            if x:
                                out[x["id"]] = x
    return out


def completo(g):
    """Terminó jugándose: sin retiro ni no presentado, y con todos sus sets"""
    return g["done"] and g["w"] is not None and g["tname"] == "STATUS_FINAL" and all(tuple(s) in M.FIN for s in g["s"]) and max(sum(s[0] > s[1] for s in g["s"]), sum(s[1] > s[0] for s in g["s"])) == g["bo"] // 2 + 1


# ---------------------------------------------------------------- nivel
def indice(R, tour):
    """{nombre limpio: clave} y {apellido+inicial: clave}"""
    I = {}
    for k, j in R[tour]["j"].items():
        I[limpio(j["n"])] = k
        if j.get("x"):
            I["#" + j["x"]] = k
    return I


# ESPN y el historial los escriben distinto
ALIAS = {"catherine mcnally": "caty mcnally", "mimi xu": "mingge xu", "andy andrade": "andres andrade", "yara bartashevich": "yaroslava bartashevich"}
OTROS = {"andres martin", "claire liu"}                        # se parecen a otro jugador, pero no son


def busca(R, I, tour, p, crea=False):
    """El jugador de ESPN en nuestra lista: por su id de ESPN, por nombre completo, por las mismas palabras en otro orden, por las mismas letras (Wang Xinyu, Xin Yu Wang) o casi igual escrito (Mariia, Maria)"""
    k = I.get("#" + p["i"]) or I.get(limpio(p["n"]))
    if not k:
        q = set(limpio(p["n"]).split()); C = [v for n, v in I.items() if n[0:1] != "#" and len(q) > 1 and (q == set(n.split()) or (len(q & set(n.split())) >= 2 and (q <= set(n.split()) or set(n.split()) <= q)))]
        k = C[0] if len(set(C)) == 1 else None
    if not k:
        n = limpio(p["n"]); k = I.get(ALIAS.get(n, "")); L = sorted(n.replace(" ", ""))
        if not k:
            C = {v for m, v in I.items() if m[0:1] != "#" and sorted(m.replace(" ", "")) == L}
            if not C and n not in OTROS:
                C = {v for m, v in I.items() if m[0:1] == n[0:1] and abs(len(m) - len(n)) < 4 and difflib.SequenceMatcher(None, m, n).ratio() >= .9 and difflib.SequenceMatcher(None, m.split()[-1], n.split()[-1]).ratio() >= .85}
            k = C.pop() if len(C) == 1 else None
    if not k and crea:
        k = "e" + p["i"]; R[tour]["j"][k] = M.nuevo(p["n"]); I[limpio(p["n"])] = k
    if k:
        I["#" + p["i"]] = k
        if p["i"][0] != "k":                                  # los de Kalshi traen otro número: se conserva el de ESPN
            R[tour]["j"][k]["x"] = p["i"]
    return k


def duelos(R, tour, a, b):
    h = R[tour]["h"]; x = h.get(f"{a}-{b}"); y = h.get(f"{b}-{a}")
    return x if x else [y[1], y[0]] if y else [0, 0]


def aprender(R, G):
    """Suma los partidos terminados que todavía no están"""
    hechos = set(R["hechos"]); I = {t: indice(R, t) for t in ("atp", "wta")}; n = 0
    for g in sorted(G.values(), key=lambda x: (x["utc"], x["id"])):
        if g["id"] in hechos or g["utc"][:10] < R["hasta"] or not g["done"]:
            continue
        hechos.add(g["id"])
        if g["w"] is None or not g["s"] or "WALKOVER" in g["tname"] or "CANCEL" in g["tname"]:
            continue
        t = g["tour"]; w, l = (g["a"], g["b"]) if g["w"] == 0 else (g["b"], g["a"]); a, b = busca(R, I[t], t, w, True), busca(R, I[t], t, l, True)
        if a == b:
            continue
        M.aprende(R[t]["j"][a], R[t]["j"][b], g["sup"], g["utc"][:10], g["slam"]); h = R[t]["h"]; k, i = (f"{a}-{b}", 0) if f"{b}-{a}" not in h else (f"{b}-{a}", 1); h.setdefault(k, [0, 0])[i] += 1; n += 1
        for j in (R[t]["j"][a], R[t]["j"][b]):
            for q in ("e",):
                j[q] = round(j[q], 1)
            j["s"][g["sup"]][0] = round(j["s"][g["sup"]][0], 1)
    R["hechos"] = sorted(hechos, key=lambda x: (x[0] == "k", len(x), x))[-6000:]
    return n


def ponerse_al_dia(R, hoy):
    """La primera vez (o si estuvo apagado) lee los torneos desde el último día aprendido, saltando de 3 en 3 días"""
    d = datetime.strptime(R["hasta"], "%Y-%m-%d"); G = {}
    while d < hoy - timedelta(days=2):
        G.update(tablero([d.strftime("%Y%m%d")])); d += timedelta(days=3); time.sleep(.3)
    return G


# ---------------------------------------------------------------- Kalshi
SERIES = {"atp": ("KXATPMATCH", "KXUNITEDCUPMATCH"), "wta": ("KXWTAMATCH", "KXUNITEDCUPMATCH")}
SETS = {"atp": "KXATPSETWINNER", "wta": "KXWTASETWINNER"}
TOTAL = {"atp": "KXATPGTOTAL", "wta": "KXWTAGTOTAL"}
HAND = {"atp": "KXATPGSPREAD", "wta": "KXWTAGSPREAD"}       # «Hurkacz -2.5 games»: gana por más de 2.5 juegos


def mismo(a, p):
    """El nombre de Kalshi es este jugador"""
    x, y = limpio(a).split(), limpio(p["n"]).split()
    return bool(x and y) and (x == y or set(x) <= set(y) or set(y) <= set(x) or (x[-1] == y[-1] and x[0][0] == y[0][0]))


def empareja(G, ms):
    """{cola del evento: (partido, código del jugador a)} de una serie «gana el partido»"""
    por, E = {}, {}
    for m in ms:
        por.setdefault(m.get("event_ticker") or "", []).append(m)
    for ev, L in por.items():
        if len(L) != 2:
            continue
        n = [m.get("yes_sub_title") or "" for m in L]
        for g in G:
            for i, j in ((0, 1), (1, 0)):
                if mismo(n[i], g["a"]) and mismo(n[j], g["b"]):
                    try:                                       # la fecha del evento es la de Nueva York: máximo un día de diferencia
                        lejos = abs(datetime.strptime(ev.split("-")[1][:7].title(), "%y%b%d").replace(tzinfo=timezone.utc).timestamp() - ts(g["utc"])) > 3 * 86400
                    except (ValueError, IndexError):
                        lejos = True
                    if not lejos:
                        E[ev] = (g, L[i], L[j])
    return E


def kalshi(G, tot=True, sets=True, quien=None):
    """{id: {win: P(a), set: {n: P(a gana el set n)}, total: [[línea, P(más), vol]], sp: [[x, P(juegos de a - juegos de b > x), vol]]}}"""
    import kalshi as K
    out, cola, vistos = {}, {}, {}

    def pide(s):
        if s not in vistos:
            try:
                vistos[s] = K._markets(s)
            except K.Blocked:
                raise
            except Exception as e:  # noqa: BLE001
                log("   Kalshi", s, type(e).__name__); vistos[s] = []
            time.sleep(1.2)
        return vistos[s]

    def justo(x, y):
        p, q = K._mid(x), K._mid(y)
        return round(p / (p + q), 3) if p and q and .85 < p + q < 1.15 else None
    try:
        for t in ("atp", "wta"):
            L = [g for g in G if g["tour"] == t]
            if not L:
                continue
            for s in SERIES[t]:
                if s == "KXUNITEDCUPMATCH" and not any("united cup" in g["torneo"].lower() for g in L):
                    continue
                for ev, (g, x, y) in empareja(L, pide(s)).items():
                    cola[ev.split("-", 1)[1]] = g; p = justo(x, y)
                    if p:
                        out.setdefault(g["id"], {})["win"] = p
            if sets and L:
                por = {}
                for m in pide(SETS[t]):
                    por.setdefault(m.get("event_ticker") or "", []).append(m)
                for ev, ms in por.items():
                    n = ev.rsplit("-", 1)[-1]
                    if len(ms) != 2 or not n.isdigit():
                        continue
                    for _, (g, x, y) in empareja(L, [dict(m, event_ticker=ev) for m in ms]).items():
                        p = justo(x, y)
                        if p:
                            out.setdefault(g["id"], {}).setdefault("set", {})[n] = p
            for s in (TOTAL[t], HAND[t]) if tot and any(g["tour"] == t for g in cola.values()) else ():
                for m in pide(s):
                    g = cola.get("-".join((m.get("event_ticker") or "").split("-")[1:2])); p = K._mid(m)
                    if g and p and m.get("floor_strike") is not None and s == HAND[t]:
                        x, q = float(m["floor_strike"]), re.sub(r"\s*[-−]?\s*[\d.]+\s*games?.*$", "", m.get("yes_sub_title") or "")
                        if x % 1 and mismo(q, g["a"]) != mismo(q, g["b"]):
                            out.setdefault(g["id"], {}).setdefault("sp", []).append([x, p, K._vol(m)] if mismo(q, g["a"]) else [-x, round(1 - p, 3), K._vol(m)])
                    elif g and p and m.get("floor_strike") is not None:
                        out.setdefault(g["id"], {}).setdefault("total", []).append([float(m["floor_strike"]) if float(m["floor_strike"]) % 1 else float(m["floor_strike"]) - .5, p, K._vol(m)])
    except K.Blocked:
        log("   Kalshi: demasiadas peticiones, se intenta en la siguiente vuelta")
    for o in out.values():
        for k in ("total", "sp"):
            if o.get(k):
                o[k] = sorted(sorted(o[k], key=lambda r: abs(r[1] - .5))[:6])
    return out


# ---------------------------------------------------------------- Polymarket: respaldo de lo que Kalshi no tenga
PM, MIN_DINERO = "https://gamma-api.polymarket.com/events", 500      # con menos dinero puesto el precio no es de fiar
_pm = {"t": 0, "ev": []}


def eventos_pm():
    """Los partidos ATP y WTA abiertos, leídos cada 10 min como mucho"""
    if time.time() - _pm["t"] > 600:
        L = []
        for i in range(6):
            j = U.get(f"{PM}?tag_slug=tennis&closed=false&limit=100&offset={i * 100}&order=startDate&ascending=false", tries=1, timeout=25)
            if not isinstance(j, list) or not j:
                break
            L += [x for x in j if not re.match(r"(itf|utr)-", x.get("slug") or "") and re.search(r"\bvs\b", x.get("title") or "")]
            if len(j) < 100:
                break
            time.sleep(.3)
        _pm.update(t=time.time(), ev=L)
    return _pm["ev"]


def leer_pm(ev, g):
    """Lo mismo que kalshi() para un partido, o None si el evento no es ese partido"""
    n = [x.strip() for x in re.split(r"\bvs\b\.?", (ev.get("title") or "").rsplit(":", 1)[-1])]
    if len(n) != 2 or not (mismo(n[0], g["a"]) and mismo(n[1], g["b"]) or mismo(n[0], g["b"]) and mismo(n[1], g["a"])):
        return None
    o, num, lis = {}, lambda v: float(v) if v not in (None, "") else None, lambda v: json.loads(v) if isinstance(v, str) else v or []  # noqa: E731
    for m in ev.get("markets") or []:
        try:
            b, a, d, t, L, S = num(m.get("bestBid")), num(m.get("bestAsk")), num(m.get("liquidityNum") or m.get("liquidity")) or 0, m.get("sportsMarketType"), num(m.get("line")), lis(m.get("outcomes"))
        except (ValueError, TypeError):
            continue
        if m.get("closed") or not b or not a or a - b > .08 or d < MIN_DINERO or len(S) != 2:
            continue
        p = round((a + b) / 2, 3); es = 0 if mismo(S[0], g["a"]) else 1 if mismo(S[0], g["b"]) else None; q = p if es == 0 else round(1 - p, 3)
        if t == "tennis_match_totals" and L and L % 1 and S[0].lower().startswith("over"):
            o.setdefault("total", []).append([L, p, round(d)])
        elif es is None:
            continue
        elif t == "moneyline":
            o["win"] = q
        elif t in ("tennis_first_set_winner", "tennis_set_winner"):
            o.setdefault("set", {})[str(int(L or 1))] = q
        elif t == "tennis_game_handicap" and L and L % 1:      # el primero da o recibe L juegos: cubre si su diferencia + L > 0
            o.setdefault("sp", []).append([-L, p, round(d)] if es == 0 else [L, round(1 - p, 3), round(d)])
    return o


def precios(G):
    """Kalshi; para lo que le falte, SX Bet, y luego Polymarket. pm: qué mercados salieron de Polymarket; sx: las cuotas que salieron de SX Bet"""
    out = kalshi(G)
    try:
        import sx as X
        L = X.mercados()
        for g in G if L else ():
            o, q = X.leer(L, g, mismo); k = out.get(g["id"]) or {}; n = {i: v for i, v in o.items() if i != "set" and not k.get(i)}; s = {i: v for i, v in (o.get("set") or {}).items() if i not in (k.get("set") or {})}
            if n or s:
                out[g["id"]] = {**k, **n, **({"set": {**s, **(k.get("set") or {})}} if s else {}), "sx": {**{i: q[i] for i in n}, **({"set": {i: q["set"][i] for i in s}} if s else {})}}
    except Exception as e:  # noqa: BLE001  (sin SX Bet sigue todo igual; el tipo de error nada más, nunca la petición)
        log("   SX Bet:", type(e).__name__)
    F = [g for g in G if any(not (out.get(g["id"]) or {}).get(k) for k in ("win", "total", "sp"))]
    if F:
        try:
            for g in F:
                for ev in eventos_pm():
                    x = leer_pm(ev, g)
                    if x is None:
                        continue
                    if g["state"] == "in" or time.time() - ts(g["utc"]) > -3600:      # en juego se vuelve a leer ese partido
                        y = U.get(f"{PM}?slug={ev['slug']}", tries=1, timeout=12); x = (leer_pm(y[0], g) if isinstance(y, list) and y else None) or {}
                    k = out.get(g["id"]) or {}; nuevos = [q for q in ("win", "set", "total", "sp") if x.get(q) and not k.get(q)]
                    if nuevos:
                        out[g["id"]] = {**k, **{q: x[q] for q in nuevos}, "pm": nuevos}
                    break
        except Exception as e:  # noqa: BLE001  (sin Polymarket sigue todo igual)
            log("   Polymarket:", type(e).__name__, e)
    return out


# ---------------------------------------------------------------- Kalshi: partidos y marcador en vivo (con puntos y saque)
KAPI = "https://api.elections.kalshi.com/trade-api/v2"
KTOR = ("KXATPMATCH-", "KXWTAMATCH-", "KXUNITEDCUPMATCH-")      # sin Challenger ni ITF
PAIS = {n: k for k, v in load(os.path.join(HERE, "paises.json"), {}).items() for n in v if k != "POC"}
PAIS = {n: {"ROU": "ROM", "SRB": "SER", "TPE": "TPO"}.get(k, k) for n, k in PAIS.items()}      # como los escribe ESPN en sus banderas
_hitos = {"t": 0, "L": []}


def hitos():
    """Los partidos que Kalshi tiene programados o en juego [{km, ev, utc, tour, torneo, ronda, bo, ids}], leídos cada 10 min como mucho"""
    if time.time() - _hitos["t"] > 600:
        L, cur, ini = [], "", (datetime.now(timezone.utc) - timedelta(hours=40)).strftime("%Y-%m-%dT%H:%M:%SZ")
        for _ in range(8):
            j = U.get(f"{KAPI}/milestones?limit=200&category=Sports&type=tennis_tournament_singles&minimum_start_date={ini}" + (f"&cursor={cur}" if cur else ""), tries=2, timeout=25) or {}
            for x in j.get("milestones") or []:
                d = x.get("details") or {}; ev = next((e for e in x.get("related_event_tickers") or [] if e.startswith(KTOR)), None)
                if ev and x.get("start_date") and d.get("first_competitor_id") and d.get("second_competitor_id") and not re.search(r"next gen|kings|exhib", d.get("tournament_name") or "", re.I):
                    L.append({"km": x["id"], "ev": ev, "utc": x["start_date"][:16] + "Z", "tour": "wta" if str(d.get("gender") or "").startswith("w") else "atp", "torneo": d.get("tournament_name") or "", "ronda": d.get("round") or "", "bo": 5 if d.get("best_of") == 5 else 3, "ids": [d["first_competitor_id"], d["second_competitor_id"]]})
            cur = j.get("cursor") or ""
            if not cur:
                break
            time.sleep(.5)
        _hitos.update(t=time.time(), L=L)
    return _hitos["L"]


def en_vivo_k(ids):
    """{id del partido en Kalshi: {state, done, tname, s, w, pt, sv, n: nombres, ids}} con a = el primero de Kalshi. pt: puntos del juego (o del tie-break); sv: quién saca"""
    out = {}
    for i in range(0, len(ids), 50):
        j = U.get(f"{KAPI}/live_data/batch?" + "&".join("milestone_ids=" + x for x in ids[i:i + 50]), tries=1, timeout=12) or {}
        for x in j.get("live_datas") or []:
            r = leer_vivo(x.get("details") or {})
            if r:
                out[x.get("milestone_id")] = r
    return out


def leer_vivo(d):
    ids = [d.get("competitor1_id"), d.get("competitor2_id")]; e = str(d.get("status") or "").lower(); m = str(d.get("match_status") or "").lower()
    if None in ids:
        return None
    fin = bool(d.get("winner")) or e in ("closed", "ended", "finalized", "complete", "co"); st = "post" if fin else "in" if e in ("live", "inprogress", "in_progress", "interrupted", "suspended") else "pre"
    q = [[entero(z.get("score")) for z in d.get(f"competitor{k}_round_scores") or []] for k in (1, 2)]; n = max(map(len, q)); s = [[(l + [0] * n)[i] for l in q] for i in range(n)]; w = ids.index(d["winner"]) if d.get("winner") in ids else None
    r = {"state": st, "done": fin, "tname": "" if not fin else "STATUS_FINAL" if w is not None and s and all(tuple(z) in M.FIN for z in s) and not re.search(r"retire|walk|default|cancel", m) else "STATUS_RETIRED", "s": s, "w": w, "ids": ids, "n": [d.get("competitor1_name"), d.get("competitor2_name")]}
    if st == "in" and s:
        p = [entero(d.get(f"competitor{k}_current_round_score")) for k in (1, 2)]
        if d.get("advantage") in ids:
            k = ids.index(d["advantage"]); p[k], p[1 - k] = 50, 40
        r["pt"], r["sv"] = p, ids.index(d["server"]) if d.get("server") in ids else None
    return r


def entero(v):
    try:
        return int(float(v))
    except (TypeError, ValueError):
        return 0


def voltea(r):
    """El mismo partido con los jugadores al revés"""
    return dict(r, s=[z[::-1] for z in r["s"]], w=None if r["w"] is None else 1 - r["w"], pt=r["pt"][::-1] if r.get("pt") else None, sv=None if r.get("sv") is None else 1 - r["sv"])


def con_kalshi(G, viejos):
    """A cada partido de ESPN le pone su id de Kalshi (km, kid) y agrega los que ESPN no trae, como la United Cup"""
    import kalshi as K
    H = hitos()
    if not H:
        return
    nom = {}
    for s in sorted({h["ev"].split("-")[0] for h in H}):
        try:
            for m in K._markets(s):
                i = (m.get("custom_strike") or {}).get("tennis_competitor")
                if i and m.get("yes_sub_title"):
                    nom[i] = m["yes_sub_title"]
        except Exception as e:  # noqa: BLE001
            log("   Kalshi", s, type(e).__name__)
        time.sleep(1.2)
    faltan = []
    for h in H:
        n = [{"n": nom[i]} if i in nom else None for i in h["ids"]]; g = None
        if all(n):
            for x in G.values():
                if x["tour"] == h["tour"] and abs(ts(x["utc"]) - ts(h["utc"])) < 2.5 * 86400:
                    if mismo(n[0]["n"], x["a"]) and mismo(n[1]["n"], x["b"]):
                        g = x, h["ids"]
                    elif mismo(n[0]["n"], x["b"]) and mismo(n[1]["n"], x["a"]):
                        g = x, h["ids"][::-1]
        if g:
            g[0]["km"], g[0]["kid"] = h["km"], g[1]
        else:
            faltan.append((h, n))
    V = en_vivo_k([h["km"] for h, _ in faltan if ts(h["utc"]) < time.time() + 1800]) if faltan else {}
    for h, n in faltan:
        i = "k" + h["km"][:8]; v = V.get(h["km"]); o = viejos.get(i); N = [x["n"] if x else (v or {}).get("n", [None, None])[q] or ((o or {}).get("ab"[q]) or {}).get("n") for q, x in enumerate(n)]
        if not all(N):
            continue
        j = [{"i": "k" + h["ids"][q][:8], "n": N[q], "c": (N[q][0] + ". " + N[q].split(" ", 1)[1]) if " " in N[q] else N[q], "p": PAIS.get(limpio(N[q]), ""), "sd": None} for q in (0, 1)]; slam = any(x in h["torneo"].lower() for x in SLAM)
        G[i] = {"id": i, "tour": h["tour"], "tid": "k-" + limpio(h["torneo"]).replace(" ", "-"), "torneo": h["torneo"], "slam": slam, "sup": superficie(h["torneo"], "", h["utc"]), "bo": h["bo"], "utc": h["utc"], "ronda": h["ronda"], "hora": True, "a": j[0], "b": j[1],
                "km": h["km"], "kid": h["ids"], **{k: (v or {"state": "pre", "done": False, "tname": "", "s": [], "w": None})[k] for k in ("state", "done", "tname", "s", "w")}}


# ---------------------------------------------------------------- análisis
def linea(tot, K, ya=0):
    """(línea, P(más), P de Kalshi o None): la principal de Kalshi; si no hay, la más pareja nuestra"""
    r = min((x for x in (K or {}).get("total") or [] if x[0] > ya and abs(x[1] - .5) < .35), key=lambda x: abs(x[1] - .5), default=None)
    if r:
        return r[0], .3 * M.mas(tot, r[0]) + .7 * r[1], r[1]
    L = M.pareja(tot); return L, M.mas(tot, L), None


def rd(p):
    """3 decimales sin cambiar de lado: 0.4996 no se vuelve 0.5"""
    r = round(p, 3); return .499 if p < .5 <= r else r


def hand(E, K, G):
    """(x, P(a gana por más de x juegos), P de la casa o None) sin contradecir el marcador esperado G: la más pareja de la casa; si ninguna cabe, la nuestra"""
    d = sum(a - b for a, b in G); C = []
    for r in (K or {}).get("sp") or []:
        q = .3 * M.mas(E["dif"], r[0]) + .7 * r[1]
        if abs(r[1] - .5) < .3 and (d > r[0]) == (q >= .5):
            C.append((abs(r[1] - .5), r[0], q, r[1]))
    if C:
        return min(C)[1:]
    x = M.pareja(E["dif"], lambda L: (d > L) == (M.mas(E["dif"], L) >= .5) and abs(M.mas(E["dif"], L) - .5) < .3)
    return (x, M.mas(E["dif"], x), None) if x is not None else None


def casa_hand(E, K):
    """El hándicap más parejo de la casa: el marcador esperado se acomoda a él"""
    r = min(((K or {}).get("sp") or []), key=lambda r: abs(r[1] - .5), default=None)
    return (r[0], .3 * M.mas(E["dif"], r[0]) + .7 * r[1] >= .5) if r and abs(r[1] - .5) < .3 else None


def con_hand(r, E, K, G):
    h = hand(E, K, G); r["hc"] = [h[0], rd(h[1]), h[2]] if h else None
    if (K or {}).get("pm"):
        r["pm"] = K["pm"]
    X = (K or {}).get("sx")
    if X:                                                      # cuota real de SX Bet para las líneas que enseña la tarjeta
        q = {"win": X.get("win"), "set": (X.get("set") or {}).get(str(r.get("n") or 1)), "total": (X.get("total") or {}).get(str(float(r["L"]))) if r["L"] is not None and r["kt"] is not None else None, "sp": (X.get("sp") or {}).get(str(float(h[0]))) if h and h[2] is not None else None}
        q = {i: v for i, v in q.items() if v}
        if q:
            r["sx"] = q
    return r


def ficha(j, sup):
    """Lo que se enseña de cómo llega: [ganados, jugados] en la superficie (últimos 12 meses) y sus últimos 10"""
    if not j:
        return None
    U_ = j["u"]; h = (datetime.now(timezone.utc) - timedelta(days=365)).strftime("%Y-%m-%d"); s = [x[2] for x in U_ if x[1] == sup and x[0] >= h]
    return {"su": [sum(s), len(s)], "u": [x[2] for x in U_[-10:]], "d": U_[-1][0] if U_ else None}


def identifica(R, I, g):
    """e: su número en ESPN (para la foto) y, si falta, su país, aunque Kalshi lo escriba distinto"""
    for q in "ab":
        p = g[q]; j = R[g["tour"]]["j"].get(busca(R, I[g["tour"]], g["tour"], p) or "") or {}
        p["e"] = p["i"] if p["i"][0] != "k" else j.get("x") if str(j.get("x") or "k")[0] != "k" else None; p["p"] = p["p"] or PAIS.get(limpio(j.get("n")), "")


def aprox(r, K, n, calcula):
    """ka: % de lo que la casa todavía no abre (set, total, hándicap), sacado solo de su precio del ganador. De ahí sale la cuota aproximada (≈)"""
    if (K or {}).get("win") is None:
        return r
    falta = [k for k, si in (("set", (K.get("set") or {}).get(str(n)) is None), ("total", r["kt"] is None and r["L"] is not None), ("sp", r["hc"] and r["hc"][2] is None)) if si]
    if falta:
        E = calcula(); v = {"set": lambda: E["ps"], "total": lambda: M.mas(E["tot"], r["L"]), "sp": lambda: M.mas(E["dif"], r["hc"][0])}
        r["ka"] = {k: max(.01, min(.99, rd(v[k]()))) for k in falta}
    return r


def analiza(R, I, g, K):
    """El análisis de antes del partido. None si no conocemos a los dos y Kalshi tampoco tiene precio"""
    t = g["tour"]; ka, kb = busca(R, I[t], t, g["a"]), busca(R, I[t], t, g["b"]); a, b = (R[t]["j"].get(k) if k else None for k in (ka, kb)); kw = (K or {}).get("win"); h = duelos(R, t, ka, kb) if ka and kb else [0, 0]
    if not (a and b) and kw is None:
        return None
    na, nb = a or M.nuevo(g["a"]["n"]), b or M.nuevo(g["b"]["n"]); p = M.prob(na, nb, g["sup"], g["bo"], t, h[0] - h[1]) if a and b else kw
    if kw is not None:
        lo = lambda x: __import__("math").log(x / (1 - x)); z = .2 * lo(max(.02, min(.98, p))) + .8 * lo(max(.02, min(.98, kw))); p = 1 / (1 + 2.718281828 ** -z)  # noqa: E731
    S = M.puntos(na, nb, g["sup"], t, g["bo"]); m = M.previo(p, S, g["bo"], t); E = M.estado(m, S, g["bo"], t); need = g["bo"] // 2 + 1
    L, po, kt = linea(E["tot"], K); o = po >= .5; G = M.guion(E, need, L=L, o=o, H=casa_hand(E, K))
    r = con_hand({"p": rd(E["p"]), "m": round(m, 4), "S": round(S, 4), "s1": rd(E["ps"]), "fin": {f"{x}-{y}": round(v, 3) for (x, y), v in sorted(E["fin"].items())}, "exp": round(E["exp"], 1), "L": L, "pO": rd(po), "kt": kt, "g": G,
            "h": h, "fa": ficha(a, g["sup"]), "fb": ficha(b, g["sup"])}, E, K, G)
    return aprox(r, K, 1, lambda: M.estado(M.previo(kw, S, g["bo"], t), S, g["bo"], t))


def momento(g, m, K=None, pt=None, sv=None):
    """En juego: lo que sale con los sets terminados, los juegos de este set y, si se saben, los puntos (pt) y quién saca (sv). K: precios de Kalshi de ese instante"""
    need = g["bo"] // 2 + 1; s = [tuple(x) for x in g["s"]]; fin = [x for x in s if x in M.FIN]; van = s[len(fin)] if len(s) > len(fin) else (0, 0)
    if s[:len(fin)] != fin or max(sum(a > b for a, b in fin), sum(b > a for a, b in fin)) >= need or max(van) > 6:
        return None
    pts = None
    if pt and max(van) <= 6:                                   # 0, 15, 30, 40, ventaja; en el tie-break, los puntos tal cual
        pts = tuple(pt) if van == (6, 6) else tuple({0: 0, 15: 1, 30: 2, 40: 3, 50: 4}.get(x, 0) for x in pt)
    E = M.vivo(m["m"], m["S"], g["bo"], g["tour"], tuple(fin), van, pts, sv, (K or {}).get("win")); ya = sum(map(sum, fin)) + sum(van); n = len(fin) + 1; ks = ((K or {}).get("set") or {}).get(str(n)); ps = E["ps"] if ks is None else .3 * E["ps"] + .7 * ks
    L, po, kt = linea(E["tot"], K, ya); G = M.guion(E, need, tuple(fin), van, L, po >= .5, ps >= .5, casa_hand(E, K)); x = [(k, v) for k, v in E["D"].items() if (k[0] > k[1]) == (ps >= .5)]
    r = con_hand({"n": n, "p": rd(E["p"]), "kw": (K or {}).get("win"), "ps": rd(ps), "ks": ks, "L": L, "pO": rd(po), "kt": kt, "exp": round(E["exp"], 1), "g": [list(q) for q in fin] + G, "ms": list(max(x, key=lambda q: q[1])[0]) if x else None, "van": ya}, E, K, [list(q) for q in fin] + G)
    return aprox(r, K, n, lambda: M.vivo(m["m"], m["S"], g["bo"], g["tour"], tuple(fin), van, pts, sv, K["win"], 1.))


# ---------------------------------------------------------------- calificar y guardar
def aciertos(g):
    """[ganador, total, 1er set, hándicap] -> (acertados, calificados)"""
    m = g["model"]; t = sum(map(sum, g["s"])); r = [(m["p"] >= .5) == (g["w"] == 0), (t > m["L"]) == (m["pO"] >= .5), (m["s1"] >= .5) == (g["s"][0][0] > g["s"][0][1])]
    if m.get("hc"):
        r.append((sum(a - b for a, b in g["s"]) > m["hc"][0]) == (m["hc"][1] >= .5))
    return sum(r), len(r)


def guardar_dias(games):
    ind = load(os.path.join(DIAS, "indice.json"), {}); por, cambio = {}, False
    for g in games:
        if g.get("model") and completo(g):
            por.setdefault((datetime.fromtimestamp(ts(g["utc"]), timezone.utc) - timedelta(hours=8)).strftime("%Y%m%d"), []).append(g)
    for d, L in por.items():
        p = os.path.join(DIAS, d + ".json"); D = load(p, {"games": {}}); n = json.dumps(D["games"], sort_keys=True)
        for g in L:
            v = D["games"].get(g["id"]) or {}; D["games"][g["id"]] = dict(g, sets=g.get("sets") or v.get("sets"))
        if json.dumps(D["games"], sort_keys=True) != n:
            cambio = True; escribe(p, D); a = [aciertos(x) for x in D["games"].values()]; ind[d] = [sum(x[0] for x in a), sum(x[1] for x in a), len(a)]
    if cambio:
        escribe(os.path.join(DIAS, "indice.json"), ind)


def main():
    prev = load(OUT, {}); old = {g["id"]: g for g in prev.get("games") or []}; hoy = datetime.now(timezone.utc).replace(tzinfo=None); hoy = datetime(hoy.year, hoy.month, hoy.day); now = time.time(); t0 = U.now_iso(); hist = prev.get("hist") or {}
    R = load(RAT, None)
    if not R:
        log("Tenis: falta data/ten_fuerza.json"); return
    G = tablero([(hoy + timedelta(days=i)).strftime("%Y%m%d") for i in (-1, 0, 1, 2)])
    try:
        con_kalshi(G, old)
    except Exception as e:  # noqa: BLE001  (sin Kalshi salen los de ESPN)
        log("   Kalshi: partidos", type(e).__name__, e)
    # el nivel se guarda cada 6 horas: el archivo pesa y no hace falta más seguido
    if now - R.get("t", 0) > 6 * 3600 or R["hasta"] < (hoy - timedelta(days=3)).strftime("%Y-%m-%d"):
        copia = json.dumps(R)
        try:
            T = ponerse_al_dia(R, hoy); T.update(G); n = aprender(R, T); R["t"] = int(now)
            if G or T:
                R["hasta"] = max(R["hasta"], (hoy - timedelta(days=2)).strftime("%Y-%m-%d"))
            log(f"   Tenis: aprendió de {n} partidos"); escribe(RAT, R)
        except Exception as e:  # noqa: BLE001  (con lo de antes sigue funcionando)
            log("   Tenis: error al aprender", type(e).__name__, e); R = json.loads(copia)
    if not G:
        log("Tenis: ESPN no respondió o no hay torneos; se queda lo anterior"); G = {k: v for k, v in old.items() if ts(v["utc"]) > now - 40 * 3600}
    L = [g for g in G.values() if not re.search(r"qualif", g["ronda"], re.I) and now - 40 * 3600 < ts(g["utc"]) < now + 60 * 3600 and ts(g["utc"])]
    for g in L:                                                # siempre en el mismo orden que la primera vez, antes de pedir precios
        o = old.get(g["id"])
        if o and o["a"]["i"] == g["b"]["i"]:
            g.update(a=g["b"], b=g["a"], s=[q[::-1] for q in g["s"]], w=None if g["w"] is None else 1 - g["w"])
            if g.get("kid"):
                g["kid"] = g["kid"][::-1]
    I = {t: indice(R, t) for t in ("atp", "wta")}; K = {}; pre = [g for g in L if g["state"] == "pre"]
    try:
        K = precios(pre) if pre else {}
    except Exception as e:  # noqa: BLE001  (sin Kalshi sigue todo igual)
        log("   Kalshi tenis: error", type(e).__name__, e)
    vv = U.get("https://api.cubehero.us/cbb_vivo.json", tries=1, timeout=15); V = ((vv.get("ten") or {}).get("sets") or {}) if isinstance(vv, dict) else {}; games = []
    for g in sorted(L, key=lambda x: (x["utc"], x["id"])):
        identifica(R, I, g); o = old.get(g["id"]) or {}
        if g["state"] == "pre":
            g["kalshi"] = K.get(g["id"]) or (o.get("kalshi") if o.get("state") == "pre" else None); g["model"] = analiza(R, I, g, g["kalshi"])
            if (g["kalshi"] or {}).get("win"):
                H = hist.setdefault(g["id"], []); f = [g["kalshi"]["win"], (g["model"] or {}).get("L") if (g["model"] or {}).get("kt") else None]
                if not H or H[-1][1:] != f:
                    H.append([t0, *f])
        else:
            g["kalshi"], g["model"] = o.get("kalshi"), o.get("model")
            g["sets"] = V.get(g["id"]) or o.get("sets")
        if g["model"]:
            games.append(g)
    try:
        guardar_dias(games)
    except Exception as e:  # noqa: BLE001
        log("   Tenis: no se guardó el día", type(e).__name__, e)
    ids = {g["id"] for g in games}
    import sx
    escribe(OUT, {"updated": t0, "sxUpdated": sx._c.get("h") or prev.get("sxUpdated"), "kalshiUpdated": t0 if K else prev.get("kalshiUpdated"), "games": games, "hist": {k: v for k, v in hist.items() if k in ids}})
    log(f"Tenis: {len(games)} partidos, {len(K)} con Kalshi")


if __name__ == "__main__":
    main()
