from __future__ import annotations

import base64
import hashlib
import json
import math
import os
import re
import subprocess
import tempfile
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw, ImageFont

from .script import FPS as SCRIPT_FPS, MAX_SHOTS as SCRIPT_MAX_SHOTS, validate_raw

WIDTH = 720
HEIGHT = 1280
FPS = SCRIPT_FPS
MAX_DURATION = 45
MAX_SHOTS = SCRIPT_MAX_SHOTS
FONT_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FONT_FALLBACK = "DejaVuSans-Bold.ttf"
CAPTION_TOP = int(0.78 * HEIGHT)
CAPTION_BOX_BOTTOM = int(0.94 * HEIGHT)
CAMERAS = {
    "wide": {"scale": 145.0, "feet_y": 0.74 * HEIGHT},
    "medium": {"scale": 320.0, "feet_y": 0.85 * HEIGHT},
    "close": {"scale": 380.0, "feet_y": 1.25 * HEIGHT},
}
ACTION_RULES: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("run", re.compile(r"\b(court|courent|s'enfuit|s’enfuit|fuit|poursuit)\b", re.I)),
    ("jump", re.compile(r"\b(saute|sautent|bondit|bondissent)\b", re.I)),
    ("wave", re.compile(r"\b(salue|saluent|fait signe|font signe|lève la main)\b", re.I)),
    ("dance", re.compile(r"\b(danse|dansent|danser)\b", re.I)),
    ("clap", re.compile(r"\b(applaudit|applaudissent|frappe des mains)\b", re.I)),
    ("cheer", re.compile(r"\b(célèbre|celebre|encourage|crie de joie)\b", re.I)),
    ("float", re.compile(r"\b(flotte|flottent|s'envole|s’envole)\b", re.I)),
    ("sit", re.compile(r"\b(s'assoit|s’assoit|s'assey|s’assey)\b", re.I)),
    ("fall", re.compile(r"\b(tombe|tombent|chute|s'effondre|s’effondre)\b", re.I)),
    ("turn", re.compile(r"\b(se retourne|se tournent|tourne sur lui-même|tourne sur elle-même)\b", re.I)),
    ("walk", re.compile(r"\b(marche|marchent|avance|avancent|s'approche|s’approche|recule)\b", re.I)),
    ("point", re.compile(r"\b(montre|point|désigne)\b", re.I)),
    ("look", re.compile(r"\b(regarde|regardent|observe|observent|aperçoit|aperçoivent)\b", re.I)),
)


@dataclass(frozen=True)
class Character:
    name: str
    x: float
    move: str
    look: dict[str, str]
    face: str = "smile"
    hat: str = "aucun"


@dataclass(frozen=True)
class Shot:
    id: str
    start: float
    seconds: float
    caption: str
    characters: list[Character]
    camera: str = "medium"
    place: str = "plaza"
    caption_cues: tuple[tuple[float, float, str], ...] = ()


@dataclass(frozen=True)
class Pose:
    arm_l: float
    arm_r: float
    leg_l: float
    leg_r: float
    lift: float
    tilt: float


@lru_cache(maxsize=8)
def font(size: int) -> ImageFont.FreeTypeFont:
    try:
        return ImageFont.truetype(FONT_BOLD, size)
    except OSError:
        try:
            return ImageFont.truetype(FONT_FALLBACK, size)
        except OSError:
            return ImageFont.load_default(size=size)


def hex_rgb(value: str, fallback: str) -> tuple[int, int, int]:
    if not re.fullmatch(r"#[0-9a-fA-F]{6}", value):
        value = fallback
    return tuple(int(value[index:index + 2], 16) for index in (1, 3, 5))


def shade(rgb: tuple[int, int, int], factor: float) -> tuple[int, int, int]:
    return tuple(max(0, min(255, int(channel * factor))) for channel in rgb)


