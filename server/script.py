"""Chargement et validation du schéma de scènes pour le rendu local."""

from __future__ import annotations

import hashlib
import json
import math
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

FPS_ALLOWED = (24, 30)
DEFAULT_FPS = 30
WIDTH, HEIGHT = 720, 1280
MAX_SHOTS = 20
MAX_TOTAL_SECONDS = 60
MAX_CHARACTERS = 4
MAX_CAPTION_CHARS = 140
PLACES = ("plaza", "living_room", "classroom")
CAMERAS = ("wide", "medium", "close")
MOVES = ("idle", "walk", "run", "clap", "cheer", "float", "jump", "wave", "dance", "sit", "fall", "turn", "point", "look")
HATS = ("aucun", "casquette", "bonnet")
FACES = ("smile", "laugh", "surprised", "sad", "angry", "wink", "blank")

_HEX = re.compile(r"^#[0-9a-fA-F]{6}$")
_ID = re.compile(r"^[A-Za-z0-9_-]{1,32}$")


class ScriptError(ValueError):
    def __init__(self, errors: list[str]):
        self.errors = errors
        super().__init__("\n".join(errors))


@dataclass
class Character:
    name: str
    x: float
    face: str
    move: str
    hat: str
    look: dict[str, str]


@dataclass
class Shot:
    id: str
    seconds: float
    place: str
    camera: str
    characters: list[Character]
    caption: str


@dataclass
class Script:
    title: str
    fps: int
    shots: list[Shot]
    raw: dict[str, Any] = field(repr=False, default_factory=dict)

    @property
    def total_seconds(self) -> float:
        return sum(shot.seconds for shot in self.shots)

    def sha256(self) -> str:
        content = json.dumps(self.raw, sort_keys=True, ensure_ascii=False).encode("utf-8")
        return hashlib.sha256(content).hexdigest()


def _choice(value: Any, allowed: tuple[str, ...], path: str, errors: list[str]) -> None:
    if value not in allowed:
        errors.append(f"{path}: valeur {value!r} inconnue. Valeurs possibles : {', '.join(allowed)}")


def _parse_character(raw: Any, path: str, errors: list[str]) -> Character | None:
    if not isinstance(raw, dict):
        errors.append(f"{path}: objet attendu")
        return None
    initial_errors = len(errors)
    name = raw.get("name")
    if not isinstance(name, str) or not 1 <= len(name.strip()) <= 20:
        errors.append(f"{path}.name: texte de 1 à 20 caractères attendu")
    x = raw.get("x", 0.0)
    if isinstance(x, bool) or not isinstance(x, (int, float)) or not math.isfinite(x) or not -2 <= x <= 2:
        errors.append(f"{path}.x: nombre entre -2 et 2 attendu")
    face, move, hat = raw.get("face", "smile"), raw.get("move", "idle"), raw.get("hat", "aucun")
    _choice(face, FACES, f"{path}.face", errors)
    _choice(move, MOVES, f"{path}.move", errors)
    _choice(hat, HATS, f"{path}.hat", errors)
    raw_look = raw.get("look", {})
    look: dict[str, str] = {}
    if not isinstance(raw_look, dict):
        errors.append(f"{path}.look: objet attendu")
    else:
        for key, value in raw_look.items():
            if key not in ("skin", "hair", "shirt", "pants", "shoes"):
                errors.append(f"{path}.look.{key}: champ inconnu")
            elif not isinstance(value, str) or not _HEX.fullmatch(value):
                errors.append(f"{path}.look.{key}: couleur attendue au format #rrggbb")
            else:
                look[key] = value
    if len(errors) != initial_errors:
        return None
    return Character(name.strip(), float(x), face, move, hat, look)


def _parse_shot(raw: Any, path: str, errors: list[str]) -> Shot | None:
    if not isinstance(raw, dict):
        errors.append(f"{path}: objet attendu")
        return None
    initial_errors = len(errors)
    shot_id = raw.get("id")
    if not isinstance(shot_id, str) or not _ID.fullmatch(shot_id):
        errors.append(f"{path}.id: identifiant de 1 à 32 caractères attendu")
    seconds = raw.get("seconds")
    if isinstance(seconds, bool) or not isinstance(seconds, (int, float)) or not math.isfinite(seconds) or not 1 <= seconds <= 10:
        errors.append(f"{path}.seconds: durée entre 1 et 10 secondes attendue")
    place, camera = raw.get("place", "plaza"), raw.get("camera", "medium")
    _choice(place, PLACES, f"{path}.place", errors)
    _choice(camera, CAMERAS, f"{path}.camera", errors)
    caption = raw.get("caption", "")
    if not isinstance(caption, str) or len(caption) > MAX_CAPTION_CHARS:
        errors.append(f"{path}.caption: texte de {MAX_CAPTION_CHARS} caractères maximum")
    raw_characters = raw.get("characters", [])
    if not isinstance(raw_characters, list) or not 1 <= len(raw_characters) <= MAX_CHARACTERS:
        errors.append(f"{path}.characters: liste de 1 à {MAX_CHARACTERS} personnages attendue")
        raw_characters = []
    characters = []
    for index, character in enumerate(raw_characters):
        parsed = _parse_character(character, f"{path}.characters[{index}]", errors)
        if parsed is not None:
            characters.append(parsed)
    if len(errors) != initial_errors:
        return None
    return Shot(shot_id, float(seconds), place, camera, characters, caption.strip())


def validate_raw(data: Any) -> tuple[Script | None, list[str]]:
    errors: list[str] = []
    if not isinstance(data, dict):
        return None, ["racine : objet JSON attendu"]
    title = data.get("title")
    if not isinstance(title, str) or not 1 <= len(title.strip()) <= 60:
        errors.append("title: texte de 1 à 60 caractères attendu")
    fps = data.get("fps", DEFAULT_FPS)
    if isinstance(fps, bool) or fps not in FPS_ALLOWED:
        errors.append(f"fps: {FPS_ALLOWED} attendu, reçu {fps!r}")
    raw_shots = data.get("shots")
    if not isinstance(raw_shots, list) or not 1 <= len(raw_shots) <= MAX_SHOTS:
        errors.append(f"shots: liste de 1 à {MAX_SHOTS} plans attendue")
        return None, errors
    shots: list[Shot] = []
    seen: set[str] = set()
    for index, raw in enumerate(raw_shots):
        shot = _parse_shot(raw, f"shots[{index}]", errors)
        if shot is None:
            continue
        if shot.id in seen:
            errors.append(f"shots[{index}].id: identifiant « {shot.id} » déjà utilisé")
        seen.add(shot.id)
        shots.append(shot)
    total = sum(shot.seconds for shot in shots)
    if total > MAX_TOTAL_SECONDS:
        errors.append(f"durée totale {total:.1f} s : maximum {MAX_TOTAL_SECONDS} s")
    if errors or len(shots) != len(raw_shots):
        return None, errors
    return Script(title.strip(), int(fps), shots, data), []


def load_script(path: str | Path) -> Script:
    try:
        data = json.loads(Path(path).read_text(encoding="utf-8"))
    except json.JSONDecodeError as error:
        raise ScriptError([f"JSON invalide ligne {error.lineno}, colonne {error.colno} : {error.msg}"]) from error
    script, errors = validate_raw(data)
    if script is None:
        raise ScriptError(errors)
    return script
