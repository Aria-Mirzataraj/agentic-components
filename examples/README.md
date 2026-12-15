# Examples

[`presets.js`](presets.js) holds the two sample chats that both demos use. Each is three things:

- **`config`**: how the chat presents itself (a [`ChatConfig`](../client/core/protocol.js)).
- **`guards`**: [checks in the page](../docs/concepts/guards-and-notices.md) on what the person types.
- **`script`**: canned answers for the scripted transport, so the demos run with no server.

| Preset | Shows |
|---|---|
| **Agentic assistant** | Every kind of part: reasoning, tool calls, an approval, a notice, citations, suggestions, Markdown and an error. |
| **Clinic aftercare** | A chat for one narrow job: an always-on banner, a guard for red-flag phrases, an urgent notice with phone numbers, and answers that cite their source. All names, numbers and advice in it are invented. |

To make your own, copy a preset and change it. To connect it to a real server, replace `scriptedTransport(preset.script)` with `httpTransport({ url })`; the config and guards stay as they are.
