"""Aviso de clasificado / eliminado: textos de ESPN, tabla incompleta y que se congele al empezar."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "scripts", "nfl"))
import update_nfl as U

for t, k in (("Clinched Division", "z"), ("Clinched Playoff Berth", "x"), ("Eliminated from Playoff Contention", "e"), ("Clinched Wild Card", "x"),
             ("Clinched Division and Bye", "*"), ("Clinched Home Field Advantage", "*"), ("Clinched First Round Bye", "*"), ("", None), (None, None)):
    assert U.codigo_clasif(t) == k, t
ent = [{"team": {"abbreviation": f"T{i}"}, "stats": [{"name": "clincher", "description": "Clinched Division"}] if i == 0 else [{"name": "wins", "description": "Wins"}]} for i in range(32)]
tab = {"children": [{"standings": {"entries": ent[:16]}}, {"standings": {"entries": ent[16:]}}]}
C = U.leer_clasif(tab)
assert C["T0"] == "z" and C["T1"] is None and len(C) == 32
assert U.leer_clasif({"children": tab["children"][:1]}) == {} and U.leer_clasif(None) == {}
g = [{"id": "1", "away": "T0", "home": "T1", "state": "pre"}, {"id": "2", "away": "T0", "home": "T1", "state": "in"}, {"id": "3", "away": "T0", "home": "T1", "state": "post"}]
U.poner_clasif(g, {"games": [{"id": "2", "clin": [None, "e"]}]}, C)
assert g[0]["clin"] == ["z", None] and g[1]["clin"] == [None, "e"] and "clin" not in g[2]
h = [{"id": "1", "away": "T0", "home": "T1", "state": "pre"}]
U.poner_clasif(h, {"games": g}, {})            # ESPN falló: se queda lo último
assert h[0]["clin"] == ["z", None]
print("clasificación: OK")
