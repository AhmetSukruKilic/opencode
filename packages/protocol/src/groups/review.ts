import { Location } from "@opencode/schema/location"
import { ReviewGraph } from "@opencode/schema/review-graph"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema, OpenApi } from "effect/http-api"
import { InvalidRequestError } from "../errors.js"
import { LocationQuery, locationQueryOpenApi } from "./location.js"

const ChangeQuery = Schema.Struct({
  ...LocationQuery.fields,
  commit: Schema.optional(Schema.String.check(Schema.isPattern(/^[0-9a-f]{7,40}$/))).annotateKey({
    description: "Commit to compare with its first parent. Omit for uncommitted changes.",
  }),
  base: Schema.optional(Schema.String.check(Schema.isPattern(/^[0-9a-f]{7,40}$/))).annotateKey({
    description: "Compare `commit` with this one instead, to review several commits as one change.",
  }),
})

export const ReviewGroup = HttpApiGroup.make("server.review")
  .add(
    HttpApiEndpoint.get("experimental.review.graph", "/api/experimental/review/graph", {
      query: ChangeQuery,
      success: Location.response(ReviewGraph.Info),
      error: InvalidRequestError,
    })
      .annotateMerge(locationQueryOpenApi)
      .annotateMerge(
        OpenApi.annotations({
          identifier: "experimental.review.graph",
          summary: "Get review graph",
          description:
            "Experimental: may change without compatibility guarantees. Return the changed declarations of a commit or of the uncommitted changes, with their diffs and which of them use each other.",
        }),
      ),
  )
  .add(
    HttpApiEndpoint.get("experimental.review.uses", "/api/experimental/review/uses", {
      query: ChangeQuery,
      success: Location.response(ReviewGraph.Uses),
      error: InvalidRequestError,
    })
      .annotateMerge(locationQueryOpenApi)
      .annotateMerge(
        OpenApi.annotations({
          identifier: "experimental.review.uses",
          summary: "Find unchanged uses",
          description:
            "Experimental: may change without compatibility guarantees. Search the repository for unchanged code that uses the changed declarations. Slower than the graph.",
        }),
      ),
  )
  .add(
    HttpApiEndpoint.get("experimental.review.file", "/api/experimental/review/file", {
      query: Schema.Struct({ ...ChangeQuery.fields, path: Schema.String }),
      success: Location.response(ReviewGraph.File),
      error: InvalidRequestError,
    })
      .annotateMerge(locationQueryOpenApi)
      .annotateMerge(
        OpenApi.annotations({
          identifier: "experimental.review.file",
          summary: "Get a changed file",
          description:
            "Experimental: may change without compatibility guarantees. Return a whole file of the change, naming the declaration each changed line belongs to.",
        }),
      ),
  )
  .add(
    HttpApiEndpoint.get("experimental.review.commits", "/api/experimental/review/commits", {
      query: ChangeQuery,
      success: Location.response(Schema.Array(ReviewGraph.Commit)),
      error: InvalidRequestError,
    })
      .annotateMerge(locationQueryOpenApi)
      .annotateMerge(
        OpenApi.annotations({
          identifier: "experimental.review.commits",
          summary: "List commits to review",
          description:
            "Experimental: may change without compatibility guarantees. List the latest commits, those before `commit`, or those from `base` to `commit`, newest first.",
        }),
      ),
  )
  .add(
    HttpApiEndpoint.put("experimental.review.mark", "/api/experimental/review/mark", {
      query: LocationQuery,
      payload: Schema.Struct({
        key: Schema.String.check(Schema.isPattern(/^[0-9a-f]{64}$/)).annotateKey({
          description: "The `key` of a row in the review graph.",
        }),
        ...ReviewGraph.Mark.fields,
      }),
      success: HttpApiSchema.NoContent,
      error: InvalidRequestError,
    })
      .annotateMerge(locationQueryOpenApi)
      .annotateMerge(
        OpenApi.annotations({
          identifier: "experimental.review.mark",
          summary: "Mark a reviewed change",
          description:
            "Experimental: may change without compatibility guarantees. Save a verdict and a comment on a changed declaration, replacing what was there. Without either, the mark is removed.",
        }),
      ),
  )
  .add(
    HttpApiEndpoint.get("experimental.review.pull", "/api/experimental/review/pull", {
      query: Schema.Struct({
        ...LocationQuery.fields,
        pull: Schema.String.check(
          Schema.isPattern(/^(\d+|https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/\d+)$/),
        ).annotateKey({ description: "Number or github.com address of the pull request." }),
      }),
      success: Location.response(ReviewGraph.Pull),
      error: InvalidRequestError,
    })
      .annotateMerge(locationQueryOpenApi)
      .annotateMerge(
        OpenApi.annotations({
          identifier: "experimental.review.pull",
          summary: "Load a pull request",
          description:
            "Experimental: may change without compatibility guarantees. Read a pull request with the GitHub CLI and fetch its commits, leaving branches and files alone. Pass its `head` and `base` to the other review routes.",
        }),
      ),
  )
  .add(
    HttpApiEndpoint.post("experimental.review.submit", "/api/experimental/review/submit", {
      query: LocationQuery,
      payload: ReviewGraph.PullReview,
      success: Location.response(Schema.Struct({ url: Schema.String })),
      error: InvalidRequestError,
    })
      .annotateMerge(locationQueryOpenApi)
      .annotateMerge(
        OpenApi.annotations({
          identifier: "experimental.review.submit",
          summary: "Submit a pull request review",
          description:
            "Experimental: may change without compatibility guarantees. Post a review to GitHub with the GitHub CLI's account. Fails when the pull request or the account is no longer the one given.",
        }),
      ),
  )
  .annotateMerge(OpenApi.annotations({ title: "review", description: "Experimental review routes." }))
