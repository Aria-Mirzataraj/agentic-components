"""Two example tools: one that only reads, and one that changes something and so needs a person's approval.

Replace them with your own. A tool is a name, a description the model reads to decide when to use it, a JSON Schema
for its arguments, and a function.
"""

from __future__ import annotations

from datetime import datetime
from typing import Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from agent import Tool

_notes: list[str] = []
"""Stands in for a database. It lives in memory, so it is shared by every visitor and emptied when the server restarts."""


def get_time(args: dict[str, Any]) -> dict[str, str]:
    zone_name = args.get("timezone", "UTC")
    try:
        zone = ZoneInfo(zone_name)
    except ZoneInfoNotFoundError:
        raise ValueError(f"unknown time zone {zone_name!r}; use a name such as 'Europe/London'") from None
    now = datetime.now(zone)
    return {"time": now.strftime("%H:%M"), "date": now.strftime("%A %d %B %Y"), "timezone": zone_name}


def save_note(args: dict[str, Any]) -> dict[str, Any]:
    _notes.append(args["text"])
    return {"saved": True, "notes": len(_notes)}


EXAMPLE_TOOLS = [
    Tool(
        name="get_time",
        description="Get the current date and time in a time zone.",
        input_schema={
            "type": "object",
            "properties": {"timezone": {"type": "string", "description": "An IANA time zone name, such as 'Europe/London'."}},
            "required": [],
        },
        run=get_time,
    ),
    Tool(
        name="save_note",
        description="Save a short note for the person.",
        input_schema={
            "type": "object",
            "properties": {"text": {"type": "string", "description": "The note to save."}},
            "required": ["text"],
        },
        run=save_note,
        needs_approval=True,
        approval_reason="This saves a note to your notes.",
    ),
]
