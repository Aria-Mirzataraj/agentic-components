"""The agent loop: ask the model, run the tools it asks for, and ask again, until it answers without a tool.

    request ──► model ──► text?  ──────────────────────────────► stream it to the person
                  ▲   └─► tool call? ─► needs approval? ─ yes ─► ask the person, end the stream
                  │                        │ no
                  └──── tool result ◄── run the tool

The loop is written once, here, and works with any model adapter (adapters/): an adapter only has to turn the
conversation into its provider's format and stream the reply back as protocol events. Tools are ordinary Python
functions.

The server keeps nothing between requests. Everything it needs comes back with each request: the conversation, and the
opaque `state` an adapter attached to a message. See docs/concepts/the-agent-loop.md.
"""

from __future__ import annotations

import inspect
import json
from collections.abc import AsyncIterator, Callable
from dataclasses import dataclass
from typing import Any, Protocol

from agentic_protocol import (
    ChatRequest,
    Event,
    Message,
    apply_event,
    approval_request,
    begin_reply,
    find_tool_call,
    notice,
    tool_result,
)

DECLINED = "The person declined this tool call."


@dataclass
class Tool:
    """A function the model may call.

    ``input_schema`` is a JSON Schema for the arguments; the model sees it, and the loop checks each call against it
    before running anything. ``run`` gets the arguments as a dict and returns anything JSON can hold; it can be
    ``async``. Set ``needs_approval`` for anything that changes, sends, buys or deletes: a person must allow each call.
    """

    name: str
    description: str
    input_schema: dict[str, Any]
    run: Callable[[dict[str, Any]], Any]
    needs_approval: bool = False
    approval_reason: str | None = None


class Model(Protocol):
    """What every adapter in adapters/ provides.

    ``turn`` gets the conversation, whose last message is the reply being built (it may already hold text and tool
    calls from earlier steps), and the tools. It streams events: text.delta and reasoning.delta while the model
    writes, a tool.call for each tool the model wants, and optionally a state event at the end.
    """

    def turn(self, messages: list[Message], tools: list[Tool]) -> AsyncIterator[Event]: ...


# ------------------------------------------------------------------------------------------- checking tool input

_TYPES: dict[str, tuple[type, ...]] = {
    "string": (str,),
    "integer": (int,),
    "number": (int, float),
    "boolean": (bool,),
    "array": (list,),
    "object": (dict,),
}


def check_input(schema: dict[str, Any], value: Any, where: str = "input") -> str | None:
    """What is wrong with a tool call's arguments, or None when they fit the schema.

    Models usually follow a schema, but not always, and a streamed call can be cut short. Never run a tool on
    arguments you have not checked. This covers the parts of JSON Schema that tool definitions use in practice: types,
    required properties and enums. Use the `jsonschema` package if you need all of it.
    """
    expected = schema.get("type")
    if expected in _TYPES:
        # bool is a kind of int in Python, so True must not pass as an integer or a number.
        if not isinstance(value, _TYPES[expected]) or (expected in ("integer", "number") and isinstance(value, bool)):
            return f"{where} should be a {expected}"
    if "enum" in schema and value not in schema["enum"]:
        return f"{where} should be one of {schema['enum']}"
    if expected == "object" and isinstance(value, dict):
        for name in schema.get("required", []):
            if name not in value:
                return f"{where}.{name} is missing"
        for name, sub in schema.get("properties", {}).items():
            if name in value:
                problem = check_input(sub, value[name], f"{where}.{name}")
                if problem:
                    return problem
    if expected == "array" and isinstance(value, list) and "items" in schema:
        for n, item in enumerate(value):
            problem = check_input(schema["items"], item, f"{where}[{n}]")
            if problem:
                return problem
    return None


async def _run_tool(tool: Tool, call_id: str, args: Any) -> Event:
    """Runs a tool and reports its result. A tool that raises becomes an error result the model can read and react to."""
    try:
        result = tool.run(args)
        if inspect.isawaitable(result):
            result = await result
        json.dumps(result)  # fail here, clearly, rather than later while streaming
        return tool_result(call_id, result)
    except Exception as exc:  # the model is told the tool failed; it can try another way or explain
        return tool_result(call_id, f"{type(exc).__name__}: {exc}", is_error=True)


# ------------------------------------------------------------------------------------------------------- the loop


async def run_agent(request: ChatRequest, model: Model, tools: list[Tool], *, max_steps: int = 8) -> AsyncIterator[Event]:
    """Answers one request: yields every event of the answer, in order.

    ``max_steps`` caps how many times the model is asked in one answer, so a model that keeps calling tools cannot run
    up an unbounded bill.
    """
    history, reply = begin_reply(request)
    by_name = {tool.name: tool for tool in tools}

    def emit(event: Event) -> Event:
        # Every event also updates the reply the server keeps, so the next model step sees what happened.
        nonlocal reply
        reply = apply_event(reply, event)
        return event

    given = request["input"]
    if given["type"] == "approval":
        call = find_tool_call(reply, given["tool_call_id"])
        assert call is not None  # parse_request checked that it exists
        tool = by_name.get(call["name"])
        if not given["approved"]:
            yield emit(tool_result(call["id"], DECLINED, is_error=True))
        elif tool is None:
            yield emit(tool_result(call["id"], f"There is no tool called {call['name']}.", is_error=True))
        else:
            yield emit(await _run_tool(tool, call["id"], call["input"]))
        # Several calls can wait at once. The model continues only when every one has an answer.
        if any(p["type"] == "tool_call" and p.get("status") == "awaiting_approval" for p in reply["parts"]):
            return

    for _ in range(max_steps):
        calls: list[Event] = []
        async for event in model.turn([*history, reply], tools):
            yield emit(event)
            if event["type"] == "tool.call":
                calls.append(event)
        if not calls:
            return  # the model answered without a tool: the answer is complete

        waiting = False
        for call in calls:
            tool = by_name.get(call["name"])
            problem = check_input(tool.input_schema, call["input"]) if tool else f"There is no tool called {call['name']}."
            if problem:
                yield emit(tool_result(call["id"], f"Invalid call: {problem}", is_error=True))
            elif tool and tool.needs_approval:
                yield emit(approval_request(call["id"], tool.approval_reason))
                waiting = True
            elif tool:
                yield emit(await _run_tool(tool, call["id"], call["input"]))
        if waiting:
            return  # the stream ends here; the person's answer comes back as a new request

    yield emit(notice("info", "Stopped to check in", f"I used tools {max_steps} times in a row without finishing. Ask me to continue if you want me to keep going."))
