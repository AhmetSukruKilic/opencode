export * as ReviewGraph from "./review-graph.js"

import { Effect, Schema } from "effect"
import type { ReviewGraphAnalyze } from "./review-graph/analyze.js"
import type { Reply, Request } from "./review-graph/worker.js"

export class AnalyzeError extends Schema.TaggedError<AnalyzeError>()("ReviewGraph.AnalyzeError", {
  message: Schema.String,
}) {}

// The analyzer runs git and parses files synchronously, which would stall every session on the server. Each request
// gets its own worker, so the parsed files are freed with it.
const run = Effect.fnUntraced(function* (request: Request) {
  const { Worker } = yield* Effect.promise(() => import("node:worker_threads"))
  return yield* Effect.callback<Reply, AnalyzeError>((resume) => {
    const worker = new Worker(new URL("./review-graph-worker.js", import.meta.url), { workerData: request })
    const fail = (message: string) => resume(Effect.fail(new AnalyzeError({ message })))
    worker.once("message", (reply: Reply) => resume(Effect.succeed(reply)))
    worker.once("error", (error) => fail(error instanceof Error ? error.message : String(error)))
    worker.once("exit", (code) => fail(`Review worker exited with code ${code}`))
    return Effect.promise(() => worker.terminate())
  }).pipe(
    Effect.timeoutOrElse({
      duration: "60 seconds",
      orElse: () => Effect.fail(new AnalyzeError({ message: "This change took longer than 60 seconds to analyze" })),
    }),
  )
})

const unexpected = (reply: Reply) =>
  new AnalyzeError({ message: reply._tag === "Failed" ? reply.message : "Unexpected reply from the review worker" })

export const graph = Effect.fn("ReviewGraph.graph")(function* (input: ReviewGraphAnalyze.Input) {
  const reply = yield* run({ ...input, part: "graph" })
  if (reply._tag !== "Graph") return yield* unexpected(reply)
  return reply.result
})

export const uses = Effect.fn("ReviewGraph.uses")(function* (input: ReviewGraphAnalyze.Input) {
  const reply = yield* run({ ...input, part: "uses" })
  if (reply._tag !== "Uses") return yield* unexpected(reply)
  return reply.result
})

export const commits = Effect.fn("ReviewGraph.commits")(function* (input: ReviewGraphAnalyze.Input) {
  const reply = yield* run({ ...input, part: "commits" })
  if (reply._tag !== "Commits") return yield* unexpected(reply)
  return reply.result
})

export const file = Effect.fn("ReviewGraph.file")(function* (
  input: ReviewGraphAnalyze.Input & { readonly path: string },
) {
  const reply = yield* run({ ...input, part: "file" })
  if (reply._tag !== "File") return yield* unexpected(reply)
  return reply.result
})
