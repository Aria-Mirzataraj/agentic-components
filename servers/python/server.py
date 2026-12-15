"""The server for the chat. It passes your messages to an AI and sends the answers back.

Start it with:   python server.py      (on a Mac: python3 server.py)
Then open:       http://localhost:8000

You can change the settings just below. Everything after them is explained as you go.
"""

import json
import os
from pathlib import Path

import uvicorn
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response, StreamingResponse
from fastapi.staticfiles import StaticFiles

# ==== Settings: change these to make the chat your own ================================================================

# Which AI answers the messages?
#   "ollama"  Free. The AI runs on your own computer. Install it first from https://ollama.com
#   "claude"  Claude, by Anthropic. Needs an API key, which costs money (ask an adult).
#   "openai"  OpenAI, or any service that works the same way. Needs an API key too.
AI = os.environ.get("AI", "ollama")

# Which model (the AI's "brain") to use. Leave it empty to use the usual one for the AI you picked.
MODEL = os.environ.get("MODEL", "")

# The AI's instructions: who it is and how it should answer. Try changing it!
# For example: "You are a pirate. Answer every question like a pirate would."
SYSTEM_PROMPT = "You are a friendly, helpful assistant. Answer clearly and briefly."

# ======================================================================================================================

DEFAULT_MODELS = {"ollama": "llama3.2", "claude": "claude-opus-5-5", "openai": ""}
MODEL = MODEL or DEFAULT_MODELS.get(AI, "")
PORT = int(os.environ.get("PORT", "8000"))
OLLAMA_URL = os.environ.get("OLLAMA_URL", "http://localhost:11434/v1")  # where Ollama listens on your computer

# Limits, because a public chat can be used by anyone, and paid AIs charge for every answer.
MAX_MESSAGES = 40
MAX_CHARACTERS = 20_000
MAX_ANSWER_TOKENS = 16_000  # an upper limit, not a target; it includes any thinking the model does first

# What to tell you (in this window) when something goes wrong, for each AI.
HINTS = {
    "ollama": "Is Ollama running? Open the Ollama app, then run:  ollama pull " + (MODEL or "llama3.2"),
    "claude": "Did you set ANTHROPIC_API_KEY? See the guide (README.md) for how.",
    "openai": "Did you set OPENAI_API_KEY and MODEL? See the guide (README.md) for how.",
}


# ---- Talking to the AI -----------------------------------------------------------------------------------------------
# Each function sends the conversation to an AI and hands back ("yields") the answer in small pieces as it is
# written, so the chat can show it word by word instead of making you wait for the whole thing.


async def ask_claude(messages):
    """Claude, through Anthropic's official package."""
    from anthropic import AsyncAnthropic

    async with AsyncAnthropic() as client:  # finds your key in ANTHROPIC_API_KEY
        async with client.messages.stream(model=MODEL, max_tokens=MAX_ANSWER_TOKENS, system=SYSTEM_PROMPT, messages=messages) as stream:
            async for text in stream.text_stream:
                yield {"text": text}
            final = await stream.get_final_message()
    if final.stop_reason == "refusal":
        yield {"error": "The AI decided not to answer this one."}
    elif final.stop_reason == "max_tokens":
        yield {"error": "The answer was too long and got cut short."}


async def ask_openai(messages, base_url=None, api_key=None):
    """OpenAI, or anything that works the same way (Ollama does), through the official openai package."""
    from openai import AsyncOpenAI

    async with AsyncOpenAI(base_url=base_url, api_key=api_key) as client:  # without them, uses OPENAI_API_KEY
        stream = await client.chat.completions.create(
            model=MODEL,
            messages=[{"role": "system", "content": SYSTEM_PROMPT}, *messages],
            max_tokens=MAX_ANSWER_TOKENS,
            stream=True,
        )
        async for chunk in stream:
            if chunk.choices and chunk.choices[0].delta.content:
                yield {"text": chunk.choices[0].delta.content}


def ask_ollama(messages):
    """Ollama speaks the same language as OpenAI, so it uses the same function, pointed at your own computer."""
    return ask_openai(messages, base_url=OLLAMA_URL, api_key="ollama")  # Ollama needs no key, but one must be given


async def answer(messages):
    """The answer in the chat's format: one 'data:' line per piece, then [DONE]."""
    ask = {"ollama": ask_ollama, "claude": ask_claude, "openai": ask_openai}[AI]
    try:
        async for event in ask(messages):
            yield f"data: {json.dumps(event)}\n\n"
    except Exception as error:
        # The details are printed here, for you. The chat only shows a short message, because error details can
        # include private things (like parts of your key) that visitors should never see.
        print(f"\nSomething went wrong talking to the AI: {error}\n{HINTS[AI]}\n")
        yield f"data: {json.dumps({'error': 'The AI could not answer. Check the server window to see why.'})}\n\n"
    yield "data: [DONE]\n\n"


# ---- Checking what the chat sent --------------------------------------------------------------------------------------


def clean(body):
    """The conversation the chat sent, or None if it doesn't look right.

    Anyone on the internet could send anything to a server, not just your chat, so a good server checks everything it
    receives: here, that it is a list of messages from "user" and "assistant", and that it isn't too long.
    """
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

# If your web page lives at a different address from this server, the browser asks the server for permission first
# (this is called "CORS"). List those addresses in ALLOWED_ORIGINS. The demo page comes from this server, so it is fine.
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
    # The two headers ask anything between here and the browser to pass each piece on straight away, not save it up.
    return StreamingResponse(answer(messages), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


# Also show the demo page (from the chat folder), so http://localhost:8000 has something to open.
CHAT_FOLDER = Path(__file__).resolve().parent.parent.parent / "chat"
if CHAT_FOLDER.is_dir():
    app.mount("/", StaticFiles(directory=CHAT_FOLDER, html=True))


if __name__ == "__main__":
    if AI not in DEFAULT_MODELS:
        raise SystemExit(f'AI is set to "{AI}", but it must be "ollama", "claude" or "openai".')
    if not MODEL:
        raise SystemExit("Please set MODEL to the name of the model you want to use.")
    print(f"\nYour chat is running, using {AI} ({MODEL}).")
    print(f"Open http://localhost:{PORT} in your browser. To stop the server, press Ctrl+C here.\n")
    uvicorn.run(app, host="127.0.0.1", port=PORT, log_level="warning")
