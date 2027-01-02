"""Pick&Roll · Cuotas de reserva (SX Bet), para todas las ligas menos Tenis, que tiene la suya.

Solo se usa si DraftKings no trae el ganador, el hándicap o el total de un partido que todavía no empieza. Se consulta en cada vuelta
para tenerla lista (y la app enseña a qué hora fue).
Lo que DraftKings sí trae nunca se toca. La clave SX_API_KEY vive en los secretos de GitHub (permiso: solo leer cuotas) y no se escribe
en los registros. Sin clave, o si SX Bet falla, todo sigue como antes.
"""
import json, os, re, time, unicodedata, urllib.request
from datetime import datetime, timezone

API, MIN_DINERO = "https://api.sx.bet", 20                      # menos de 20 USD disponibles en algún lado: el precio no es de fiar
LIGAS = {"nba": 1, "nfl": 243, "nhl": 3, "cbb": 2, "eng.1": 29, "eng.2": 1313, "por.1": 1236, "esp.1": 1114, "fra.1": 1112, "ita.1": 1113, "ksa.1": 1815, "aus.1": 1833}
GANA, HAND, TOTAL = (226, 52), (342, 3), (28, 2)                 # primero el tipo que cuenta la prórroga
CAMPOS = {"gana": ("mlHome", "mlAway"), "hand": ("spreadHome", "spreadHomeOdds", "spreadAwayOdds"), "total": ("total", "over", "under")}
FUT = {"gana": ("h", "d", "a"), "total": ("total", "over", "under")}
_c, leido = {}, [None]                                         # leido: a qué hora contestó SX Bet por última vez en esta corrida


def _pide(ruta, clave=None):
    q = urllib.request.Request(API + ruta, headers={"User-Agent": "PickandRoll", **({"x-sx-api-key": clave} if clave else {})})
    with urllib.request.urlopen(q, timeout=20) as r:
        return json.load(r).get("data") or {}


def cuota(o):
    if not o or int(o.get("size") or 0) < MIN_DINERO * 1e6:
        return None
    p = int(o["percentageOdds"]) / 1e20
    return round(1 / p, 3) if .02 < p < .98 else None


def mercados(lid):
    """[(mercado, [cuota de un lado, cuota del otro])] de una liga; se lee cada 10 min como mucho"""
    clave = os.environ.get("SX_API_KEY", "").strip()
    if not clave:
        return []
    if time.time() - _c.get(lid, (0,))[0] > 600:
        M, sig = [], ""
        for _ in range(25):
            d = _pide(f"/markets/active?leagueId={lid}&pageSize=100" + (f"&paginationKey={sig}" if sig else "")); M += d.get("markets") or []; sig = d.get("nextKey")
            if not sig:
                break
        M = [m for m in M if m.get("type") in (1, *GANA, *HAND, *TOTAL) and m.get("teamOneName") and (m["type"] in (1, *GANA) or abs(m.get("line") or 0) % 1 == .5)]; P = {}
        for i in range(0, len(M), 100):
            for x in _pide("/orders-v3/odds/best?showTakerPerspective=true&marketHashes=" + ",".join(m["marketHash"] for m in M[i:i + 100]), clave).get("bestOdds") or []:
                P[x["marketHash"]] = x
            time.sleep(.6)
        L = []
        for m in M:
            c = [cuota((P.get(m["marketHash"]) or {}).get(k)) for k in ("outcomeOne", "outcomeTwo")]
            if all(c) and .97 < 1 / c[0] + 1 / c[1] < 1.15:
                L.append((m, c))
        _c[lid] = (time.time(), L); leido[0] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    return _c[lid][1]


def _pal(s):
    s = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode().lower().replace("utd", "united").replace("st.", "state" if str(s).lower().endswith("st.") else "st")
    return {w for w in re.sub(r"[^a-z0-9]", " ", s).split() if w not in ("fc", "cf", "afc", "sc", "the", "de", "do", "da", "f", "c", "university")}


