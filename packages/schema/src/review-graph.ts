export * as ReviewGraph from "./review-graph.js"

import { Schema } from "effect"
import { NonNegativeInt, optional } from "./schema.js"
import { Session } from "./session.js"

export const Status = Schema.Literals(["added", "modified", "removed"]).annotate({ identifier: "ReviewGraph.Status" })
export type Status = typeof Status.Type

/** What the user decided about a changed declaration. */
export const Mark = Schema.Struct({
  verdict: optional(Schema.Literals(["accepted", "declined"])),
  comment: optional(Schema.String),
}).annotate({ identifier: "ReviewGraph.Mark" })
export interface Mark extends Schema.Schema.Type<typeof Mark> {}

/** One changed declaration, or a whole file when its declarations cannot be read. */
export const Row = Schema.Struct({
  id: Schema.String,
  file: Schema.String,
  name: Schema.String,
  kind: Schema.String,
  status: Status,
  test: Schema.Boolean,
  additions: NonNegativeInt,
  deletions: NonNegativeInt,
  patch: Schema.String,
  /** Changed lines no recorded reason covers. Absent when the row has no reason at all. */
  unexplained: optional(NonNegativeInt),
  /** Names these exact changed lines, for saving a mark. Absent when the row has no changes of its own. */
  key: optional(Schema.String),
  mark: optional(Mark),
}).annotate({ identifier: "ReviewGraph.Row" })
export interface Row extends Schema.Schema.Type<typeof Row> {}

/** `from` uses `to`. A service edge goes through an Effect service rather than an import. */
export const Edge = Schema.Struct({
  from: Schema.String,
  to: Schema.String,
  via: Schema.Literals(["import", "service"]),
}).annotate({ identifier: "ReviewGraph.Edge" })
export interface Edge extends Schema.Schema.Type<typeof Edge> {}

/** One edit the agent made and why, on the rows it changed. */
export const Reason = Schema.Struct({
  rows: Schema.Array(Schema.String),
  /** The user's message the agent was working on, as they wrote it. */
  prompt: optional(Schema.String),
  /** The agent's own account. */
  request: Schema.String,
  why: Schema.String,
  before: Schema.String,
  after: Schema.String,
  sessionID: Session.ID,
  time: NonNegativeInt,
}).annotate({ identifier: "ReviewGraph.Reason" })
export interface Reason extends Schema.Schema.Type<typeof Reason> {}

export const Info = Schema.Struct({
  /** The repository's root directory, which every `file` is relative to. */
  root: Schema.String,
  title: Schema.String,
  rows: Schema.Array(Row),
  edges: Schema.Array(Edge),
  /** Changed files without a changed line, such as images, renames and permissions. */
  unlisted: Schema.Array(Schema.String),
  /** Oldest first. */
  reasons: Schema.Array(Reason),
}).annotate({ identifier: "ReviewGraph.Info" })
export interface Info extends Schema.Schema.Type<typeof Info> {}

/** A whole changed file, with the lines the change removed left in place. */
export const File = Schema.Struct({
  lines: Schema.Array(
    Schema.Struct({
      status: Schema.Literals(["same", "added", "removed"]),
      text: Schema.String,
      /** The changed declaration this line belongs to. */
      row: optional(Schema.String),
    }),
  ),
}).annotate({ identifier: "ReviewGraph.File" })
export interface File extends Schema.Schema.Type<typeof File> {}

export const Commit = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
  time: NonNegativeInt,
}).annotate({ identifier: "ReviewGraph.Commit" })
export interface Commit extends Schema.Schema.Type<typeof Commit> {}

/** A GitHub pull request, and the account gh would review it as. */
export const Pull = Schema.Struct({
  number: Schema.Int,
  title: Schema.String,
  url: Schema.String,
  /** `owner/name`. */
  repo: Schema.String,
  state: Schema.Literals(["OPEN", "CLOSED", "MERGED"]),
  draft: Schema.Boolean,
  author: Schema.String,
  account: Schema.String,
  /** `account` can push to `repo`. False when that could not be found out. */
  canWrite: Schema.Boolean,
  head: Schema.String,
  /** The commit it branched off from. */
  base: Schema.String,
  /** The working tree is on `head`. */
  checkedOut: Schema.Boolean,
}).annotate({ identifier: "ReviewGraph.Pull" })
export interface Pull extends Schema.Schema.Type<typeof Pull> {}

/** A review exactly as it is to be posted. `head` and `account` are what the user was shown. */
export const PullReview = Schema.Struct({
  pull: Schema.String.check(Schema.isPattern(/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/\d+$/)),
  head: Schema.String,
  account: Schema.String,
  event: Schema.Literals(["approve", "request_changes", "comment"]),
  body: Schema.String,
  comments: Schema.Array(
    Schema.Struct({
      path: Schema.String,
      line: Schema.Int,
      side: Schema.Literals(["LEFT", "RIGHT"]),
      body: Schema.String,
    }),
  ),
}).annotate({ identifier: "ReviewGraph.PullReview" })
export interface PullReview extends Schema.Schema.Type<typeof PullReview> {}

/** Unchanged code that uses a changed declaration. */
export const Use = Schema.Struct({
  row: Schema.String,
  file: Schema.String,
  line: NonNegativeInt,
  within: optional(Schema.String),
  code: Schema.String,
}).annotate({ identifier: "ReviewGraph.Use" })
export interface Use extends Schema.Schema.Type<typeof Use> {}

export const Uses = Schema.Struct({
  uses: Schema.Array(Use),
  /** The search stopped early, so uses may be missing. */
  capped: Schema.Boolean,
}).annotate({ identifier: "ReviewGraph.Uses" })
export interface Uses extends Schema.Schema.Type<typeof Uses> {}
