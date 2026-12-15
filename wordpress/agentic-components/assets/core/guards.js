// Guards: checks that run in the page on what the person typed, before the server answers. The one here shows a
// notice when the message contains one of a list of phrases; a care provider uses it to show urgent contacts at once
// when someone types "chest pain", and a shop could use it to point "refund" questions at a form.
//
// Plain phrase matching is not understanding. It is a fast safety net under the server's own judgement, which still
// decides what to answer.

/** @typedef {import("./chat.js").Guard} Guard */
/** @typedef {import("./protocol.js").NoticeEvent} NoticeEvent */

/** Lower case, with every run of punctuation and spaces turned into one space, and a space at each end. */
const words = (/** @type {string} */ text) =>
    ` ${text
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim()} `

/**
 * True when the text holds one of the phrases as whole words, whatever the case or punctuation between them. "chest
 * pain" matches "Chest-pain!" but "pain" does not match "painting".
 *
 * @param {string} text
 * @param {readonly string[]} phrases
 */
export function containsPhrase(text, phrases) {
    const haystack = words(text)
    return phrases.some((phrase) => words(phrase).trim() !== "" && haystack.includes(words(phrase)))
}

/**
 * A guard that adds `notice` to the reply when the message contains any of `phrases`.
 *
 * @param {{ phrases: readonly string[]; notice: Omit<NoticeEvent, "type"> }} options
 * @returns {Guard}
 */
export function phraseGuard({ phrases, notice }) {
    return (text) => (containsPhrase(text, phrases) ? [{ type: "notice", ...notice }] : [])
}