# Liga saudita: todos son «Al algo» y cada casa los escribe distinto («Al-Ittifaq» o «Al Ettifaq», «Al Hilal Riyadh», «AL Suqoor» = Neom). Riyadh va al final: también es ciudad
SAUDI = [("abha", "abha"), ("ahli", "ahli"), ("diriyah", "diri?[yj]+ah?"), ("ettifaq", "[ei]t+ifaq"), ("faisaly", "fai?sal[iy]"), ("fateh", "fate?h"), ("fayha", "f[ae][iy]+ha"), ("hazem", "ha[zs]e?m"), ("hilal", "hilal"), ("ittihad", "it+ihad"),
         ("khaleej", "khalee?j"), ("kholood", "khol(oo|ou|u)d"), ("nassr", "nas+r"), ("qadsiah", "qad[ie]?s[iey]+a?h?"), ("shabab", "shabab"), ("taawoun", "ta+w+(ou|oo|o|u)n"), ("neom", "neom|suqo+u?r"), ("riyadh", "riyadh?")]


def saudi(s):
    """Qué equipo de la liga saudita es ("" si no es de ahí)"""
    s = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode().lower().replace("'", "")
    return next((k for k, r in SAUDI if re.search(rf"\b({r})\b", s)), "") if re.search(r"\bal\b|abha|diri|neom", s) else ""


# Australia: en la misma liga hay dos de Sydney y dos de Melbourne
AUS = [("wsw", r"(western|west|w\.?) sydney"), ("sydney", "sydney"), ("mcity", r"melb\w*\.? city"), ("mvic", r"melb\w*\.? v(ic|ictory)\b")]


def quien(s):
    """Saudita o australiano que se confunde con otro: quién es ("" si no es de esos)"""
    return saudi(s) or next((k for k, r in AUS if re.search(rf"\b{r}", str(s or "").lower())), "")


def igual(a, T, apodo=False):
    """1: es ese equipo; menos: qué tanto se parece. T: los nombres con que lo conocemos. apodo: en las ligas profesionales basta el apodo («Senators»)"""
    u, v = quien(a), quien(T[0] if T else "")
    if u and v:
        return int(u == v)
    x = _pal(a); m = 0
    if apodo and any(_pal(t) and _pal(t) <= x for t in T):
        return 1
    for t in T:
        y = _pal(t)
        if x and y:
            m = max(m, 1 if x == y else .9 * len(x & y) / len(x | y))
    L = [_pal(t) for t in T if _pal(t)]
    corto, largo = min(L, key=len, default=set()), max(L, key=len, default=set())
    return 1 if corto and corto <= x <= largo else m


def lineas(L, g, nombres, apodo=False):
    """Las líneas de un partido leídas de SX Bet: {gana: ..., hand: ..., total: ...}, desde el lado del local"""
    H, A, o = nombres(g["home"]), nombres(g["away"]), {}; t = datetime.strptime(g["utc"][:16], "%Y-%m-%dT%H:%M").replace(tzinfo=timezone.utc).timestamp(); por = {}
    for m, c in L:
        if abs((m.get("gameTime") or 0) - t) > 5400:
            continue
        x, y = m["teamOneName"], m["teamTwoName"]; k = (frozenset(_pal(x)), frozenset(_pal(y)))      # «Liverpool» y «Liverpool F.C.» son el mismo
        if k not in por:
            d, r = (igual(x, H, apodo), igual(y, A, apodo)), (igual(x, A, apodo), igual(y, H, apodo)); v = max(d, r, key=sum)
            por[k] = None if max(v) < 1 or min(v) < .4 or sum(d) == sum(r) else v is d
        if por[k] is None:
            continue
        o.setdefault(k, []).append((m, c, por[k]))
    if len(o) != 1:                                            # ninguno, o dos que podrían ser: mejor nada que uno equivocado
        return {}
    M = next(iter(o.values())); out = {}; par = lambda c: abs(1 / c[0] - 1 / c[1])  # noqa: E731
    X = {"h": [], "d": [], "a": []}; es1 = lambda m: (m.get("outcomeOneName") or "").startswith(m["teamOneName"])  # noqa: E731
    for m, c, casa in M:
        n = m.get("outcomeOneName") or ""
        if m["type"] == 1:                                     # fútbol: «gana este» contra «no gana»
            X["d" if n.strip().lower() in ("tie", "draw") else ("h" if casa else "a") if es1(m) else ("a" if casa else "h")].append(c[0])
    T3 = min(((h, d, a) for h in X["h"] for d in X["d"] for a in X["a"]), key=lambda x: abs(sum(1 / q for q in x) - 1.02), default=None)      # las tres que juntas suman como un 1X2
    if T3 and .97 < sum(1 / q for q in T3) < 1.09:
        out["1x2"] = list(T3)
    for k, tipos in (("gana", GANA), ("hand", HAND), ("total", TOTAL)):
        for ti in tipos:
            C = [(m, c, casa) for m, c, casa in M if m["type"] == ti and ((m.get("outcomeOneName") or "").lower().startswith("over") if k == "total" else es1(m))]
            if not C:
                continue
            m, c, casa = min(C, key=lambda x: par(x[1]))
            if k != "gana" and par(c) > (.45 if k == "hand" else .25):      # el −1.5 del hockey casi nunca es parejo
                continue
            out[k] = [float(m["line"]), *c] if k == "total" else (c if casa else c[::-1]) if k == "gana" else [float(m["line"]), *c] if casa else [-float(m["line"]), *c[::-1]]
            break
    return out


