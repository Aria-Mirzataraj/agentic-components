"""The chat protocol for Python servers, in one file that needs only the standard library.

Copy this file into your project to speak the protocol from any Python web framework. It gives you:

- ``parse_request``: checks a request body and turns it into a ``ChatRequest`` (or raises ``ProtocolError``).
- Event constructors (``text_delta``, ``tool_call``, ...): the events a server streams back.
- ``apply_event``: what an event does to the reply, the same rules the browser client follows.
- ``stream_events``: turns your events into bytes in either framing, ending with ``done``.
- ``iterate_sync``: lets synchronous frameworks (Flask, the standard library) stream async code.

The rules themselves are in protocol/README.md and protocol/schema.json. The examples in protocol/examples are replayed
by tests/test_protocol.py, so this file and the browser client cannot drift apart.
"""

from __future__ import annotations

import asyncio
import json
import logging
from collections.abc import AsyncIterator, Iterator
from typing import Any, Literal, NamedTuple, NotRequired, TypedDict

log = logging.getLogger("agentic")

# --------------------------------------------------------------------------------------------------------- shapes
# Messages and requests are plain dicts that come straight from JSON. The TypedDicts below only describe them, for
# editors and type checkers; they add nothing at run time.

Part = dict[str, Any]
"""One piece of a message, such as {"type": "text", "text": "Hi"}. See the Part types in protocol/schema.json."""

Event = dict[str, Any]
"""One piece of an answer, such as {"type": "text.delta", "text": "Hi"}. Build them with the functions below."""


class Message(TypedDict):
    id: str
    role: Literal["user", "assistant"]
    parts: list[Part]
    status: NotRequired[str]
    state: NotRequired[Any]


class TextInput(TypedDict):
    type: Literal["text"]
    text: str


class ApprovalInput(TypedDict):
    type: Literal["approval"]
    tool_call_id: str
    approved: bool


class ChatRequest(TypedDict):
    messages: list[Message]
    input: TextInput | ApprovalInput


class ProtocolError(ValueError):
    """The request does not follow the protocol. Answer it with HTTP 400 and this message."""


# ----------------------------------------------------------------------------------------------- reading a request

MAX_TEXT = 8000
"""The longest message accepted, in characters. A limit keeps one request from costing a fortune in model tokens."""


def parse_request(body: bytes | str | Any, *, max_text: int = MAX_TEXT) -> ChatRequest:
    """Checks a request body (raw JSON, or already parsed) and returns it as a ChatRequest.

    Everything from a browser is untrusted, so each field is checked here, once, and the rest of the server can rely
    on the shapes. A request that fails raises ProtocolError with a message that says what is wrong.
    """
    if isinstance(body, (bytes, str)):
        try:
            body = json.loads(body)
        except json.JSONDecodeError as exc:
            raise ProtocolError(f"the body is not valid JSON: {exc.msg}") from None
    if not isinstance(body, dict):
        raise ProtocolError("the body must be a JSON object with 'messages' and 'input'")

    messages = body.get("messages")
    if not isinstance(messages, list):
        raise ProtocolError("'messages' must be a list")
    for n, message in enumerate(messages):
        if not isinstance(message, dict):
            raise ProtocolError(f"messages[{n}] must be an object")
        if not isinstance(message.get("id"), str) or message.get("role") not in ("user", "assistant"):
            raise ProtocolError(f"messages[{n}] needs a string 'id' and a 'role' of 'user' or 'assistant'")
        parts = message.get("parts")
        if not isinstance(parts, list) or not all(isinstance(p, dict) and isinstance(p.get("type"), str) for p in parts):
            raise ProtocolError(f"messages[{n}].parts must be a list of objects with a 'type'")

    given = body.get("input")
    if not isinstance(given, dict):
        raise ProtocolError("'input' must be an object")
    if given.get("type") == "text":
        text = given.get("text")
        if not isinstance(text, str) or not text.strip():
            raise ProtocolError("a text input needs non-empty 'text'")
        if len(text) > max_text:
            raise ProtocolError(f"the message is longer than {max_text} characters")
        return {"messages": messages, "input": {"type": "text", "text": text}}
    if given.get("type") == "approval":
        call_id, approved = given.get("tool_call_id"), given.get("approved")
        if not isinstance(call_id, str) or not isinstance(approved, bool):
            raise ProtocolError("an approval input needs a string 'tool_call_id' and a boolean 'approved'")
        last = messages[-1] if messages else None
        if last is None or last["role"] != "assistant" or find_tool_call(last, call_id, "awaiting_approval") is None:
            raise ProtocolError(f"no tool call {call_id} is waiting for approval in the last message")
        return {"messages": messages, "input": {"type": "approval", "tool_call_id": call_id, "approved": approved}}
    raise ProtocolError("'input.type' must be 'text' or 'approval'")


