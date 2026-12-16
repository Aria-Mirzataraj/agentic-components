# How AI APIs work

Every AI provider is reached the same way: your program sends an HTTP request containing the conversation, and gets a response containing the answer. This guide shows the real request for four providers, side by side, so you can see what they share and where they differ.

You don't need this guide to use the chat. The files in this folder already do everything described here. Read it to understand them, to fix them when a provider changes something, or to add a fifth provider.

Every example is a `curl` command, which sends one request from your terminal. If you have a key, you can paste them and watch the real answer come back.

## What every request has

| Part | What it is |
|---|---|
| **A URL** | The provider's address for chat requests. |
| **A key** | Proof of who you are, sent in a *header* (a labelled line that travels with the request). Ollama has none. |
| **A model** | Which of the provider's AIs should answer. |
| **The conversation** | The list of messages so far. |

The components in this repository keep the conversation in one format everywhere:

```json
[
    { "role": "system", "content": "You are a helpful assistant." },
    { "role": "user", "content": "Hi" },
    { "role": "assistant", "content": "Hello! How can I help?" },
    { "role": "user", "content": "What is the capital of France?" }
]
```

This is OpenAI's format. Two of the four providers accept it untouched, and two need it rearranged. Converting it is each provider file's whole job.

## OpenAI

```bash
curl https://api.openai.com/v1/chat/completions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $OPENAI_API_KEY" \
  -d '{
    "model": "gpt-6.2-sol",
    "messages": [
      {"role": "system", "content": "You are a helpful assistant."},
      {"role": "user", "content": "What is the capital of France?"}
    ]
  }'
```

The conversation goes in exactly as we store it, under `messages`. The response, with the less important fields left out:

```json
{
    "choices": [
        {
            "message": { "role": "assistant", "content": "The capital of France is Paris." },
            "finish_reason": "stop"
        }
    ]
}
```

The answer is at `choices[0].message.content`. Notice that `message` is one more message in the same format, ready to be added to the list.

Many other services copied this API so that existing code would work with them: Groq, OpenRouter, Mistral, DeepSeek, and local tools such as LM Studio. For those, the request is identical and only the URL, key and model name change. That is what the `OPENAI_BASE_URL` setting is for.

OpenAI also has a newer API called Responses, with more features built in. This guide uses Chat Completions because it is the shared format the rest of the industry adopted.

The code: [`openai.ts`](openai.ts)

## Claude

```bash
curl https://api.anthropic.com/v1/messages \
  -H "Content-Type: application/json" \
  -H "x-api-key: $ANTHROPIC_API_KEY" \
  -H "anthropic-version: 2026-10-21" \
  -d '{
    "model": "claude-opus-5-5",
    "max_tokens": 16000,
    "system": "You are a helpful assistant.",
    "messages": [
      {"role": "user", "content": "What is the capital of France?"}
    ]
  }'
```

Four differences from OpenAI:

1. **The key's header** is `x-api-key`, with no `Bearer` in front.
2. **A version header** is required. It says which edition of the API you wrote your code for, so that Anthropic can improve the API without breaking your program.
3. **The system prompt** moves out of the list into its own `system` field. `messages` then holds only the `user` and `assistant` turns.
4. **`max_tokens`** is required. It caps how much Claude may write. A *token* is a piece of a word, and about 750 words is 1,000 tokens. It is a ceiling and not a target, so a generous number is fine.

The response:

```json
{
    "role": "assistant",
    "content": [
        { "type": "text", "text": "The capital of France is Paris." }
    ],
    "stop_reason": "end_turn"
}
```

Here `content` is a list of *blocks* instead of a string, because Claude can return several kinds of content in one answer. For a harder question, a `thinking` block can come before the text. So don't take `content[0]`: take the blocks whose `type` is `"text"`.

The code: [`claude.ts`](claude.ts). It also sets `fallbacks`, an optional extra that asks Anthropic to retry on another Claude model if the first one declines a request.

## Gemini

```bash
curl "https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent" \
  -H "Content-Type: application/json" \
  -H "x-goog-api-key: $GEMINI_API_KEY" \
  -d '{
    "system_instruction": { "parts": [{"text": "You are a helpful assistant."}] },
    "contents": [
      {"role": "user", "parts": [{"text": "What is the capital of France?"}]}
    ]
  }'
```

Gemini uses the same ideas with different names:

| OpenAI's word | Gemini's word |
|---|---|
| `messages` | `contents` |
| `content: "text"` | `parts: [{ "text": "text" }]` |
| the `assistant` role | the `model` role |
| a `system` message | the `system_instruction` field |
| `model` in the body | the model's name in the URL |

