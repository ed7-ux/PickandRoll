"""Pick&Roll · Fútbol -> data/futbol.json

  - partidos de ayer a 7 días de cada liga (ESPN) con cuotas de DraftKings
  - análisis de antes del partido: gana/empate, total, ambos anotan y tiros de esquina (fut_model.py)
  - jugadores: % de 1 o más, 2 o más... tiros, tiros a puerta y gol; con la alineación en cuanto sale
  - todo se congela al empezar y se califica al terminar (data/registro/fut_dias)
  - fuerza de equipos y jugadores, que aprende sola con cada partido (data/fut_fuerza/<liga>.json)
"""
import difflib, json, os, re, sys, time, unicodedata
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path[:0] = [HERE, os.path.join(ROOT, "scripts", "nfl"), os.path.join(ROOT, "scripts")]
import update_nfl as U  # noqa: E402  (get, now_iso, log)
import fut_model as M  # noqa: E402
import reserva  # noqa: E402

LIGAS = {"eng.1": "Premier League", "uefa.champions": "Champions League", "esp.1": "La Liga", "ita.1": "Serie A", "ger.1": "Bundesliga", "fra.1": "Ligue 1", "mex.1": "Liga MX", "por.1": "Liga Portugal",
         "eng.2": "Championship", "ned.1": "Eredivisie", "bra.1": "Brasileirão", "usa.1": "MLS", "ksa.1": "Saudi Pro League", "aus.1": "A-League Men", "aus.w.1": "A-League Women"}
OUT, RAT = os.path.join(ROOT, "data", "futbol.json"), os.path.join(ROOT, "data", "fut_fuerza")
DIAS = os.path.join(ROOT, "data", "registro", "fut_dias")
SITE = "https://site.api.espn.com/apis/site/v2/sports/soccer"
CORE = "https://sports.core.api.espn.com/v2/sports/soccer/leagues"
log = U.log
K_SERIES = {"eng.1": "KXEPL", "uefa.champions": "KXUCL", "esp.1": "KXLALIGA", "ita.1": "KXSERIEA", "ger.1": "KXBUNDESLIGA", "fra.1": "KXLIGUE1", "mex.1": "KXLIGAMX", "por.1": "KXLIGAPORTUGAL",
            "eng.2": "KXEFLCHAMPIONSHIP", "ned.1": "KXEREDIVISIE", "bra.1": "KXBRASILEIRO", "usa.1": "KXMLS", "ksa.1": "KXSAUDIPL", "aus.1": "KXALEAGUE", "aus.w.1": "KXALEAGUEW"}      # Kalshi: + GAME, TOTAL, BTTS
PROPS = {"266": "s", "267": "t", "230": "g"}                   # tiros, tiros a puerta, anota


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


def dec(a):
    """+150 -> 2.5"""
    try:
        a = float(str(a).replace("EVEN", "100")); return round(1 + (a / 100 if a > 0 else 100 / -a), 3) if a else None
    except (TypeError, ValueError):
        return None


def minuto(t):
    a = re.findall(r"\d+", str(t or ""))
    return min(90, int(a[0])) if a else None


def entero(v):
    try:
        return int(float(v) + .5)
    except (TypeError, ValueError):
        return 0


# ---------------------------------------------------------------- partidos
def cuotas(c):
    o = next((x for x in c.get("odds") or [] if x), None)
    if not o:
        return None
    ml, tt = o.get("moneyline") or {}, o.get("total") or {}
    g = lambda d, *k: (g((d or {}).get(k[0]), *k[1:]) if k else d)  # noqa: E731
    L = {"h": dec(g(ml, "home", "close", "odds")), "d": dec(g(ml, "draw", "close", "odds") or g(o, "drawOdds", "moneyLine")), "a": dec(g(ml, "away", "close", "odds")),
         "total": o.get("overUnder"), "over": dec(g(tt, "over", "close", "odds")), "under": dec(g(tt, "under", "close", "odds")),
         "ab": [dec(g(ml, k, "open", "odds")) for k in ("home", "draw", "away")] + [float(re.sub(r"[^\d.]", "", str(g(tt, "over", "open", "line") or "")) or 0) or None, dec(g(tt, "over", "open", "odds")), dec(g(tt, "under", "open", "odds"))]}
    return L if L["h"] and L["a"] and L["d"] or L["over"] else None


