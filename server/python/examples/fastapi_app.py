"""The chat server with FastAPI, an async framework: the natural fit, since the agent loop is async too.

    pip install fastapi uvicorn          # plus the package for your model, such as anthropic
    cd server/python
    uvicorn examples.fastapi_app:app --port 8000

Then open a demo with ?endpoint=http://localhost:8000/chat, or try it with curl:

    curl -N localhost:8000/chat -H 'content-type: application/json' \
         -d '{"messages": [], "input": {"type": "text", "text": "What time is it?"}}'
"""

from __future__ import annotations

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response, StreamingResponse

from agent import run_agent
from agentic_protocol import STREAM_HEADERS, ProtocolError, choose_framing, parse_request, stream_events
from examples.settings import ALLOWED_ORIGINS, CONFIG, TOOLS, make_model

app = FastAPI()
app.add_middleware(CORSMiddleware, allow_origins=ALLOWED_ORIGINS, allow_methods=["GET", "POST"], allow_headers=["content-type"])
model = make_model()


@app.post("/chat")
async def chat(request: Request) -> Response:
    try:
        body = parse_request(await request.body())
    except ProtocolError as problem:
        return JSONResponse({"error": str(problem)}, status_code=400)
    framing = choose_framing(request.headers.get("accept"))
    events = run_agent(body, model, TOOLS)
    return StreamingResponse(stream_events(events, framing), media_type=framing.media_type, headers=STREAM_HEADERS)


@app.get("/chat/config")
async def config() -> dict:
    return CONFIG


@app.get("/health")
async def health() -> dict:
    return {"ok": True}
