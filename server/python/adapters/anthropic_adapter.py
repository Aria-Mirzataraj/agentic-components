"""Claude, through Anthropic's official Python SDK.

    pip install anthropic
    export ANTHROPIC_API_KEY=...        # or sign in once with `ant auth login`

What this adapter does, step by step:

1. Turns the protocol's conversation into the Messages API's format: user messages become text, and assistant messages
   become content blocks (text, tool_use) followed by tool_result blocks.
2. Streams the model's answer, passing text and reasoning through as protocol events as they arrive.
3. Reports each tool the model wants as a tool.call event. The agent loop (agent.py) decides whether to run it.
4. Saves the assistant's exact content blocks in the message's `state`, so the next request replays them unchanged.

Why step 4 matters: Claude's thinking blocks are signed, and the signature covers everything said before them. A
conversation rebuilt from the protocol's parts would differ by a byte here and there, and the API would then drop the
model's earlier reasoning (or, on some accounts, reject the request). Replaying the saved blocks keeps the history
append-only, which also keeps the prompt cache warm. See docs/concepts/stateless-conversations.md.
"""

from __future__ import annotations

import contextlib
import json
from collections.abc import AsyncIterator
from typing import Any

from anthropic import AsyncAnthropic

from agent import Tool
from agentic_protocol import Message, error, notice, reasoning_delta, state, text_delta, tool_call

DEFAULT_MODEL = "claude-opus-5-5"
STATE_KEY = "anthropic"

# Server-side fallback: if the model declines a request on policy grounds, the API retries it on a fallback model
# within the same call, chosen by the reason it declined. Remove both lines to have declined requests simply stop.
FALLBACK_BETA = "server-side-fallback-2026-07-01"
FALLBACKS = "default"

# Content blocks this adapter writes into `state` and accepts back. Anything else in a state that came back from the
# browser is a sign it was edited, and the message is rebuilt from its parts instead.
_KNOWN_BLOCKS = {"text", "thinking", "redacted_thinking", "tool_use", "tool_result", "fallback"}


def _tool_definition(tool: Tool) -> dict[str, Any]:
    return {
        "name": tool.name,
        "description": tool.description,
        "input_schema": tool.input_schema,
        # Stream large arguments as they are written. The loop checks every call against its schema before running it.
        "eager_input_streaming": True,
    }


def _result_content(output: Any) -> str:
    return output if isinstance(output, str) else json.dumps(output)


def _result_block(part: dict[str, Any]) -> dict[str, Any]:
    """The tool_result for a tool_call part. A call that never finished (the person stopped the answer) still needs a
    result, because the API requires every tool_use to be answered."""
    if "output" not in part:
        return {"type": "tool_result", "tool_use_id": part["id"], "content": "The tool call did not finish.", "is_error": True}
    block = {"type": "tool_result", "tool_use_id": part["id"], "content": _result_content(part["output"])}
    if part.get("status") in ("error", "denied"):
        block["is_error"] = True
    return block


