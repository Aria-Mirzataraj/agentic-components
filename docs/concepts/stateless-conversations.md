# Stateless conversations

The servers in this repository remember nothing between requests. There is no session, no database of conversations, no memory of who said what. Each request carries the entire conversation, and the server forgets it once the answer is sent.

## Why

- **Nothing to store means nothing to lose or leak.** A chat about someone's health, money or job is sensitive. A server that never writes it down cannot expose it later, and has no retention policy to get wrong.
- **Any server can answer any request.** With no session to find, you can run one server or twenty behind a load balancer, restart them at will, and deploy without dropping conversations.
- **The model is stateless anyway.** Model APIs take the whole conversation on every call. A server that kept its own copy would only be keeping a second copy of what the client already has.

The cost is that each request carries the whole conversation, which grows as it goes on. For chat, that is a few kilobytes to a few hundred; the servers cap it (`MAX_BODY`), and a very long conversation would need summarising anyway, because models have limits too.

## State the server needs to remember anyway

Sometimes a server does need to remember something about an answer, something the protocol's parts do not hold. The clearest case is Claude's **thinking blocks**. When Claude reasons before answering, the API returns that reasoning in signed blocks, and expects them back, byte for byte, on the next request. The signature covers everything said before the block, so if the history is rebuilt even slightly differently, the API treats the old reasoning as invalid: it drops it, or on some accounts rejects the request.

The protocol's answer is **`state`**: an opaque value the server attaches to a message with a `state` event. The client stores it on the message and sends it back with every later request, untouched. The Anthropic adapter puts the exact content blocks of each answer there, and on the next request replays them instead of rebuilding them from the parts:

```
request 1  →  answer + state: { anthropic: [ exact blocks of turn 1 ] }
request 2  ←  messages: [ ..., { parts: [...], state: { anthropic: [...] } } ]
              the adapter sends the saved blocks to the API unchanged
```

So the server still stores nothing, yet the history it sends the model is exactly what the model wrote. A side benefit: an unchanged history keeps the provider's prompt cache warm, which makes later answers faster and cheaper.

Adapters for providers without signed history (the OpenAI-compatible one) need no state at all, and rebuild each message from its parts. If a message's state is missing, or came from a different adapter, the Anthropic adapter rebuilds from the parts too, so switching providers mid-conversation still works.

## State comes back from the browser, so it is untrusted

Anything a browser sends can be edited by whoever is using it. The Anthropic adapter therefore checks returned state before using it: only the block types it writes itself are accepted, and anything else makes it fall back to the parts. Thinking signatures protect themselves: an edited block fails the API's check.

If your own server ever puts something in `state` that a visitor must not be able to forge (a price, a permission, a record id), sign it: add an HMAC of the data, made with a key only the server knows, and refuse state whose HMAC does not match. Python's `hmac` module and Node's `crypto.createHmac` do this in a few lines.

## Where to look

- The `state` event and part field: [`protocol/README.md`](../../protocol/README.md)
- Saving and replaying: `assistant_turns` and `echo_content` in [`server/python/adapters/anthropic_adapter.py`](../../server/python/adapters/anthropic_adapter.py)
- The test that proves the replay is exact: `test_tool_loop_replays_saved_blocks_byte_for_byte` in [`server/python/tests/test_adapters.py`](../../server/python/tests/test_adapters.py)
