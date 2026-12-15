# WordPress plugin

Adds the chat to a WordPress site, with nothing else to host: the site itself talks to the AI model.

## Install

1. Copy the [`agentic-chat`](agentic-chat/) folder into your site's `wp-content/plugins/` folder (or zip the folder and upload it under **Plugins → Add New → Upload Plugin**).
2. Activate **Agentic Chat** under **Plugins**.
3. Go to **Settings → Agentic Chat**, paste your API key, and save.

A chat button now appears in the bottom-right corner of every page. Untick **Chat button on every page** to turn that off.

To put a chat inside a particular page instead, add this shortcode to the page:

```
[agentic_chat]
```

or with a height: `[agentic_chat height="500px"]`.

Needs WordPress 6.3 or later and PHP 8.1 or later.

## Settings

| Setting | Meaning |
|---|---|
| Provider | `anthropic` for Claude, or `openai` for OpenAI and any OpenAI-compatible API |
| API key | Your provider's key. Stored on the server; visitors never see it |
| Model | Such as `claude-opus-5-5` |
| Instructions | What the model is told before every conversation: its job and tone |
| Name, subtitle, greeting, suggested questions, accent colour, small print | How the chat looks (see the [chat's options](../chat/README.md#options)) |
| Messages per visitor per hour | A limit, because every answer costs money and anyone can use a public chat |

## How it works

Everything is in [`agentic-chat.php`](agentic-chat/agentic-chat.php), in this order:

1. **The settings page**, built with WordPress's Settings API. Everything typed in is cleaned before it is saved.
2. **Putting the chat on pages**: the corner button (added to every page's footer) and the `[agentic_chat]` shortcode. Both print the same `<agentic-chat>` element as any other website would, and load [`agentic-chat.js`](agentic-chat/agentic-chat.js), the same file as [`chat/agentic-chat.js`](../chat/agentic-chat.js).
3. **Answering messages** at `/wp-json/agentic-chat/v1/chat`. It checks the request, asks the model provider with the saved key, and passes the answer on piece by piece.

## If answers appear all at once

The chat shows answers as they are written. Some hosting companies collect a page's output and send it only when it is complete, which makes the answer appear all at once at the end. The plugin asks them not to, but if it still happens, ask your host about "output buffering" for streamed responses.