def find_tool_call(message: Message, call_id: str, status: str | None = None) -> Part | None:
    """The tool_call part with this id in a message (and this status, if given), or None."""
    for part in message["parts"]:
        if part["type"] == "tool_call" and part.get("id") == call_id and (status is None or part.get("status") == status):
            return part
    return None


def text_of(message: Message) -> str:
    """The text of a message's text parts, joined."""
    return "".join(part.get("text", "") for part in message["parts"] if part["type"] == "text")


# ---------------------------------------------------------------------------------------------------------- events


def _event(kind: str, **fields: Any) -> Event:
    """An event with the fields that were given; optional fields left as None are not sent."""
    return {"type": kind, **{key: value for key, value in fields.items() if value is not None}}


def text_delta(text: str) -> Event:
    """More answer text (Markdown)."""
    return _event("text.delta", text=text)


def reasoning_delta(text: str) -> Event:
    """More of what the model shows of its thinking."""
    return _event("reasoning.delta", text=text)


def tool_call(call_id: str, name: str, input: Any) -> Event:
    """A tool call starts."""
    return _event("tool.call", id=call_id, name=name, input=input if input is not None else {})


def approval_request(call_id: str, reason: str | None = None) -> Event:
    """A tool call waits for a person. Send it last: the stream ends after it."""
    return _event("approval.request", tool_call_id=call_id, reason=reason)


def tool_result(call_id: str, output: Any, *, is_error: bool = False) -> Event:
    """A tool call finished."""
    return _event("tool.result", tool_call_id=call_id, output=output, is_error=is_error or None)


def citation(title: str, detail: str | None = None, url: str | None = None) -> Event:
    """A source the answer draws on."""
    return _event("citation", title=title, detail=detail, url=url)


def notice(level: Literal["info", "warning", "urgent"], title: str, body: str | None = None, actions: list[dict[str, str]] | None = None) -> Event:
    """Something the person must not miss, shown apart from the answer."""
    return _event("notice", level=level, title=title, body=body, actions=actions)


def suggestions(items: list[str]) -> Event:
    """Follow-up messages offered under the answer."""
    return _event("suggestions", items=items)


def state(data: Any) -> Event:
    """Opaque data the client keeps on this message and sends back unchanged next time."""
    return _event("state", data=data)


def error(message: str) -> Event:
    """The answer failed. The message is shown to the person, so keep internals out of it."""
    return _event("error", message=message)


def done() -> Event:
    """The answer is complete. ``stream_events`` sends it for you."""
    return _event("done")


# ------------------------------------------------------------------------------------------- what events do to a reply


def _append_text(parts: list[Part], kind: str, text: str) -> list[Part]:
    """Text joins the last part when it is the same kind, so streamed pieces become one paragraph."""
    if parts and parts[-1]["type"] == kind:
        return [*parts[:-1], {"type": kind, "text": parts[-1]["text"] + text}]
    return [*parts, {"type": kind, "text": text}]


def _update_tool_call(parts: list[Part], call_id: str, **changes: Any) -> list[Part]:
    return [{**part, **changes} if part["type"] == "tool_call" and part.get("id") == call_id else part for part in parts]


