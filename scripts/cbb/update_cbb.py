"""Pick&Roll · básquet colegial (hombres) -> data/cbb.json

  - partidos de ayer, hoy y mañana que tienen línea de DraftKings (ESPN)
  - análisis IA antes del partido (cbb_model.py): se congela al empezar y se califica al terminar
  - Kalshi: ganador, hándicap y total
  - movimiento de líneas (data/cbb_odds_hist.json)
  - ratings propios de cada equipo, que aprenden solos con cada resultado (data/cbb_ratings.json)
Sin props. No toca nada de la NBA ni de la NFL (solo reutiliza sus funciones de lectura).
"""
import json, os, re, sys, time
from datetime import datetime, timedelta, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path[:0] = [HERE, os.path.join(ROOT, "scripts", "nfl"), os.path.join(ROOT, "scripts")]
import update_nfl as U  # noqa: E402  (get, parse_odds, record_lines, now_iso, log)
import cbb_model as M  # noqa: E402

OUT = os.path.join(ROOT, "data", "cbb.json")
HIST = os.path.join(ROOT, "data", "cbb_odds_hist.json")
RAT = os.path.join(ROOT, "data", "cbb_ratings.json")
SITE = "https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball"
K_SERIES = {"win": "KXNCAAMBGAME", "spread": "KXNCAAMBSPREAD", "total": "KXNCAAMBTOTAL", "team": "KXNCAAMBTEAMTOTAL"}      # team: puntos o goles por equipo, solo con partidos en juego
GRANDES = {"2", "4", "7", "8", "23"}            # ACC, Big East, Big Ten, Big 12 y SEC
log = U.log


def load(p, d):
    try:
        return json.load(open(p))
    except Exception:  # noqa: BLE001
        return d


def ts(utc):
    return datetime.strptime(utc[:16], "%Y-%m-%dT%H:%M").replace(tzinfo=timezone.utc).timestamp()


def dia_et(t=None):
    """Día en hora del Este (así ordena ESPN sus partidos)."""
    return (datetime.fromtimestamp(t, timezone.utc) if t else datetime.now(timezone.utc)) - timedelta(hours=5)


def temporada(d):
    return d.year + (1 if d.month >= 8 else 0)


def leer(ev, teams):
    """Un partido del scoreboard de ESPN en el formato de la app. Los equipos se identifican por su id de ESPN."""
    c = (ev.get("competitions") or [{}])[0]
    side = {x.get("homeAway"): x for x in c.get("competitors", [])}
    if "home" not in side or "away" not in side:
        return None
    ids = {}
    for k, x in side.items():
        t = x.get("team") or {}
        i = str(t.get("id")); ids[k] = i
        rk = (x.get("curatedRank") or {}).get("current") or 99
        rec = next((r.get("summary") for r in x.get("records") or [] if r.get("type") in ("total", "overall") or r.get("name") == "overall"), "")
        teams[i] = {"ab": t.get("abbreviation") or "", "short": t.get("shortDisplayName") or t.get("location") or "", "loc": t.get("location") or "",
                    "name": t.get("displayName") or "", "color": "#" + (t.get("color") or "0E1116"), "alt": "#" + (t.get("alternateColor") or "FFFFFF"),
                    "rec": rec, "rank": rk if 0 < rk <= 25 else None, "conf": str(t.get("conferenceId") or "")}
    st = c.get("status") or ev.get("status") or {}
    ty = st.get("type") or {}
    lq = lambda k: [int(float(q.get("value") or 0)) for q in side[k].get("linescores") or []]  # noqa: E731
    ven = c.get("venue") or {}
    return {"id": str(ev.get("id")), "utc": ev.get("date"), "home": ids["home"], "away": ids["away"], "neutral": bool(c.get("neutralSite")),
            "conf": bool(c.get("conferenceCompetition")), "venue": ven.get("fullName") or "", "post": ((ev.get("season") or {}).get("type")) == 3,
            "state": ty.get("state"), "done": bool(ty.get("completed")), "tname": ty.get("name") or "", "detail": ty.get("shortDetail") or "",
            "sh": int(side["home"].get("score") or 0), "sa": int(side["away"].get("score") or 0), "period": st.get("period") or 0,
            "clock": st.get("displayClock") or "", "lq": {"h": lq("home"), "a": lq("away")}, "lines": U.parse_odds(c),
            "tv": ", ".join(n for b in c.get("broadcasts") or [] for n in b.get("names") or [])}


