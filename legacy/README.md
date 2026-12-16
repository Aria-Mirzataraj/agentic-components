# Agentic Components

> **This is version 1.** It still works and you can keep using it. New work happens in version 2, at the [top of this repository](../README.md).

**Free AI stuff you can add to your own website.** Download it, follow the steps, and make it yours. Everything here is free to use, change and share ([MIT license](../LICENSE)).

![A website with the AI chat open in the corner](chat/screenshots/page.png)

## What's inside

| | What it is |
|---|---|
| **AI chat** ([`chat/`](chat/)) | A chat button for the corner of any website. Click it, and you can talk to an AI. |
| **Chat server** ([`servers/`](servers/)) | The part that connects the chat to an AI "brain". It can use a free AI that runs on your own computer. |
| **WordPress plugin** ([`wordpress/`](wordpress/)) | The same chat for websites made with WordPress. |

---

## Make your own AI chat in 4 steps

### Step 1: Download

On this page, click the green **Code** button, then **Download ZIP**. Unzip the file you downloaded:

- **Mac:** double-click it.
- **Windows:** right-click it, then **Extract All**.

You now have a folder with everything inside.

### Step 2: See the chat (1 minute)

Open the `chat` folder and **double-click `index.html`**. It opens in your web browser.

Click the **round button in the bottom-right corner**. That's your chat! 🎉

Right now it's in **pretend mode**: it only repeats what you type, because it doesn't have an AI brain yet. Step 3 fixes that.

### Step 3: Give it a real AI brain (free, about 15 minutes)

You'll install two free programs, then type a few commands. The AI will run **on your own computer**, so it's free and nothing you type is sent anywhere.

