"""Pick&Roll · Análisis al descanso que aprende solo (en secreto) -> data/registro/aprende_mt.json

La app NO usa nada de esto: solo se mide. Cada noche, para NBA, NFL, Colegial y los dos descansos de la NHL:
  1. Junta los descansos ya terminados: nuestro cálculo, la línea y el precio de Kalshi, y el final.
  2. La fórmula nueva se ajusta SOLO con los partidos de días anteriores y da su pick de cada partido (nunca ve el final antes).
  3. Se compara con lo que dijo la app: aciertos y qué tan reales son sus porcentajes.
Cuando la nueva gana con suficientes partidos se marca «lista» y avisa. No cambia la app: eso lo decide el dueño.

Fórmula nueva en NBA, NFL y Colegial (d = lo que se espera por encima de la línea de Kalshi):
  d = b + wo·(nuestro cálculo − línea) + wk·(lo que se inclina el precio de Kalshi) + bm·(ventaja al descanso ÷ 10)
En la NHL se anotan pocos goles, así que se ajusta directo el % (L = %, en escala logística), uno por mercado y por descanso:
  L = L de la app + b + s·(L de la app) + a·(L nuestra − L de Kalshi)
Arranca en los pesos que ya usa la app y se mueve poco a poco: con pocos partidos casi no cambia.
"""
import json, math, os, re, subprocess, sys
from datetime import datetime, timezone
from glob import glob

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path[:0] = [os.path.join(ROOT, "scripts", "cbb"), os.path.join(ROOT, "scripts", "nfl"), os.path.join(ROOT, "scripts", "nhl")]
SALIDA = os.path.join(ROOT, "data", "registro", "aprende_mt.json")

# W: peso de Kalshi en la app · sd: lo que se suele alejar el final (total, diferencia) · min/paso: partidos para decidir y cada cuántos se revisa
LIGAS = {"nba": {"W": .7, "sd": (13.75, 10.6), "min": 200, "paso": 50},
         "nfl": {"W": .6, "sd": (9.6, 9.3), "min": 100, "paso": 25},
         "cbb": {"W": .5, "sd": None, "min": 300, "paso": 100},
         "nhl1": {"min": 200, "paso": 50}, "nhl2": {"min": 200, "paso": 50}}      # 1er y 2º descanso, cada uno por su lado
NOMBRE = {"cbb": "Colegial", "nhl1": "NHL 1er descanso", "nhl2": "NHL 2º descanso"}
CONFIANZA = 2.3          # qué tan clara debe ser la ventaja (2.3 = casi imposible por pura suerte)
TAU = (1.0, .15, .20, .5)  # cuánto se puede mover cada peso: más chico = más prudente
TAU_P = (.15, .15, .25)  # NHL: cuánto se puede mover b, s y a
N0 = 150                 # partidos que «vale» la desviación actual