def tablero(dias, teams):
    out = {}
    for d in dias:
        j = U.get(f"{SITE}/scoreboard?dates={d}&groups=50&limit=400") or {}
        for ev in j.get("events", []):
            g = leer(ev, teams)
            if g:
                out[g["id"]] = g
    return out


# ---------------------------------------------------------------- ratings
def caja(gid):
    """Posesiones (promedio de los dos, sin prórroga) y triples de un partido terminado."""
    j = U.get(f"{SITE}/summary?event={gid}", tries=2, timeout=25) or {}
    d = {}
    for t in (j.get("boxscore") or {}).get("teams") or []:
        s = {x.get("name"): x.get("displayValue") for x in t.get("statistics") or []}
        par = lambda k: [float(v) for v in re.findall(r"\d+", str(s.get(k) or ""))[:2]] or [0, 0]  # noqa: E731
        n = lambda *k: next((float(s[q]) for q in k if str(s.get(q) or "").replace(".", "", 1).isdigit()), 0.0)  # noqa: E731
        fg, ft, t3 = par("fieldGoalsMade-fieldGoalsAttempted"), par("freeThrowsMade-freeThrowsAttempted"), par("threePointFieldGoalsMade-threePointFieldGoalsAttempted")
        if len(fg) < 2 or fg[1] < 30:
            continue
        d[t.get("homeAway") or ("home" if d.get("away") else "away")] = (fg[1] - n("offensiveRebounds") + n("totalTurnovers", "turnovers") + .475 * ft[1], t3)
    if "home" not in d or "away" not in d:
        return None, None
    return (d["home"][0] + d["away"][0]) / 2, (d["home"][1][0], d["home"][1][1], d["away"][1][0], d["away"][1][1])


def aprender(R, hoy):
    """Suma a los ratings los partidos terminados desde la última vez."""
    ini = datetime.strptime(R.get("hasta") or hoy.strftime("%Y-%m-%d"), "%Y-%m-%d")
    fin = datetime(hoy.year, hoy.month, hoy.day)
    ini = max(ini, fin - timedelta(days=12))
    G = tablero([(ini + timedelta(days=i)).strftime("%Y%m%d") for i in range((fin - ini).days + 1)], {})
    ya, n, sin = set(R["hechos"]), 0, 0
    for g in sorted(G.values(), key=lambda x: x["utc"]):
        if g["id"] in ya or not g["done"] or g["sh"] + g["sa"] < 60:
            continue
        ps, t3 = caja(g["id"])
        per = max(g["period"] or 2, 2)
        ps = ps / (1 + .125 * (per - 2)) if ps else None
        sin += ps is None
        M.aprende(R, g["home"], g["away"], g["sh"], g["sa"], g["neutral"], ts(g["utc"]), temporada(hoy), ps, per, t3)
        R["hechos"].append(g["id"]); n += 1
    R["hechos"] = R["hechos"][-900:]
    R["hasta"] = (fin - timedelta(days=1)).strftime("%Y-%m-%d")      # vuelve a mirar ayer por si algo terminó tarde
    for x in R["teams"].values():
        x[:3] = [round(v, 3) for v in x[:3]]; x[5] = round(x[5], 2)
    R["muE"], R["muP"] = round(R["muE"], 3), round(R["muP"], 3)
    if n:
        log(f"   ratings: {n} partidos nuevos ({sin} sin estadísticas)")
    return n


