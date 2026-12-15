"""A pretend model that needs no API key and no network, so the whole server can be run, tried and tested offline.

It is not a script of whole answers (that is the browser's scriptedTransport). It takes part in the real agent loop
like any model: it reads the conversation, asks for tools, and answers once their results are in. So with it you can
watch the loop work, approvals included, before spending anything on a real model.

    "time"           calls get_time, then reports the result
    "note: <text>"   calls save_note (which needs approval), then reports what happened
    anything else    explains itself
"""

from __future__ import annotations

import asyncio
from collections.abc import AsyncIterator
from typing import Any

from agent import Tool
from agentic_protocol import Message, reasoning_delta, suggestions, text_delta, tool_call


async def _words(text: str, pace: float) -> AsyncIterator[dict[str, Any]]:
    for word in text.split(" "):
        yield text_delta(word + " ")
        if pace:
            await asyncio.sleep(pace)


class ScriptedModel:
    def __init__(self, pace: float = 0.03) -> None:
        self.pace = pace

    async def turn(self, messages: list[Message], tools: list[Tool]) -> AsyncIterator[dict[str, Any]]:
        reply = messages[-1]
        question = next(m for m in reversed(messages) if m["role"] == "user")
        asked = "".join(p.get("text", "") for p in question["parts"] if p["type"] == "text")
        calls = [p for p in reply["parts"] if p["type"] == "tool_call"]
        available = {tool.name for tool in tools}

        if calls:  # tools have run: answer from their results
            last = calls[-1]
            if last.get("status") == "denied":
                async for event in _words("Okay, I didn't do that.", self.pace):
                    yield event
            elif last.get("status") == "error":
                async for event in _words(f"The {last['name']} tool failed: {last.get('output')}", self.pace):
                    yield event
            else:
                async for event in _words(f"Done. The {last['name']} tool returned `{last.get('output')}`.", self.pace):
                    yield event
            return

        lowered = asked.lower()
        if "time" in lowered and "get_time" in available:
            yield reasoning_delta("I can't know the time myself, so I'll ask the clock tool.")
            yield tool_call("call_time", "get_time", {"timezone": "UTC"})
        elif "note:" in lowered and "save_note" in available:
            yield tool_call("call_note", "save_note", {"text": asked.split(":", 1)[1].strip()})
        else:
            text = "I'm the scripted model: I run offline and only know two things. Ask me the time, or say `note: buy milk`."
            async for event in _words(text, self.pace):
                yield event
            yield suggestions(["What time is it?", "note: buy milk"])
