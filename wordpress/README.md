# WordPress plugin

[`agentic-components/`](agentic-components/) is a complete WordPress plugin: copy the folder into `wp-content/plugins/`, activate **Agentic Components Chat**, and set it up under **Settings → Agentic Chat**. Then put the chat on any page with the `[agentic_chat]` shortcode or the **Agentic chat** block.

It needs WordPress 6.5 or later and PHP 8.1 or later. There is nothing to build and nothing to install with Composer.

## How it works

The plugin does not have its own chat interface. It prints the same [`<agentic-chat>`](../client/web-component/README.md) element as any other page would, and loads the web component as a JavaScript module. The files in [`assets/`](agentic-components/assets/) are exact copies of `client/`, made by `pnpm sync:wordpress`; a test fails if they ever differ. Because the chat draws in its own shadow root, the site's theme cannot break it.

What the plugin adds is the WordPress side:

| File | What it does |
|---|---|
| [`agentic-components.php`](agentic-components/agentic-components.php) | The plugin header WordPress reads, and the list of the other files. |
| [`includes/settings.php`](agentic-components/includes/settings.php) | The settings page, built with the Settings API. Every value is cleaned before it is stored, and keys are never shown back in the form. |
| [`includes/embed.php`](agentic-components/includes/embed.php) | The shortcode and the block, which print the element with its config. |
| [`block.js`](agentic-components/block.js) | The block in the editor, written with `wp.element.createElement` instead of JSX so it needs no build. |
| [`includes/proxy.php`](agentic-components/includes/proxy.php) | The `/wp-json/agentic/v1/chat` route for the proxy and direct modes. |
| [`includes/class-stream-relay.php`](agentic-components/includes/class-stream-relay.php) | Turns a provider's stream into protocol events. Plain PHP, no WordPress, tested on its own by [`tests/test-stream-relay.php`](tests/test-stream-relay.php). |

## Three modes

| Mode | Who answers | Use it when |
|---|---|---|
| **Endpoint** | The browser calls your [chat server](../server/README.md) directly. | You run a chat server anyway. Set its `AGENTIC_ALLOWED_ORIGINS` to include your site. |
| **Proxy** | The browser calls this site, which forwards to your chat server. | You want the server's address and token kept private, and a per-visitor limit. Tools and approvals work, because your server runs the loop. |
| **Direct** | This site calls a model provider itself, with a key stored in WordPress. | You have nothing else to host. Answers are text only: no tools. |

## Things to know about PHP and streaming

Streaming from PHP works, but hosting can get in the way:

- **Output buffering.** PHP and many hosts collect output before sending it. The route turns PHP's buffers off and flushes after each event, and sends `X-Accel-Buffering: no` for nginx. If answers still arrive all at once, a proxy or CDN in front of the site is buffering; check its settings, or use endpoint mode.
- **Time limits.** Some hosts stop PHP requests after 30 or 60 seconds. A long answer can be cut off; the chat then says the answer was cut off rather than pretending it finished.
- **Cost.** The route is public, like the page the chat is on. Keep the per-visitor limit on, and set a spending limit with your provider.

## Try this

- Put `[agentic_chat height="80vh"]` on a page in endpoint mode, pointed at a local [Python or Node server](../server/README.md).
- Switch to direct mode and compare: the same chat, with no other server, but no tools.
