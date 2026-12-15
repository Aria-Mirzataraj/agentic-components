"""Shared by the tests: the protocol examples, and a check that an event follows protocol/schema.json."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

PROTOCOL = Path(__file__).resolve().parents[3] / "protocol"

try:
    import jsonschema
except ImportError:  # the schema checks are skipped when jsonschema is not installed
    jsonschema = None


def examples() -> list[tuple[str, dict[str, Any]]]:
    return [(path.name, json.loads(path.read_text())) for path in sorted((PROTOCOL / "examples").glob("*.json"))]


def schema_for(name: str) -> dict[str, Any]:
    """A schema that checks a value against one definition in protocol/schema.json."""
    schema = json.loads((PROTOCOL / "schema.json").read_text())
    return {**schema, "$ref": f"#/$defs/{name}"}


def check(value: Any, name: str) -> None:
    if jsonschema is not None:
        jsonschema.validate(value, schema_for(name))