# ---------------------------------------------------------------- Kalshi
def limpio(s):
    import unicodedata
    s = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode().lower().replace("&", " and ").replace("'", "")
    w = re.sub(r"[^a-z0-9 ]", " ", s).split()
    return "".join("state" if x == "st" and i else "saint" if x == "st" else x for i, x in enumerate(w))


def kalshi(games, teams):
    """{id: {win: {equipo: p}, spread: [[equipo, x, p, vol]], total: [[línea, p, vol]]}}"""
    if not games:
        return {}
    import kalshi as K
    nom = {}
    for g in games:
        d = dia_et(ts(g["utc"])).strftime("%y%b%d").upper()
        for t in (g["home"], g["away"]):
            for k in ("loc", "short", "ab"):
                nom.setdefault((d, limpio(teams[t][k])), (g, t))
    ev, out = {}, {}
    try:
        ms = K._markets(K_SERIES["win"])
    except Exception as e:  # noqa: BLE001
        log("   Kalshi colegial:", type(e).__name__); return {}
    por = {}
    for m in ms:
        tail = (m.get("event_ticker") or "").split("-")[-1]
        por.setdefault(tail, []).append((m, (m.get("ticker") or "").split("-")[-1], limpio(m.get("yes_sub_title"))))
    for tail, L in por.items():
        hit = [(c, nom.get((tail[:7], n))) for _, c, n in L]
        g = next((h[0] for _, h in hit if h), None)
        if not g or len({h[0]["id"] for _, h in hit if h}) > 1:
            continue
        code = {c: h[1] for c, h in hit if h}
        if len(L) == 2 and len(code) == 1:                       # un nombre distinto: el otro equipo por descarte
            t0 = next(iter(code.values())); c2 = next(c for c, h in hit if not h)
            code[c2] = g["away"] if t0 == g["home"] else g["home"]
        ev[tail] = (g["id"], code)
        for m, c, _ in L:
            p = K._mid(m)
            if p is not None and c in code:
                out.setdefault(g["id"], {}).setdefault("win", {})[code[c]] = p
    for kind in ("spread", "total") + (("team",) if any(g.get("state") == "in" for g in games) else ()):
        time.sleep(1.2)
        try:
            ms = K._markets(K_SERIES[kind])
        except Exception as e:  # noqa: BLE001
            log("   Kalshi colegial", kind, type(e).__name__); break
        for m in ms:
            x = ev.get((m.get("event_ticker") or "").split("-")[-1]); p = K._mid(m); s = m.get("floor_strike")
            if not x or p is None or s is None:
                continue
            o = out.setdefault(x[0], {})
            if kind == "total":
                o.setdefault("total", []).append([float(s), p, K._vol(m)])
            else:
                t = x[1].get(re.sub(r"[0-9.]+$", "", (m.get("ticker") or "").split("-")[-1]))
                if t:
                    o.setdefault(kind, []).append([t, float(s), p, K._vol(m)])
    for o in out.values():
        if "team" in o:
            o["team"] = K.cerca_equipo(o["team"])
    for o in out.values():                                      # solo las 7 líneas más cercanas al 50%
        for k, i in (("spread", 2), ("total", 1)):
            if k in o:
                o[k] = sorted(sorted(o[k], key=lambda r: abs(r[i] - .5))[:7], key=lambda r: (str(r[0]), r[1]) if k == "spread" else r[0])
    log(f"   Kalshi colegial: {len(por)} partidos, {len(ev)} reconocidos, {len(out)} con precio")
    return out


