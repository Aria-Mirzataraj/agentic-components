# Connect the chat to Ollama, step by step

This tutorial takes you from nothing to a web page whose `<agentic-chat>` tag answers with an AI running on your own computer, through [Ollama](https://ollama.com). You'll test each piece on its own before you connect the next one, so if something breaks you'll know exactly where.

You need to be comfortable typing commands into a terminal. Nothing else is assumed. It takes about 20 minutes, most of it waiting for a download.

## The big picture: three programs, two addresses

Three programs pass each message along, and each one listens at its own address:

```
  your web page                      the chat server                    Ollama
┌──────────────────┐  POST          ┌──────────────────┐  POST          ┌──────────────────┐
│ <agentic-chat    │  /api/chat     │ server.py        │  /v1/chat/     │ the AI model     │
│   endpoint="…">  │ ─────────────► │ or server.js     │  completions   │ (llama3.2)       │
│                  │ ◄───────────── │                  │ ─────────────► │                  │
└──────────────────┘  answer, word  └──────────────────┘ ◄───────────── └──────────────────┘
                      by word        localhost:8000                      localhost:11434
```

That gives you **two addresses to get right**, and they are set in two different places:

| Address | Where it goes | What it points at | Default |
|---|---|---|---|
| The chat's **endpoint** | The `endpoint` setting on the `<agentic-chat>` tag | The chat server | `/api/chat` on the same website as the page |
| **`OLLAMA_URL`** | A setting of the chat server | Ollama | `http://localhost:11434/v1` |

> **The tag never points at Ollama.** It's tempting to write `endpoint="http://localhost:11434/..."` and skip the server. It won't work: Ollama answers in a different format from the one the chat understands, and the server is also where the AI's instructions and the safety limits live. The tag talks to the server; only the server talks to Ollama.

If you've used other AI tools, Ollama's `/v1` address speaks the same format as OpenAI's API (the "OpenAI-compatible" API). That's why the server can use the official `openai` package to talk to it.

---

## Step 1: Install Ollama and check it's running

**Install it:**

- **Mac or Windows:** download the app from [ollama.com/download](https://ollama.com/download), install it, and open it. It keeps running in the background (look for the llama icon in the menu bar or the system tray).
- **Linux:** run this in a terminal. It installs Ollama and starts it as a background service:

  ```bash
  curl -fsSL https://ollama.com/install.sh | sh
  ```

**Check it:** open a terminal (Mac: <kbd>Cmd</kbd> + <kbd>Space</kbd>, type `Terminal`; Windows: Start menu, type `PowerShell`) and run:

```bash
ollama --version
```

You should see a version number. Now check that the Ollama *server* is listening, by opening **<http://localhost:11434>** in your browser. You should see the words:

```
Ollama is running
```

✅ **Checkpoint 1:** you see "Ollama is running". If the page doesn't load, Ollama isn't running: open the Ollama app (Mac, Windows) or run `ollama serve` in a terminal window and leave it open (Linux).

## Step 2: Download a model and talk to it

A **model** is the AI itself: a large file that Ollama loads and runs. This tutorial uses `llama3.2` (about 2 GB), because it runs on most laptops.

```bash
ollama pull llama3.2
```

Wait for `success`. Then list the models you have; the name in the first column is the exact name you'll use from now on:

```bash
ollama list
```

```
NAME               ID              SIZE      MODIFIED
llama3.2:latest    a80c4f17acd5    2.0 GB    10 seconds ago
```

(`llama3.2` and `llama3.2:latest` mean the same thing. The part after `:` is the *tag*, the version of the model.)

Talk to it directly, to make sure the model itself works:

```bash
ollama run llama3.2 "Say hello in five words."
```

✅ **Checkpoint 2:** you get a short answer. The first answer can take a while, because Ollama is loading the model into memory; the next ones are faster.

**Slow or out of memory?** Use the smaller version instead: `ollama pull llama3.2:1b`, and use `llama3.2:1b` everywhere this tutorial says `llama3.2`. Any other model from [ollama.com/search](https://ollama.com/search) works the same way.

## Step 3: Call Ollama's API, the way the server will

The chat server doesn't type into `ollama run`; it sends an HTTP request to Ollama's API. Send the same request yourself, so you know that part works.

**Mac or Linux:**

```bash
curl http://localhost:11434/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{"model": "llama3.2", "messages": [{"role": "user", "content": "Say hello in five words."}]}'
```

**Windows (PowerShell):**

```powershell
$body = '{"model": "llama3.2", "messages": [{"role": "user", "content": "Say hello in five words."}]}'
(Invoke-RestMethod -Method Post -Uri http://localhost:11434/v1/chat/completions -ContentType "application/json" -Body $body).choices[0].message.content
```

On a Mac or Linux you get back JSON. Look for the answer inside `choices`:

```json
{"id":"chatcmpl-123","object":"chat.completion", ...,
 "choices":[{"index":0,"message":{"role":"assistant","content":"Hello there, nice to meet!"},"finish_reason":"stop"}], ...}
```

✅ **Checkpoint 3:** you see an answer. Notice the two things in the request: the **address** (`http://localhost:11434/v1` plus `/chat/completions`) and the **model name** (`llama3.2`). Those are exactly the two settings you'll give the chat server next.

If you get `model "llama3.2" not found`, the name doesn't match `ollama list` exactly: copy it from there.

## Step 4: Start the chat server, pointed at Ollama

The server's settings come from **environment variables**: named values you set in the terminal just before starting a program. The server reads these three:

| Variable | What it is | Default |
|---|---|---|
| `AI` | Which AI to use | `ollama` |
| `MODEL` | The model name, exactly as `ollama list` shows it | `llama3.2` |
| `OLLAMA_URL` | Where Ollama's API is: the address from step 3, *without* `/chat/completions` | `http://localhost:11434/v1` |

The defaults already match this tutorial, so if you used `llama3.2` you don't need to set anything. The examples below set them anyway, so you can see where to change them.

First, go to the server's folder and install what it needs (once). Type `cd` and a space, drag the `servers/python` folder into the terminal window, and press <kbd>Enter</kbd>. Then:

```bash
python -m pip install -r requirements.txt
```

(On a Mac, type `python3` instead of `python`, here and below.)

Now start it.

**Mac or Linux** (the settings go on the same line, before the command):

```bash
AI=ollama MODEL=llama3.2 OLLAMA_URL=http://localhost:11434/v1 python3 server.py
```

**Windows (PowerShell)** (each setting is its own line, and lasts until you close the window):

```powershell
$env:AI = "ollama"
$env:MODEL = "llama3.2"
$env:OLLAMA_URL = "http://localhost:11434/v1"
python server.py
```

You should see:

```
Your chat is running, using ollama (llama3.2).
Open http://localhost:8000 in your browser. To stop the server, press Ctrl+C here.
```

**Prefer JavaScript?** The Node.js server in [`servers/node`](servers/node/) reads the same settings. Go to that folder, run `npm install` once, then use the same lines as above with `npm start` instead of `python server.py`.

**Port 8000 already taken?** Add `PORT=8001` (Mac, Linux) or `$env:PORT = "8001"` (Windows) and use `8001` everywhere this tutorial says `8000`.

## Step 5: Call the chat server's endpoint

Leave the server running. Open a **second** terminal window, and send the server a message the same way the chat will. This is the address you'll put in the tag: `http://localhost:8000/api/chat`.

**Mac or Linux** (`-N` shows the answer as it arrives instead of all at the end):

```bash
curl -N http://localhost:8000/api/chat \
  -H "Content-Type: application/json" \
  -d '{"messages": [{"role": "user", "content": "Say hello in five words."}]}'
```

**Windows (PowerShell):**

```powershell
$body = '{"messages": [{"role": "user", "content": "Say hello in five words."}]}'
Invoke-RestMethod -Method Post -Uri http://localhost:8000/api/chat -ContentType "application/json" -Body $body
```

You get the answer in small pieces, in the chat's format, ending with `[DONE]`:

```
data: {"text": "Hello"}

data: {"text": " there, nice to meet"}

data: {"text": " you!"}

data: [DONE]

```

✅ **Checkpoint 4:** you see `data:` lines with text. The whole chain behind the tag now works. If you see `data: {"error": ...}` instead, look at the **first** terminal window (the server's): it prints what went wrong and what to do.

## Step 6: Add the tags to your page, with the right endpoint

Now the part you came for. Which endpoint to write depends on **where your page is served from**. Pick the case that matches yours.

### Case A: your page is inside the `chat` folder (simplest)

The chat server also serves every file in the [`chat`](chat/) folder. Save your page there (for example `chat/my-page.html`), and the chat and the server share the same address, so you don't need an `endpoint` at all:

```html
<!doctype html>
<html>
<head>
    <meta charset="utf-8">
    <title>My page</title>
</head>
<body>
    <h1>My page</h1>

    <script src="agentic-chat.js" defer></script>
    <agentic-chat name="My assistant"></agentic-chat>
</body>
</html>
```

Open **<http://localhost:8000/my-page.html>** (not by double-clicking the file) and click the chat button.

Leaving out `endpoint` is the same as writing `endpoint="/api/chat"`: a path starting with `/` means "on the same website as this page".

### Case B: your page is served by another program on your computer

For example, VS Code's Live Server extension (which serves pages at `http://127.0.0.1:5500`), a Vite or React dev server (`http://localhost:5173`), or `python -m http.server 5500`. Your page and the chat server now live at different addresses, so you need two changes.

**1. Point the tag at the chat server, with its full address.** Copy `agentic-chat.js` next to your page too:

```html
<script src="agentic-chat.js" defer></script>
<agentic-chat endpoint="http://localhost:8000/api/chat"></agentic-chat>
```

**2. Let your page use the server.** Browsers block a page from reading answers from a *different* address unless that server says the page is allowed. This rule is called **CORS** (Cross-Origin Resource Sharing), and an address like `http://127.0.0.1:5500` is called an **origin**. Restart the chat server with your page's origin in `ALLOWED_ORIGINS`:

```bash
# Mac or Linux
ALLOWED_ORIGINS=http://127.0.0.1:5500 python3 server.py
```

```powershell
# Windows (PowerShell)
$env:ALLOWED_ORIGINS = "http://127.0.0.1:5500"
python server.py
```

The origin must match **exactly** what's in your browser's address bar, up to the first `/` after the port: `http://localhost:5500` and `http://127.0.0.1:5500` are different origins to a browser. To allow several, separate them with commas: `ALLOWED_ORIGINS=http://127.0.0.1:5500,http://localhost:5173`.

(A page opened by double-clicking its file has no real origin, and the browser won't let it call the server. Always open your page through a web server, as above.)

### Case C: Ollama runs on a different computer

Say a desktop with a good graphics card runs Ollama, and your laptop runs the chat server. The tag doesn't change at all (it still points at the chat server, as in case A or B). Only `OLLAMA_URL` changes.

1. **On the Ollama computer**, let other computers reach Ollama. By default it only accepts connections from the same computer. Set `OLLAMA_HOST` to `0.0.0.0:11434`, which means "accept connections from the network", then restart Ollama:
   - **Mac:** in a terminal, run `launchctl setenv OLLAMA_HOST "0.0.0.0:11434"`, then quit and reopen the Ollama app.
   - **Windows:** quit Ollama from the system tray. Open the Start menu, search for **"environment variables"**, click **Edit environment variables for your account**, add `OLLAMA_HOST` with the value `0.0.0.0:11434`, then start Ollama again.
   - **Linux:** run `sudo systemctl edit ollama.service`, add these two lines, save, then run `sudo systemctl daemon-reload` and `sudo systemctl restart ollama`:

     ```ini
     [Service]
     Environment="OLLAMA_HOST=0.0.0.0:11434"
     ```

2. **Find that computer's local IP address** (it usually starts with `192.168.` or `10.`): on a Mac, **System Settings → Wi-Fi → Details**; on Windows, run `ipconfig`; on Linux, run `hostname -I`.

3. **On the chat server's computer**, check you can reach it by opening `http://192.168.1.50:11434` in a browser (with your IP address). You should see "Ollama is running". Then start the chat server with that address:

   ```bash
   OLLAMA_URL=http://192.168.1.50:11434/v1 python3 server.py
   ```

> **Only do this on a network you trust**, like your home Wi-Fi. Ollama has no password, so anyone on the same network can use it.

## Step 7: Check it in the browser

Open your page, click the chat button and send a message. Words should appear one by one.

To see what's happening underneath, open your browser's **developer tools** (<kbd>F12</kbd>, or <kbd>Cmd</kbd> + <kbd>Option</kbd> + <kbd>I</kbd> on a Mac), go to the **Network** tab, and send another message. Click the request named `chat`:

- **Request URL** shows which endpoint the chat used. It should be your chat server's `/api/chat`, never `:11434`.
- **Status 200** means the server accepted the message. The **Response** (or **EventStream**) tab shows the same `data:` lines you saw in step 5.
- A red request with a **CORS** error in the **Console** tab means your page's origin isn't in `ALLOWED_ORIGINS` (case B).

✅ **Done.** Your page talks to your server, and your server talks to Ollama.

---

## When something doesn't work

Go back up the checkpoints. The first one that fails is the broken link in the chain:

| Checkpoint | Tests the link | If it fails |
|---|---|---|
| 1. `localhost:11434` says "Ollama is running" | Ollama itself | Open the Ollama app, or run `ollama serve` |
| 2. `ollama run llama3.2 "..."` answers | The model | Run `ollama pull llama3.2`; or use `llama3.2:1b` if it's out of memory |
| 3. `curl` to `:11434/v1/chat/completions` answers | Ollama's API | Copy the model name exactly from `ollama list` |
| 4. `curl` to `:8000/api/chat` shows `data:` lines | Chat server → Ollama | Read the server's window. Check `MODEL` and `OLLAMA_URL` (it must end in `/v1`) |
| 5. The chat on your page answers | Page → chat server | Check the tag's `endpoint`, and `ALLOWED_ORIGINS` for case B |

A few specific messages:

| You see | It means |
|---|---|
| The server window says `Is Ollama running?` | The server can't reach `OLLAMA_URL`. Do checkpoint 1 again, at that exact address. |
| The server window says `model ... not found` | `MODEL` doesn't match a name in `ollama list`. |
| The chat says **"The AI could not answer"** | The server reached Ollama but something failed. The server's window says what. |
| `Failed to fetch` or a CORS error in the browser console | Case B: your page's origin isn't in `ALLOWED_ORIGINS`, or the server isn't running. |
| `404` or `405` for `/api/chat` | The `endpoint` points at the wrong program: often your page's own server instead of the chat server. Use the full address, `http://localhost:8000/api/chat`. |
| The chat only repeats what you type | The tag has the `demo` setting. Remove it. |

## What you learned, in one place

```html
<!-- On your page: points at the chat server, never at Ollama -->
<agentic-chat endpoint="http://localhost:8000/api/chat"></agentic-chat>
```

```bash
# The chat server: which model, and where Ollama is
AI=ollama MODEL=llama3.2 OLLAMA_URL=http://localhost:11434/v1 python3 server.py

# Only if your page is served from a different address
ALLOWED_ORIGINS=http://127.0.0.1:5500
```

Want to know more? The server is one file with comments on every part: [`servers/python/server.py`](servers/python/server.py) (the function `ask_ollama` is the part that talks to Ollama). The format the chat sends and expects is described in [what the chat sends and receives](chat/README.md#what-the-chat-sends-and-receives), and Ollama's own API documentation is at [docs.ollama.com/api/openai-compatibility](https://docs.ollama.com/api/openai-compatibility).