def leer(ev, lg, teams):
    c = (ev.get("competitions") or [{}])[0]; S = {x.get("homeAway"): x for x in c.get("competitors") or []}
    if "home" not in S or "away" not in S:
        return None
    for x in S.values():
        t = x["team"]; rec = next((r.get("summary") for r in x.get("records") or [] if r.get("type") == "total"), "")
        teams[t["id"]] = {"ab": t.get("abbreviation") or "", "short": (t.get("shortDisplayName") or t.get("displayName") or "").strip(), "n": t.get("displayName") or "", "color": "#" + (t.get("color") or "0E1116"), "alt": "#" + (t.get("alternateColor") or "FFFFFF"), "logo": t.get("logo") or "", "rec": rec}
    st = c.get("status") or ev.get("status") or {}; ty = st.get("type") or {}
    return {"id": str(ev["id"]), "lg": lg, "utc": ev.get("date"), "home": S["home"]["team"]["id"], "away": S["away"]["team"]["id"], "state": ty.get("state"), "done": bool(ty.get("completed")), "tname": ty.get("name") or "",
            "sh": entero(S["home"].get("score")), "sa": entero(S["away"].get("score")), "period": st.get("period") or 0, "clock": str(st.get("displayClock") or ""), "lines": cuotas(c)}


def tablero(lg, dias, teams, cal=None):
    """Partidos de esos días. ESPN dice qué días hay partido: los demás no se piden."""
    out = {}
    for d in dias:
        if cal and d not in cal:
            continue
        j = U.get(f"{SITE}/{lg}/scoreboard?dates={d}") or {}
        if cal is None:
            cal = {datetime.fromtimestamp(ts(x), timezone.utc).strftime("%Y%m%d") for x in ((j.get("leagues") or [{}])[0].get("calendar") or []) if isinstance(x, str)} or None
        for ev in j.get("events") or []:
            g = leer(ev, lg, teams)
            if g:
                out[g["id"]] = g
    return out


# ---------------------------------------------------------------- resumen de un partido
def resumen(lg, gid):
    return de_resumen(U.get(f"{SITE}/{lg}/summary?event={gid}&lang=en", tries=2, timeout=30) or {})


def de_resumen(s):
    """{eq: {equipo: {s, t, c, pos, am, ro}}, jug: [[equipo, id, nombre, posición, titular, minutos, tiros, a puerta, goles]]}"""
    eq = {}
    for t in (s.get("boxscore") or {}).get("teams") or []:
        x = {q.get("name"): q.get("displayValue") for q in t.get("statistics") or []}
        if "totalShots" in x:
            eq[t["team"]["id"]] = {"s": entero(x["totalShots"]), "t": entero(x.get("shotsOnTarget")), "c": entero(x.get("wonCorners")), "pos": entero(x.get("possessionPct")), "am": entero(x.get("yellowCards")), "ro": entero(x.get("redCards"))}
    J = []
    for t in s.get("rosters") or []:
        for p in t.get("roster") or []:
            a = p.get("athlete") or {}
            if not a.get("id"):
                continue
            q = [m for m in (minuto((x.get("clock") or {}).get("displayValue")) for x in p.get("plays") or [] if x.get("substitution")) if m is not None]
            v = {x.get("name"): x.get("value") for x in p.get("stats") or []}; tit, si, so = bool(p.get("starter")), bool(p.get("subbedIn")), bool(p.get("subbedOut"))
            mn = (q[0] if so and q else 90) if tit else max(1, (q[1] if so and len(q) > 1 else 90) - (q[0] if q else 70)) if si else 0
            J.append([t["team"]["id"], str(a["id"]), a.get("displayName") or "", (p.get("position") or {}).get("abbreviation") or "SUB", int(tit), mn, entero(v.get("totalShots")), entero(v.get("shotsOnTarget")), entero(v.get("totalGoals"))])
    return {"eq": eq, "jug": J}


