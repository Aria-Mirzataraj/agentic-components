"""What the example servers share: which model to use, which tools, and which web pages may call them.

Everything is read from environment variables, so the same code runs on your laptop and in production, and no key is
ever written in a file:

    AGENTIC_MODEL=scripted              # the default: no key needed
    AGENTIC_MODEL=anthropic             # Claude; needs ANTHROPIC_API_KEY (or `ant auth login`)
    AGENTIC_MODEL=openai                # any OpenAI-compatible API; also set the three below
        AGENTIC_OPENAI_MODEL=gpt-...
        AGENTIC_OPENAI_BASE_URL=...      # leave unset for OpenAI itself
        OPENAI_API_KEY=...
    AGENTIC_ALLOWED_ORIGINS=http://localhost:5173,https://www.example.com
"""

from __future__ import annotations

import os

from agent import Model
from tools import EXAMPLE_TOOLS

SYSTEM = (
    "You are a helpful assistant inside a chat window. Keep answers short and use Markdown for structure. "
    "You have tools: use get_time for the current time, and save_note when the person asks you to remember something."
)

TOOLS = EXAMPLE_TOOLS

ALLOWED_ORIGINS = [origin.strip() for origin in os.environ.get("AGENTIC_ALLOWED_ORIGINS", "http://localhost:5173").split(",") if origin.strip()]
"""Web pages on other origins that may call this server from a browser (CORS). A page on the same origin always can."""

CONFIG = {
    "title": "Agentic assistant",
    "subtitle": "Powered by your own server",
    "welcome": {"title": "How can I help?", "suggestions": ["What time is it?", "note: buy milk"]},
}
"""What GET /chat/config returns, so a client can present itself the way this server wants."""


def make_model() -> Model:
    """The model the environment asks for. Each adapter is imported only when chosen, so you install only its package."""
    choice = os.environ.get("AGENTIC_MODEL", "scripted")
    if choice == "anthropic":
        from adapters.anthropic_adapter import AnthropicModel

        return AnthropicModel(system=SYSTEM)
    if choice == "openai":
        from adapters.openai_compatible import OpenAICompatibleModel

        return OpenAICompatibleModel(os.environ["AGENTIC_OPENAI_MODEL"], system=SYSTEM, base_url=os.environ.get("AGENTIC_OPENAI_BASE_URL"))
    if choice == "scripted":
        from adapters.scripted import ScriptedModel

        return ScriptedModel()
    raise SystemExit(f"AGENTIC_MODEL={choice!r} is not one of: scripted, anthropic, openai")