**3a. Install Ollama** (the free AI). Download it from [ollama.com/download](https://ollama.com/download), install it, and open it. It runs quietly in the background.

**3b. Install Python** (the language the server is written in). Download it from [python.org/downloads](https://www.python.org/downloads/) and install it.
On Windows, tick the box **"Add python.exe to PATH"** at the start of the installer. It's important!

**3c. Open a terminal.** A terminal is a window where you type commands to your computer.

- **Mac:** press <kbd>Cmd</kbd> + <kbd>Space</kbd>, type `Terminal`, press <kbd>Enter</kbd>.
- **Windows:** click the Start menu, type `PowerShell`, press <kbd>Enter</kbd>.

**3d. Download the AI brain.** Type this into the terminal and press <kbd>Enter</kbd>:

```bash
ollama pull llama3.2
```

It's a big download (about 2 GB), so it can take a few minutes. Wait until it says `success`.

**3e. Go to the server folder.** Type `cd` and a space. Then **drag the `servers/python` folder** from the downloaded files into the terminal window. Its location appears after `cd`. Press <kbd>Enter</kbd>.

**3f. Install what the server needs.** Type this and press <kbd>Enter</kbd>:

```bash
python -m pip install -r requirements.txt
```

On a Mac, type `python3` instead of `python` (here and in the next step).

**3g. Start the server:**

```bash
python server.py
```

When it says **"Your chat is running"**, open **<http://localhost:8000>** in your browser and click the chat button. Now it really thinks! Ask it anything.

To stop the server, click the terminal window and press <kbd>Ctrl</kbd> + <kbd>C</kbd>. To start it again later, repeat steps **3c**, **3e** and **3g**. The others only need doing once.

### Step 4: Put it on your own web page

Make a web page, or use one you already have, and save it **inside the `chat` folder**, for example as `my-page.html`. Then add these two lines anywhere inside its `<body>`:

```html
<script src="agentic-chat.js" defer></script>
<agentic-chat></agentic-chat>
```

With the server from step 3 running, open **<http://localhost:8000/my-page.html>**. Your page has its own AI chat!

(Why the `chat` folder? The server shows the pages in that folder, so the chat finds the server at `/api/chat` on the same address without being told.)

**Is your page served by something else**, like VS Code's Live Server or a React dev server? Then tell the chat where the server is, and tell the server your page's address:

```html
<agentic-chat endpoint="http://localhost:8000/api/chat"></agentic-chat>
```

```bash
ALLOWED_ORIGINS=http://127.0.0.1:5500 python server.py
```

**Full walkthrough: [Connect the chat to Ollama, step by step](connect-to-ollama.md).** It explains both addresses (the one in the tag, and the one the server uses to reach Ollama), how to test each piece with one command, the right `endpoint` for each kind of page, using Ollama on another computer, and how to find what's broken when it doesn't answer.

---

## Make it yours

**Change how it looks.** Add settings to the `<agentic-chat>` line. For example, a blue chat called Robo, in dark mode:

```html
<agentic-chat name="Robo" accent="blue" theme="dark"></agentic-chat>
```

There are more settings, like a welcome message and question buttons: see [all the chat's settings](chat/README.md#settings).

**Change its personality.** Open `servers/python/server.py` in any text editor and find the line that starts with `SYSTEM_PROMPT`. Those are the AI's instructions. Change them, save the file, and restart the server (<kbd>Ctrl</kbd> + <kbd>C</kbd>, then `python server.py`):

```python
SYSTEM_PROMPT = "You are a pirate. Answer every question like a pirate would."
```

**Computer too slow?** Use a smaller brain: run `ollama pull llama3.2:1b`, then in `server.py` change `MODEL = os.environ.get("MODEL", "")` to `MODEL = os.environ.get("MODEL", "llama3.2:1b")`.

---

## Something not working?

| What you see | What to do |
|---|---|
| `python: command not found`, or `'python' is not recognized` | On a Mac, type `python3`. On Windows, run the Python installer again and tick **"Add python.exe to PATH"**. |
| `No module named pip` | Run `python -m ensurepip`, then try again. |
| The chat says **"The AI could not answer"** | Look at the terminal window: it says what went wrong. Usually Ollama isn't open (open it), or step 3d wasn't done. |
| The chat on your own page doesn't answer | Follow the checkpoints in [Connect the chat to Ollama](connect-to-ollama.md#when-something-doesnt-work): the first one that fails shows the broken link. |
| `address already in use` | The server is already running in another terminal window. Use that one, or close it. |
| The page at localhost:8000 doesn't open | Check the server is still running in the terminal, with no errors. |
| Answers are very slow | Use the smaller brain (see "Computer too slow?" above). |

---

## More options

**Use Claude or OpenAI instead of Ollama.** These are more powerful, but they cost money and need an **API key** (a secret password for the service). You need to be an adult to sign up, so ask a parent or teacher. Then, before step 3g, type:

- **Mac:** `export AI=claude` and `export ANTHROPIC_API_KEY=your-key-here`
- **Windows:** `$env:AI="claude"` and `$env:ANTHROPIC_API_KEY="your-key-here"`

For OpenAI, use `openai` and `OPENAI_API_KEY` instead, plus `MODEL` set to the model's name. **Never put an API key in a web page or share it with anyone.** It's like a password, and someone else could spend your money with it.

**Know JavaScript better than Python?** There's the same server for Node.js in [`servers/node`](servers/node/). Install Node.js from [nodejs.org](https://nodejs.org), go to that folder in the terminal (like step 3e), then type `npm install` and `npm start`.

**Have a WordPress website?** See the [WordPress plugin](wordpress/README.md).

---

## Words you might not know

| Word | What it means |
|---|---|
| **AI model** | The AI's "brain": the program that reads your message and writes an answer. `llama3.2` and Claude are AI models. |
| **Ollama** | A free app that runs AI models on your own computer. |
| **Server** | A program that waits for messages and answers them. Here, it passes your chat messages to the AI. |
| **Terminal** | A window where you control your computer by typing commands. |
| **localhost** | A web address that means "this computer". `localhost:8000` is the server running on your own machine. |
| **API key** | A secret password that lets a program use a paid AI service. Keep it secret! |

## How it works

```
 your web page                  the server                    the AI
┌───────────────┐  messages   ┌─────────────┐  messages   ┌──────────┐
│ chat button   │ ──────────► │ server.py   │ ──────────► │ Ollama   │
│ (chat/)       │ ◄────────── │ (servers/)  │ ◄────────── │ or Claude│
└───────────────┘   answer,   └─────────────┘   answer    └──────────┘
                    word by word
```

The chat sends your conversation to the server, the server asks the AI, and the answer comes back a few words at a time, so you see it being written. Curious about the details? Every file is full of comments explaining what each part does. Start with [`chat/agentic-chat.js`](chat/agentic-chat.js) or [`servers/python/server.py`](servers/python/server.py), and see [how the chat works](chat/README.md#how-it-works).