def aprender(R, lg, hoy):
    """Suma los partidos terminados desde la última vez"""
    ini = max(datetime.strptime(R["hasta"], "%Y-%m-%d") if R["hasta"] else hoy, hoy - timedelta(days=21)); n = 0
    G = tablero(lg, [(ini + timedelta(days=i)).strftime("%Y%m%d") for i in range((hoy - ini).days + 1)], {})
    for g in sorted(G.values(), key=lambda x: (x["utc"], x["id"])):
        if not g["done"] or g["id"] in R["hechos"] or g["utc"][:10] < R["hasta"] or "FULL_TIME" not in g["tname"] and "FINAL" not in g["tname"]:
            continue
        s = resumen(lg, g["id"]); e = s["eq"]
        if g["home"] not in e or g["away"] not in e or len(s["jug"]) < 22:
            log(f"   {lg}: {g['id']} todavía sin estadísticas"); break      # se reintenta en la siguiente vuelta, en orden
        M.aprende(R, {"id": g["id"], "dia": g["utc"][:10], "h": g["home"], "a": g["away"], "g": [g["sh"], g["sa"]], **{k: [e[g["home"]][k], e[g["away"]][k]] for k in "stc"}, "jug": s["jug"]}); n += 1
    if n:
        log(f"   {LIGAS[lg]}: aprendió de {n} partidos")


# ---------------------------------------------------------------- cuotas extra de DraftKings
def extras(lg, gid):
    """({si, no, cl, cmas, cmenos}, {jugador: {s: {n: cuota}, t: {n: cuota}, g: cuota}})"""
    E, J, dos, p = {}, {}, {"152": [], "257": []}, 1
    while p < 4:
        j = U.get(f"{CORE}/{lg}/events/{gid}/competitions/{gid}/odds/100/propBets?limit=1000&page={p}", tries=2, timeout=30) or {}
        for x in j.get("items") or []:
            t = str((x.get("type") or {}).get("id")); c = x.get("current") or {}; o = (c.get("over") or {}).get("decimal"); n = (c.get("target") or {}).get("value")
            if not o:
                continue
            if t in dos:
                dos[t].append((o, n))
            elif t in PROPS and x.get("athlete"):
                i = x["athlete"]["$ref"].split("?")[0].rsplit("/", 1)[-1]; q = J.setdefault(i, {})
                if t == "230":
                    q["g"] = round(o, 2)
                else:
                    q.setdefault(PROPS[t], {})[str(int(n or 1))] = round(o, 2)
        if p >= (j.get("pageCount") or 1):
            break
        p += 1
    if len(dos["152"]) == 2:
        E["si"], E["no"] = dos["152"][0][0], dos["152"][1][0]
    por = {}                                                   # antes del partido vienen varias líneas de esquinas: la más pareja
    for o, n in dos["257"]:
        por.setdefault(n, []).append(o)
    b = min(((abs(1 / v[0] - 1 / v[1]), n, v) for n, v in por.items() if n and len(v) == 2), default=None)
    if b:
        E["cl"], E["cmas"], E["cmenos"] = b[1], b[2][0], b[2][1]
    return E, J


def dk_vivo(c, b, home, away):
    """Cuotas EN VIVO de DraftKings (casa 200 de ESPN). c: la línea principal; b: los demás mercados. Cada pareja viene como Más/Sí y luego Menos/No.
    {g: [local, empate, visita], sp: [hándicap del local, local, visita], tot: [línea, más, menos], dc: [local o empate, visita o empate], si: [sí, no], eq: {h|a: {línea: [más, menos]}}, c: {línea: [más, menos]}}"""
    c, r = c or {}, {}; h, a = c.get("homeTeamOdds") or {}, c.get("awayTeamOdds") or {}; g = [dec(h.get("moneyLine")), dec((c.get("drawOdds") or {}).get("moneyLine")), dec(a.get("moneyLine"))]
    if any(g):
        r["g"] = g
    num = lambda v: float(v) if re.fullmatch(r"[+-]?\d+(\.\d+)?", str(v or "")) else None  # noqa: E731
    s = num((((h.get("current") or {}).get("pointSpread")) or {}).get("american")); u = [dec(h.get("spreadOdds")), dec(a.get("spreadOdds"))]
    if s is not None and all(u):
        r["sp"] = [s, *u]
    t = [dec(c.get("overOdds")), dec(c.get("underOdds"))]
    if num(c.get("overUnder")) and all(t):
        r["tot"] = [num(c["overUnder"]), *t]
    par, dc = {}, {}
    for x in b or []:
        k = str((x.get("type") or {}).get("id")); y = x.get("current") or {}; o = (y.get("over") or {}).get("decimal"); n = (y.get("target") or {}).get("value"); e = (((x.get("team") or {}).get("$ref") or "").split("?")[0].rsplit("/", 1)[-1])
        if not o or x.get("athlete"):
            continue
        if k in ("152", "253", "257"):
            par.setdefault((k, e, n), []).append(round(o, 2))
        elif k == "282" and e:
            dc[e] = round(o, 2)
    if dc.get(home) or dc.get(away):
        r["dc"] = [dc.get(home), dc.get(away)]
    for (k, e, n), v in par.items():
        if len(v) != 2:                                        # sin su pareja no se sabe cuál lado es
            continue
        if k == "152":
            r["si"] = v
        elif n is not None and k == "257":
            r.setdefault("c", {})[f"{n:g}"] = v
        elif n is not None and e in (home, away):
            r.setdefault("eq", {}).setdefault("h" if e == home else "a", {})[f"{n:g}"] = v
    return r or None


