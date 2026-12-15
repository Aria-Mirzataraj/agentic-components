# Guards and notices

Some messages must never look like an ordinary answer: "this may be an emergency", "this cannot be undone", "you have reached your limit". The protocol gives them their own part, the **notice**, and the page can raise one by itself, before the server has answered, with a **guard**.

## Notices

A notice has a `level` (`info`, `warning` or `urgent`), a `title`, an optional `body`, and optional `actions`, which are links such as a phone number:

```json
{
    "type": "notice",
    "level": "urgent",
    "title": "This may need urgent attention",
    "body": "We can't assess symptoms in this chat. Please speak to someone now.",
    "actions": [{ "label": "Out-of-hours nurse", "detail": "0000 000 0000", "href": "tel:00000000000" }]
}
```

Each level has its own colour, used for nothing else, and its own shape, so a notice cannot blend into the text around it. An `urgent` notice is also announced to screen readers at once (`role="alert"`); the others wait their turn. A server sends notices when its own logic or the model decides one is needed.

## Guards

A guard is a function in the page that reads what the person typed, before it is sent, and can add events to the reply straight away:

```js
import { phraseGuard } from "./core/guards.js"

const urgent = phraseGuard({
    phrases: ["chest pain", "can't breathe"],
    notice: { level: "urgent", title: "Call for help now", actions: [{ label: "Emergency services", href: "tel:999" }] }
})

createChat({ transport, guards: [urgent] })
```

The notice appears the instant the message is sent, without waiting for the server or the model, which matters when seconds count or when the server is slow or down.

`phraseGuard` matches whole words in any case, ignoring punctuation: "chest pain" matches "Chest-pain!" but "pain" does not match "painting".

## A safety net, not a judge

Phrase matching is not understanding. It misses "my chest hurts" and can be set off by "no chest pain today". A guard is a fast net under the server's own judgement, never a replacement for it: the server should still decide, with the model's help, when a notice is needed. Use guards for the few phrases where showing help immediately is always right.

## The care example

[`examples/presets.js`](../../examples/presets.js) includes a clinic aftercare chat that uses both: a banner that is always on screen ("This chat is not for emergencies"), a guard for red-flag phrases, and a scripted server that sends the same urgent notice when someone describes a worrying symptom. Open either demo, pick "Clinic aftercare", and type "I have chest pain".
