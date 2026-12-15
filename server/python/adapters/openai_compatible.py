"""Any model served through an OpenAI-compatible Chat Completions API, through the official `openai` package.

    pip install openai

Many providers and local servers speak this API, so one adapter covers them all; only `base_url`, `api_key` and the
model name change:

    OpenAI       OpenAICompatibleModel("gpt-...")                                            # reads OPENAI_API_KEY
    Ollama       OpenAICompatibleModel("llama3.2", base_url="http://localhost:11434/v1", api_key="ollama")
    LM Studio    OpenAICompatibleModel("local-model", base_url="http://localhost:1234/v1", api_key="lm-studio")
    vLLM         OpenAICompatibleModel("served-model", base_url="http://localhost:8000/v1", api_key="token")
    OpenRouter   OpenAICompatibleModel("vendor/model", base_url="https://openrouter.ai/api/v1", api_key=key)

How it maps the protocol: user messages become {"role": "user"}; an assistant message becomes {"role": "assistant"}
entries with `tool_calls`, each followed by one {"role": "tool"} entry per result. The model's tool calls stream in as
pieces (a name, then the arguments a few characters at a time), so they are put back together before being reported.
This API has no signed history, so this adapter needs no `state`: the conversation is rebuilt from the parts each time.
"""

from __future__ import annotations

import contextlib
import json
from collections.abc import AsyncIterator
from typing import Any

from openai import AsyncOpenAI

from agent import Tool
from agentic_protocol import Message, error, reasoning_delta, text_delta, tool_call


def _tool_definition(tool: Tool) -> dict[str, Any]:
    return {"type": "function", "function": {"name": tool.name, "description": tool.description, "parameters": tool.input_schema}}


def _result_content(part: dict[str, Any]) -> str:
    if "output" not in part:
        return "The tool call did not finish."
    output = part["output"]
    return output if isinstance(output, str) else json.dumps(output)


def assistant_messages(message: Message) -> list[dict[str, Any]]:
    """One assistant message as Chat Completions entries."""
    out: list[dict[str, Any]] = []
    text = ""
    calls: list[dict[str, Any]] = []
    for part in [*message["parts"], {"type": "end"}]:
        if part["type"] == "tool_call":
            calls.append(part)
            continue
        if calls:  # the tool calls are over: the text before them and the calls are one assistant entry
            out.append(
                {
                    "role": "assistant",
                    "content": text or None,
                    "tool_calls": [
                        {"id": c["id"], "type": "function", "function": {"name": c["name"], "arguments": json.dumps(c.get("input") or {})}}
                        for c in calls
                    ],
                }
            )
            out += [{"role": "tool", "tool_call_id": c["id"], "content": _result_content(c)} for c in calls]
            text, calls = "", []
        if part["type"] == "text":
            text += part["text"]
    if text:
        out.append({"role": "assistant", "content": text})
    return out


def to_messages(messages: list[Message], system: str) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = [{"role": "system", "content": system}]
    for message in messages:
        if message["role"] == "user":
            out.append({"role": "user", "content": "".join(p.get("text", "") for p in message["parts"] if p["type"] == "text")})
        else:
            out += assistant_messages(message)
    return out


class OpenAICompatibleModel:
    def __init__(
        self,
        model: str,
        *,
        system: str = "You are a helpful assistant.",
        base_url: str | None = None,
        api_key: str | None = None,
        client: AsyncOpenAI | None = None,
    ) -> None:
        self.model = model
        self.system = system
        self.base_url = base_url
        self.api_key = api_key
        self._client = client

    @contextlib.asynccontextmanager
    async def _connect(self) -> AsyncIterator[AsyncOpenAI]:
        if self._client is not None:
            yield self._client
        else:
            async with AsyncOpenAI(base_url=self.base_url, api_key=self.api_key) as client:
                yield client

    async def turn(self, messages: list[Message], tools: list[Tool]) -> AsyncIterator[dict[str, Any]]:
        params: dict[str, Any] = {"model": self.model, "messages": to_messages(messages, self.system), "stream": True}
        if tools:
            params["tools"] = [_tool_definition(tool) for tool in tools]

        # Tool calls arrive in pieces, each tagged with the index of the call it belongs to.
        pending: dict[int, dict[str, str]] = {}
        finish = None
        async with self._connect() as client:
            async for chunk in await client.chat.completions.create(**params):
                if not chunk.choices:
                    continue
                choice = chunk.choices[0]
                delta = choice.delta
                # Some servers stream reasoning in a field the official API does not have; its name varies.
                thinking = getattr(delta, "reasoning_content", None) or getattr(delta, "reasoning", None)
                if isinstance(thinking, str) and thinking:
                    yield reasoning_delta(thinking)
                if delta.content:
                    yield text_delta(delta.content)
                for piece in delta.tool_calls or []:
                    call = pending.setdefault(piece.index, {"id": "", "name": "", "arguments": ""})
                    call["id"] = piece.id or call["id"]
                    if piece.function:
                        call["name"] += piece.function.name or ""
                        call["arguments"] += piece.function.arguments or ""
                finish = choice.finish_reason or finish

        if finish == "length":
            yield error("The answer was too long to finish.")
            return
        for index in sorted(pending):
            call = pending[index]
            try:
                args = json.loads(call["arguments"] or "{}")
            except json.JSONDecodeError:
                args = {"_unparsed": call["arguments"]}  # the loop's schema check reports this back to the model
            yield tool_call(call["id"] or f"call_{index}", call["name"], args)
