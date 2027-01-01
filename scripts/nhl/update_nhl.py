"""Pick&Roll · NHL -> data/nhl.json

  - partidos de ayer, hoy y mañana (ESPN) con líneas de DraftKings y porteros probables
  - análisis IA antes del partido (nhl_model.py): se congela al empezar y se califica al terminar
  - Kalshi: ganador, hándicap y total
  - movimiento de líneas (data/nhl_odds_hist.json)
  - fuerza de cada equipo, que aprende sola con cada resultado (data/nhl_ratings.json)
Sin props. No toca nada de las otras ligas (solo reutiliza sus funciones de lectura).
"""
import json, os, re, sys, time
from datetime import datetime, timedelta, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path[:0] = [HERE, os.path.join(ROOT, "scripts", "nfl"), os.path.join(ROOT, "scripts")]
import update_nfl as U  # noqa: E402  (get, parse_odds, record_lines, now_iso, log)
import nhl_model as M  # noqa: E402

OUT = os.path.join(ROOT, "data", "nhl.json")
HIST = os.path.join(ROOT, "data", "nhl_odds_hist.json")
RAT = os.path.join(ROOT, "data", "nhl_ratings.json")
REG = os.path.join(ROOT, "data", "registro")
SITE = "https://site.api.espn.com/apis/site/v2/sports/hockey/nhl"
K_SERIES = {"win": "KXNHLGAME", "spread": "KXNHLSPREAD", "total": "KXNHLTOTAL", "team": "KXNHLTEAMTOTAL", "p1": "KXNHL1P", "p2": "KXNHL2P", "p3": "KXNHL3P"}      # team: puntos o goles por equipo, solo con partidos en juego
# Otras formas en que Kalshi podría escribir a un equipo en su clave
OTROS = {"LA": ["LAK"], "NJ": ["NJD"], "SJ": ["SJS"], "TB": ["TBL"], "UTA": ["UTAH"], "UTAH": ["UTA"], "WSH": ["WAS"], "MTL": ["MON"], "VGK": ["VEG"], "CBJ": ["CLB"], "NSH": ["NAS"], "WPG": ["WIN"], "CGY": ["CAL"]}
log = U.log


def load(p, d):
    try:
        with open(p, encoding="utf-8") as f:
            return json.load(f)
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
    """Un partido del scoreboard de ESPN en el formato de la app. Los equipos se identifican por sus siglas."""
    c = (ev.get("competitions") or [{}])[0]
    side = {x.get("homeAway"): x for x in c.get("competitors", [])}
    if "home" not in side or "away" not in side:
        return None
    ids, gk = {}, {}
    for k, x in side.items():
        t = x.get("team") or {}
        i = str(t.get("abbreviation") or t.get("id")); ids[k] = i
        rec = next((r.get("summary") for r in x.get("records") or [] if r.get("type") in ("total", "overall") or r.get("name") == "overall"), "")
        st = {s.get("name"): s.get("displayValue") for s in x.get("statistics") or []}
        teams[i] = {"ab": i, "short": t.get("shortDisplayName") or t.get("name") or i, "color": "#" + (t.get("color") or "0E1116"), "alt": "#" + (t.get("alternateColor") or "FFFFFF"),
                    "logo": t.get("logo") or "", "rec": rec, "sv": st.get("savePct") or ""}
        p = next((p for p in x.get("probables") or [] if "oalie" in (p.get("name") or "")), None)
        if p and p.get("athlete"):
            gk["h" if k == "home" else "a"] = [p["athlete"].get("shortName") or p["athlete"].get("displayName") or "", (p.get("status") or {}).get("name") or ""]
    st = c.get("status") or ev.get("status") or {}
    ty = st.get("type") or {}
    lq = lambda k: [int(float(q.get("value") if q.get("value") is not None else q.get("displayValue") or 0)) for q in side[k].get("linescores") or []]  # noqa: E731
    return {"id": str(ev.get("id")), "utc": ev.get("date"), "home": ids["home"], "away": ids["away"], "neutral": bool(c.get("neutralSite")),
            "venue": (c.get("venue") or {}).get("fullName") or "", "tipo": (ev.get("season") or {}).get("type"),
            "state": ty.get("state"), "done": bool(ty.get("completed")), "tname": ty.get("name") or "", "detail": ty.get("shortDetail") or "",
            "sh": int(side["home"].get("score") or 0), "sa": int(side["away"].get("score") or 0), "period": st.get("period") or 0,
            "clock": st.get("displayClock") or "", "lq": {"h": lq("home"), "a": lq("away")}, "lines": U.parse_odds(c), "gk": gk or None}