def califica(games, season):
    """data/registro/cbb_<temporada>.json: lo que dijo el análisis y el resultado, para medirnos."""
    p = os.path.join(ROOT, "data", "registro", f"cbb_{season}.json")
    R = load(p, {}); antes = json.dumps(R, sort_keys=True)
    for x in games:
        m = x.get("model")
        if not m:
            continue
        r = R.setdefault(x["id"], {"d": x["utc"][:10], "h": x["home"], "a": x["away"]})
        r.update(L=m.get("total"), S=m.get("spreadHome"), o=m.get("pOver"), c=m.get("pCoverHome"), w=m["pWinHome"])
        if x["done"]:
            r["f"] = [x["sh"], x["sa"]]
    if R and json.dumps(R, sort_keys=True) != antes:
        os.makedirs(os.path.dirname(p), exist_ok=True)
        json.dump(R, open(p, "w"), separators=(",", ":"))


def aciertos(r):
    """(acertados, calificados) de ganador, hándicap y total; los empates no cuentan."""
    m, M_, T_ = r["model"], r["sh"] - r["sa"], r["sh"] + r["sa"]
    q = [(M_, m["pWinHome"])]
    if m.get("pCoverHome") is not None and m.get("spreadHome") is not None:
        q.append((M_ + m["spreadHome"], m["pCoverHome"]))
    if m.get("pOver") is not None and m.get("total") is not None:
        q.append((T_ - m["total"], m["pOver"]))
    q = [(x > 0) == (p >= .5) for x, p in q if x]
    return sum(q), len(q)


def guardar_dias(games, teams, half):
    """data/registro/cbb_dias/<AAAAMMDD>.json: copia de cada partido terminado (análisis de antes y del descanso) para verlo por día.
    El análisis se escribe una sola vez. indice.json: por día [acertados, calificados, partidos]."""
    dirp = os.path.join(ROOT, "data", "registro", "cbb_dias"); por = {}
    for x in games:
        if x["done"] and x.get("model"):
            por.setdefault((datetime.fromtimestamp(ts(x["utc"]), timezone.utc) - timedelta(hours=8)).strftime("%Y%m%d"), []).append(x)
    ind = load(os.path.join(dirp, "indice.json"), {}); cambio = False
    for dia, L in por.items():
        p = os.path.join(dirp, dia + ".json"); D = load(p, {"teams": {}, "games": {}}); antes = json.dumps(D, sort_keys=True)
        for x in L:
            r = D["games"].setdefault(x["id"], {k: x.get(k) for k in ("id", "utc", "home", "away", "neutral", "venue", "lines", "model", "kalshi", "big")})
            r.update(date=int(dia), state="post", done=True, sh=x["sh"], sa=x["sa"], period=x["period"])
            if any(x["lq"].values()):
                r["lq"] = x["lq"]
            if half.get(x["id"]):
                r["half"] = half[x["id"]]
            for t in (x["home"], x["away"]):
                D["teams"].setdefault(t, {k: teams[t].get(k) for k in ("ab", "short", "color", "alt", "rec", "rank")})
        if json.dumps(D, sort_keys=True) != antes:
            os.makedirs(dirp, exist_ok=True); cambio = True
            json.dump(D, open(p, "w"), separators=(",", ":"), ensure_ascii=False)
            c = [aciertos(r) for r in D["games"].values()]
            ind[dia] = [sum(a for a, _ in c), sum(n for _, n in c), len(c)]
    if cambio:
        json.dump(ind, open(os.path.join(dirp, "indice.json"), "w"), separators=(",", ":"))


def guardar_vivo(reg, games, hoy):
    """data/registro/cbb_vivo_<año-mes>.json: fotos en vivo de la VPS. Fila: hora, segundos que faltan, local, visita,
    total de Kalshi, P(Más), local por más de x, P, P(gana local)."""
    if not reg:
        return
    p = os.path.join(ROOT, "data", "registro", f"cbb_vivo_{hoy:%Y-%m}.json")
    R = load(p, {}); by = {g["id"]: g for g in games}; n = 0
    for gid, rows in reg.items():
        if gid not in by:
            continue
        r = R.setdefault(gid, []); ya = {f[0] for f in r}
        nue = [f for f in rows if f[0] not in ya]
        r.extend(nue); r.sort(key=lambda f: f[0]); n += len(nue)
    if n:
        os.makedirs(os.path.dirname(p), exist_ok=True)
        json.dump(R, open(p, "w"), separators=(",", ":"))


