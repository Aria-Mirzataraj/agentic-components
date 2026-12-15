import asyncio
import json
import unittest

from agentic_protocol import (
    NDJSON,
    SSE,
    ProtocolError,
    apply_event,
    begin_reply,
    choose_framing,
    iterate_sync,
    parse_request,
    stream_events,
    text_delta,
)
from tests.helpers import check, examples, jsonschema


class Examples(unittest.TestCase):
    """The protocol's examples, replayed: the same files the browser client's tests replay."""

    def test_every_example(self) -> None:
        for name, example in examples():
            with self.subTest(name):
                request = parse_request(example["request"])
                _, reply = begin_reply(request)
                for event in example["events"]:
                    reply = apply_event(reply, event)
                if reply["status"] == "streaming":  # the stream ended without "done": it was cut off
                    reply = {**reply, "status": "error", "parts": [*reply["parts"], {"type": "error", "message": "The answer was cut off before it finished."}]}
                self.assertEqual(reply, example["result"])

    @unittest.skipIf(jsonschema is None, "jsonschema is not installed")
    def test_examples_follow_the_schema(self) -> None:
        for name, example in examples():
            with self.subTest(name):
                check(example["request"], "ChatRequest")
                check(example["result"], "Message")
                for event in example["events"]:
                    if event["type"] != "usage":  # the deliberately unknown event in 08-unknown-event.json
                        check(event, "Event")


class ParseRequest(unittest.TestCase):
    def test_refuses_bad_requests_with_a_reason(self) -> None:
        cases = {
            b"not json": "not valid JSON",
            b"[]": "JSON object",
            b'{"messages": {}, "input": {}}': "'messages' must be a list",
            b'{"messages": [{"id": 1}], "input": {}}': r"messages\[0\]",
            b'{"messages": [], "input": {"type": "text", "text": "  "}}': "non-empty",
            b'{"messages": [], "input": {"type": "shout"}}': "'input.type'",
            b'{"messages": [], "input": {"type": "approval", "tool_call_id": "x", "approved": true}}': "no tool call x",
        }
        for body, reason in cases.items():
            with self.subTest(body), self.assertRaisesRegex(ProtocolError, reason):
                parse_request(body)

    def test_limits_message_length(self) -> None:
        with self.assertRaisesRegex(ProtocolError, "longer than 5"):
            parse_request({"messages": [], "input": {"type": "text", "text": "123456"}}, max_text=5)


class Framing(unittest.TestCase):
    def test_choose_framing(self) -> None:
        self.assertIs(choose_framing("text/event-stream, application/x-ndjson"), SSE)
        self.assertIs(choose_framing("application/json"), NDJSON)
        self.assertIs(choose_framing(None), NDJSON)

    def test_stream_ends_with_done_and_hides_failures(self) -> None:
        async def events():
            yield text_delta("Hi")
            raise RuntimeError("secret provider detail")

        with self.assertLogs("agentic", "ERROR"):
            lines = list(iterate_sync(stream_events(events(), NDJSON)))
        sent = [json.loads(line) for line in lines]
        self.assertEqual([e["type"] for e in sent], ["text.delta", "error", "done"])
        self.assertNotIn("secret", json.dumps(sent))

    def test_sse_framing(self) -> None:
        async def events():
            yield text_delta("Hi")

        async def collect():
            return [chunk async for chunk in stream_events(events(), SSE)]

        self.assertEqual(asyncio.run(collect()), [b'data: {"type":"text.delta","text":"Hi"}\n\n', b'data: {"type":"done"}\n\n'])


if __name__ == "__main__":
    unittest.main()