def tablero(dias, teams):
    out = {}
    for d in dias:
        j = U.get(f"{SITE}/scoreboard?dates={d}&limit=100") or {}
        for ev in j.get("events", []):
            g = leer(ev, teams)
            if g and g["tipo"] in (2, 3, None):                      # temporada regular y playoffs
                out[g["id"]] = g
    return out


# ---------------------------------------------------------------- estadísticas de un partido
def caja(gid):
    """{h|a: {s: tiros, pp: [goles, oportunidades], fo: % de face-offs, gk: [[portero, paradas, tiros en contra]], ga: goles que recibieron sus porteros}}"""
    j = U.get(f"{SITE}/summary?event={gid}", tries=2, timeout=25) or {}
    return de_caja(j)


def de_caja(j):
    B, d = j.get("boxscore") or {}, {}
    lado = {}
    for t in B.get("teams") or []:
        s = {x.get("name"): x.get("displayValue") for x in t.get("statistics") or []}
        k = "h" if t.get("homeAway") == "home" else "a"; lado[str((t.get("team") or {}).get("id"))] = k
        if "shotsTotal" not in s:                                    # antes del partido ESPN manda promedios de la temporada
            return {}
        n = lambda q: int(float(s.get(q) or 0))  # noqa: E731
        d[k] = {"s": n("shotsTotal"), "pp": [n("powerPlayGoals"), n("powerPlayOpportunities")], "fo": round(float(s.get("faceoffPercent") or 0)), "gk": [], "ga": 0}
    for t in B.get("players") or []:
        k = lado.get(str((t.get("team") or {}).get("id")))
        for q in t.get("statistics") or []:
            if q.get("name") != "goalies" or k not in d:
                continue
            ks = q.get("keys") or []
            for p in q.get("athletes") or []:
                v = dict(zip(ks, p.get("stats") or []))
                try:
                    ga, sa, sv = int(v["goalsAgainst"]), int(v["shotsAgainst"]), int(v["saves"])
                except (KeyError, ValueError):
                    continue
                if sa or v.get("timeOnIce") not in (None, "0:00", "00:00"):
                    d[k]["gk"].append([(p.get("athlete") or {}).get("shortName") or "", sv, sa]); d[k]["ga"] += ga
    return d if "h" in d and "a" in d else {}


def aprender(R, hoy):
    """Suma a la fuerza de los equipos los partidos terminados desde la última vez."""
    M.cambia_temporada(R, temporada(hoy))
    ini = datetime.strptime(R["hasta"], "%Y-%m-%d"); fin = datetime(hoy.year, hoy.month, hoy.day); ini = max(ini, fin - timedelta(days=20))
    G = tablero([(ini + timedelta(days=i)).strftime("%Y%m%d") for i in range((fin - ini).days + 1)], {})
    ya, n, falta = set(R["hechos"]), 0, None
    for g in sorted(G.values(), key=lambda x: (x["utc"], x["id"])):
        dia = dia_et(ts(g["utc"])).strftime("%Y-%m-%d")
        if g["id"] in ya or not g["done"] or dia <= R.get("semilla", ""):      # la semilla ya trae hasta ese día
            continue
        b = caja(g["id"]); h3, a3 = sum(g["lq"]["h"][:3]), sum(g["lq"]["a"][:3])
        if not b or b["h"]["s"] + b["a"]["s"] < 20:
            falta = min(falta or dia, dia); continue
        # goles sin portería vacía = los que recibió el portero rival, sin el de la prórroga
        ot = g["period"] == 4 and abs(g["sh"] - g["sa"]) == 1 and h3 == a3 and (g["lq"]["h"][3:4] or [0])[0] + (g["lq"]["a"][3:4] or [0])[0] == 1
        gh = min(h3, b["a"]["ga"] - (ot and g["sh"] > g["sa"])); ga = min(a3, b["h"]["ga"] - (ot and g["sa"] > g["sh"]))
        M.aprende(R, g["home"], g["away"], max(0, gh), max(0, ga), b["h"]["s"], b["a"]["s"], dia)
        R["hechos"].append(g["id"]); n += 1
    R["hechos"] = R["hechos"][-300:]
    R["hasta"] = falta or max(R["hasta"], (fin - timedelta(days=1)).strftime("%Y-%m-%d"))      # vuelve a mirar ayer por si algo terminó tarde
    if n:
        log(f"   NHL: {n} partidos nuevos en la fuerza de los equipos")
    return n


