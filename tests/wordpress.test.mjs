// The WordPress plugin ships its own copy of the chat, so it works when its folder is copied on its own.
// This test fails if that copy falls behind chat/agentic-chat.js. To update it:
//     cp chat/agentic-chat.js wordpress/agentic-chat/agentic-chat.js
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { test } from "node:test"

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8")

test("the plugin's copy of agentic-chat.js matches chat/agentic-chat.js", () => {
    assert.equal(read("wordpress/agentic-chat/agentic-chat.js"), read("chat/agentic-chat.js"))
})

const php = spawnSync("php", ["--version"]).status === 0
test("the plugin's PHP has no syntax errors", { skip: !php && "php is not installed" }, () => {
    const lint = spawnSync("php", ["-l", new URL("../wordpress/agentic-chat/agentic-chat.php", import.meta.url).pathname], { encoding: "utf8" })
    assert.equal(lint.status, 0, lint.stdout + lint.stderr)
})
