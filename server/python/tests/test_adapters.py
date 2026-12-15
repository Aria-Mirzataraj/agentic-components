"""The adapters, against fake provider clients: what they send, and what they make of what comes back.

These need the provider packages (pip install anthropic openai) and are skipped without them. They do not call any real
API, so they cost nothing and run offline.
"""

import asyncio
import unittest
from types import SimpleNamespace as NS
from typing import Any

from agent import run_agent
from tests.helpers import check
from tools import EXAMPLE_TOOLS

try:
    from adapters.anthropic_adapter import AnthropicModel, echo_content, to_messages
except ImportError:
    AnthropicModel = None
try:
    from adapters.openai_compatible import OpenAICompatibleModel
except ImportError:
    OpenAICompatibleModel = None


def run(request: dict, model: Any) -> list[dict]:
    async def collect() -> list[dict]:
        return [event async for event in run_agent(request, model, EXAMPLE_TOOLS)]

    events = asyncio.run(collect())
    for event in events:
        check(event, "Event")
    return events


class Block(NS):
    def model_dump(self, **_: Any) -> dict:
        return dict(vars(self))


class FakeAnthropic:
    """Plays back one scripted response per call to beta.messages.stream, and records what was sent."""

    def __init__(self, *responses: tuple[list[Any], list[Block], str]) -> None:
        self.responses = list(responses)
        self.sent: list[dict] = []
        self.beta = NS(messages=NS(stream=self.stream))

    def stream(self, **params: Any) -> Any:
        self.sent.append(params)
        events, content, stop = self.responses.pop(0)

        class Stream:
            async def __aenter__(self):
                return self

            async def __aexit__(self, *_):
                return False

            def __aiter__(self):
                async def go():
                    for event in events:
                        yield event

                return go()

            async def get_final_message(self):
                return NS(content=content, stop_reason=stop)

        return Stream()


def delta(kind: str, **fields: Any) -> NS:
    return NS(type="content_block_delta", delta=NS(type=kind, **fields))


@unittest.skipIf(AnthropicModel is None, "anthropic is not installed")
class Anthropic(unittest.TestCase):
    def test_streams_text_and_saves_its_content_as_state(self) -> None:
        thinking = Block(type="thinking", thinking="Hm.", signature="sig")
        client = FakeAnthropic(([delta("thinking_delta", thinking="Hm."), delta("text_delta", text="Hello")], [thinking, Block(type="text", text="Hello")], "end_turn"))
        events = run({"messages": [], "input": {"type": "text", "text": "Hi"}}, AnthropicModel(client=client))
        self.assertEqual([e["type"] for e in events], ["reasoning.delta", "text.delta", "state"])
        self.assertEqual(events[-1]["data"]["anthropic"][0]["content"][0]["signature"], "sig")
        sent = client.sent[0]
        self.assertEqual(sent["model"], "claude-opus-5-5")
        self.assertEqual(sent["thinking"], {"type": "adaptive", "display": "summarized"})
        self.assertEqual(sent["messages"], [{"role": "user", "content": "Hi"}])
        self.assertTrue(all(tool["eager_input_streaming"] for tool in sent["tools"]))

    def test_tool_loop_replays_saved_blocks_byte_for_byte(self) -> None:
        use = Block(type="tool_use", id="t1", name="get_time", input={"timezone": "UTC"})
        thinking = Block(type="thinking", thinking="", signature="sig1")
        client = FakeAnthropic(([], [thinking, use], "tool_use"), ([delta("text_delta", text="It is noon.")], [Block(type="text", text="It is noon.")], "end_turn"))
        events = run({"messages": [], "input": {"type": "text", "text": "time?"}}, AnthropicModel(client=client))
        self.assertEqual([e["type"] for e in events], ["tool.call", "state", "tool.result", "text.delta", "state"])
        second = client.sent[1]["messages"]
        # The first turn comes back exactly as the API sent it, thinking signature included, then the tool's result.
        self.assertEqual(second[1], {"role": "assistant", "content": [thinking.model_dump(), use.model_dump()]})
        self.assertEqual(second[2]["content"][0]["tool_use_id"], "t1")
        self.assertEqual(len(events[-1]["data"]["anthropic"]), 3)

    def test_rebuilds_from_parts_when_state_is_missing_or_edited(self) -> None:
        parts = [
            {"type": "text", "text": "Checking."},
            {"type": "tool_call", "id": "t1", "name": "get_time", "input": {}, "status": "done", "output": {"time": "12:00"}},
            {"type": "text", "text": "Noon."},
        ]
        tampered = {"anthropic": [{"role": "assistant", "content": [{"type": "image", "source": {"type": "url", "url": "https://x"}}]}]}
        for saved in (None, tampered):
            with self.subTest(saved=saved is not None):
                message = {"id": "a", "role": "assistant", "parts": parts, **({"state": saved} if saved else {})}
                self.assertEqual(
                    to_messages([message]),
                    [
                        {"role": "assistant", "content": [{"type": "text", "text": "Checking."}, {"type": "tool_use", "id": "t1", "name": "get_time", "input": {}}]},
                        {"role": "user", "content": [{"type": "tool_result", "tool_use_id": "t1", "content": '{"time": "12:00"}'}]},
                        {"role": "assistant", "content": [{"type": "text", "text": "Noon."}]},
                    ],
                )

    def test_after_a_mid_answer_fallback_only_text_before_it_is_echoed(self) -> None:
        content = [
            {"type": "thinking", "thinking": "", "signature": "a"},
            {"type": "text", "text": "Part"},
            {"type": "tool_use", "id": "x", "name": "n", "input": {}},
            {"type": "fallback"},
            {"type": "text", "text": "rest"},
        ]
        self.assertEqual(echo_content(content), [{"type": "text", "text": "Part"}, {"type": "fallback"}, {"type": "text", "text": "rest"}])

    def test_refusal_becomes_a_notice_and_runs_no_tools(self) -> None:
        client = FakeAnthropic(([], [Block(type="tool_use", id="t", name="get_time", input={})], "refusal"))
        events = run({"messages": [], "input": {"type": "text", "text": "x"}}, AnthropicModel(client=client))
        self.assertEqual([e["type"] for e in events], ["notice", "state"])