# ---------------------------------------------------------------- Kalshi
def kalshi(games):
    """{id: {win: {equipo: p}, spread: [[equipo, x, p, vol]], total: [[línea, p, vol]]}}"""
    if not games:
        return {}
    import kalshi as K
    cod = {}
    for g in games:
        d = dia_et(ts(g["utc"])).strftime("%y%b%d").upper()
        for a in [g["away"]] + OTROS.get(g["away"], []):
            for h in [g["home"]] + OTROS.get(g["home"], []):
                cod[d + a + h] = cod[d + h + a] = (g["id"], {a: g["away"], h: g["home"]})
    out, visto, bien = {}, set(), set()
    for i, kind in enumerate(("win", "spread", "total") + (("team", "p1", "p2", "p3") if any(g.get("state") == "in" for g in games) else ())):
        if i:
            time.sleep(1.2)
        try:
            ms = K._markets(K_SERIES[kind])
        except Exception as e:  # noqa: BLE001
            log("   Kalshi NHL", kind, type(e).__name__); break
        for m in ms:
            tail = (m.get("event_ticker") or "").split("-")[-1]; visto.add(tail); x = cod.get(tail); p = K._mid(m)
            if not x:
                continue
            bien.add(tail); c = x[1].get(re.sub(r"[0-9.]+$", "", (m.get("ticker") or "").split("-")[-1])); s = m.get("floor_strike")
            if p is None:
                continue
            o = out.setdefault(x[0], {})
            if kind[0] == "p":                                      # quién gana el periodo: {"1": {equipo: p, "x": empate}}
                c = "x" if (m.get("ticker") or "").endswith("-TIE") else c
                if c:
                    o.setdefault("per", {}).setdefault(kind[1], {})[c] = p
            elif kind == "win" and c:
                o.setdefault("win", {})[c] = p
            elif kind in ("spread", "team") and c and s is not None:
                o.setdefault(kind, []).append([c, float(s), p, K._vol(m)])
            elif kind == "total" and s is not None:
                o.setdefault("total", []).append([float(s), p, K._vol(m)])
    for o in out.values():
        if "team" in o:
            o["team"] = K.cerca_equipo(o["team"])
    for o in out.values():                                          # solo las 7 líneas más cercanas al 50%
        for k, i in (("spread", 2), ("total", 1)):
            if k in o:
                o[k] = sorted(sorted(o[k], key=lambda r: abs(r[i] - .5))[:7], key=lambda r: (str(r[0]), r[1]) if k == "spread" else r[0])
        w = o.get("win")
        if w and len(w) == 1:                                       # falta un lado: es lo que queda
            t, p = next(iter(w.items())); g = next(g for g in games if out.get(g["id"]) is o); w[g["away"] if t == g["home"] else g["home"]] = round(1 - p, 3)
    log(f"   Kalshi NHL: {len(visto)} partidos, {len(bien)} reconocidos, {len(out)} con precio" + (f" · sin reconocer: {', '.join(sorted(visto - bien)[:4])}" if visto - bien else ""))
    return out


# ---------------------------------------------------------------- registro
def escribe(p, d):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p + ".tmp", "w", encoding="utf-8") as f:
        json.dump(d, f, separators=(",", ":"), ensure_ascii=False)
    os.replace(p + ".tmp", p)


def aciertos(r):
    """(acertados, calificados) de ganador, hándicap y total; los empates no cuentan."""
    m, M_, T_ = r["model"], r["sh"] - r["sa"], r["sh"] + r["sa"]
    q = [(M_, m["pWinHome"])]
    if m.get("pCoverHome") is not None:
        q.append((M_ + m["spreadHome"], m["pCoverHome"]))
    if m.get("pOver") is not None:
        q.append((T_ - m["total"], m["pOver"]))
    q = [(x > 0) == (p >= .5) for x, p in q if x]
    return sum(q), len(q)


def guardar_dias(games, teams, half):
    """data/registro/nhl_dias/<AAAAMMDD>.json: copia de cada partido terminado (análisis de antes y de los descansos) para verlo por día.
    El análisis se escribe una sola vez. indice.json: por día [acertados, calificados, partidos]."""
    dirp = os.path.join(REG, "nhl_dias"); por = {}
    for x in games:
        if x["done"] and x.get("model"):
            por.setdefault((datetime.fromtimestamp(ts(x["utc"]), timezone.utc) - timedelta(hours=8)).strftime("%Y%m%d"), []).append(x)
    ind = load(os.path.join(dirp, "indice.json"), {}); cambio = False
    for dia, L in por.items():
        p = os.path.join(dirp, dia + ".json"); D = load(p, {"teams": {}, "games": {}}); antes = json.dumps(D, sort_keys=True)
        for x in L:
            r = D["games"].setdefault(x["id"], {k: x.get(k) for k in ("id", "utc", "home", "away", "neutral", "venue", "lines", "model", "kalshi", "gk")})
            r.update(date=int(dia), state="post", done=True, sh=x["sh"], sa=x["sa"], period=x["period"])
            if any(x["lq"].values()):
                r["lq"] = x["lq"]
            if x.get("box"):
                r["box"] = x["box"]
            if half.get(x["id"]):
                r["half"] = half[x["id"]]
            for t in (x["home"], x["away"]):
                D["teams"].setdefault(t, {k: teams[t].get(k) for k in ("ab", "short", "color", "alt", "rec", "logo", "sv")})
        if json.dumps(D, sort_keys=True) != antes:
            cambio = True; escribe(p, D)
            c = [aciertos(r) for r in D["games"].values()]
            ind[dia] = [sum(a for a, _ in c), sum(n for _, n in c), len(c)]
    if cambio:
        escribe(os.path.join(dirp, "indice.json"), ind)