def pose_for(move: str, t: float) -> Pose:
    w = 2 * math.pi
    if move == "walk":
        s = math.sin(w * 1.2 * t)
        return Pose(-12 * s, 12 * s, 22 * s, -22 * s, 0, 0)
    if move == "run":
        s = math.sin(w * 2.2 * t)
        return Pose(-28 * s, 28 * s, 38 * s, -38 * s, 0.05 * abs(s), 0)
    if move == "clap":
        c = -90 + 15 * math.sin(w * 2.0 * t)
        return Pose(c, c, 0, 0, 0, 0)
    if move == "cheer":
        return Pose(178, 178, 0, 0, 0.06 * abs(math.sin(w * 1.5 * t)), 0)
    if move == "float":
        return Pose(35, 35, 0, 0, 0.5 + 0.08 * math.sin(w * 0.5 * t), -6)
    if move == "jump":
        return Pose(178, 178, 0, 0, 0.6 * abs(math.sin(math.pi * 1.2 * t)), 0)
    if move == "wave":
        return Pose(10, 150 + 20 * math.sin(w * 2.0 * t), 0, 0, 0, 0)
    if move == "dance":
        s = math.sin(w * 1.5 * t)
        return Pose(70 * s, -70 * s, 18 * s, -18 * s, 0, 8 * s)
    if move == "fall":
        return Pose(65, -65, 50, -50, 0, 35)
    if move == "sit":
        return Pose(15, -15, 70, 70, -0.25, 0)
    if move == "turn":
        s = math.sin(w * 0.5 * t)
        return Pose(12 * s, -12 * s, 0, 0, 0, 20 * s)
    if move == "point":
        return Pose(0, 60, 0, 0, 0, 0)
    if move == "look":
        return Pose(8, -8, 0, 0, 0, -8)
    return Pose(10, -10, 0, 0, 0.01 * (1 + math.sin(w * 0.5 * t)), 0)


def _rot(px: float, py: float, cx: float, cy: float, angle_deg: float) -> tuple[float, float]:
    angle = math.radians(angle_deg)
    dx, dy = px - cx, py - cy
    return cx + dx * math.cos(angle) - dy * math.sin(angle), cy + dx * math.sin(angle) + dy * math.cos(angle)


def _limb(
    draw: ImageDraw.ImageDraw,
    pivot: tuple[float, float],
    length: float,
    width: float,
    angle_deg: float,
    color: tuple[int, int, int],
    scale: float,
    outline: tuple[int, int, int],
) -> None:
    px, py = pivot
    length_px, width_px = length * scale, width * scale
    corners = [(px - width_px / 2, py), (px + width_px / 2, py),
               (px + width_px / 2, py + length_px), (px - width_px / 2, py + length_px)]
    draw.polygon([_rot(x, y, px, py, angle_deg) for x, y in corners], fill=color, outline=outline)


def _cube(draw: ImageDraw.ImageDraw, x: float, y: float, width: float, height: float, color: tuple[int, int, int]) -> None:
    depth = width * 0.18
    draw.rectangle([x, y, x + width, y + height], fill=color, outline=shade(color, 0.45), width=2)
    draw.polygon([(x, y), (x + width, y), (x + width + depth, y - depth), (x + depth, y - depth)],
                 fill=shade(color, 1.18))
    draw.polygon([(x + width, y), (x + width + depth, y - depth),
                  (x + width + depth, y + height - depth), (x + width, y + height)],
                 fill=shade(color, 0.72))