def dks_vivo(G):
    """{id: cuotas en vivo de DraftKings, con su hora} de los partidos en juego. Sin reintentos: la siguiente vuelta es en segundos."""
    def una(g):
        try:
            u = f"{CORE}/{g['lg']}/events/{g['id']}/competitions/{g['id']}/odds/200"; r = dk_vivo(U.get(u, tries=1, timeout=8), (U.get(u + "/propBets?limit=1000", tries=1, timeout=12) or {}).get("items"), g["home"], g["away"])
            return g["id"], dict(r, t=U.now_iso()) if r else None
        except Exception:  # noqa: BLE001
            return g["id"], None
    with ThreadPoolExecutor(6) as ex:
        return {k: v for k, v in ex.map(una, G) if v}


# ---------------------------------------------------------------- Kalshi
def limpio(s):
    s = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode().lower().replace("utd", "united").replace("nottm", "nottingham")
    return " ".join(w for w in re.sub(r"[^a-z ]", " ", s).split() if w not in ("fc", "cf", "afc", "sc", "cd", "sl", "cp", "city", "town", "united", "the", "de", "do", "da"))


def parecido(a, t):
    """0 a 1: qué tanto se parece el nombre de Kalshi al del equipo de ESPN"""
    x, y = reserva.quien(a), reserva.quien(t.get("n"))
    if x and y:
        return float(x == y)
    a = limpio(a); m = 0
    for b in (limpio(t.get("n")), limpio(t.get("short"))):
        if a and b:
            x, y = set(a.split()), set(b.split()); m = max(m, difflib.SequenceMatcher(None, a, b).ratio(), .95 if x <= y or y <= x else 0)
    return m