def leer(p, d=None):
    try:
        with open(os.path.join(ROOT, p), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return d


def Phi(z):
    return .5 * (1 + math.erf(z / math.sqrt(2)))


def inv(p):
    p, a, b = max(.02, min(.98, p)), -3.0, 3.0
    for _ in range(40):
        m = (a + b) / 2
        a, b = (m, b) if Phi(m) < p else (a, m)
    return (a + b) / 2


def cerca(L):
    """Línea principal: la más pareja. Igual que la app: si empatan, la primera."""
    return min(L, key=lambda r: abs(r[1] - .5), default=None)


# ---------------------------------------------------------------- probabilidades de cada liga (las mismas de la app)
def probs(liga, T, M, sdT, sdM, lt, ls):
    """(P de Más, P de que el local pase la línea, P de que gane el local)"""
    if liga == "cbb":
        import cbb_model as C
        v = {"T": T, "M": M, "sdT": sdT, "sdM": sdM}
        return C.p_mas(v, lt), C.p_local_por(v, ls), C.gana(M, sdM)
    if liga == "nfl":
        D = margen_nfl()(M, sdM)
        pasa = lambda x: sum(p for k, p in D.items() if k > x) / (1 - D.get(x, 0.0))  # noqa: E731
        return 1 - Phi((lt - T) / sdT), pasa(ls), pasa(0)
    return 1 - Phi((lt - T) / sdT), 1 - Phi((ls - M) / sdM), Phi(M / sdM)


_mn = None


def margen_nfl():
    """La función de números clave de la NFL (3, 7...), leída de vivo_nfl.py para no tener dos copias."""
    global _mn
    if _mn is None:
        s = open(os.path.join(ROOT, "scripts", "nfl", "vivo_nfl.py"), encoding="utf-8").read()
        esp = {}
        exec(re.search(r"^CLAVE = .*?\]$", s, re.M | re.S)[0] + "\n" + re.search(r"^def _dist_margen.*?(?=^def )", s, re.M | re.S)[0], esp)
        _mn = esp["_dist_margen"]
    return _mn


def de_lado(p, si):
    """Probabilidad del lado «sí» según el pick guardado; con 50% exacto se respeta el lado que mostró la app."""
    return max(p, .5001) if si else min(1 - p, .4999)


# ---------------------------------------------------------------- partidos ya terminados de cada liga
def medio_nba(lista):
    """T y M nuestros (sin Kalshi) calculados con core.js: el mismo código que ve la app."""
    if not lista:
        return []
    js = ("const NL=require(process.argv[1]).nbaLive;const L=JSON.parse(require('fs').readFileSync(0,'utf8'));"
          "console.log(JSON.stringify(L.map(a=>{const r=NL.medio(...a,null,null);return [r.T,r.M]})))")
    r = subprocess.run(["node", "-e", js, os.path.join(ROOT, "core.js")], input=json.dumps(lista), capture_output=True, text=True, timeout=60, check=True)
    return json.loads(r.stdout)


def muestra(liga, dia, m1, own, tot, mar, y, base, sd):
    """Un partido: own = [T, M] nuestros · tot y mar = [línea, precio] de Kalshi · y = [total, diferencia] final · base = [P Más, P local pasa, P gana local] que dio la app."""
    r = lambda v: [round(x, 3) for x in v]  # noqa: E731
    return {"d": dia, "m1": m1, "o": r(own), "t": tot, "s": mar, "y": y, "b": [round(x, 4) for x in base], "sd": r(sd)}


def de_nba():
    H = (leer("data/historial.json", {}) or {}).get("games") or {}
    fila, args = [], []
    for f in sorted(glob(os.path.join(ROOT, "data", "dias", "*.json"))):
        d = leer(f) or {}
        for gid, g in (d.get("games") or {}).items():
            h, res = g.get("half") or {}, (H.get(gid) or {}).get("res") or {}
            tm, K, P = h.get("teams") or {}, h.get("kal") or {}, h.get("pre") or g.get("lines") or {}
            a, b = tm.get(g["home"]), tm.get(g["away"])
            if not a or not b or res.get("hs") is None or P.get("total") is None or P.get("spreadHome") is None:
                continue
            t = cerca(K.get("total") or [])
            s = cerca([(r[1], r[2]) if r[0] == g["home"] else (-r[1], 1 - r[2]) for r in K.get("spread") or [] if r[0] in (g["home"], g["away"])])
            if not t or not s:
                continue
            fila.append((gid, str(d["day"]), a["pts"] - b["pts"], t, s, [res["hs"] + res["as"], res["hs"] - res["as"]]))
            args.append([a, b, P["total"], -P["spreadHome"]])
    out, (sT, sM), W = {}, LIGAS["nba"]["sd"], LIGAS["nba"]["W"]
    for (gid, dia, m1, t, s, y), own in zip(fila, medio_nba(args)):
        T, Mg = (1 - W) * own[0] + W * t[0], (1 - W) * own[1] + W * s[0]
        out[gid] = muestra("nba", dia, m1, own, [t[0], round(t[1], 3)], [s[0], round(s[1], 3)], y, probs("nba", T, Mg, sT, sM, t[0], s[0]), (sT, sM))
    return out


def precio(filas, hora, linea, i):
    """Precio de Kalshi de esa línea en el registro en vivo, en el momento más cercano al análisis (para los días en que no se guardaba)."""
    F = [r for r in filas or [] if len(r) > i + 1 and r[i] == linea and r[i + 1] is not None and r[0] <= hora]
    return F[-1][i + 1] if F else .5


def de_nfl():
    G = (leer("data/registro/nfl_dias.json", {}) or {}).get("games") or {}
    R = {}
    for f in glob(os.path.join(ROOT, "data", "registro", "nfl_20*_*.json")):
        R.update(leer(f) or {})
    out, (sT, sM), W = {}, LIGAS["nfl"]["sd"], LIGAS["nfl"]["W"]
    for gid, g in G.items():
        h = g.get("half") or {}; t, s, w = h.get("tot"), h.get("sp"), h.get("win")
        if not g.get("done") or not t or not s or not w or "Kalshi" not in t["src"] or "Kalshi" not in s["src"]:
            continue
        loc = s["tm"] == g["home"]; F = (R.get(gid) or {}).get("filas")
        kt = (t["kp"] if t["over"] else 1 - t["kp"]) if t.get("kp") else precio(F, h["t"], t["L"], 8)
        ks = (s["kp"] if loc else 1 - s["kp"]) if s.get("kp") else precio(F, h["t"], s["x"], 10)
        own = [(h["Tf"] - W * t["L"]) / (1 - W), (h["Mf"] - W * s["x"]) / (1 - W)]
        base = (de_lado(t["p"], t["over"]), de_lado(s["p"], loc), de_lado(w["p"], w["tm"] == g["home"]))
        out[gid] = muestra("nfl", str(g["date"]), h["hs"] - h["as"], own, [t["L"], round(kt, 3)], [s["x"], round(ks, 3)], [g["sh"] + g["sa"], g["sh"] - g["sa"]], base, (sT, sM))
    return out


def de_cbb():
    import cbb_model as C
    R = {}
    for f in glob(os.path.join(ROOT, "data", "registro", "cbb_vivo_*.json")):
        R.update(leer(f) or {})
    out, W = {}, LIGAS["cbb"]["W"]
    for f in sorted(glob(os.path.join(ROOT, "data", "registro", "cbb_dias", "2*.json"))):
        for g in ((leer(f) or {}).get("games") or {}).values():
            h, m = g.get("half") or {}, g.get("model") or {}; t, s, w, kp = h.get("tot"), h.get("sp"), h.get("win"), h.get("kp") or [None] * 3
            if not g.get("done") or not t or not s or not w or not h.get("k"):
                continue
            gid, loc, mas = g["id"], s[0] == g["home"], t[1] == "o"; x = -s[1] if loc else s[1]
            # Sin precio guardado hay que confirmar en el registro que la línea era de Kalshi y no la de antes
            kt = (kp[2] if mas else 1 - kp[2]) if kp[2] else precio(R.get(gid), h["t"], t[0], 4) if any(r[4] == t[0] for r in R.get(gid) or []) else None
            ks = (kp[1] if loc else 1 - kp[1]) if kp[1] else precio(R.get(gid), h["t"], x, 6) if any(r[6] == x for r in R.get(gid) or []) else None
            if kt is None or ks is None:
                continue
            L, S = m.get("total") or m.get("exp"), m["spreadHome"] if m.get("spreadHome") is not None else -(m.get("margin") or 0)
            v = C.vivo(1200, h["h"], h["a"], L, S)
            own = [(h["T"] - W * t[0]) / (1 - W), (h["M"] - W * x) / (1 - W)]
            base = (de_lado(t[2], mas), de_lado(s[2], loc), de_lado(w[1], w[0] == g["home"]))
            out[gid] = muestra("cbb", str(g["date"]), h["h"] - h["a"], own, [t[0], round(kt, 3)], [x, round(ks, 3)], [g["sh"] + g["sa"], g["sh"] - g["sa"]], base, (v["sdT"], v["sdM"]))
    return out


def de_nhl(per):
    """Descanso `per` (1 o 2) de la NHL: b = % de la app, o = nuestro % sin Kalshi, k = % de Kalshi, de [Más, local pasa, local gana]. None: sin precio de Kalshi."""
    import nhl_model as H
    out = {}
    for f in sorted(glob(os.path.join(ROOT, "data", "registro", "nhl_dias", "2*.json"))):
        for g in ((leer(f) or {}).get("games") or {}).values():
            h, m = (g.get("half") or {}).get(str(per)) or {}, g.get("model") or {}
            if not g.get("done") or not h.get("k") or not m.get("lh"):
                continue
            t, s, w, kp = h["tot"], h["sp"], h["win"], h.get("kp") or [None] * 3
            mas, loc, gl = t[1] == "o", s[0] == g["home"], w[0] == g["home"]; x = -s[1] if loc else s[1]
            Q, _ = H.final(m["lh"], m["la"], h["h"], h["a"], 1200 * per); lado = lambda p, si: None if p is None else round(p if si else 1 - p, 3)  # noqa: E731
            K = [lado(kp[2], mas), lado(kp[1], loc), lado(kp[0], gl)]
            if not any(K):
                continue
            out[g["id"]] = {"d": str(g["date"]), "m1": h["h"] - h["a"], "t": [t[0]], "s": [x], "y": [g["sh"] + g["sa"], g["sh"] - g["sa"]], "k": K,
                            "o": [round(v, 4) for v in (H.p_mas(Q, t[0]), H.p_local_por(Q, x), H.gana(Q))],
                            "b": [round(v, 4) if q else None for v, q in zip((de_lado(t[2], mas), de_lado(s[2], loc), de_lado(w[1], gl)), K)]}
    return out


# ---------------------------------------------------------------- lo que aprende
def logit(p):
    p = max(.01, min(.99, p)); return math.log(p / (1 - p))


def margenes(x):
    """Por cuánto se pasó cada mercado: + si se dio Más / el local pasó / el local ganó."""
    return x["y"][0] - x["t"][0], x["y"][1] - x["s"][0], x["y"][1]


def ajustar_p(X, k):
    """NHL: (b, s, a) del mercado k con los partidos X (regresión logística que parte de la app). Sin partidos: ceros, o sea la app."""
    F = [([1.0, logit(x["b"][k]), logit(x["o"][k]) - logit(x["k"][k])], float(margenes(x)[k] > 0)) for x in X if x["b"][k] is not None and margenes(x)[k]]
    c = [0.0] * 3
    for _ in range(12 if F else 0):
        A = [[(1 / TAU_P[a] ** 2 if a == b else 0.0) for b in range(3)] for a in range(3)]; B = [-c[a] / TAU_P[a] ** 2 for a in range(3)]
        for f, y in F:
            p = 1 / (1 + math.exp(-(f[1] + sum(u * v for u, v in zip(f, c)))))
            for a in range(3):
                B[a] += f[a] * (y - p)
                for b in range(3):
                    A[a][b] += p * (1 - p) * f[a] * f[b]
        c = [u + v for u, v in zip(c, resolver(A, B))]
    return c


def pick_p(x, C):
    return [None if x["b"][k] is None else 1 / (1 + math.exp(-(logit(x["b"][k]) * (1 + s) + b + a * (logit(x["o"][k]) - logit(x["k"][k]))))) for k, (b, s, a) in enumerate(C)]


def rasgos(x, i):
    """i = 0 total, 1 diferencia."""
    li, p = x["t"] if i == 0 else x["s"]
    return [1.0, x["o"][i] - li, inv(p) * x["sd"][i], (abs(x["m1"]) if i == 0 else x["m1"]) / 10], li


def resolver(A, b):
    n = len(b); A = [r[:] + [v] for r, v in zip(A, b)]
    for i in range(n):
        p = max(range(i, n), key=lambda r: abs(A[r][i])); A[i], A[p] = A[p], A[i]
        for r in range(n):
            if r != i:
                k = A[r][i] / A[i][i]; A[r] = [u - k * w for u, w in zip(A[r], A[i])]
    return [A[i][n] / A[i][i] for i in range(n)]


def ajustar(X, i, W):
    """Pesos (b, wo, wk, bm) y por cuánto multiplicar la desviación, con los partidos X. Sin partidos: los de la app."""
    c0 = [0.0, 1 - W, W, 0.0]
    if not X:
        return c0, 1.0
    s2 = sum(x["sd"][i] ** 2 for x in X) / len(X)
    A = [[(s2 / TAU[a] ** 2 if a == b else 0.0) for b in range(4)] for a in range(4)]; B = [0.0] * 4; datos = []
    for x in X:
        f, li = rasgos(x, i); d = x["y"][i] - li; datos.append((f, d, x["sd"][i]))
        e = d - sum(u * v for u, v in zip(f, c0))
        for a in range(4):
            B[a] += f[a] * e
            for b in range(4):
                A[a][b] += f[a] * f[b]
    c = [u + v for u, v in zip(c0, resolver(A, B))]
    z = sum(((d - sum(u * v for u, v in zip(f, c))) / s) ** 2 for f, d, s in datos)
    return c, math.sqrt((N0 + z) / (N0 + len(X)))


def pick_nuevo(liga, x, ct, cm):
    (a, ka), (b, kb) = ct, cm
    ft, lt = rasgos(x, 0); fm, ls = rasgos(x, 1)
    return probs(liga, lt + sum(u * v for u, v in zip(ft, a)), ls + sum(u * v for u, v in zip(fm, b)), x["sd"][0] * ka, x["sd"][1] * kb, lt, ls)


def nota(p, x):
    """[total, hándicap, ganador]: (acertó, castigo por mal porcentaje). None si se devuelve la apuesta."""
    (T, Mg), out = x["y"], []
    for q, y in ((p[0], T - x["t"][0]), (p[1], Mg - x["s"][0]), (p[2], Mg)):
        if y == 0 or q is None:
            out.append(None); continue
        q = max(.01, min(.99, q)); out.append((int((q >= .5) == (y > 0)), -math.log(q if y > 0 else 1 - q)))
    return out


def comparar(P, cfg, ks):
    """La nueva contra la de la app en los mercados ks. Solo se decide en cada bloque de partidos, no cada noche."""
    dif, ac, n = [], [0, 0], 0
    corte = len(P) // cfg["paso"] * cfg["paso"]; listo = False
    for j, (vieja, nueva) in enumerate(P, 1):
        s = 0.0
        for k in ks:
            if vieja[k]:
                s += vieja[k][1] - nueva[k][1]; ac[0] += vieja[k][0]; ac[1] += nueva[k][0]; n += 1
        dif.append(s)
        if j == corte and j >= cfg["min"]:
            listo = claridad(dif) >= CONFIANZA and ac[1] >= ac[0]
    return {"partidos": len(P), "picks": n, "app": ac[0], "nueva": ac[1], "ventaja": round(claridad(dif), 2), "lista": listo}


def claridad(d):
    if len(d) < 10:
        return 0.0
    m = sum(d) / len(d); s = math.sqrt(sum((x - m) ** 2 for x in d) / (len(d) - 1))
    return m / (s / math.sqrt(len(d))) if s > 1e-9 else 0.0


def competir(liga, M):
    """Día por día: ajusta con los días anteriores, da su pick y luego se califica."""
    cfg = LIGAS[liga]; X = sorted(M.values(), key=lambda x: x["d"]); P, i = [], 0
    nhl = liga.startswith("nhl")
    while i < len(X):
        j = i
        while j < len(X) and X[j]["d"] == X[i]["d"]:
            j += 1
        if nhl:
            C = [ajustar_p(X[:i], k) for k in range(3)]
            P += [(nota(x["b"], x), nota(pick_p(x, C), x)) for x in X[i:j]]
        else:
            ct, cm = ajustar(X[:i], 0, cfg["W"]), ajustar(X[:i], 1, cfg["W"])
            P += [(nota(x["b"], x), nota(pick_nuevo(liga, x, ct, cm), x)) for x in X[i:j]]
        i = j
    if nhl:
        pesos = {n: dict(zip(("b", "s", "a"), (round(v, 3) for v in ajustar_p(X, k)))) for k, n in enumerate(("total", "handicap", "ganador"))}
        return terminar(P, cfg, pesos)
    ct, cm = ajustar(X, 0, cfg["W"]), ajustar(X, 1, cfg["W"])
    pesos = lambda c: {"b": round(c[0][0], 3), "wo": round(c[0][1], 3), "wk": round(c[0][2], 3), "bm": round(c[0][3], 3), "sd": round(c[1], 3)}  # noqa: E731
    return terminar(P, cfg, {"total": pesos(ct), "dif": pesos(cm)})


def terminar(P, cfg, pesos):
    r = {"min": cfg["min"], "total": comparar(P, cfg, [0]), "dif": comparar(P, cfg, [1, 2]), "pesos": pesos}
    r["detalle"] = {n: [sum(p[v][k][0] for p in P if p[v][k]) for v in (0, 1)] + [sum(1 for p in P if p[0][k])] for k, n in enumerate(("total", "handicap", "ganador"))}
    return r


def main():
    ant = leer("data/registro/aprende_mt.json", {}) or {}
    M, res, avisos = ant.get("muestras") or {}, {}, []
    for liga, fn in (("nba", de_nba), ("nfl", de_nfl), ("cbb", de_cbb), ("nhl1", lambda: de_nhl(1)), ("nhl2", lambda: de_nhl(2))):
        try:
            M[liga] = {**(M.get(liga) or {}), **fn()}                 # lo ya guardado no se pierde aunque se borre el día
            res[liga] = competir(liga, M[liga])
        except Exception as e:  # noqa: BLE001  (si una liga falla, las otras siguen)
            print(f"::warning::{liga}: {e.__class__.__name__}: {e}")
            if (ant.get("ligas") or {}).get(liga):
                res[liga] = ant["ligas"][liga]
            continue
        for k, n in (("total", "total"), ("dif", "hándicap y ganador")):
            r = res[liga][k]; antes = (((ant.get("ligas") or {}).get(liga) or {}).get(k) or {}).get("lista")
            print(f"{liga} {n}: {r['partidos']} de {res[liga]['min']} partidos · app {r['app']} y nueva {r['nueva']} de {r['picks']} · ventaja {r['ventaja']} (se necesita {CONFIANZA}) {'· LISTA' if r['lista'] else ''}")
            if r["lista"] and not antes:
                avisos.append(f"{NOMBRE.get(liga, liga.upper())} {n}")
    nuevo = {"ligas": res, "muestras": M}
    if {k: ant.get(k) for k in nuevo} != nuevo:
        nuevo["updated"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        with open(SALIDA + ".tmp", "w", encoding="utf-8") as f:
            json.dump(nuevo, f, ensure_ascii=False, separators=(",", ":"))
        os.replace(SALIDA + ".tmp", SALIDA)
    if avisos and os.environ.get("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as f:
            f.write("aviso=La fórmula nueva del descanso ya le ganó a la actual: " + ", ".join(avisos) + "\n")


if __name__ == "__main__":
    main()
