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
print("aprende: ok")
