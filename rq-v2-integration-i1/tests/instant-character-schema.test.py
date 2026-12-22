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
                if effect["component"] == "convertEnergy" and effect["fromColor"] == effect["toColor"]:
                    raise ValueError("Energy conversion must use distinct colors")
                if effect["component"] in {"generateEnergy","transferEnergy","resourceDrain","resourceImpact"} and effect["poolCount"] > len(effect["colors"]):
                    raise ValueError("Pool count exceeds allowed colors")
                if effect["component"] in ("amplifySpecials", "dampenSpecials", "flipSpecials") and effect["filter"]["tileKind"] == "ordinary":
                    raise ValueError("Special modifiers cannot target ordinary tiles")

class DraftContract(unittest.TestCase):
    def test_schema_registry_and_sample(self):
        Draft202012Validator.check_schema(SCHEMA)
        ids = {x["properties"]["component"]["const"] for x in SCHEMA["$defs"]["effect"]["oneOf"]}
        self.assertEqual(ids, set(REGISTRY["components"]))
        self.assertEqual({k for k, x in REGISTRY["components"].items() if x["runtimeStatus"] == "sandbox-import-implemented-browser-pending"}, {k for k, x in REGISTRY["components"].items() if x["phase"] in {"2B", "2C", "2D", "2E1", "2E2", "sandbox-rank-fallback", "sandbox-flight", "sandbox-transformation"}})
        self.assertTrue(all(x["runtimeStatus"] in {"planned", "sandbox-import-implemented-browser-pending"} for x in REGISTRY["components"].values()))
        self.assertEqual(SCHEMA["$defs"]["passive"]["properties"]["component"]["const"], next(iter(REGISTRY["passiveComponents"])))
        validate_draft(SAMPLE)
        validate_draft(read("examples/instant-characters/modular-smoke.draft.json"))

    def test_seed_color_and_shared_roster(self):
        for row in read("content/three-star-redesign-drafts.json"):
            validate_draft(row)
        instance = copy.deepcopy(SAMPLE)
        for effect in [
            {"component":"seedColor","color":"yellow","count":7},
            {"component":"seedColor","color":"green","count":1},
        ]:
            instance["powers"][0]["levels"][0]["effects"] = [effect]
            validate_draft(instance)
        for effect in [
            {"component":"seedColor","color":"gray","count":7},
            {"component":"seedColor","color":"yellow","count":0},
            {"component":"seedColor","color":"yellow","count":17},
            {"component":"seedColor","color":"yellow","count":7,"resolveMatches":True},
        ]:
            instance["powers"][0]["levels"][0]["effects"] = [effect]
            with self.assertRaises(Exception):
                validate_draft(instance)

    def test_direct_impact_contract(self):
        valid = [
            {"component":"damage","target":"rankEnemy","rank":2,"amount":24,"bypassDefense":False},
            {"component":"rankedDamage","amounts":[30,15,5],"bypassDefense":True},
            {"component":"heal","target":"mostWoundedAllies","count":2,"amount":18},
            {"component":"revive","target":"firstFallenAlly","amount":20},
        ]
        for effect in valid:
            instance = copy.deepcopy(SAMPLE)
            instance["powers"][0]["levels"][0]["effects"] = [effect]
            validate_draft(instance)
        invalid = [
            {**valid[0],"rank":4}, {**valid[0],"target":"frontEnemy"},
            {k:v for k,v in valid[0].items() if k != "rank"},
            {**valid[1],"amounts":[1,2,3,4]}, {**valid[1],"amounts":[0]},
            {**valid[2],"count":0}, {**valid[2],"target":"self"},
            {**valid[3],"target":"self"}, {**valid[3],"amount":0},
        ]
        for effect in invalid:
            instance = copy.deepcopy(SAMPLE)
            instance["powers"][0]["levels"][0]["effects"] = [effect]
            with self.subTest(effect=effect), self.assertRaises(Exception):
                validate_draft(instance)

    def test_resource_contract(self):
        pool = {"selection":"emptiest","colors":["red","blue"],"poolCount":2}
        reward = {"kind":"damage","target":"frontEnemy","perPoint":3,"cap":50,"bypassDefense":False}
        valid = [
            {"component":"generateEnergy",**pool,"perPool":3},
            {"component":"transferEnergy",**pool,"perPool":2},
            {"component":"convertEnergy","fromColor":"yellow","toColor":"red","spend":3,"gain":5},
            {"component":"resourceDrain",**pool,"mode":"percent","amount":50,"cap":12,"reward":reward},
            {"component":"resourceImpact",**pool,"poolOwner":"ally","reward":reward},
        ]
        for effect in valid:
            instance = copy.deepcopy(SAMPLE)
            instance["powers"][0]["levels"][0]["effects"] = [effect]
            validate_draft(instance)
        invalid = [
            {**valid[0],"colors":["gray"]}, {**valid[0],"poolCount":3},
            {**valid[1],"perPool":31}, {**valid[2],"fromColor":"red"},
            {**valid[3],"mode":"fixed","amount":31}, {**valid[3],"cap":0},
            {**valid[4],"reward":{**reward,"perPoint":31}},
            {**valid[4],"reward":{**reward,"kind":"heal","target":"self"}},
        ]
        for effect in invalid:
            instance = copy.deepcopy(SAMPLE)
            instance["powers"][0]["levels"][0]["effects"] = [effect]
            with self.subTest(effect=effect), self.assertRaises(Exception):
                validate_draft(instance)

    def test_status_contract(self):
        valid = [
            {"component":"stun","target":"selectedEnemy","rounds":2,"maxRank":3},
            {"component":"formationMove","target":"selectedAlly","rank":1},
            {"component":"extendCountdown","ticks":2,"maxRemaining":6},
            {"component":"counterspell","placement":"random","color":"blue","fortified":True},
            {"component":"trap","placement":"selected","duration":3,"maxActive":2,"effect":{"kind":"drain","color":"red","amount":4}},
        ]
        for effect in valid:
            instance = copy.deepcopy(SAMPLE)
            instance["powers"][0]["levels"][0]["effects"] = [effect]
            validate_draft(instance)
        invalid = [
            {**valid[0],"rounds":6}, {**valid[1],"rank":0},
            {**valid[2],"maxRemaining":9}, {**valid[3],"color":"gray"},
            {**valid[4],"maxActive":4}, {**valid[4],"effect":{"kind":"damage","amount":101}},
            {**valid[4],"effect":{"kind":"drain","color":"gray","amount":5}},
        ]
        for effect in invalid:
            instance = copy.deepcopy(SAMPLE)
            instance["powers"][0]["levels"][0]["effects"] = [effect]
            with self.subTest(effect=effect), self.assertRaises(Exception):
                validate_draft(instance)

    def test_persistent_contract(self):
        common = {"placement":"selected","duration":3}
        reward = {"kind":"damage","target":"allEnemies","amount":30}
        valid = [
            {"component":"mitigate",**common,"target":"self","amount":12,"hits":2,"singleOnly":False},
            {"component":"intercept",**common,"amount":0},
            {"component":"evasion",**common,"target":"selectedAlly"},
            {"component":"summon",**common,"hp":100,"retaliate":5},
            {"component":"shareDamage",**common,"reduction":25},
            {"component":"countdown",**common,"timing":"expiry","reward":reward},
            {"component":"tileNetwork",**common,"count":3,"reward":reward},
            {"component":"refillBias",**common,"color":"ivory","chance":25},
        ]
        for effect in valid:
            instance = copy.deepcopy(SAMPLE)
            instance["powers"][0]["levels"][0]["effects"] = [effect]
            validate_draft(instance)
        invalid = [
            {**valid[0],"hits":4}, {**valid[0],"singleOnly":1},
            {**valid[1],"amount":-1}, {**valid[2],"target":"frontEnemy"},
            {**valid[3],"hp":301}, {**valid[4],"reduction":51},
            {**valid[5],"reward":{**reward,"target":"self"}},
            {**valid[6],"count":1}, {**valid[7],"color":"gray"},
            {**valid[7],"chance":51}, {**valid[0],"duration":0},
        ]
        for effect in invalid:
            instance = copy.deepcopy(SAMPLE)
            instance["powers"][0]["levels"][0]["effects"] = [effect]
            with self.subTest(effect=effect), self.assertRaises(Exception):
                validate_draft(instance)

    def test_reject_invalid(self):
        cases = [
            lambda x: x["powers"][0]["levels"].pop(),
            lambda x: x["powers"][0]["levels"][0].update(cost=0),
            lambda x: x["powers"][0]["levels"][0]["effects"][0].update(component="arbitraryScript"),
            lambda x: x["powers"][0]["levels"][0]["effects"][0].update(component="tileNetwork"),
            lambda x: x["powers"][0]["levels"][0]["effects"][0]["pattern"]["offsets"][0].update(x=5),
            lambda x: x["powers"][0]["levels"][0]["effects"][0]["pattern"].update(centers=9),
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
