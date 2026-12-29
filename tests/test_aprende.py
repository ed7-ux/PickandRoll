"""La fórmula del descanso que aprende: sin datos es igual de prudente, nunca ve el futuro, y solo gana cuando de verdad es mejor."""
import os, random, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "scripts"))
import aprende_mt as A


def juego(rg, dia, b):
    sT, sM = A.LIGAS["nba"]["sd"]; lt, ls = round(rg.gauss(230, 12)) + .5, round(rg.gauss(2, 9)) + .5
    ot, om = lt + rg.gauss(0, 4), ls + rg.gauss(0, 3); T, M = .3 * ot + .7 * lt, .3 * om + .7 * ls
    y = [round(rg.gauss(T + b, sT)), round(rg.gauss(M, sM)) or 1]
    return A.muestra("nba", f"{dia:03d}", rg.gauss(0, 10), [ot, om], [lt, .5], [ls, .5], y, A.probs("nba", T, M, sT, sM, lt, ls), (sT, sM))


def liga(sem, n, b):
    rg = random.Random(sem); return {i: juego(rg, i // 8, b) for i in range(n)}


# Sin partidos arranca en los pesos de la app
assert A.ajustar([], 0, .7) == ([0.0, 1 - .7, .7, 0.0], 1.0)
# Pocos partidos casi no la mueven
c, sd = A.ajustar(list(liga(1, 10, 0).values()), 0, .7); assert abs(c[0]) < 1 and abs(c[1] - .3) < .15 and .9 < sd < 1.1
# No ve el futuro: cambiar los finales del último día no cambia los picks de ese día ni de los anteriores
M = liga(2, 80, 0); ult = max(x["d"] for x in M.values()); vistos = []
orig = A.pick_nuevo; A.pick_nuevo = lambda *a: (vistos.append(orig(*a)), vistos[-1])[1]
A.competir("nba", M); a = vistos[:]; vistos.clear()
for x in M.values():
    if x["d"] == ult: x["y"] = [400, 60]
A.competir("nba", M); assert a == vistos and len(a) == 80; A.pick_nuevo = orig
# Con la app exacta no se da por ganadora; con un total 6 puntos corto sí la encuentra. Con pocos partidos nunca decide
ok = [A.competir("nba", liga(s, 250, 0))["total"]["lista"] for s in range(5)]; assert sum(ok) == 0, ok
ok = [A.competir("nba", liga(s, 250, 6))["total"]["lista"] for s in range(5)]; assert sum(ok) >= 4, ok
assert not A.competir("nba", liga(3, 190, 12))["total"]["lista"]
# Datos guardados: las tres ligas se leen
for fn in (A.de_nba, A.de_nfl, A.de_cbb):
    m = fn(); assert m, fn.__name__; assert all(0 <= q <= 1 for x in m.values() for q in x["b"])

# ---- NHL: % directo, un mercado a la vez
import json, tempfile
import nhl_model as H


def hockey(sem, n, torcido):
    """Kalshi es exacto; con torcido, el % real está más cerca de lo nuestro de lo que cree la app."""
    rg = random.Random(sem); M = {}
    for i in range(n):
        k = [round(rg.uniform(.3, .7), 3) for _ in range(3)]; o = [min(.9, max(.1, p + rg.gauss(0, .15))) for p in k]; b = [.3 * u + .7 * v for u, v in zip(o, k)]
        q = [u if torcido else v for u, v in zip(o, b)]; ok = [rg.random() < p for p in q]
        M[i] = {"d": f"{i // 10:03d}", "m1": 0, "t": [5.5], "s": [.5], "y": [6 if ok[0] else 5, 1 if ok[2] else -1], "k": k, "o": o, "b": b}
    return M


assert A.ajustar_p([], 0) == [0.0] * 3
x = list(hockey(1, 1, False).values())[0]; assert all(abs(p - q) < 1e-9 for p, q in zip(A.pick_p(x, [[0.0] * 3] * 3), x["b"]))      # arranca exactamente en la app
assert max(abs(v) for v in A.ajustar_p(list(hockey(2, 10, False).values()), 0)) < .3
assert sum(A.competir("nhl1", hockey(s, 250, False))["total"]["lista"] for s in range(6)) == 0
assert sum(A.competir("nhl1", hockey(s, 1500, True))["total"]["lista"] for s in range(6)) >= 4
assert not A.competir("nhl2", hockey(1, 190, True))["total"]["lista"]
x = dict(x, b=[None, .6, .6], k=[None, .6, .6]); r = A.competir("nhl2", {1: x}); assert r["detalle"]["total"][2] == 0 and r["detalle"]["ganador"][2] == 1      # sin precio de Kalshi no compite ese mercado
# Lee los partidos guardados tal como los deja la VPS
real, A.ROOT = A.ROOT, tempfile.mkdtemp(); p = os.path.join(A.ROOT, "data", "registro", "nhl_dias"); os.makedirs(p)
m = {"lh": 3.2, "la": 2.7}; K = {"win": {"MTL": .7, "CBJ": .3}, "total": [[5.5, .45, 900]], "spread": [["MTL", 1.5, .42, 900]]}
h = H.descanso(m, "MTL", "CBJ", 2, 1, 1, K, {"total": 5.5, "spreadHome": -1.5})
g = {"id": "1", "date": 20261229, "done": True, "home": "MTL", "away": "CBJ", "sh": 4, "sa": 2, "model": m, "half": {"1": h, "2": dict(h, k=False)}}
json.dump({"teams": {}, "games": {"1": g}}, open(os.path.join(p, "20261229.json"), "w")); json.dump({}, open(os.path.join(p, "indice.json"), "w"))
r = A.de_nhl(1)["1"]; assert r["k"] == [.45, .42, .7] and r["t"] == [5.5] and r["s"] == [1.5] and r["y"] == [6, 2] and A.de_nhl(2) == {}
assert all(abs(b - (.3 * o + .7 * k)) < .002 for b, o, k in zip(r["b"], r["o"], r["k"])), r                                          # la app = 30% nuestro + 70% Kalshi
A.competir("nhl1", {"1": r}); A.ROOT = real
print("aprende: ok")