def kalshi(games, teams, diag=None, vivo=False):
    """{id: {win: [local, empate, visita], total: [[línea, p, vol]], si: p, sp: [[x, P(el local gana por más de x), vol]]}}. sp solo en vivo"""
    import kalshi as K
    out = {}
    for lg, base in K_SERIES.items():
        L = [g for g in games if g["lg"] == lg]
        if not L:
            continue
        try:
            ms = K._markets(base + "GAME")
        except Exception as e:  # noqa: BLE001
            log(f"   Kalshi {lg}:", type(e).__name__); continue
        ev, cod, por, malos = {}, {}, {}, []
        for m in ms:
            por.setdefault((m.get("event_ticker") or "").split("-")[-1], []).append(m)
        for tail, M_ in por.items():
            eq = [(m.get("yes_sub_title") or "", m) for m in M_ if not re.search(r"^(tie|draw)", (m.get("yes_sub_title") or "").strip(), re.I) and not (m.get("ticker") or "").endswith(("-TIE", "-DRAW"))]
            if len(eq) != 2:
                continue
            c = []
            for g in L:
                if (datetime.fromtimestamp(ts(g["utc"]), timezone.utc) - timedelta(hours=5)).strftime("%y%b%d").upper() != tail[:7]:
                    continue
                for i, j in ((0, 1), (1, 0)):
                    a, b = parecido(eq[i][0], teams[g["home"]]), parecido(eq[j][0], teams[g["away"]]); c.append((max(a, b) + .5 * min(a, b), max(a, b), g, i, j))
            c.sort(key=lambda x: -x[0])
            if not c or c[0][1] < .72 or (len(c) > 1 and c[1][2] is not c[0][2] and c[0][0] - c[1][0] < .1):
                if c:
                    malos.append(" / ".join(x[0] for x in eq))
                continue
            _, _, g, i, j = c[0]; tie = next((m for m in M_ if m not in (eq[0][1], eq[1][1])), None); p = [K._mid(eq[i][1]), K._mid(tie) if tie else None, K._mid(eq[j][1])]; ev[tail] = g["id"]; cod[tail] = [(eq[k][1].get("ticker") or "").split("-")[-1] for k in (i, j)]
            if None not in p and .85 < sum(p) < 1.15:
                out[g["id"]] = {"win": [round(x / sum(p), 3) for x in p]}
        n = {}
        for kind in ("TOTAL", "BTTS") + (("SPREAD",) if vivo else ()):
            time.sleep(1.2)
            try:
                mk = K._markets(base + kind)
            except Exception as e:  # noqa: BLE001
                n[kind] = type(e).__name__; continue
            n[kind] = len(mk)
            for m in mk:
                i = ev.get((m.get("event_ticker") or "").split("-")[-1]); p = K._mid(m)
                if not i or p is None:
                    continue
                if kind == "TOTAL" and m.get("floor_strike") is not None:
                    out.setdefault(i, {}).setdefault("total", []).append([float(m["floor_strike"]), p, K._vol(m)])
                elif kind == "SPREAD" and m.get("floor_strike") is not None:
                    e = re.sub(r"\d+$", "", (m.get("ticker") or "").split("-")[-1]); c = cod[m["event_ticker"].split("-")[-1]]; x = float(m["floor_strike"])
                    if e in c:
                        out.setdefault(i, {}).setdefault("sp", []).append([x, p, K._vol(m)] if e == c[0] else [-x, round(1 - p, 3), K._vol(m)])
                elif kind == "BTTS":
                    out.setdefault(i, {})["si"] = p
        log(f"   Kalshi {LIGAS.get(lg, lg)}: {len(por)} partidos, {len(ev)} reconocidos" + (f" · sin reconocer: {', '.join(malos[:4])}" if malos else ""))
        if diag is not None:
            diag[lg] = {"partidos": len(por), "reconocidos": len(ev), "faltan": malos[:8], **n}
        time.sleep(1.2)
    for o in out.values():
        if "total" in o:
            o["total"] = sorted(sorted(o["total"], key=lambda r: abs(r[1] - .5))[:6])
    return out


# ---------------------------------------------------------------- jugadores
def plantilla(R, g, ali, O):
    """{h|a: [{i, n, q, st, mn, s: [% de 1+..5+], t: [1+..3+], g, u: últimos partidos, o: cuotas DK}]}  st: 2 titular confirmado, 1 probable, 0 suplente"""
    out = {}; mus = {k: M.espera(R, g["home"], g["away"], k) for k in "st"}; mus["g"] = (g["model"]["mh"], g["model"]["ma"])
    dias = {}                                                  # últimos partidos de cada equipo, para saber quién viene jugando
    for j in R["J"].values():
        dias.setdefault(j.get("e"), set()).update(u[0] for u in j["u"][-6:])
    for lado, t in (("h", g["home"]), ("a", g["away"])):
        ult = sorted(dias.get(t) or [])[-5:]; L = []
        for i, j in R["J"].items():
            conf = ali.get(i)
            if j.get("q") == "G" or (conf is None and (ali or j.get("e") != t)) or (conf and conf[0] != t):
                continue
            tit = sum(u[2] for u in j["u"] if u[0] in ult); jug = sum(1 for u in j["u"] if u[0] in ult)
            if conf is None and not jug:
                continue
            st = (2 if conf[1] else 0) if conf else 1 if tit >= max(2, len(ult) * .5) else 0; mn = M.minutos(R, i) if st else 22
            mu = {k: M.jugador(R, g["home"], g["away"], lado == "h", i, j.get("q") or "M", k, mn, mus[k]) for k in "stg"}
            L.append({"i": i, "n": j["n"], "q": j.get("q") or "M", "st": st, "mn": round(mn), "mu": [round(mu[k], 2) for k in "stg"], "s": [round(M.p_mas(mu["s"], "s", n), 3) for n in range(1, 6)], "t": [round(M.p_mas(mu["t"], "t", n), 3) for n in range(1, 4)],
                      "g": round(M.p_mas(mu["g"], "g", 1), 3), "u": [[u[0][5:], u[3], u[4], u[5], u[1]] for u in j["u"]], "o": O.get(i) or {}})
        orden = sorted(L, key=lambda x: (-min(1, x["st"]), -x["mu"][0])); out[lado] = [x for x in orden if x["st"]][:11] + [x for x in orden if not x["st"]][:7]
    return out


