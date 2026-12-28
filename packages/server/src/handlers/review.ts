import { Database } from "@opencode/core/database/database"
import { Flag } from "@opencode/core/flag"
import { KV } from "@opencode/core/kv"
import { Location } from "@opencode/core/location"
import { ReviewGraph } from "@opencode/core/review-graph"
import { ReviewGraphMarks } from "@opencode/core/review-graph/marks"
import { ReviewGraphReasons } from "@opencode/core/review-graph/reasons"
import { ReviewGraphPull } from "@opencode/core/review-graph/pull"
import { InvalidRequestError } from "@opencode/protocol/errors"
import { AppProcess } from "@opencode/util/process"
import { Effect } from "effect"
import { HttpApiBuilder, HttpApiSchema } from "effect/http-api"
import { Api } from "../api"
import { response } from "../location"

export const ReviewHandler = HttpApiBuilder.group(Api, "server.review", (handlers) =>
  Effect.gen(function* () {
    const { db } = yield* Database.Service
    const kv = yield* KV.Service
    const proc = yield* AppProcess.Service
    return handlers
      .handle("experimental.review.graph", (ctx) =>
        response(
          Effect.gen(function* () {
            const location = yield* reviewed
            const { since, rows, ...graph } = yield* analyze(
              ReviewGraph.graph({ directory: location.directory, ...changeOf(ctx.query) }),
            )
            const edits = yield* ReviewGraphReasons.list(db, location.project.id)
            const matched = ReviewGraphReasons.match(rows, edits, since)
            return {
              ...graph,
              reasons: matched.reasons,
              rows: yield* ReviewGraphMarks.attach(kv, location.project.id, matched.rows),
            }
          }),
        ),
      )
      .handle("experimental.review.uses", (ctx) =>
        response(
          Effect.gen(function* () {
            const location = yield* reviewed
            return yield* analyze(ReviewGraph.uses({ directory: location.directory, ...changeOf(ctx.query) }))
          }),
        ),
      )
      .handle("experimental.review.file", (ctx) =>
        response(
          Effect.gen(function* () {
            const location = yield* reviewed
            return yield* analyze(
              ReviewGraph.file({ directory: location.directory, ...changeOf(ctx.query), path: ctx.query.path }),
            )
          }),
        ),
      )
      .handle("experimental.review.commits", (ctx) =>
        response(
          Effect.gen(function* () {
            const location = yield* reviewed
            return yield* analyze(ReviewGraph.commits({ directory: location.directory, ...changeOf(ctx.query) }))
          }),
        ),
      )
      .handle("experimental.review.mark", (ctx) =>
        Effect.gen(function* () {
          const location = yield* reviewed
          const { key, ...mark } = ctx.payload
          yield* ReviewGraphMarks.save(kv, location.project.id, key, mark)
          return HttpApiSchema.NoContent.make()
        }),
      )
      .handle("experimental.review.pull", (ctx) =>
        response(
          Effect.gen(function* () {
            const location = yield* reviewed
            return yield* analyze(ReviewGraphPull.load(proc, { directory: location.directory, pull: ctx.query.pull }))
          }),
        ),
      )
      .handle("experimental.review.submit", (ctx) =>
        response(
          Effect.gen(function* () {
            const location = yield* reviewed
            return yield* analyze(ReviewGraphPull.submit(proc, { ...ctx.payload, directory: location.directory }))
          }),
        ),
      )
  }),
)

/** The location under review, once the flag allows it. */
const reviewed = Effect.gen(function* () {
  const flags = yield* Flag.Service
  if (!(yield* flags.enabled("review_graph")))
    return yield* new InvalidRequestError({ message: "The review_graph flag is off" })
  return yield* Location.Service
})

const analyze = <A>(effect: Effect.Effect<A, ReviewGraph.AnalyzeError | ReviewGraphPull.PullError>) =>
  effect.pipe(Effect.mapError((error) => new InvalidRequestError({ message: error.message })))

const changeOf = (query: { readonly commit?: string; readonly base?: string }) => ({
  commit: query.commit,
  base: query.base,
})