def _face(draw: ImageDraw.ImageDraw, cx: float, cy: float, size: float, expression: str) -> None:
    ink = (25, 25, 30)
    ex, ey, er = 0.22 * size, -0.05 * size, 0.07 * size
    if expression == "wink":
        draw.line([(cx - ex - er, cy + ey), (cx - ex + er, cy + ey)], fill=ink, width=max(3, int(size * 0.04)))
        draw.ellipse([cx + ex - er, cy + ey - er, cx + ex + er, cy + ey + er], fill=ink)
    elif expression == "surprised":
        for sx in (-ex, ex):
            draw.ellipse([cx + sx - er, cy + ey - er, cx + sx + er, cy + ey + er], fill=ink)
    else:
        for sx in (-ex, ex):
            draw.ellipse([cx + sx - er, cy + ey - er, cx + sx + er, cy + ey + er], fill=ink)
    mouth_y, mouth_width = cy + 0.28 * size, 0.26 * size
    if expression in ("smile", "wink", "laugh"):
        draw.arc([cx - mouth_width, mouth_y - mouth_width * 0.6, cx + mouth_width, mouth_y + mouth_width * 0.6],
                 10, 170, fill=ink, width=max(3, int(size * 0.04)))
    elif expression == "surprised":
        draw.ellipse([cx - 0.4 * mouth_width, mouth_y - 0.4 * mouth_width,
                      cx + 0.4 * mouth_width, mouth_y + 0.5 * mouth_width], fill=ink)
    else:
        draw.line([(cx - mouth_width * 0.6, mouth_y), (cx + mouth_width * 0.6, mouth_y)],
                  fill=ink, width=max(3, int(size * 0.04)))


def draw_background(place: str, board_text: str = "") -> Image.Image:
    image = Image.new("RGB", (WIDTH, HEIGHT), (18, 24, 42))
    draw = ImageDraw.Draw(image)
    if place == "plaza":
        for y in range(int(0.62 * HEIGHT)):
            t = y / (0.62 * HEIGHT)
            draw.line([(0, y), (WIDTH, y)],
                      fill=(int(120 + 80 * t), int(180 + 50 * t), 255))
        ground = int(0.62 * HEIGHT)
        draw.rectangle([0, ground, WIDTH, HEIGHT], fill=(150, 150, 158))
        for x in range(-2, 12):
            draw.line([(WIDTH / 2 + (x - 5) * 40, ground),
                       (WIDTH / 2 + (x - 5) * 140, HEIGHT)], fill=(128, 128, 136), width=3)
        draw.rectangle([WIDTH / 2 - 150, 0.58 * HEIGHT, WIDTH / 2 + 150, 0.66 * HEIGHT], fill=(120, 120, 130))
        draw.rectangle([WIDTH / 2 - 130, 0.56 * HEIGHT, WIDTH / 2 + 130, 0.60 * HEIGHT], fill=(80, 170, 230))
        draw.rectangle([WIDTH / 2 - 14, 0.44 * HEIGHT, WIDTH / 2 + 14, 0.58 * HEIGHT], fill=(110, 110, 120))
    elif place == "living_room":
        draw.rectangle([0, 0, WIDTH, int(0.70 * HEIGHT)], fill=(236, 224, 200))
        draw.rectangle([0, int(0.70 * HEIGHT), WIDTH, HEIGHT], fill=(168, 118, 74))
        for y in range(int(0.70 * HEIGHT), HEIGHT, 60):
            draw.line([(0, y), (WIDTH, y)], fill=(150, 102, 62), width=2)
        draw.rectangle([60, 160, 260, 420], fill=(170, 210, 240), outline=(90, 70, 50), width=10)
        draw.rectangle([420, 0.55 * HEIGHT, 700, 0.70 * HEIGHT], fill=(200, 60, 60))
    else:
        draw.rectangle([0, 0, WIDTH, int(0.72 * HEIGHT)], fill=(196, 226, 200))
        draw.rectangle([0, int(0.72 * HEIGHT), WIDTH, HEIGHT], fill=(120, 110, 100))
        draw.rectangle([90, 180, 630, 520], fill=(40, 60, 50), outline=(120, 80, 40), width=14)
        if board_text:
            draw.text((120, 320), board_text[:20], font=font(40), fill=(240, 240, 230), anchor="lm")
    return image


