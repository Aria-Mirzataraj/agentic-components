# The agent loop

A model on its own can only write text. It cannot look up the time, search your documents or save a note. **Tools** give it hands: you describe some functions to the model, and when it wants one run, it says so. Your code runs the function and gives the model the result. Repeating that until the model answers without asking for a tool is the **agent loop**.

```mermaid
flowchart TD
    A[Conversation] --> B[Ask the model]
    B --> C{Did it ask for a tool?}
    C -- no --> D[Done: the answer is complete]
    C -- yes --> E{Is the call valid?}
    E -- no --> F[Tell the model what was wrong]
    E -- yes --> G{Does the tool need approval?}
    G -- yes --> H[Ask the person, end the stream]
    G -- no --> I[Run the tool]
    F --> B
    I --> B
```

The loop is written once, in [`server/python/agent.py`](../../server/python/agent.py) and [`server/node/agent.js`](../../server/node/agent.js), and works with every model adapter. An adapter only translates: the conversation into its provider's format, and the provider's stream back into protocol events.

## Describing a tool

A tool is a name, a description, a JSON Schema for its arguments, and a function:

```python
Tool(
    name="save_note",
    description="Save a short note for the person.",
    input_schema={"type": "object", "properties": {"text": {"type": "string"}}, "required": ["text"]},
    run=save_note,
    needs_approval=True,
)
```

The model never sees your code. It decides whether and how to call a tool from the name, the description and the schema alone, so write those as you would for a colleague: say what the tool does, when to use it, and what each argument means.

## Never run a call you have not checked

Models usually follow a schema, but not always, and a streamed call can be cut short. Before running anything, the loop checks the arguments against the schema (`check_input`). A call that fails is not run; instead the model gets an error result saying what was wrong (`input.text should be a string`), and usually corrects itself on the next step. The same happens for a tool that does not exist, and for a tool that throws: the exception becomes an error result rather than crashing the answer.

Schema checks are about shape, not safety. If a tool takes a file path, a URL or an amount of money, check that the value is one you allow, the same as you would for a value typed into a form.

## Approvals: a person in the loop

Some tools change the world: they send an email, delete a file, spend money. For those, set `needs_approval`. When the model calls one, the loop does not run it. It sends an `approval.request` event and **ends the stream**.

The interface shows the call with Allow and Decline buttons. The person's choice comes back as a new request whose input is `{ "type": "approval", "tool_call_id": ..., "approved": true }`. The loop picks up where it left off: it runs the tool (or reports that the person declined), and asks the model to continue. The answer carries on in the same message, as if there had been no pause.

Why end the stream instead of holding it open while the person decides? A person might take a minute, or go to lunch. An open connection would tie up the server and probably time out somewhere along the way. Ending the stream keeps the server stateless (see [stateless conversations](stateless-conversations.md)): everything needed to continue is in the conversation the client sends back.

## Stopping

The loop asks the model at most `max_steps` times per answer (8 by default). Without a cap, a model that keeps calling tools would keep running, and keep costing money. When the cap is hit, the loop stops with a notice and the person can ask it to go on.

## Where to look

- The loop and the input check: [`server/python/agent.py`](../../server/python/agent.py)
- Example tools: [`server/python/tools.py`](../../server/python/tools.py)
- A pretend model that exercises the whole loop offline: [`server/python/adapters/scripted.py`](../../server/python/adapters/scripted.py)
- Things to try: run a server with the scripted model, open a demo with `?endpoint=http://localhost:8000/chat`, and type `note: buy milk`.
