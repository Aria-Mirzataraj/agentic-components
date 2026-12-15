# Untrusted input and output

A chat sits between two sources of text you do not control: the person typing, and the model answering. Neither can be trusted, and each side of this repository treats them accordingly.

## In the browser: model output is untrusted

A model's answer can contain anything, including text an attacker planted in a document the model read (this is called **prompt injection**). So answers are treated as untrusted text:

- **No HTML is ever interpreted.** The Markdown renderers build elements with `createElement` and text nodes, never `innerHTML`. An answer containing `<img src=x onerror=...>` shows those characters; nothing runs. ([`client/web-component/markdown.js`](../../client/web-component/markdown.js))
- **Links only open to hosts you allow.** A link in an answer is followed only if it is `https` and its host is in the config's `linkHosts`; any other link is shown as plain text. This stops an answer from steering someone to a phishing page.
- **Images are not loaded.** Loading an image is a request to a server of the model's choosing, which can leak data in the URL.
- **Notice actions** (which a server sends, not the model directly) may only be `https:`, `tel:` or `mailto:` links, never `javascript:`.
- **Events are checked as they arrive.** `toEvent` in [`client/core/conversation.js`](../../client/core/conversation.js) drops any event whose fields have the wrong type, so a broken or hostile server cannot crash the interface.

## On the server: everything from the browser is untrusted

Anyone can send any request to your server, not only your interface. So:

- **Check every request** before using it (`parse_request` / `parseRequest`), and answer a bad one with a clear 400.
- **Limit sizes.** A maximum message length and a maximum body size keep one request from costing a fortune in model tokens.
- **Check returned `state`** before replaying it, and sign anything that must not be forged ([stateless conversations](stateless-conversations.md)).
- **Check tool arguments** before running a tool ([the agent loop](the-agent-loop.md)).
- **Do not leak internals in errors.** Provider errors can contain account details. The servers log the real error and send the person a plain "Something went wrong".

## Secrets never go to the browser

An API key in a web page can be read by anyone who opens it. The browser always talks to *your* server, which holds the keys and calls the model provider. That is why every transport here takes a URL but no key, and why the WordPress plugin's direct mode calls the provider from PHP, not from the page.

## What only the service around the chat can do

Some protections cannot live in a chat component at all:

- **Who may use it.** "Customers only" is enforced by signing people in, and by the server refusing anyone else. Hiding the chat is not access control.
- **How much they may use it.** Every answer costs money, and a public endpoint can be called by scripts. Rate-limit by user or IP address (the WordPress plugin shows a simple version), and set spending limits with your provider.
- **What the assistant knows and says.** Keeping answers to your own material, refusing what it should refuse, and deciding what is urgent are the server's and the model's job; the interface shows what it is sent.
- **Isolation from the page.** The web component draws in a shadow root, so a website's CSS cannot reach it. The React components share the page's CSS; Tailwind's reset is global, so put them on pages you control.

## Storing nothing

The interface keeps the conversation in memory only: no cookies, no local storage. Leaving the page or pressing "New chat" clears it, and the servers keep nothing between requests. If you add storage, decide first how long you keep conversations and who can read them.
