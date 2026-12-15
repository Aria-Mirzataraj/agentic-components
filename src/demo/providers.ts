// Two made-up providers, to show one build wearing two brands. Every name, number and line of guidance here is sample
// content for the demo: none of it is medical advice, and a real provider supplies its own.
import type { ChatConfig } from "../chat/types.ts"
import type { Script } from "../transports/scripted.ts"

export type DemoProvider = { id: string; config: ChatConfig; script: Script }

const redFlags = [
    "chest pain",
    "can't breathe",
    "cannot breathe",
    "difficulty breathing",
    "bleeding heavily",
    "won't stop bleeding",
    "passed out",
    "unconscious",
    "severe pain"
]

const outOfScope = (name: string): Script["fallback"] => ({
    text: `I can only share guidance from ${name}'s own published material, and I couldn't find anything there that answers this.\n\nI can't diagnose or give advice about individual symptoms. If you are worried about how you are feeling, please use the contact details at the top of this chat.`,
    suggestions: ["What can you help with?"]
})

const broken: Script["rules"][number] = { when: ["test error"], reply: { text: "", fail: true } }

export const providers: DemoProvider[] = [
    {
        id: "harbour",
        config: {
            provider: { name: "Harbour Surgical Clinic", tagline: "Out-of-hours aftercare guidance" },
            theme: { accent: "oklch(0.58 0.1 195)" },
            welcome: {
                title: "How can we help with your recovery?",
                body: "Ask about the aftercare guidance Harbour gives its patients. Answers come only from our published leaflets.",
                suggestions: [
                    "How do I care for my wound at home?",
                    "When can I shower after surgery?",
                    "How often should I change my dressing?",
                    "What should I do about my stitches?"
                ]
            },
            emergency: { text: "This chat is not for emergencies. If it is life-threatening, call 999." },
            urgent: {
                title: "This may need urgent attention",
                body: "We can't assess symptoms in this chat. Please speak to someone now using one of these services.",
                contacts: [
                    { label: "Emergency services", detail: "999", href: "tel:999" },
                    { label: "Harbour out-of-hours nurse", detail: "0000 000 0000", href: "tel:00000000000" }
                ]
            },
            redFlags,
            disclaimer: "General guidance from Harbour's published leaflets. It is not a diagnosis and does not replace your care team."
        },
        script: {
            rules: [
                broken,
                {
                    when: ["what can you help"],
                    reply: {
                        text: "I can share Harbour's published aftercare guidance, including:\n\n- Looking after a surgical wound\n- Dressings and stitches\n- Washing and showering\n- What to expect in the first two weeks\n\nI can't diagnose, look at your records, or give advice about your individual symptoms.",
                        suggestions: ["How do I care for my wound at home?", "When can I shower after surgery?"]
                    }
                },
                {
                    when: ["shower", "bath", "wash"],
                    reply: {
                        text: "Harbour's leaflet says:\n\n1. **First 48 hours:** keep the dressing dry.\n2. **After 48 hours:** you can shower briefly. Let water run over the area, don't scrub it, and pat it dry with a clean towel.\n3. **Baths and swimming:** wait until your follow-up appointment confirms the wound has closed.\n\nIf your discharge letter gives different timings, follow the letter.",
                        sources: [{ title: "Wound care at home", detail: "Section 2" }],
                        suggestions: ["How often should I change my dressing?", "What should I do about my stitches?"]
                    }
                },
                {
                    when: ["dressing"],
                    reply: {
                        text: "The leaflet recommends leaving the original dressing in place for **48 hours**, then changing it only if it becomes wet, loose or soiled.\n\nWhen you change it:\n\n- Wash and dry your hands first\n- Peel the dressing back gently\n- Apply a new sterile dressing without touching the pad",
                        sources: [
                            { title: "Wound care at home", detail: "Section 3" },
                            { title: "Your discharge pack", detail: "Dressings" }
                        ],
                        suggestions: ["When can I shower after surgery?"]
                    }
                },
                {
                    when: ["stitch", "suture", "staple"],
                    reply: {
                        text: "It depends on the type you were given:\n\n| Type | What happens |\n|---|---|\n| Dissolvable | They disappear on their own, usually within a few weeks |\n| Non-dissolvable | Removed at your follow-up appointment |\n\nYour discharge letter says which type you have. Please don't trim or pull them yourself.",
                        sources: [{ title: "Wound care at home", detail: "Section 4" }]
                    }
                },
                {
                    when: ["fever", "temperature", "pus", "smell", "redness", "swelling", "swollen", "infect"],
                    reply: {
                        urgent: true,
                        text: "I can't assess symptoms in this chat, and what you describe is something Harbour asks patients to report straight away rather than wait.",
                        sources: [{ title: "Wound care at home", detail: "When to get help" }]
                    }
                },
                {
                    when: ["wound", "care", "recover"],
                    reply: {
                        text: "Here is Harbour's general guidance for a surgical wound at home:\n\n- **Keep it clean and dry** for the first 48 hours\n- **Wash your hands** before touching the dressing\n- **Leave the dressing on** unless it is wet, loose or soiled\n- **Rest the area** and avoid heavy lifting until your follow-up\n\nSome bruising and mild discomfort are described as common in the first few days.",
                        sources: [{ title: "Wound care at home", detail: "Section 1" }],
                        suggestions: ["When can I shower after surgery?", "How often should I change my dressing?"]
                    }
                }
            ],
            fallback: outOfScope("Harbour")
        }
    },
    {
        id: "northfield",
        config: {
            provider: { name: "Northfield Dental Care", tagline: "After-hours aftercare help" },
            theme: { accent: "oklch(0.55 0.16 285)" },
            welcome: {
                title: "Questions after your appointment?",
                body: "Ask about Northfield's aftercare instructions. Answers come only from the guidance we give our patients.",
                suggestions: ["What can I eat after an extraction?", "How do I look after the socket?"]
            },
            emergency: { text: "Not for emergencies. For a life-threatening emergency, call 999." },
            urgent: {
                title: "Please get help now",
                body: "We can't assess this in chat. Contact one of these services straight away.",
                contacts: [
                    { label: "Emergency services", detail: "999", href: "tel:999" },
                    { label: "Urgent dental line", detail: "0000 000 0001", href: "tel:00000000001" }
                ]
            },
            redFlags,
            composer: { placeholder: "Ask about your aftercare…" },
            disclaimer: "General guidance from Northfield's aftercare sheets. It is not a diagnosis."
        },
        script: {
            rules: [
                broken,
                {
                    when: ["eat", "food", "drink"],
                    reply: {
                        text: "Northfield's aftercare sheet suggests:\n\n- **First 24 hours:** soft, cool foods, and chew on the other side\n- **Avoid:** hot drinks, alcohol and using a straw\n- **After 24 hours:** return to normal food as it feels comfortable",
                        sources: [{ title: "After an extraction", detail: "Eating and drinking" }],
                        suggestions: ["How do I look after the socket?"]
                    }
                },
                {
                    when: ["socket", "rinse", "clean", "brush"],
                    reply: {
                        text: "Leave the socket alone for the first 24 hours: no rinsing or spitting. After that, the sheet recommends a gentle warm salt-water rinse after meals, and brushing your other teeth as normal.",
                        sources: [{ title: "After an extraction", detail: "Keeping it clean" }]
                    }
                },
                {
                    when: ["swelling", "swollen", "fever", "bleed"],
                    reply: {
                        urgent: true,
                        text: "I can't assess symptoms here. Northfield asks patients to call rather than wait when this happens."
                    }
                }
            ],
            fallback: outOfScope("Northfield")
        }
    }
]
