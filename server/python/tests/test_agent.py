import asyncio
import unittest
from typing import Any

from adapters.scripted import ScriptedModel
from agent import Tool, check_input, run_agent
from agentic_protocol import apply_event, begin_reply, tool_call
from tests.helpers import check
from tools import EXAMPLE_TOOLS


def answer(request: dict[str, Any], model: Any = None, tools: list[Tool] = EXAMPLE_TOOLS, **options: Any) -> tuple[list[dict], dict]:
    """Runs the loop and returns its events and the reply they build, as a client would see them."""

    async def collect() -> list[dict]:
        return [event async for event in run_agent(request, model or ScriptedModel(pace=0), tools, **options)]

    events = asyncio.run(collect())
    for event in events:
        check(event, "Event")
    _, reply = begin_reply(request)
    for event in events:
        reply = apply_event(reply, event)
    return events, reply


def ask(text: str) -> dict:
    return {"messages": [], "input": {"type": "text", "text": text}}


class AgentLoop(unittest.TestCase):
    def test_runs_a_tool_and_answers_from_its_result(self) -> None:
        events, reply = answer(ask("What time is it?"))
        self.assertEqual([e["type"] for e in events][:3], ["reasoning.delta", "tool.call", "tool.result"])
        self.assertEqual(reply["parts"][1]["status"], "done")
        self.assertIn("get_time", reply["parts"][-1]["text"])

    def test_asks_for_approval_and_continues_after_it(self) -> None:
        events, reply = answer(ask("note: buy milk"))
        self.assertEqual(events[-1]["type"], "approval.request")
        self.assertEqual(reply["parts"][0]["status"], "awaiting_approval")

        question = {"id": "q", "role": "user", "status": "done", "parts": [{"type": "text", "text": "note: buy milk"}]}
        waiting = {**reply, "status": "done"}
        for approved, expected in ((True, "Done."), (False, "didn't")):
            with self.subTest(approved=approved):
                request = {"messages": [question, waiting], "input": {"type": "approval", "tool_call_id": "call_note", "approved": approved}}
                _, after = answer(request)
                self.assertEqual(after["parts"][0]["status"], "done" if approved else "denied")
                self.assertIn(expected, after["parts"][-1]["text"])

    def test_reports_invalid_and_unknown_tool_calls_to_the_model(self) -> None:
        class Confused:
            async def turn(self, messages, tools):
                if not any(p["type"] == "tool_call" for p in messages[-1]["parts"]):
                    yield tool_call("a", "save_note", {"text": 4})
                    yield tool_call("b", "launch_rockets", {})

        _, reply = answer(ask("hi"), Confused())
        self.assertEqual(reply["parts"][0]["output"], "Invalid call: input.text should be a string")
        self.assertEqual(reply["parts"][1]["output"], "Invalid call: There is no tool called launch_rockets.")

    def test_a_failing_tool_becomes_an_error_result(self) -> None:
        broken = Tool("get_time", "Breaks.", {"type": "object"}, run=lambda args: 1 / 0)
        _, reply = answer(ask("What time is it?"), tools=[broken])
        self.assertEqual(reply["parts"][1]["status"], "error")
        self.assertIn("ZeroDivisionError", reply["parts"][1]["output"])

    def test_stops_after_max_steps(self) -> None:
        class Loops:
            async def turn(self, messages, tools):
                yield tool_call(f"c{len(messages[-1]['parts'])}", "get_time", {})

        events, _ = answer(ask("hi"), Loops(), max_steps=3)
        self.assertEqual(sum(e["type"] == "tool.call" for e in events), 3)
        self.assertEqual(events[-1]["type"], "notice")


class CheckInput(unittest.TestCase):
    schema = {
        "type": "object",
        "properties": {"n": {"type": "integer"}, "tags": {"type": "array", "items": {"type": "string"}}, "mode": {"enum": ["a", "b"]}},
        "required": ["n"],
    }

    def test_accepts_valid_input(self) -> None:
        self.assertIsNone(check_input(self.schema, {"n": 1, "tags": ["x"], "mode": "a"}))

    def test_names_the_problem(self) -> None:
        self.assertEqual(check_input(self.schema, {}), "input.n is missing")
        self.assertEqual(check_input(self.schema, {"n": True}), "input.n should be a integer")
        self.assertEqual(check_input(self.schema, {"n": 1, "tags": [1]}), "input.tags[0] should be a string")
        self.assertEqual(check_input(self.schema, {"n": 1, "mode": "c"}), "input.mode should be one of ['a', 'b']")


if __name__ == "__main__":
    unittest.main()