def main():
    prev = load(OUT, {})
    old = {x["id"]: x for x in prev.get("games") or []}
    hoy = dia_et(); season = temporada(hoy)
    R = load(RAT, None) or M.nuevo()
    try:
        aprender(R, hoy)
        json.dump(R, open(RAT, "w"), separators=(",", ":"))
    except Exception as e:  # noqa: BLE001  (con los ratings de antes sigue funcionando)
        log("   ratings: error", e)
    teams = {}
    G = tablero([(hoy + timedelta(days=i)).strftime("%Y%m%d") for i in (-1, 0, 1)], teams)
    if not G:
        log("Colegial: sin partidos en ESPN"); return
    import reserva
    reserva.rellena([g for g in G.values() if g["state"] == "pre"], "cbb", lambda t: [teams[t].get(k) for k in ("loc", "short", "name")], old, log)      # lo que DraftKings no traiga
    games = []
    for g in sorted(G.values(), key=lambda x: (x["utc"], x["id"])):
        o = old.get(g["id"]) or {}
        if g["state"] == "pre":
            L = g["lines"]
            if not L or (L.get("total") is None and L.get("spreadHome") is None):
                L = g["lines"] = o.get("lines")                # ESPN a veces la quita unos minutos
            if not L:
                continue
            e = M.esperado(R, g["home"], g["away"], g["neutral"], ts(g["utc"]), season)
            g["model"] = M.analiza(e, L.get("total"), L.get("spreadHome"), g["conf"], g["neutral"], g["post"], hoy.month)
        elif o.get("model"):
            g["lines"], g["model"] = o.get("lines"), o["model"]    # congelado al empezar
        else:
            continue
        g["big"] = any(teams[t]["rank"] or teams[t]["conf"] in GRANDES for t in (g["home"], g["away"]))
        games.append(g)
    kal = {}
    try:
        kal = kalshi([g for g in games if g["state"] != "post"], teams)
    except Exception as e:  # noqa: BLE001
        log("   Kalshi colegial: error", e)
    for g in games:
        g["kalshi"] = (kal.get(g["id"]) if g["state"] == "pre" else None) or (old.get(g["id"]) or {}).get("kalshi")
    U.HIST = HIST
    hist = U.record_lines(games)
    half = dict(prev.get("half") or {})
    vv = U.get("https://api.cubehero.us/cbb_vivo.json", tries=1, timeout=15)
    if isinstance(vv, dict):
        half.update(vv.get("half") or {})
        try:
            guardar_vivo(vv.get("reg") or {}, games, hoy)
        except Exception as e:  # noqa: BLE001
            log("   registro en vivo: error", e)
    ids = {g["id"] for g in games}
    califica(games, season)
    try:
        guardar_dias(games, teams, half)
    except Exception as e:  # noqa: BLE001  (el historial nunca debe tumbar los datos)
        log("   historial por día: error", e)
    usa = {t for g in games for t in (g["home"], g["away"])}
    for t in usa:
        teams[t].pop("name", None)
        if teams[t].get("loc") == teams[t]["short"]:
            teams[t].pop("loc")
    data = {"updated": U.now_iso(), "season": season, "teams": {k: v for k, v in teams.items() if k in usa}, "games": games, "hist": hist,
            "half": {k: v for k, v in half.items() if k in ids}, "kalshiUpdated": U.now_iso() if kal else prev.get("kalshiUpdated"), "sxUpdated": reserva.leido[0] or prev.get("sxUpdated")}
    json.dump(data, open(OUT, "w"), separators=(",", ":"), ensure_ascii=False)
    log(f"Colegial: {len(games)} partidos con línea de {len(G)} · {os.path.getsize(OUT) // 1024} KB")


if __name__ == "__main__":
    main()
