"""Fotos de jugadores: nunca la foto de otra persona, y siempre con autor y licencia."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "scripts", "futbol"))
import fotos as F
assert F.mismo("Kylian Mbappé", "Kylian Mbappe Lottin") and F.mismo("Martin Ødegaard", "Martin Odegaard") and F.mismo("Jake O'Brien", "Jake O’Brien") and F.mismo("Rodri", "Rodri")
assert not F.mismo("Jacob Murphy", "Josh Murphy") and not F.mismo("Rodri", "Rodri Sánchez") and not F.mismo("", "")
J = {"1": {"n": "Jacob Murphy", "d": "1995-02-24"}, "2": {"n": "Ana Dos", "d": "2000-01-01"}, "3": {"n": "Otro Nombre", "d": "1999-09-09"}}
W = [dict(p="a", d="1995-02-24", l="Jacob Murphy", e=None, m="A.jpg"), dict(p="b", d="1995-02-24", l="Josh Murphy", e=None, m="B.jpg"), dict(p="c", d="2000-01-01", l="Ana Dos", e=None, m="C.jpg"), dict(p="d", d="2000-01-01", l="Ana Dos Tres", e=None, m="D.jpg"), dict(p="z", d="1980-01-01", l="Apodo", e="3", m="Z.jpg")]
assert F.empareja(J, W) == {"1": "A.jpg", "3": "Z.jpg"}                      # gemelos bien; con dos candidatos, ninguno; el id de ESPN manda
C = F.lee_commons({"query": {"normalized": [{"from": "File:A_b.jpg", "to": "File:A b.jpg"}], "pages": {"1": {"title": "File:A b.jpg", "imageinfo": [{"thumburl": "u", "descriptionurl": "p", "extmetadata": {"Artist": {"value": "<a href='x'>Juan &amp; Co</a>"}, "LicenseShortName": {"value": "CC BY-SA 4.0"}}}]}, "2": {"title": "File:S.jpg", "imageinfo": [{"thumburl": "u"}]}}}})
assert C == {"A_b.jpg": ["u", "Juan & Co", "CC BY-SA 4.0", "p"]}
assert F.lee_plantilla({"athletes": [{"id": "5", "displayName": "X Y", "dateOfBirth": "2002-11-30T08:00Z", "jersey": "24", "headshot": {"href": "h"}}, {"items": [{"id": 6, "displayName": "Z"}]}]}) == {"5": {"n": "X Y", "d": "2002-11-30", "j": "24", "e": "h"}, "6": {"n": "Z", "d": "", "j": "", "e": None}}
print("Fotos OK")