def guardar_vivo(reg, games, hoy):
    """data/registro/nhl_vivo_<año-mes>.json: fotos en vivo de la VPS. Fila: hora, segundos que faltan, local, visita,
    total de Kalshi, P(Más), local por más de x, P, P(gana local)."""
    if not reg:
        return
    p = os.path.join(REG, f"nhl_vivo_{hoy:%Y-%m}.json"); R = load(p, {}); by = {g["id"] for g in games}; n = 0
    for gid, rows in reg.items():
        if gid not in by:
            continue
        r = R.setdefault(gid, []); ya = {f[0] for f in r}; nue = [f for f in rows if f[0] not in ya]
        r.extend(nue); r.sort(key=lambda f: f[0]); n += len(nue)
    if n:
        escribe(p, R)


def main():
    prev = load(OUT, {})
    old = {x["id"]: x for x in prev.get("games") or []}
    hoy = dia_et(); R = load(RAT, None)
    if not R:
        log("NHL: falta data/nhl_ratings.json"); return
    try:
        aprender(R, hoy); escribe(RAT, R)
    except Exception as e:  # noqa: BLE001  (con la fuerza de antes sigue funcionando)
        log("   NHL fuerza: error", type(e).__name__, e); R = load(RAT, R)
    teams = {}
    G = tablero([(hoy + timedelta(days=i)).strftime("%Y%m%d") for i in (-1, 0, 1)], teams)
    if not G:
        log("NHL: sin partidos en ESPN"); return
    import reserva
    reserva.rellena([g for g in G.values() if g["state"] == "pre"], "nhl", lambda t: [teams[t]["short"]], old, log)      # lo que DraftKings no traiga
    games = []
    for g in sorted(G.values(), key=lambda x: (x["utc"], x["id"])):
        o = old.get(g["id"]) or {}
        if g["state"] == "pre":
            L = g["lines"]
            if not L or (L.get("total") is None and L.get("mlHome") is None):
                L = g["lines"] = o.get("lines")                    # ESPN a veces la quita unos minutos
            if not L:
                continue
            g["model"] = M.analiza(R, g["home"], g["away"], dia_et(ts(g["utc"])).strftime("%Y-%m-%d"), L)
        elif o.get("model"):
            g["lines"], g["model"] = o.get("lines"), o["model"]    # congelado al empezar
        else:
            continue
        g["gk"] = g["gk"] or o.get("gk")
        if g["done"]:
            g["box"] = o.get("box") or caja(g["id"]) or None
        games.append(g)
    kal = {}
    try:
        kal = kalshi([g for g in games if g["state"] != "post"])
    except Exception as e:  # noqa: BLE001
        log("   Kalshi NHL: error", type(e).__name__, e)
    for g in games:
        g["kalshi"] = (kal.get(g["id"]) if g["state"] == "pre" else None) or (old.get(g["id"]) or {}).get("kalshi")
    U.HIST = HIST
    hist = U.record_lines(games)
    half = dict(prev.get("half") or {})
    vv = (U.get("https://api.cubehero.us/cbb_vivo.json", tries=1, timeout=15) or {}).get("nhl")      # viaja en el mismo archivo que Colegial
    if isinstance(vv, dict):
        half.update(vv.get("half") or {})
        try:
            guardar_vivo(vv.get("reg") or {}, games, hoy)
        except Exception as e:  # noqa: BLE001
            log("   NHL registro en vivo: error", e)
    try:
        guardar_dias(games, teams, half)
    except Exception as e:  # noqa: BLE001  (el historial nunca debe tumbar los datos)
        log("   NHL historial por día: error", e)
    ids = {g["id"] for g in games}; usa = {t for g in games for t in (g["home"], g["away"])}
    escribe(OUT, {"updated": U.now_iso(), "season": temporada(hoy), "teams": {k: v for k, v in teams.items() if k in usa}, "games": games, "hist": hist,
                  "half": {k: v for k, v in half.items() if k in ids}, "kalshiUpdated": U.now_iso() if kal else prev.get("kalshiUpdated"), "sxUpdated": reserva.leido[0] or prev.get("sxUpdated")})
    log(f"NHL: {len(games)} partidos con línea de {len(G)} · {os.path.getsize(OUT) // 1024} KB")


if __name__ == "__main__":
    main()