def draw_character(image: Image.Image, character: Character, camera: str, t: float) -> None:
    cam = CAMERAS[camera]
    scale = cam["scale"]
    pose = pose_for(character.move, t)
    feet_x = WIDTH / 2 + character.x * scale
    feet_y = cam["feet_y"] - pose.lift * scale
    draw = ImageDraw.Draw(image)
    look = character.look
    shirt = hex_rgb(look.get("shirt", "#3d7bff"), "#3d7bff")
    pants = hex_rgb(look.get("pants", "#2b2f3a"), "#2b2f3a")
    skin = hex_rgb(look.get("skin", "#f2c49b"), "#f2c49b")
    hair = hex_rgb(look.get("hair", "#3b2a1e"), "#3b2a1e")
    shoes = hex_rgb(look.get("shoes", "#111318"), "#111318")
    hip_y = feet_y - 0.9 * scale
    shoulder_y = feet_y - 1.9 * scale

    shadow_width = max(0.3, 0.9 - 0.4 * max(0, pose.lift)) * scale
    draw.ellipse([feet_x - shadow_width / 2, cam["feet_y"] - 0.08 * scale,
                  feet_x + shadow_width / 2, cam["feet_y"] + 0.08 * scale], fill=(35, 37, 46))

    for side_x, angle in ((-0.2, pose.leg_l), (0.2, pose.leg_r)):
        hip = (feet_x + side_x * scale, hip_y)
        _limb(draw, hip, 0.95, 0.34, angle, pants, scale, shade(pants, 0.5))
        shoe_x, shoe_y = _rot(hip[0], hip[1] + 0.9 * scale, hip[0], hip[1], angle)
        draw.rectangle([shoe_x - 0.2 * scale, shoe_y - 0.02 * scale,
                        shoe_x + 0.22 * scale, shoe_y + 0.14 * scale], fill=shoes)

    _cube(draw, feet_x - 0.5 * scale, shoulder_y, scale, scale, shirt)
    for side_x, angle in ((-0.72, pose.arm_l), (0.72, -pose.arm_r)):
        shoulder = (feet_x + side_x * scale, shoulder_y + 0.08 * scale)
        _limb(draw, shoulder, 0.9, 0.3, angle, shirt, scale, shade(shirt, 0.5))
        hand_x, hand_y = _rot(shoulder[0], shoulder[1] + 0.9 * scale, shoulder[0], shoulder[1], angle)
        draw.ellipse([hand_x - 0.14 * scale, hand_y - 0.14 * scale,
                      hand_x + 0.14 * scale, hand_y + 0.14 * scale], fill=skin, outline=shade(skin, 0.5))

    head_x, head_y = feet_x - 0.48 * scale, feet_y - 2.85 * scale
    head_size = 0.96 * scale
    tilt = math.sin(math.radians(pose.tilt)) * 0.1 * scale
    _cube(draw, head_x + tilt, head_y, head_size, head_size, skin)
    draw.rectangle([head_x + tilt - 2, head_y - 0.14 * scale,
                    head_x + tilt + head_size + 2, head_y + 0.12 * scale], fill=hair)
    _face(draw, head_x + tilt + head_size / 2, head_y + head_size / 2, head_size, character.face)
    if character.hat in ("casquette", "bonnet"):
        draw.rectangle([head_x - 0.02 * scale, head_y - 0.26 * scale,
                        head_x + head_size + 0.02 * scale, head_y - 0.08 * scale],
                       fill=(199, 59, 59) if character.hat == "casquette" else (47, 163, 122))


def caption_lines(caption: str) -> list[str]:
    result: list[str] = []
    current = ""
    for word in caption.split():
        candidate = f"{current} {word}".strip()
        if current and font(46).getlength(candidate) > WIDTH - 120:
            result.append(current)
            current = word
        else:
            current = candidate
    if current:
        result.append(current)
    return result