def sin_reserva(L, F):
    """Las líneas de antes sin lo que puso la reserva"""
    q = {c for k in (L or {}).get("sx") or [] for c in F[k]}; r = {k: (None if k in q else v) for k, v in (L or {}).items() if k != "sx"}
    return r if any(r.get(c) for k in F.values() for c in k) else None


def rellena(games, liga, nombres, old=None, log=print, consulta=True):
    """old: {id: el partido de la vuelta anterior}; si SX Bet falla, se queda lo último que puso. consulta=False: no se conecta esta vez.
    Pone en g["lines"] lo que DraftKings no trae (y lo anota en lines.sx). liga: nombre fijo o función; nombres: equipo -> sus nombres. Devuelve cuántos partidos completó"""
    n, por = 0, {}
    for g in games:
        l = liga(g) if callable(liga) else liga; F = FUT if "." in l else CAMPOS; v = ((old or {}).get(g["id"]) or {}).get("lines")
        if not any((g.get("lines") or {}).get(c) for k in F.values() for c in k) and v:
            g["lines"] = sin_reserva(v, F)                      # ESPN a veces las quita unos minutos
        L = g.get("lines") or {}
        falta = [k for k, c in F.items() if not L.get(c[1]) and not (k == "hand" and L.get("spreadHome") is not None) and not (k == "total" and L.get("total") is not None)]
        if l in LIGAS:
            por.setdefault(l, []).append((g, falta, F))
    for l, P in por.items():
        try:
            M = mercados(LIGAS[l]) if consulta else []
            for g, falta, F in [x for x in P if x[1]] if M else ():
                o = lineas(M, g, nombres, l in ("nba", "nfl", "nhl")); v = {}; hay = []
                for k in falta:
                    x = o.get("1x2" if l.count(".") and k == "gana" else k)
                    if x:
                        v.update(zip(F[k], x)); hay.append(k)
                if hay:
                    L = g.get("lines") or ({} if "." in l else {"book": "SX Bet", **{c: None for q in CAMPOS.values() for c in q}, "open": {}}); g["lines"] = {**L, **v, "sx": sorted(set(L.get("sx") or []) | set(hay))}; n += 1
        except Exception as e:  # noqa: BLE001  (nunca debe tumbar los datos; se anota solo el tipo de error)
            log(f"   reserva {l}: {type(e).__name__}")
    for l, P in por.items():
        for g, falta, F in P:
            w = ((old or {}).get(g["id"]) or {}).get("lines") or {}; k = [q for q in falta if q in (w.get("sx") or []) and q not in ((g.get("lines") or {}).get("sx") or [])]
            if k:
                L = g.get("lines") or {**w, **{c: None for q in F.values() for c in q}, "sx": []}; g["lines"] = {**L, **{c: w.get(c) for q in k for c in F[q]}, "sx": sorted(set(L.get("sx") or []) | set(k))}
    if n:
        log(f"   reserva: {n} partidos completados")
    return n