def apply_event(message: Message, event: Event) -> Message:
    """The reply after one more event. Returns a new dict; the one passed in is not changed.

    The server keeps the reply it is building with this, so it can hand the conversation so far back to the model
    (after a tool call, say). It is the same table as protocol/README.md and client/core/conversation.js.
    """
    parts = message["parts"]
    kind = event.get("type")
    if kind in ("text.delta", "reasoning.delta"):
        parts = _append_text(parts, "text" if kind == "text.delta" else "reasoning", event["text"])
    elif kind == "tool.call":
        parts = [*parts, {"type": "tool_call", "id": event["id"], "name": event["name"], "input": event["input"], "status": "running"}]
    elif kind == "approval.request":
        changes: dict[str, Any] = {"status": "awaiting_approval"}
        if event.get("reason") is not None:
            changes["approval_reason"] = event["reason"]
        parts = _update_tool_call(parts, event["tool_call_id"], **changes)
    elif kind == "tool.result":
        current = find_tool_call(message, event["tool_call_id"])
        denied = current is not None and current.get("status") == "denied"
        status = "denied" if denied else "error" if event.get("is_error") else "done"
        parts = _update_tool_call(parts, event["tool_call_id"], output=event.get("output"), status=status)
    elif kind in ("citation", "notice"):
        parts = [*parts, {key: value for key, value in event.items()}]
    elif kind == "suggestions":
        parts = [*[p for p in parts if p["type"] != "suggestions"], {"type": "suggestions", "items": event["items"]}]
    elif kind == "state":
        return {**message, "state": event.get("data")}
    elif kind == "error":
        parts = [*parts, {"type": "error", "message": event["message"]}]
    elif kind == "done":
        return {**message, "status": "error" if any(p["type"] == "error" for p in parts) else "done"}
    else:
        return message  # an event this code does not know is ignored, as the protocol requires
    return {**message, "parts": parts}


def begin_reply(request: ChatRequest, reply_id: str = "reply") -> tuple[list[Message], Message]:
    """Splits a request into the conversation before the reply, and the reply to build.

    For a typed message, the history gains the person's message and the reply starts empty. For an approval, the reply
    is the last assistant message, reopened, with the tool call marked running or denied, as the client marks it.
    """
    messages, given = request["messages"], request["input"]
    if given["type"] == "text":
        question: Message = {"id": f"{reply_id}-question", "role": "user", "status": "done", "parts": [{"type": "text", "text": given["text"]}]}
        return [*messages, question], {"id": reply_id, "role": "assistant", "status": "streaming", "parts": []}
    last = messages[-1]
    status = "running" if given["approved"] else "denied"
    reopened: Message = {**last, "status": "streaming", "parts": _update_tool_call(last["parts"], given["tool_call_id"], status=status)}
    return list(messages[:-1]), reopened


# --------------------------------------------------------------------------------------------------------- framing


class Framing(NamedTuple):
    """How events are separated on the wire. See docs/concepts/wire-framing.md."""

    media_type: str
    encode: Any  # Callable[[Event], bytes]


def _ndjson(event: Event) -> bytes:
    return (json.dumps(event, ensure_ascii=False, separators=(",", ":")) + "\n").encode()


def _sse(event: Event) -> bytes:
    return ("data: " + json.dumps(event, ensure_ascii=False, separators=(",", ":")) + "\n\n").encode()


NDJSON = Framing("application/x-ndjson", _ndjson)
"""One JSON object per line. The easiest to read with curl."""

SSE = Framing("text/event-stream", _sse)
"""Server-Sent Events: a 'data:' line and a blank line per event. The likeliest to get through proxies unbuffered."""


def choose_framing(accept: str | None) -> Framing:
    """SSE when the client accepts it, otherwise NDJSON."""
    return SSE if accept and "text/event-stream" in accept else NDJSON


STREAM_HEADERS = {
    "Cache-Control": "no-cache",
    # Asks nginx and similar proxies not to hold the response back until it is complete.
    "X-Accel-Buffering": "no",
}
"""Headers to send with every streamed answer."""


async def stream_events(events: AsyncIterator[Event], framing: Framing) -> AsyncIterator[bytes]:
    """The events as bytes, always ending with a 'done' event.

    If the code producing the events fails, the person sees a short, safe error message and the real exception goes to
    the server's log: model provider errors can include details a visitor should not see.
    """
    try:
        async for event in events:
            if event.get("type") == "done":
                break
            yield framing.encode(event)
    except Exception:
        log.exception("the answer failed")
        yield framing.encode(error("Something went wrong while answering. Please try again."))
    yield framing.encode(done())


def iterate_sync(stream: AsyncIterator[bytes]) -> Iterator[bytes]:
    """Runs an async stream from synchronous code, one item at a time, on its own event loop.

    Flask and the standard library's http.server are synchronous: they want an ordinary iterator. Each item is fetched
    as soon as it is ready, so the answer still streams.
    """
    loop = asyncio.new_event_loop()
    try:
        while True:
            try:
                yield loop.run_until_complete(anext(stream))
            except StopAsyncIteration:
                return
    finally:
        aclose = getattr(stream, "aclose", None)
        if aclose is not None:
            loop.run_until_complete(aclose())
        loop.close()
