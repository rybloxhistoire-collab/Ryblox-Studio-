import unittest

from PIL import Image

from server.pillow_renderer import HEIGHT, WIDTH, build_script, make_preview, pose_for, render_frame
from server.script import validate_raw


class ScriptValidationTests(unittest.TestCase):
    def test_invalid_character_reports_exact_field(self):
        script, errors = validate_raw({
            "title": "Test",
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
                    "move": "fly",
                    "hat": "aucun",
                    "look": {},
                }],
                "caption": "Bonjour",
            }],
        })
        self.assertIsNone(script)
        self.assertIn("shots[0].characters[0].move", errors[0])

    def test_build_script_splits_to_max_ten_second_shots(self):
        _, shots = build_script({
            "title": "Une aventure",
            "script": "Alex court. Son amie lui fait signe.",
            "duration": 30,
            "captions": [
                {"start": 0, "end": 10, "text": "Alex court."},
                {"start": 10, "end": 30, "text": "Son amie lui fait signe."},
            ],
            "cast": [
                {"name": "Alex", "role": "principal", "look": {}},
                {"name": "Lina", "role": "ami", "look": {"shirt": "#d64b62"}},
            ],
        })
        self.assertEqual(len(shots), 3)
        self.assertTrue(all(1 <= shot.seconds <= 10 for shot in shots))
        self.assertEqual(shots[0].characters[0].move, "run")
        self.assertEqual(shots[1].characters[1].move, "wave")

    def test_preview_is_a_contact_sheet_at_the_expected_portrait_size(self):
        preview, warnings = make_preview({
            "title": "Une aventure",
            "script": "Alex marche.",
            "duration": 15,
            "captions": [{"start": 0, "end": 15, "text": "Alex marche."}],
            "cast": [{"name": "Alex", "role": "principal", "look": {}}],
        })
        image = Image.open(__import__("io").BytesIO(preview))
        self.assertEqual(image.size, (750, 918))
        self.assertEqual(warnings, [])
        self.assertEqual((WIDTH, HEIGHT), (720, 1280))

    def test_pose_animation_is_deterministic_and_finite(self):
        first = pose_for("jump", 0.5)
        second = pose_for("jump", 0.5)
        self.assertEqual(first, second)
        self.assertTrue(all(abs(value) < 1000 for value in first.__dict__.values()))


if __name__ == "__main__":
    unittest.main()
