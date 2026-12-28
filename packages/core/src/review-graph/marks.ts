export * as ReviewGraphMarks from "./marks.js"

import { createHash } from "node:crypto"
import { Effect, Option, Schema } from "effect"
import type { Project } from "@opencode/schema/project"
import { ReviewGraph } from "@opencode/schema/review-graph"
import { KV } from "../kv.js"

const prefix = (projectID: Project.ID) => `review_graph:${projectID}:`
const decode = Schema.decodeUnknownOption(ReviewGraph.Mark)

/** Adds the user's marks to rows. A row without changes of its own has nothing to mark. */
export const attach = Effect.fn("ReviewGraphMarks.attach")(function* (
  kv: KV.Interface,
  projectID: Project.ID,
  rows: ReadonlyArray<ReviewGraph.Row>,
) {
  const saved = new Map((yield* KV.scanAll(kv, prefix(projectID), 1000)).map((entry) => [entry.key, entry.value]))
  return rows.map((row): ReviewGraph.Row => {
    if (!row.patch) return row
    const key = keyOf(row)
    const mark = Option.getOrUndefined(decode(saved.get(prefix(projectID) + key)))
    return { ...row, key, ...(mark ? { mark } : {}) }
  })
})

export const save = Effect.fn("ReviewGraphMarks.save")(function* (
  kv: KV.Interface,
  projectID: Project.ID,
  key: string,
  mark: ReviewGraph.Mark,
) {
  if (!mark.verdict && !mark.comment) return yield* kv.remove(prefix(projectID) + key)
  return yield* kv.set(prefix(projectID) + key, { ...mark })
})

// Made from the changed lines, so a mark is gone once they change, and survives both a commit and edits elsewhere in
// the file.
function keyOf(row: ReviewGraph.Row) {
  const lines = row.patch.split("\n").filter((line) => line[0] === "+" || line[0] === "-")
  return createHash("sha256")
    .update([row.id, ...lines].join("\n"))
    .digest("hex")
}
