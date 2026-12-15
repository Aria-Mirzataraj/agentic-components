"""The chat server with Flask, a synchronous framework.

    pip install flask                    # plus the package for your model, such as anthropic
    cd server/python
    flask --app examples.flask_app run --port 8000

Flask wants an ordinary iterator for a streamed response. iterate_sync gives it one, running the async agent loop on
its own event loop and handing over each piece as soon as it is ready.
"""

from __future__ import annotations

from flask import Flask, Response, jsonify, request

from agent import run_agent
from agentic_protocol import STREAM_HEADERS, ProtocolError, choose_framing, iterate_sync, parse_request, stream_events
from examples.settings import ALLOWED_ORIGINS, CONFIG, TOOLS, make_model

app = Flask(__name__)
model = make_model()


@app.after_request
def cors(response: Response) -> Response:
    # Lets the pages in ALLOWED_ORIGINS call this server from a browser. (flask-cors does the same, with more options.)
    origin = request.headers.get("Origin")
    if origin in ALLOWED_ORIGINS:
        response.headers["Access-Control-Allow-Origin"] = origin
        response.headers["Access-Control-Allow-Headers"] = "content-type"
        response.headers["Vary"] = "Origin"
    return response


@app.route("/chat", methods=["POST", "OPTIONS"])
def chat() -> Response:
    if request.method == "OPTIONS":  # the browser's preflight check before a cross-origin POST
        return Response(status=204)
    try:
        body = parse_request(request.get_data())
    except ProtocolError as problem:
        return Response(jsonify({"error": str(problem)}).get_data(), status=400, mimetype="application/json")
    framing = choose_framing(request.headers.get("Accept"))
    chunks = iterate_sync(stream_events(run_agent(body, model, TOOLS), framing))
    return Response(chunks, mimetype=framing.media_type, headers=STREAM_HEADERS)


@app.get("/chat/config")
def config() -> Response:
    return jsonify(CONFIG)


@app.get("/health")
def health() -> Response:
    return jsonify(ok=True)