class FakeOpenAI:
    def __init__(self, *responses: list[Any]) -> None:
        self.responses = list(responses)
        self.sent: list[dict] = []
        self.chat = NS(completions=NS(create=self.create))

    async def create(self, **params: Any) -> Any:
        self.sent.append(params)
        chunks = self.responses.pop(0)

        async def go():
            for chunk in chunks:
                yield chunk

        return go()


def chunk(content: str | None = None, tool_calls: list | None = None, finish: str | None = None, **extra: Any) -> NS:
    return NS(choices=[NS(delta=NS(content=content, tool_calls=tool_calls, **extra), finish_reason=finish)])


def piece(index: int, id: str | None = None, name: str | None = None, arguments: str | None = None) -> NS:
    return NS(index=index, id=id, function=NS(name=name, arguments=arguments))


@unittest.skipIf(OpenAICompatibleModel is None, "openai is not installed")
class OpenAICompatible(unittest.TestCase):
    def test_reassembles_streamed_tool_calls_and_sends_results_back(self) -> None:
        client = FakeOpenAI(
            [
                chunk(reasoning_content="Need the clock."),
                chunk(tool_calls=[piece(0, id="c1", name="get_time", arguments='{"time')]),
                chunk(tool_calls=[piece(0, arguments='zone": "UTC"}')], finish="tool_calls"),
            ],
            [chunk("It is "), chunk("noon.", finish="stop")],
        )
        events = run({"messages": [], "input": {"type": "text", "text": "time?"}}, OpenAICompatibleModel("m", client=client))
        self.assertEqual([e["type"] for e in events], ["reasoning.delta", "tool.call", "tool.result", "text.delta", "text.delta"])
        self.assertEqual(events[1]["input"], {"timezone": "UTC"})
        second = client.sent[1]["messages"]
        self.assertEqual(second[0]["role"], "system")
        self.assertEqual(second[2]["tool_calls"][0]["function"], {"name": "get_time", "arguments": '{"timezone": "UTC"}'})
        self.assertEqual(second[3]["role"], "tool")

    def test_unparseable_arguments_go_back_to_the_model_as_an_error(self) -> None:
        client = FakeOpenAI([chunk(tool_calls=[piece(0, id="c1", name="save_note", arguments="{oops")], finish="tool_calls")], [chunk("Sorry.", finish="stop")])
        events = run({"messages": [], "input": {"type": "text", "text": "x"}}, OpenAICompatibleModel("m", client=client))
        self.assertTrue(events[1]["is_error"])
        self.assertIn("text is missing", events[1]["output"])


if __name__ == "__main__":
    unittest.main()
