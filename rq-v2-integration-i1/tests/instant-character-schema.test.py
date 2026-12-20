"""Offline design-contract tests, not an application importer.
Run with Python jsonschema installed.
"""
import copy
import json
import pathlib
import unittest
from jsonschema import Draft202012Validator

ROOT = pathlib.Path(__file__).resolve().parents[1]
def read(path):
    return json.loads((ROOT / path).read_text(encoding="utf-8"))

SCHEMA = read("schemas/instant-character.schema.json")
REGISTRY = read("docs/power-components.json")
SAMPLE = read("examples/instant-characters/rune-test.draft.json")

def validate_draft(definition):
    Draft202012Validator(SCHEMA).validate(definition)
    powers = definition["powers"]
    for field in ("id", "color"):
        if len({p[field] for p in powers}) != len(powers):
            raise ValueError(f"Duplicate power {field}")
    for power in powers:
        for level in power["levels"]:
            for effect in level["effects"]:
                pattern = effect.get("pattern")
                if pattern and pattern["center"] == "selected" and pattern["centers"] != 1:
                    raise ValueError("Selected patterns require one center")
                if effect["component"] == "convertEnergy" and effect["fromColor"] == effect["toColor"]:
                    raise ValueError("Energy conversion must use distinct colors")
                if effect["component"] in ("amplifySpecials", "dampenSpecials", "flipSpecials") and effect["filter"]["tileKind"] == "ordinary":
                    raise ValueError("Special modifiers cannot target ordinary tiles")

class DraftContract(unittest.TestCase):
    def test_schema_registry_and_sample(self):
        Draft202012Validator.check_schema(SCHEMA)
        ids = {x["properties"]["component"]["const"] for x in SCHEMA["$defs"]["effect"]["oneOf"]}
        self.assertEqual(ids, set(REGISTRY["components"]))
        self.assertEqual({k for k, x in REGISTRY["components"].items() if x["runtimeStatus"] == "adapter-tested-import-pending"}, {k for k, x in REGISTRY["components"].items() if x["phase"] == "2B"})
        self.assertTrue(all(x["runtimeStatus"] in {"planned", "adapter-tested-import-pending"} for x in REGISTRY["components"].values()))
        validate_draft(SAMPLE)

    def test_reject_invalid(self):
        cases = [
            lambda x: x["powers"][0]["levels"].pop(),
            lambda x: x["powers"][0]["levels"][0].update(cost=0),
            lambda x: x["powers"][0]["levels"][0]["effects"][0].update(component="arbitraryScript"),
            lambda x: x["powers"][0]["levels"][0]["effects"][0].update(component="tileNetwork"),
            lambda x: x["powers"][0]["levels"][0]["effects"][0]["pattern"]["offsets"][0].update(x=5),
            lambda x: x["powers"][0]["levels"][0]["effects"][0]["pattern"].update(centers=2),
            lambda x: x["powers"][0]["levels"][0]["effects"][0].update(strength=-1),
            lambda x: x["powers"][0]["levels"][0]["effects"][0].update(extra="not allowed"),
            lambda x: x["powers"][1].update(color=x["powers"][0]["color"]),
            lambda x: x["powers"][1].update(id=x["powers"][0]["id"]),
            lambda x: x["powers"][0].update(activation="passive"),
            lambda x: x["powers"][0]["levels"][0].update(effects=[{"component":"convertEnergy","fromColor":"red","toColor":"red","spend":2,"gain":4}]),
        ]
        for i, change in enumerate(cases):
            with self.subTest(case=i):
                malformed = copy.deepcopy(SAMPLE)
                change(malformed)
                with self.assertRaises(Exception) as caught:
                    validate_draft(malformed)
                self.assertIn(type(caught.exception).__name__, ("ValidationError", "ValueError"))

if __name__ == "__main__":
    unittest.main()