The response:

```json
{
    "candidates": [
        {
            "content": { "role": "model", "parts": [{ "text": "The capital of France is Paris." }] },
            "finishReason": "STOP"
        }
    ]
}
```

The answer is at `candidates[0].content.parts[0].text`.

Google also offers an OpenAI-compatible address for Gemini. With `AI=openai` and `OPENAI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai`, the OpenAI request above works with a Gemini key and model name.

The code: [`gemini.ts`](gemini.ts)

## Ollama

Ollama runs models on your own computer, so the URL is your own machine and there is no key.

```bash
curl http://localhost:11434/api/chat -d '{
  "model": "llama3.2",
  "stream": false,
  "messages": [
    {"role": "system", "content": "You are a helpful assistant."},
    {"role": "user", "content": "What is the capital of France?"}
  ]
}'
```

`messages` is in our format, untouched. The one surprise is `"stream": false`: Ollama streams unless you ask it not to, which is the opposite of the other three.

The response:

```json
{
    "message": { "role": "assistant", "content": "The capital of France is Paris." },
    "done": true
}
```

The answer is at `message.content`.

The code: [`ollama.ts`](ollama.ts)

## Side by side

| | OpenAI | Claude | Gemini | Ollama |
|---|---|---|---|---|
| Key header | `Authorization: Bearer KEY` | `x-api-key: KEY` | `x-goog-api-key: KEY` | none |
| Conversation field | `messages` | `messages` | `contents` | `messages` |
| System prompt | a message in the list | `system` field | `system_instruction` field | a message in the list |
| The AI's role name | `assistant` | `assistant` | `model` | `assistant` |
| Answer is at | `choices[0].message.content` | the `text` blocks in `content` | `candidates[0].content.parts[0].text` | `message.content` |
| Always required | `model`, `messages` | `model`, `messages`, `max_tokens` | `contents` | `model`, `messages` |

## Streaming

The examples above wait for the whole answer. A chat feels far better when words appear as they are written, so the files in this folder ask for a **stream**: the provider keeps the connection open and sends the answer in many small pieces.

How you ask for it:

| Provider | To stream |
|---|---|
| OpenAI | add `"stream": true` to the body |
| Claude | add `"stream": true` to the body |
| Gemini | change `:generateContent` in the URL to `:streamGenerateContent?alt=sse` |
| Ollama | nothing, it is the default |

OpenAI, Claude and Gemini use a web standard called **Server-Sent Events**. Each piece is a line that starts with `data:` followed by JSON, with a blank line after it. This is OpenAI answering "Paris.":

```
data: {"choices":[{"delta":{"content":"Par"}}]}

data: {"choices":[{"delta":{"content":"is."}}]}

data: [DONE]
```

Ollama sends one JSON object per line, with no `data:` in front:

```
{"message":{"role":"assistant","content":"Par"},"done":false}
{"message":{"role":"assistant","content":"is."},"done":false}
{"message":{"role":"assistant","content":""},"done":true}
```

Where the new text sits in each piece:

| Provider | New text is at |
|---|---|
| OpenAI | `choices[0].delta.content` |
| Claude | `delta.text`, on pieces whose `type` is `content_block_delta` and whose `delta.type` is `text_delta` |
| Gemini | `candidates[0].content.parts[0].text` |
| Ollama | `message.content` |

Reading a stream has one catch: the network delivers it in chunks that can end in the middle of a line. So the code keeps the unfinished end of each chunk and joins it to the start of the next. That is done once, in `streamedObjects` in [`shared.ts`](shared.ts), and all four providers use it.

## How the files fit together

Each provider file exports one function of the same shape: the conversation goes in, and pieces of text come out.

```ts
for await (const text of claude(messages)) {
    process.stdout.write(text)
}
```

Because the shape is the same, [the server](../server/server.ts) picks one by name and never needs to know which it got. Each file needs only `shared.ts` beside it, so you can copy just the provider you use.

### Adding another provider

1. Copy `openai.ts` if the service uses OpenAI's format, or `gemini.ts` if it has its own.
2. Change the URL, the key header and the body to match the service's documentation.
3. Change the line that picks the text out of each streamed piece.
4. Add your function to the `providers` list in `server/server.ts`.

## These details change

Providers rename models several times a year, and occasionally change their APIs. The model names in this guide were current in December 2026. If a request fails with "model not found", check the provider's own list:

- [OpenAI models](https://platform.openai.com/docs/models)
- [Claude models](https://platform.claude.com/docs/en/about-claude/models/overview)
- [Gemini models](https://ai.google.dev/gemini-api/docs/models)
- [Ollama models](https://ollama.com/library)
