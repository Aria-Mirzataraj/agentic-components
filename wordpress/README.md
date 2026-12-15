# WordPress plugin

Puts the AI chat on a WordPress website. The website talks to the AI itself, so there's no separate server to run.

You'll need an **API key** from Claude (Anthropic) or OpenAI. Those cost money, and you need to be an adult to get one, so you may need a parent or teacher to help. (Ollama, the free AI from the main guide, runs on your own computer, so a website on the internet can't reach it.)

## Install it

1. Make a ZIP of the [`agentic-chat`](agentic-chat/) folder (Mac: right-click → **Compress**; Windows: right-click → **Send to** → **Compressed (zipped) folder**).
2. In your WordPress dashboard, go to **Plugins → Add New Plugin → Upload Plugin**, choose the ZIP, then click **Install Now** and **Activate**.
3. Go to **Settings → Agentic Chat**, paste your API key, and click **Save Changes**.

That's it: the chat button is now in the bottom-right corner of every page on your site.

To put a chat **inside** a page instead, type this into the page where you want it:

```
[agentic_chat]
```

Needs WordPress 6.3 or newer and PHP 8.1 or newer. Most hosting companies have both.

## Settings

| Setting | What it does |
|---|---|
| Provider | `anthropic` (Claude) or `openai` |
| API key | Your secret key. Visitors can never see it |
| Model | Which AI brain to use, such as `claude-opus-5-5` |
| Instructions | The AI's personality: what it should do and how it should talk |
| Chat button on every page | Turn the corner button on or off |
| Name, Subtitle, Greeting, Suggested questions, Accent colour, Small print | How the chat looks |
| Messages per visitor per hour | A limit, so nobody can run up a big bill |

## How it works

Everything is in one file, [`agentic-chat.php`](agentic-chat/agentic-chat.php), with comments:

1. **The settings page**: the form under **Settings → Agentic Chat**.
2. **Putting the chat on pages**: the corner button and the `[agentic_chat]` shortcode. They use [`agentic-chat.js`](agentic-chat/agentic-chat.js), the same chat as in the [`chat`](../chat/) folder.
3. **Answering messages**: when someone sends a message, the website passes it to the AI with your key, and sends the answer back a few words at a time.

**Answers appear all at once instead of word by word?** Some hosting companies save up a page's output before sending it. Ask your host about "output buffering".
