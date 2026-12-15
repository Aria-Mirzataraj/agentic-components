# Python server

A chat server in Python 3.11 or later. The protocol file needs only the standard library; each model adapter needs only its provider's package; the examples show the same server in FastAPI, in Flask, and with no framework at all.

## Run it

```bash
cd server/python
python -m examples.stdlib_server
```

That starts the server on <http://localhost:8000/chat> with the scripted model: no key, no packages, nothing billed. Ask it the time, or say `note: buy milk` to see an approval.

With a real model and a real framework:

```bash
pip install fastapi uvicorn anthropic
```

```bash
AGENTIC_MODEL=anthropic uvicorn examples.fastapi_app:app --port 8000
```

For Claude, sign in once with `ant auth login` (the Anthropic CLI), or set `ANTHROPIC_API_KEY`. For an OpenAI-compatible API, `pip install openai` and set `AGENTIC_MODEL=openai`, `AGENTIC_OPENAI_MODEL`, and if it is not OpenAI itself, `AGENTIC_OPENAI_BASE_URL`. All settings are listed in [`examples/settings.py`](examples/settings.py).

## The files

| File | What it is |
|---|---|
| [`agentic_protocol.py`](agentic_protocol.py) | The protocol, with the standard library only: `parse_request`, event builders (`text_delta`, `tool_call`, ...), `apply_event`, the two framings and `stream_events`. Copy this one file to speak the protocol from any framework. |
| [`agent.py`](agent.py) | The agent loop (`run_agent`), the `Tool` class, and the tool-argument check. |
| [`tools.py`](tools.py) | Two example tools, one of which needs approval. |
| [`adapters/anthropic_adapter.py`](adapters/anthropic_adapter.py) | Claude, through the `anthropic` package. Saves each answer's exact content in `state` so it can be replayed ([why](../../docs/concepts/stateless-conversations.md)). |
| [`adapters/openai_compatible.py`](adapters/openai_compatible.py) | Any OpenAI-compatible API, through the `openai` package. |
| [`adapters/scripted.py`](adapters/scripted.py) | A pretend model for trying the loop offline. |
| [`examples/`](examples/) | The server three ways: [`fastapi_app.py`](examples/fastapi_app.py), [`flask_app.py`](examples/flask_app.py), [`stdlib_server.py`](examples/stdlib_server.py). |
| [`tests/`](tests/) | Replays the [protocol examples](../../protocol/examples/), runs the loop, and checks both adapters against fake providers. |

## In your own framework

Whatever the framework, a chat endpoint is the same four steps:

```python
from agent import run_agent
from agentic_protocol import ProtocolError, STREAM_HEADERS, choose_framing, parse_request, stream_events

body = parse_request(raw_body)                        # 1. check the request (raises ProtocolError → answer 400)
framing = choose_framing(accept_header)               # 2. pick SSE or NDJSON
events = run_agent(body, model, tools)                # 3. run the loop
return streamed_response(stream_events(events, framing), framing.media_type, STREAM_HEADERS)  # 4. stream it
```

In an async framework (FastAPI, Starlette, Quart, aiohttp) pass `stream_events(...)` straight to its streaming response. In a synchronous one (Flask, Django, the standard library) wrap it in `iterate_sync(...)`, which runs the async loop and hands over each piece as soon as it is ready.

## Your own tools

```python
from agent import Tool

def lookup_order(args):
    return {"status": "shipped", "eta": "Thursday"}   # anything JSON can hold

order_tool = Tool(
    name="lookup_order",
    description="Look up an order by its number. Use it when the person asks where their order is.",
    input_schema={"type": "object", "properties": {"number": {"type": "string"}}, "required": ["number"]},
    run=lookup_order,
)
```

`run` can be `async`. Set `needs_approval=True` for anything that changes, sends, buys or deletes. Pass your tools to `run_agent` in place of `EXAMPLE_TOOLS`.

## Your own adapter

An adapter is a class with one method, `turn(messages, tools)`, an async generator that yields protocol events: `text_delta` and `reasoning_delta` as the model writes, `tool_call` for each tool it wants, and optionally `state`. Read [`adapters/openai_compatible.py`](adapters/openai_compatible.py) as the template: its first function turns the conversation into the provider's format, and `turn` translates the provider's stream back.

## Copy it

Copy this folder. `agentic_protocol.py` stands alone; `agent.py` needs it; each adapter needs `agent.py` and `agentic_protocol.py` plus its own package. Delete the adapters you do not use.

## Test it

```bash
cd server/python
python -m unittest discover -s tests -t .
```

The adapter tests are skipped unless `anthropic` and `openai` are installed, and the schema checks unless `jsonschema` is. None of them calls a real API.