def draw_caption(image: Image.Image, caption: str, t: float, seconds: float) -> None:
    if not caption.strip():
        return
    overlay = Image.new("RGBA", image.size, (0, 0, 0, 0))
    ImageDraw.Draw(overlay).rectangle(
        [0, CAPTION_TOP - 12, WIDTH, CAPTION_BOX_BOTTOM + 12], fill=(0, 0, 0, 145),
    )
    image.paste(Image.alpha_composite(image.convert("RGBA"), overlay).convert("RGB"))
    draw = ImageDraw.Draw(image)
    lines = caption_lines(caption)
    line_height = 58
    y = CAPTION_TOP + (CAPTION_BOX_BOTTOM - CAPTION_TOP - line_height * len(lines)) // 2
    words = caption.split()
    active_word = min(len(words) - 1, int(max(0, t / max(seconds, 0.001)) * len(words)))
    word_index = 0
    for line in lines:
        x = (WIDTH - font(46).getlength(line)) / 2
        for word in line.split():
            color = (255, 214, 0) if word_index == active_word else (255, 255, 255)
            draw.text((x, y), word, font=font(46), fill=color, stroke_width=4, stroke_fill=(0, 0, 0))
            x += font(46).getlength(word + " ")
            word_index += 1
        y += line_height


def render_frame(background: Image.Image, shot: Shot, t: float) -> Image.Image:
    image = background.copy()
    for character in sorted(shot.characters, key=lambda member: member.x):
        draw_character(image, character, shot.camera, t)
    caption, caption_time, caption_duration = shot.caption, t, shot.seconds
    for start, end, text in shot.caption_cues:
        if start <= t < end:
            caption, caption_time, caption_duration = text, t - start, end - start
            break
    draw_caption(image, caption, caption_time, caption_duration)
    return image