# ---------------------------------------------------------------- registro por día
def aciertos(g):
    """(acertados, calificados): ganador, total, ambos anotan y tiros de esquina"""
    m, T, w = g["model"], g["sh"] + g["sa"], 0 if g["sh"] > g["sa"] else 1 if g["sh"] == g["sa"] else 2
    r = [max(range(3), key=lambda i: m["p"][i]) == w, (m["btts"] >= .5) == (g["sh"] > 0 and g["sa"] > 0)]
    if T != m["total"]:
        r.append((T > m["total"]) == (m["pOver"] >= .5))
    b = g.get("box") or {}
    if b and b["h"]["c"] + b["a"]["c"] != m["cl"]:
        r.append((b["h"]["c"] + b["a"]["c"] > m["cl"]) == (m["pc"] >= .5))
    return sum(r), len(r)


def guardar_dias(games, teams):
    ind = load(os.path.join(DIAS, "indice.json"), {}); por, cambio = {}, False
    for g in games:
        if g["done"] and g.get("model") and g.get("box"):
            por.setdefault((datetime.fromtimestamp(ts(g["utc"]), timezone.utc) - timedelta(hours=8)).strftime("%Y%m%d"), []).append(g)
    for d, L in por.items():
        p = os.path.join(DIAS, d + ".json"); D = load(p, {"teams": {}, "games": {}}); n = len(D["games"])
        for g in L:
            if g["id"] in D["games"]:
                continue
            x = {k: g.get(k) for k in ("id", "lg", "utc", "home", "away", "state", "done", "sh", "sa", "period", "lines", "model", "box", "kalshi", "half")}
            x["pl"] = {k: [{q: v for q, v in j.items() if q != "u"} for j in g["pl"][k] if j.get("r")] for k in "ha"} if g.get("pl") else None
            D["games"][g["id"]] = x
            for t in (g["home"], g["away"]):
                D["teams"][t] = teams[t]
        if len(D["games"]) != n:
            cambio = True; escribe(p, D); ind[d] = {}
            for x in D["games"].values():
                a, b = aciertos(x); q = ind[d].setdefault(x["lg"], [0, 0, 0]); ind[d][x["lg"]] = [q[0] + a, q[1] + b, q[2] + 1]
    if cambio:
        escribe(os.path.join(DIAS, "indice.json"), ind)