def _turns_from_parts(parts: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """An assistant message rebuilt from its parts: text and tool_use blocks, each group of tool calls followed by a user
    turn with their results. Used for messages another adapter produced, or whose state was missing or edited."""
    turns: list[dict[str, Any]] = []
    content: list[dict[str, Any]] = []
    calls: list[dict[str, Any]] = []
    for part in [*parts, {"type": "end"}]:
        if part["type"] == "tool_call":
            calls.append(part)
            content.append({"type": "tool_use", "id": part["id"], "name": part["name"], "input": part.get("input") or {}})
            continue
        if calls:  # the tool calls are over: close this assistant turn and answer them
            turns += [{"role": "assistant", "content": content}, {"role": "user", "content": [_result_block(c) for c in calls]}]
            content, calls = [], []
        if part["type"] == "text" and part["text"]:
            content.append({"type": "text", "text": part["text"]})
    if content:
        turns.append({"role": "assistant", "content": content})
    return turns


def _saved_turns(message: Message) -> list[dict[str, Any]] | None:
    """The turns this adapter saved on a message, if they are there and look untouched."""
    saved = message.get("state")
    turns = saved.get(STATE_KEY) if isinstance(saved, dict) else None
    if not isinstance(turns, list) or not turns:
        return None
    for turn in turns:
        if not isinstance(turn, dict) or turn.get("role") not in ("user", "assistant") or not isinstance(turn.get("content"), list):
            return None
        if not all(isinstance(block, dict) and block.get("type") in _KNOWN_BLOCKS for block in turn["content"]):
            return None
    return [dict(turn) for turn in turns]


def assistant_turns(message: Message) -> list[dict[str, Any]]:
    """An assistant message as Messages API turns: the saved ones when present, else rebuilt from the parts. When the
    last turn asked for tools whose results came later (the loop ran them, or a person approved them), the results are
    added after it, read from the parts."""
    turns = _saved_turns(message) or _turns_from_parts(message["parts"])
    last = turns[-1] if turns else None
    if last and last["role"] == "assistant":
        ids = [block["id"] for block in last["content"] if block.get("type") == "tool_use"]
        parts = {p["id"]: p for p in message["parts"] if p["type"] == "tool_call"}
        if ids:
            turns.append({"role": "user", "content": [_result_block(parts.get(i, {"id": i})) for i in ids]})
    return turns


def to_messages(messages: list[Message]) -> list[dict[str, Any]]:
    """The whole conversation in the Messages API's format."""
    out: list[dict[str, Any]] = []
    for message in messages:
        if message["role"] == "user":
            text = "".join(p.get("text", "") for p in message["parts"] if p["type"] == "text")
            out.append({"role": "user", "content": text})
        else:
            out += assistant_turns(message)
    return out


def echo_content(content: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """The assistant's content as it must be sent back next time.

    Normally that is the content unchanged. After a fallback mid-answer (a `fallback` block marks where the fallback
    model took over), only the text written before the last `fallback` block is kept from that stretch; the block
    itself stays where it was. Doing this once, here, means every later request sends the same bytes.
    """
    last = max((n for n, block in enumerate(content) if block.get("type") == "fallback"), default=None)
    if last is None:
        return content
    return [block for block in content[:last] if block.get("type") == "text"] + content[last:]


class AnthropicModel:
    """A Claude model for the agent loop.

    ``system`` is the instructions the model follows on every turn: keep it the same for the whole conversation (it is
    part of what the saved state is checked against). ``effort`` (low, medium, high, xhigh or max) trades thoroughness
    for speed and cost; this model's default is medium.
    """

    def __init__(
        self,
        model: str = DEFAULT_MODEL,
        *,
        system: str = "You are a helpful assistant.",
        max_tokens: int = 64000,
        effort: str | None = None,
        client: AsyncAnthropic | None = None,
    ) -> None:
        self.model = model
        self.system = system
        self.max_tokens = max_tokens
        self.effort = effort
        self._client = client

    @contextlib.asynccontextmanager
    async def _connect(self) -> AsyncIterator[AsyncAnthropic]:
        # A client made per answer works under any event loop, including the fresh one iterate_sync makes for Flask.
        if self._client is not None:
            yield self._client
        else:
            async with AsyncAnthropic() as client:
                yield client

    async def turn(self, messages: list[Message], tools: list[Tool]) -> AsyncIterator[dict[str, Any]]:
        reply = messages[-1]
        earlier = assistant_turns(reply) if reply["role"] == "assistant" else []
        params: dict[str, Any] = {
            "model": self.model,
            "max_tokens": self.max_tokens,
            "system": self.system,
            "messages": to_messages(messages),
            # Reasoning is shown to the person as a summary; without "summarized" the thinking text would be empty.
            "thinking": {"type": "adaptive", "display": "summarized"},
            "betas": [FALLBACK_BETA],
            "fallbacks": FALLBACKS,
        }
        if tools:
            params["tools"] = [_tool_definition(tool) for tool in tools]
        if self.effort:
            params["output_config"] = {"effort": self.effort}

        async with self._connect() as client, client.beta.messages.stream(**params) as stream:
            async for event in stream:
                if event.type == "content_block_delta":
                    if event.delta.type == "text_delta":
                        yield text_delta(event.delta.text)
                    elif event.delta.type == "thinking_delta":
                        yield reasoning_delta(event.delta.thinking)
            final = await stream.get_final_message()

        content = echo_content([block.model_dump(mode="json", exclude_none=True) for block in final.content])
        if final.stop_reason == "refusal":
            yield notice("warning", "The model declined to answer this", "Try asking in a different way.")
        elif final.stop_reason == "max_tokens":
            yield error("The answer was too long to finish.")
        else:
            for block in content:
                if block.get("type") == "tool_use":
                    yield tool_call(block["id"], block["name"], block.get("input"))
        yield state({STATE_KEY: [*earlier, {"role": "assistant", "content": content}]})
