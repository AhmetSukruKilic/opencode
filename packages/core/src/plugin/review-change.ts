export * as ReviewChangePlugin from "./review-change.js"

import { ToolFailure } from "@opencode/ai/effect"
import { define } from "@opencode/plugin/effect/plugin"
import type { Session } from "@opencode/schema/session"
import { Effect } from "effect"
import { SessionStore } from "../session/store.js"

/** Session metadata that marks a change asked for on the review graph page. */
const METADATA = "review_graph"

const REFUSED = "A change from the review page can only read, search and edit files"

// Code Mode checks each call inside a script on its own.
const reading = new Set(["read", "glob", "grep", "execute"])
const tools = new Set([...reading, "edit", "write", "patch"])

/**
 * Holds "Change with agent" sessions to what the user approves. This cannot be left to the session's own rules: an
 * "Allow always" saved earlier settles an `ask` rule without asking, and some tools, such as the one that schedules
 * automations, ask for nothing.
 */
export const Plugin = define({
  id: "opencode.review-change",
  effect: Effect.fn(function* (ctx) {
    const sessions = yield* SessionStore.Service
    const restricted = (sessionID: Session.ID) =>
      Effect.map(sessions.get(sessionID), (session) => session?.metadata?.[METADATA] !== undefined)

    yield* ctx.tool.hook("execute.before", (event) =>
      Effect.gen(function* () {
        if (tools.has(event.tool) || !(yield* restricted(event.sessionID))) return
        return yield* new ToolFailure({ message: REFUSED })
      }),
    )

    yield* ctx.permission.hook("evaluate", (event) =>
      Effect.gen(function* () {
        if (event.effect === "deny" || reading.has(event.action) || !(yield* restricted(event.sessionID))) return
        event.effect = event.action === "edit" ? "ask" : "deny"
        if (event.effect === "deny") event.message = REFUSED
      }),
    )
  }),
})
