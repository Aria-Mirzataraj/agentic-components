"""The chat server with nothing but Python's standard library, to show that the protocol needs no framework.

    cd server/python
    python -m examples.stdlib_server            # listens on http://localhost:8000

Good for learning and for trying things out. For production, use a real framework (see fastapi_app.py): it handles
timeouts, many visitors at once, and malformed requests far better than http.server does.
"""

from __future__ import annotations

import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from agent import run_agent
from agentic_protocol import STREAM_HEADERS, ProtocolError, choose_framing, iterate_sync, parse_request, stream_events
from examples.settings import ALLOWED_ORIGINS, CONFIG, TOOLS, make_model

MAX_BODY = 1_000_000
"""The largest request accepted, in bytes. A whole conversation is sent each time, but not megabytes of it."""

model = make_model()


class Handler(BaseHTTPRequestHandler):
    # HTTP/1.0: the response ends when the connection closes, so a streamed body needs no length up front.
    protocol_version = "HTTP/1.0"

    def _cors(self) -> None:
        origin = self.headers.get("Origin")
        if origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Access-Control-Allow-Headers", "content-type")
            self.send_header("Vary", "Origin")

    def _json(self, status: int, value: object) -> None:
        body = json.dumps(value).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self._cors()
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self) -> None:  # noqa: N802 (the name is set by http.server)
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_GET(self) -> None:  # noqa: N802
        if self.path == "/chat/config":
            self._json(200, CONFIG)
        elif self.path == "/health":
            self._json(200, {"ok": True})
        else:
            self._json(404, {"error": "not found"})

    def do_POST(self) -> None:  # noqa: N802
        if self.path != "/chat":
            return self._json(404, {"error": "not found"})
        length = int(self.headers.get("Content-Length") or 0)
        if length > MAX_BODY:
            return self._json(413, {"error": "the request is too large"})
        try:
            body = parse_request(self.rfile.read(length))
        except ProtocolError as problem:
            return self._json(400, {"error": str(problem)})
        framing = choose_framing(self.headers.get("Accept"))
        self.send_response(200)
        self.send_header("Content-Type", framing.media_type)
        for name, value in STREAM_HEADERS.items():
            self.send_header(name, value)
        self._cors()
        self.end_headers()
        for chunk in iterate_sync(stream_events(run_agent(body, model, TOOLS), framing)):
            self.wfile.write(chunk)
            self.wfile.flush()  # send each event now, not when a buffer fills
        return None


def main() -> None:
    port = int(os.environ.get("PORT", "8000"))
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    print(f"Listening on http://localhost:{port}/chat")
    server.serve_forever()


if __name__ == "__main__":
    main()
