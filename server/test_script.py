import unittest

from server.script import validate_raw


def valid_script():
    return {
        "title": "Histoire",
        "fps": 30,
        "shots": [{
            "id": "intro",
            "seconds": 2,
            "place": "plaza",
            "camera": "medium",
            "characters": [{
                "name": "Alex",
                "x": 0,
                "face": "smile",
                "move": "walk",
                "hat": "aucun",
                "look": {"shirt": "#3d7bff"},
            }],
            "caption": "Bonjour",
        }],
    }


class ScriptSchemaTests(unittest.TestCase):
    def test_valid_script_is_loaded_with_default_schema_values(self):
        parsed, errors = validate_raw(valid_script())
        self.assertEqual(errors, [])
        self.assertIsNotNone(parsed)
        self.assertEqual(parsed.total_seconds, 2)
        self.assertEqual(parsed.shots[0].characters[0].move, "walk")

    def test_invalid_move_returns_exact_json_path(self):
        raw = valid_script()
        raw["shots"][0]["characters"][0]["move"] = "fly"
        parsed, errors = validate_raw(raw)
        self.assertIsNone(parsed)
        self.assertTrue(any("shots[0].characters[0].move" in error for error in errors))

    def test_boolean_duration_is_rejected(self):
        raw = valid_script()
        raw["shots"][0]["seconds"] = True
        parsed, errors = validate_raw(raw)
        self.assertIsNone(parsed)
        self.assertTrue(any("shots[0].seconds" in error for error in errors))


if __name__ == "__main__":
    unittest.main()