def build_script(payload: dict[str, Any]) -> tuple[list[Image.Image], list[Shot]]:
    script = str(payload.get("script", "")).strip()
    title = str(payload.get("title", "Histoire originale")).strip() or "Histoire originale"
    duration = payload.get("duration", 15)
    if isinstance(duration, bool) or not isinstance(duration, (int, float)) or not math.isfinite(duration) or not 1 <= duration <= MAX_DURATION:
        raise ValueError(f"La durée doit être comprise entre 1 et {MAX_DURATION} secondes.")
    if not script or len(script) > 5000:
        raise ValueError("Le script doit contenir entre 1 et 5 000 caractères.")
    captions = payload.get("captions", [])
    if not isinstance(captions, list) or len(captions) > 200:
        raise ValueError("Les sous-titres ne sont pas valides.")

    phrases = [part.strip() for part in re.split(r"\n|(?<=[.!?])\s+", script) if part.strip()]
    if len(phrases) > MAX_SHOTS:
        raise ValueError(f"Le script contient trop de scènes. Limite : {MAX_SHOTS}.")
    cast = payload.get("cast", [])
    if not isinstance(cast, list):
        cast = []
    characters: list[Character] = []
    positions = [0, -1, 1]
    for index, member in enumerate(cast[:3]):
        if not isinstance(member, dict):
            continue
        char_name = str(member.get("name", "Alex"))[:32]
        move = "idle" if index == 0 else ("wave" if "ami" in str(member.get("role", "")).lower() else "idle")
        look = member.get("look", {})
        if not isinstance(look, dict):
            look = {}
        characters.append(Character(
            name=char_name, x=positions[index], move=move,
            look={key: str(look.get(key, default)) for key, default in {
                "skin": "#f2c49b", "hair": "#3b2a1e", "shirt": "#3d7bff",
                "pants": "#2b2f3a", "shoes": "#111318",
            }.items()},
        ))
    if not characters:
        characters.append(Character("Alex", 0, "idle", {}))

    caption_parts: list[tuple[float, float, str]] = []
    for item in captions:
        if not isinstance(item, dict):
            continue
        start, end, text = item.get("start"), item.get("end"), item.get("text")
        if (isinstance(start, (int, float)) and not isinstance(start, bool) and math.isfinite(start)
                and isinstance(end, (int, float)) and not isinstance(end, bool) and math.isfinite(end)
                and isinstance(text, str)):
            caption_parts.append((max(0, start), min(duration, end), text[:500]))

    if not caption_parts:
        total_chars = sum(map(len, phrases)) or 1
        cursor = 0.0
        for index, phrase in enumerate(phrases):
            end = float(duration) if index == len(phrases) - 1 else cursor + duration * len(phrase) / total_chars
            caption_parts.append((cursor, end, phrase))
            cursor = end

    shot_count = min(
        MAX_SHOTS,
        max(math.ceil(float(duration) / 10), min(len(phrases), math.floor(float(duration)))),
    )
    if shot_count <= len(phrases):
        grouped_phrases = [
            " ".join(phrases[index * len(phrases) // shot_count:(index + 1) * len(phrases) // shot_count])
            for index in range(shot_count)
        ]
    else:
        grouped_phrases = [phrases[index % len(phrases)] for index in range(shot_count)]
    shot_seconds = float(duration) / shot_count
    raw_shots: list[dict[str, Any]] = []
    cursor = 0.0
    for index, phrase in enumerate(grouped_phrases):
        seconds = float(duration) - cursor if index == shot_count - 1 else shot_seconds
        midpoint = cursor + seconds / 2
        caption = next((text for start, stop, text in caption_parts if start <= midpoint < stop), phrase)
        move = next((name for name, pattern in ACTION_RULES if pattern.search(phrase)), "idle")
        place = ("classroom" if re.search(r"\b(école|classe|professeur|tableau)\b", phrase, re.I)
                 else "living_room" if re.search(r"\b(salon|maison|canapé|canape)\b", phrase, re.I)
                 else "plaza")
        shot_characters = []
        for char_index, member in enumerate(characters):
            shot_characters.append({
                "name": member.name,
                "x": member.x,
                "face": member.face,
                "move": move if char_index == 0 else member.move,
                "hat": member.hat,
                "look": member.look,
            })
        raw_shots.append({
            "id": f"shot-{index + 1:02}",
            "seconds": seconds,
            "place": place,
            "camera": "wide" if len(characters) > 1 else "medium",
            "characters": shot_characters,
            "caption": caption[:140],
        })
        cursor += seconds
    raw_script = {"title": title[:60] or "Histoire originale", "fps": FPS, "shots": raw_shots}
    validated, errors = validate_raw(raw_script)
    if validated is None:
        raise ValueError("Script invalide : " + " ; ".join(errors))

    shots: list[Shot] = []
    cursor = 0.0
    for source in validated.shots:
        shot_characters = [
            Character(member.name, member.x, member.move, member.look, member.face, member.hat)
            for member in source.characters
        ]
        end = cursor + source.seconds
        cues = tuple(
            (max(start, cursor) - cursor, min(stop, end) - cursor, text)
            for start, stop, text in caption_parts if start < end and stop > cursor
        )
        shots.append(Shot(source.id, cursor, source.seconds, source.caption, shot_characters,
                          source.camera, source.place, cues))
        cursor += source.seconds
    backgrounds = [draw_background(shot.place, shot.caption) for shot in shots]
    return backgrounds, shots


def _frame_times(shot: Shot) -> range:
    return range(round(shot.seconds * FPS))


def _hand_x_positions(character: Character, camera: str, t: float) -> list[float]:
    cam = CAMERAS[camera]
    feet_x = WIDTH / 2 + character.x * cam["scale"]
    pose = pose_for(character.move, t)
    return [
        feet_x + side * cam["scale"] - math.sin(math.radians(angle)) * 0.9 * cam["scale"]
        for side, angle in ((-0.72, pose.arm_l), (0.72, -pose.arm_r))
    ]


def _check_frame(image: Image.Image, shot: Shot, t: float) -> list[str]:
    mean = sum(index * count for index, count in enumerate(image.convert("L").histogram())) / (WIDTH * HEIGHT)
    warnings = [f"{shot.id} à {t:.2f}s : image trop sombre ({mean:.0f}/255)"] if mean < 55 else []
    cam = CAMERAS[shot.camera]
    for character in shot.characters:
        head_y = cam["feet_y"] - 3.05 * cam["scale"] - pose_for(character.move, t).lift * cam["scale"]
        if head_y < 0:
            warnings.append(f"{shot.id} à {t:.2f}s : tête de {character.name} coupée")
        if any(x < 40 or x > WIDTH - 40 for x in _hand_x_positions(character, shot.camera, t)):
            warnings.append(f"{shot.id} à {t:.2f}s : main de {character.name} hors cadre")
    for index, first in enumerate(shot.characters):
        for second in shot.characters[index + 1:]:
            if abs(first.x - second.x) < 0.9:
                warnings.append(f"{shot.id} : {first.name} et {second.name} se superposent")
    return warnings


def make_preview(payload: dict[str, Any], out_dir: Path | None = None) -> tuple[bytes, list[str]]:
    from io import BytesIO

    backgrounds, shots = build_script(payload)
    thumb_w, thumb_h = 240, 427
    row_height = thumb_h + 32
    sheet = Image.new("RGB", (thumb_w * 3 + 30, row_height * len(shots)), (20, 20, 24))
    warnings: list[str] = []
    draw = ImageDraw.Draw(sheet)
    for row, (background, shot) in enumerate(zip(backgrounds, shots)):
        y = row * row_height
        draw.text((8, y + 3), shot.id, font=font(18), fill=(240, 240, 245))
        for col, fraction in enumerate((0.25, 0.5, 0.75)):
            t = shot.seconds * fraction
            frame = render_frame(background, shot, t)
            warnings.extend(_check_frame(frame, shot, t))
            sheet.paste(frame.resize((thumb_w, thumb_h)), (col * (thumb_w + 10), y + 28))
        if out_dir is not None:
            preview_dir = out_dir / "previews"
            preview_dir.mkdir(parents=True, exist_ok=True)
            sheet.crop((0, y, sheet.width, y + row_height)).save(preview_dir / f"{shot.id}.png")
    output = BytesIO()
    sheet.save(output, format="PNG")
    return output.getvalue(), warnings


def _render_segment(background: Image.Image, shot: Shot, output_path: Path) -> int:
    command = [
        "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
        "-f", "rawvideo", "-pixel_format", "rgb24", "-video_size", f"{WIDTH}x{HEIGHT}",
        "-framerate", str(FPS), "-i", "pipe:0", "-an",
        "-c:v", "libx264", "-preset", "ultrafast", "-crf", "24",
        "-pix_fmt", "yuv420p", "-r", str(FPS), str(output_path),
    ]
    process = subprocess.Popen(command, stdin=subprocess.PIPE, stderr=subprocess.PIPE)
    try:
        assert process.stdin is not None
        for index in _frame_times(shot):
            local_t = index / FPS
            frame = render_frame(background, shot, local_t)
            process.stdin.write(frame.tobytes())
        process.stdin.close()
        stderr = process.stderr.read() if process.stderr else b""
        result = process.wait()
        if result:
            raise RuntimeError(stderr.decode("utf-8", errors="replace")[-2000:] or "Échec de l’encodage vidéo.")
        return round(shot.seconds * FPS)
    except BrokenPipeError as error:
        stderr = process.stderr.read() if process.stderr else b""
        process.wait()
        raise RuntimeError(stderr.decode("utf-8", errors="replace")[-2000:] or "FFmpeg a interrompu le rendu.") from error
    finally:
        if process.poll() is None:
            process.kill()
            process.wait()


def render_mp4(payload: dict[str, Any], out_dir: Path) -> tuple[bytes, list[str]]:
    if not isinstance(payload, dict):
        raise ValueError("La requête de rendu est invalide.")
    backgrounds, shots = build_script(payload)
    audio_encoded = payload.get("audioBase64")
    audio_path: str | None = None
    output_path: Path | None = None
    warnings: list[str] = []
    try:
        segment_dir = out_dir / "segments"
        segment_dir.mkdir(parents=True, exist_ok=True)
        _, warnings = make_preview(payload, out_dir)
        save_path = out_dir / "save.json"
        try:
            saved = json.loads(save_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            saved = {"format": 1, "shots": {}}
        if not isinstance(saved, dict) or not isinstance(saved.get("shots"), dict):
            saved = {"format": 1, "shots": {}}
        signatures = saved["shots"]
        script_content = {key: value for key, value in payload.items() if key != "audioBase64"}
        script_digest = hashlib.sha256(
            json.dumps(script_content, sort_keys=True, ensure_ascii=False).encode("utf-8")
        ).hexdigest()
        saved.update({
            "title": str(payload.get("title", "Histoire originale"))[:60],
            "fps": FPS,
            "script_sha256": script_digest,
        })
        for background, shot in zip(backgrounds, shots):
            raw = json.dumps({
                "version": "pillow-v1", "fps": FPS, "start": shot.start,
                "seconds": shot.seconds, "caption": shot.caption,
                "characters": [character.__dict__ for character in shot.characters],
                "camera": shot.camera, "place": shot.place, "caption_cues": shot.caption_cues,
            }, sort_keys=True, ensure_ascii=False).encode("utf-8")
            signature = hashlib.sha256(raw).hexdigest()
            segment = segment_dir / f"{shot.id}.mp4"
            previous = signatures.get(shot.id, {})
            if previous.get("signature") != signature or not segment.exists() or segment.stat().st_size == 0:
                _render_segment(background, shot, segment)
                signatures[shot.id] = {"signature": signature, "segment": f"segments/{shot.id}.mp4"}
                saved.update({"format": 1, "fps": FPS, "shots": signatures})
                temporary_save = save_path.with_suffix(".json.tmp")
                temporary_save.write_text(json.dumps(saved, indent=2), encoding="utf-8")
                temporary_save.replace(save_path)
        list_file = segment_dir / "list.txt"
        list_file.write_text("".join(f"file '{shot.id}.mp4'\n" for shot in shots), encoding="utf-8")
        output_path = out_dir / "final.mp4"
        assembled_path = out_dir / "assembled.mp4"
        subprocess.run([
            "ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "concat",
            "-safe", "0", "-i", str(list_file), "-c", "copy", "-movflags", "+faststart",
            str(assembled_path),
        ], check=True, capture_output=True)

        if audio_encoded:
            if not isinstance(audio_encoded, str) or len(audio_encoded) > 32_000_000:
                raise ValueError("Le fichier audio dépasse la limite de 24 Mo.")
            audio_data = base64.b64decode(audio_encoded, validate=True)
            if len(audio_data) > 24_000_000:
                raise ValueError("Le fichier audio dépasse la limite de 24 Mo.")
            with tempfile.NamedTemporaryFile(suffix=".audio", delete=False) as audio_file:
                audio_file.write(audio_data)
                audio_path = audio_file.name
            subprocess.run([
                "ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(assembled_path),
                "-i", audio_path, "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy",
                "-af", "apad", "-t", str(sum(shot.seconds for shot in shots)),
                "-c:a", "aac", "-movflags", "+faststart", str(output_path),
            ], check=True, capture_output=True)
        else:
            output_path.write_bytes(assembled_path.read_bytes())
        return output_path.read_bytes(), warnings
    except FileNotFoundError as error:
        if error.filename == "ffmpeg":
            raise RuntimeError("FFmpeg est requis. Installe FFmpeg puis relance le moteur local.") from error
        raise
    except subprocess.CalledProcessError as error:
        output = error.stderr.decode("utf-8", errors="replace") if error.stderr else ""
        raise RuntimeError(output[-2000:] or "FFmpeg n’a pas pu assembler la vidéo.") from error
    finally:
        if audio_path and os.path.exists(audio_path):
            os.unlink(audio_path)
