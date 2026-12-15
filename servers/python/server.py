"""A chat server for <agentic-chat>, in one file.

    pip install -r requirements.txt
    export ANTHROPIC_API_KEY=...      # your key, from console.anthropic.com
    python server.py

Then open http://localhost:8000. The server also serves the demo page from ../../chat, so the chat works straight away.

What it does: the chat POSTs the conversation to /api/chat, and this server asks a model to continue it, passing the
answer back piece by piece as it is written ("streaming"), in the format the chat reads:

    data: {"text": "Hello"}
    data: {"text": " there!"}
    data: [DONE]

Settings come from environment variables, so no key is ever written in the code:

    PROVIDER          anthropic (the default) or openai
    MODEL             the model to use; defaults to claude-opus-5-5 for anthropic, required for openai
    ANTHROPIC_API_KEY your Anthropic key            (PROVIDER=anthropic)
    OPENAI_API_KEY    your OpenAI key               (PROVIDER=openai)
    OPENAI_BASE_URL   another OpenAI-compatible API, such as http://localhost:11434/v1 for Ollama
    ALLOWED_ORIGINS   other websites allowed to call this server, comma-separated (see README.md)
    PORT              default 8000
"""

import json
import os
from pathlib import Path

import uvicorn
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response, StreamingResponse
from fastapi.staticfiles import StaticFiles

PROVIDER = os.environ.get("PROVIDER", "anthropic")
MODEL = os.environ.get("MODEL", "claude-opus-5-5" if PROVIDER == "anthropic" else "")
PORT = int(os.environ.get("PORT", "8000"))

# What the model is told before every conversation. Change it to give your assistant its job and its voice.
SYSTEM_PROMPT = "You are a helpful assistant on a website. Answer clearly and briefly. Use Markdown when it helps."

# Limits, because every answer costs money and anyone who can see the page can send messages.
MAX_MESSAGES = 40
MAX_CHARACTERS = 20_000
MAX_ANSWER_TOKENS = 16_000  # an upper limit, not a target; it includes any thinking the model does first


# ---- Talking to the model --------------------------------------------------------------------------------------------
# Each function takes the conversation and yields pieces of the answer as they arrive. To use another provider, write
# one more function like these and choose it in answer() below.


async def ask_anthropic(messages):
    """Claude, through Anthropic's official package."""
    from anthropic import AsyncAnthropic

    async with AsyncAnthropic() as client:  # reads ANTHROPIC_API_KEY
        async with client.messages.stream(model=MODEL, max_tokens=MAX_ANSWER_TOKENS, system=SYSTEM_PROMPT, messages=messages) as stream:
            async for text in stream.text_stream:
                yield {"text": text}
            final = await stream.get_final_message()
    if final.stop_reason == "refusal":
        yield {"error": "The model declined to answer this."}
    elif final.stop_reason == "max_tokens":
        yield {"error": "The answer was too long and was cut short."}


async def ask_openai(messages):
    """Any OpenAI-compatible API (OpenAI, Ollama, LM Studio, vLLM, OpenRouter...), through the official openai package."""
    from openai import AsyncOpenAI

    async with AsyncOpenAI() as client:  # reads OPENAI_API_KEY and OPENAI_BASE_URL
        stream = await client.chat.completions.create(
            model=MODEL,
            messages=[{"role": "system", "content": SYSTEM_PROMPT}, *messages],
            max_tokens=MAX_ANSWER_TOKENS,
            stream=True,
        )
        async for chunk in stream:
            if chunk.choices and chunk.choices[0].delta.content:
                yield {"text": chunk.choices[0].delta.content}


async def answer(messages):
    """The answer in the chat's format: one 'data:' line per piece, then [DONE]."""
    ask = ask_anthropic if PROVIDER == "anthropic" else ask_openai
    try:
        async for event in ask(messages):
            yield f"data: {json.dumps(event)}\n\n"
    except Exception as error:
        # The real error goes to this terminal. The visitor gets a plain message: provider errors can contain details
        # about your account that strangers should not see.
        print(f"The model call failed: {error!r}")
        yield f"data: {json.dumps({'error': 'Something went wrong. Please try again.'})}\n\n"
    yield "data: [DONE]\n\n"


# ---- Checking what the browser sent ----------------------------------------------------------------------------------


def clean(body):
    """The conversation from a request, or None if it is not one. Anything can be sent to a server, so check it all."""
    messages = body.get("messages") if isinstance(body, dict) else None
    if not isinstance(messages, list) or not 0 < len(messages) <= MAX_MESSAGES:
        return None
    cleaned = []
    for message in messages:
        if not isinstance(message, dict) or message.get("role") not in ("user", "assistant") or not isinstance(message.get("content"), str):
            return None
        cleaned.append({"role": message["role"], "content": message["content"]})
    if cleaned[-1]["role"] != "user" or sum(len(m["content"]) for m in cleaned) > MAX_CHARACTERS:
        return None
    return cleaned


# ---- The web server --------------------------------------------------------------------------------------------------

app = FastAPI()

# Browsers only let a page call a server on another address if that server allows it ("CORS"). The demo page is served
# from this same server, so it needs nothing here. List your website if it lives somewhere else.
ALLOWED_ORIGINS = [origin.strip() for origin in os.environ.get("ALLOWED_ORIGINS", "").split(",") if origin.strip()]
app.add_middleware(CORSMiddleware, allow_origins=ALLOWED_ORIGINS, allow_methods=["POST"], allow_headers=["Content-Type"])


@app.post("/api/chat")
async def chat(request: Request) -> Response:
    try:
        messages = clean(await request.json())
    except ValueError:
        messages = None
    if messages is None:
        return JSONResponse({"error": "Send {\"messages\": [...]}, ending with a message from the user."}, status_code=400)
    # "no-cache" and "X-Accel-Buffering: no" ask anything between here and the browser to pass each piece on at once.
    return StreamingResponse(answer(messages), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


# Serve the demo page and the chat file, if they are where this repository keeps them.
CHAT_FOLDER = Path(__file__).resolve().parent.parent.parent / "chat"
if CHAT_FOLDER.is_dir():
    app.mount("/", StaticFiles(directory=CHAT_FOLDER, html=True))


if __name__ == "__main__":
    if PROVIDER not in ("anthropic", "openai"):
        raise SystemExit("PROVIDER must be anthropic or openai.")
    if not MODEL:
        raise SystemExit("Set MODEL to the name of the model to use.")
    print(f"Chat server using {PROVIDER} ({MODEL}). Open http://localhost:{PORT}")
    uvicorn.run(app, host="127.0.0.1", port=PORT)
