from __future__ import annotations

import base64
import json
import mimetypes
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

try:
    from .pillow_renderer import make_preview, render_mp4
except ModuleNotFoundError as error:
    if error.name == "PIL":
        raise SystemExit("Pillow manque. Installe ses dépendances avec : python3 -m pip install -r server/requirements.txt") from error
    raise

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
PORT = 8765
MAX_REQUEST = 36_000_000
OUTPUT = ROOT / "out"
RENDER_LOCK = threading.Lock()


class Handler(BaseHTTPRequestHandler):
    def do_GET(self) -> None:
        path = urlparse(self.path).path
        if path == "/api/health":
            self._send(200, b'{"ok":true,"renderer":"Pillow + FFmpeg"}', "application/json")
            return
        if path.startswith("/Ryblox-Studio-/"):
            path = path[len("/Ryblox-Studio-/"):]
        relative = "index.html" if path in ("", "/") else path.lstrip("/")
        target = (DIST / relative).resolve()
        if not target.is_relative_to(DIST.resolve()) or not target.is_file():
            self._send(404, b"Not found", "text/plain; charset=utf-8")
            return
        content_type = mimetypes.guess_type(target.name)[0] or "application/octet-stream"
        if target.suffix == ".html":
            content_type = "text/html; charset=utf-8"
        self._send(200, target.read_bytes(), content_type or "application/octet-stream")

    def do_POST(self) -> None:
        route = urlparse(self.path).path
        if route not in ("/api/render", "/api/preview"):
            self._send(404, b'{"error":"Route introuvable."}', "application/json")
            return
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if size < 1 or size > MAX_REQUEST:
                raise ValueError("La requête est vide ou dépasse 36 Mo.")
            payload = json.loads(self.rfile.read(size))
            if not isinstance(payload, dict):
                raise ValueError("La requête de rendu est invalide.")
            if route == "/api/preview":
                image, warnings = make_preview(payload, OUTPUT)
                self._send(200, json.dumps({
                    "imageBase64": base64.b64encode(image).decode("ascii"),
                    "warnings": warnings,
                }).encode("utf-8"), "application/json")
                return
            if not RENDER_LOCK.acquire(blocking=False):
                self._send(409, json.dumps({"error": "Un rendu est déjà en cours."}).encode("utf-8"),
                           "application/json")
                return
            try:
                video, warnings = render_mp4(payload, OUTPUT)
            finally:
                RENDER_LOCK.release()
        except (ValueError, json.JSONDecodeError) as error:
            self._send(400, json.dumps({"error": str(error)}).encode(), "application/json")
            return
        except RuntimeError as error:
            self._send(500, json.dumps({"error": str(error)}).encode(), "application/json")
            return
        except Exception as error:
            self.log_error("Échec du rendu local: %s", error)
            self._send(500, json.dumps({"error": "Le moteur local n’a pas pu générer la vidéo."}).encode("utf-8"),
                       "application/json")
            return
        self.send_response(200)
        self.send_header("Content-Type", "video/mp4")
        self.send_header("Content-Length", str(len(video)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Render-Warnings", json.dumps(warnings, ensure_ascii=True))
        self.end_headers()
        self.wfile.write(video)

    def _send(self, status: int, body: bytes, content_type: str) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, format: str, *args: object) -> None:
        print(f"[moteur local] {self.address_string()} - {format % args}")


def main() -> None:
    if not DIST.is_dir():
        raise SystemExit("Le site n’est pas compilé. Lance d’abord: npm run build")
    server = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    print(f"Ryblox Studio local: http://127.0.0.1:{PORT}/")
    print("Garde cette fenêtre ouverte pendant le rendu. Ctrl+C pour arrêter.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nArrêt du moteur local.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
