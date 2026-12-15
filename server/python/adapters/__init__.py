"""Model adapters: each turns the protocol's conversation into one provider's API and streams the answer back as events.

Import only the one you use, so you only install that provider's package:

    from adapters.anthropic_adapter import AnthropicModel          # pip install anthropic
    from adapters.openai_compatible import OpenAICompatibleModel   # pip install openai
    from adapters.scripted import ScriptedModel                    # nothing to install
"""
