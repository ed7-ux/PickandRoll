"""Historial por día de la NFL: se guarda al terminar, no cambia después y el Kalshi queda como estaba antes del partido."""
import json, os, sys, tempfile
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "scripts", "nfl"))
import update_nfl as U

U.DIAS = os.path.join(tempfile.mkdtemp(), "registro", "nfl_dias.json")
G = lambda **k: {**{"id": "1", "utc": "2027-01-04T01:20Z", "home": "KC", "away": "SF", "state": "pre", "done": False, "sh": 0, "sa": 0,
                    "lq": {"h": [], "a": []}, "model": {"margin": 3}, "lines": None, "kalshi": None, "clin": [None, "*"]}, **k}
E = {"KC": {"rec": "10-5", "short": "Chiefs"}, "SF": {"rec": "9-6", "short": "49ers"}}
J = [{"id": 7, "n": "Uno", "t": "KC"}, {"id": 8, "n": "Dos", "t": "SF"}]

g = G(); U.congelar_kalshi([g], {"1": {"win": 0.6}}, {}, {}); assert g["kalshi"] == {"win": 0.6}
v = G(state="in"); U.congelar_kalshi([v], {"1": {"win": 0.99}}, {"games": [g]}, {}); assert v["kalshi"] == {"win": 0.6}   # en juego no se mueve
U.guardar_dias([v], E, {}, 2026, 17, 2, U.leer_dias(), J, {"7": {}}); assert not os.path.exists(U.DIAS)                     # sin terminar no se guarda
f = G(state="post", done=True, sh=20, sa=9, kalshi=v["kalshi"])
U.guardar_dias([f], E, {"1": {"tot": 1}}, 2026, 17, 2, U.leer_dias(), J, {"7": {}})
r = U.leer_dias()["1"]
assert (r["date"], r["sem"], r["sh"], r["sa"], r["rec"], r["nom"]) == (20270103, 17, 20, 9, ["9-6", "10-5"], {"7": ["Uno", "KC"]}) and r["half"]
otro = {**f, "model": {"margin": -8}, "lq": {"h": [7, 3, 7, 3], "a": [0, 3, 3, 3]}}
U.guardar_dias([otro], {**E, "KC": {"rec": "11-5"}}, {}, 2026, 17, 2, U.leer_dias())
r = U.leer_dias()["1"]; assert r["model"] == {"margin": 3} and r["rec"][1] == "10-5" and r["half"] and r["lq"]["h"][0] == 7 and r["nom"]
a = os.path.getmtime(U.DIAS); U.guardar_dias([otro], E, {}, 2026, 17, 2, U.leer_dias()); assert os.path.getmtime(U.DIAS) == a   # sin cambios no se reescribe
U.guardar_dias([], E, {}, 2026, 18, 2, U.leer_dias()); assert "1" in U.leer_dias()                                         # cambia la semana y se queda
print("historial NFL por día: bien")