def main():
    prev = load(OUT, {}); old = {g["id"]: g for g in prev.get("games") or []}; hoy = datetime.now(timezone.utc).replace(tzinfo=None); hoy = datetime(hoy.year, hoy.month, hoy.day); now = time.time()
    teams, games, hist, t0 = {}, [], prev.get("hist") or {}, U.now_iso()
    for lg in LIGAS:
        archivo = os.path.join(RAT, lg + ".json"); R = load(archivo, None)
        if not R:
            log(f"Fútbol: falta la fuerza de {lg}"); continue
        copia = json.dumps(R)
        try:
            aprender(R, lg, hoy)
        except Exception as e:  # noqa: BLE001  (con lo de antes sigue funcionando)
            log(f"   {lg}: error al aprender", type(e).__name__, e); R = json.loads(copia)
        if json.dumps(R) != copia:
            escribe(archivo, R)
        G = tablero(lg, [(hoy + timedelta(days=i)).strftime("%Y%m%d") for i in range(-1, 8)], teams)
        if not G:
            log(f"   {lg}: ESPN no respondió; se queda lo anterior")
            games += [g for g in old.values() if g["lg"] == lg]
            for g in games:
                for t in (g["home"], g["away"]):
                    if t in (prev.get("teams") or {}):
                        teams.setdefault(t, prev["teams"][t])
            continue
        pre = [g for g in G.values() if g["state"] == "pre" and ts(g["utc"]) - now < 60 * 3600]
        with ThreadPoolExecutor(4) as ex:
            X = dict(zip([g["id"] for g in pre], ex.map(lambda g: extras(lg, g["id"]), pre)))
        reserva.rellena([g for g in G.values() if g["state"] == "pre"], lg, lambda t: [teams[t]["n"], teams[t]["short"]], old, log)      # lo que DraftKings no traiga
        for g in sorted(G.values(), key=lambda x: (x["utc"], x["id"])):
            o = old.get(g["id"]) or {}
            if g["state"] == "pre":
                E, O = X.get(g["id"]) or ({}, {}); L = g["lines"] or o.get("lines")
                if not L:
                    L = {}
                for k in ("si", "no", "cl", "cmas", "cmenos"):
                    v = E.get(k) or (o.get("lines") or {}).get(k)
                    if v:
                        L[k] = v
                g["lines"] = L; g["model"] = M.analiza(R, g["home"], g["away"], L); ali = {}
                if 0 < ts(g["utc"]) - now < 2 * 3600:
                    s = resumen(lg, g["id"]); tit = [j for j in s["jug"] if j[4]]
                    if len(tit) >= 20:
                        ali = {j[1]: (j[0], j[4]) for j in s["jug"]}
                g["ali"] = bool(ali)
                if not O:                                       # si DraftKings no contesta se quedan las últimas
                    O = {j["i"]: j["o"] for k in "ha" for j in (o.get("pl") or {}).get(k, [])}
                g["pl"] = plantilla(R, g, ali, O) if ts(g["utc"]) - now < 60 * 3600 else None      # los jugadores, 2 días y medio antes: el archivo queda ligero
                if L.get("h"):
                    f = [L.get(k) for k in ("h", "d", "a", "total", "over", "under")]; H = hist.setdefault(g["id"], [["open", *L["ab"]]] if L.get("ab") and L["ab"][0] else [])
                    if not H or H[-1][1:] != f:
                        H.append([t0, *f])
            elif o.get("model"):
                for k in ("lines", "model", "pl", "ali", "box"):
                    g[k] = o.get(k)
                if g["done"] and not g["box"]:
                    s = resumen(lg, g["id"])
                    if g["home"] in s["eq"] and g["away"] in s["eq"]:
                        g["box"] = {"h": s["eq"][g["home"]], "a": s["eq"][g["away"]]}; r = {j[1]: j[5:] for j in s["jug"] if j[5] > 0}
                        for k in "ha":
                            for j in (g["pl"] or {}).get(k, []):
                                j["r"] = r.get(j["i"])          # [minutos, tiros, a puerta, goles]; None si no jugó
            else:
                continue
            games.append(g)
    if not games:
        log("Fútbol: sin partidos"); return
    diag, kal = {}, {}
    try:
        kal = kalshi([g for g in games if g["state"] == "pre"], teams, diag)
    except Exception as e:  # noqa: BLE001  (sin Kalshi sigue todo igual)
        log("   Kalshi fútbol: error", type(e).__name__, e)
    for g in games:
        g["kalshi"] = kal.get(g["id"]) or (old.get(g["id"]) or {}).get("kalshi")
    vv = U.get("https://api.cubehero.us/cbb_vivo.json", tries=1, timeout=15); H = ((vv.get("fut") or {}).get("half") or {}) if isinstance(vv, dict) else {}
    for g in games:                                            # análisis de medio tiempo, que hace la VPS
        g["half"] = H.get(g["id"]) or (old.get(g["id"]) or {}).get("half")
    try:
        guardar_dias(games, teams)
    except Exception as e:  # noqa: BLE001
        log("   Fútbol historial: error", type(e).__name__, e)
    ids = {g["id"] for g in games}; usa = {t for g in games for t in (g["home"], g["away"])}; games.sort(key=lambda g: (g["utc"], g["id"]))
    escribe(OUT, {"updated": U.now_iso(), "ligas": LIGAS, "teams": {k: v for k, v in teams.items() if k in usa}, "games": games, "sxUpdated": reserva.leido[0] or prev.get("sxUpdated"), "kalshiUpdated": U.now_iso() if kal else prev.get("kalshiUpdated"), "kd": diag, "hist": {k: v for k, v in hist.items() if k in ids}})
    log(f"Fútbol: {len(games)} partidos · {sum(1 for g in games if (g.get('lines') or {}).get('h'))} con cuota · {os.path.getsize(OUT) // 1024} KB")


if __name__ == "__main__":
    main()
