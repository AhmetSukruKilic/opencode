export * as ChangeReason from "./change-reason.js"

import { Option, Schema } from "effect"

/** Why an edit was made, saved with its diff for the review graph. */
export const Info = Schema.Struct({
  request: Schema.String,
  why: Schema.String,
  before: Schema.String,
  after: Schema.String,
})
export type Info = typeof Info.Type

// Strings rather than one object: a model that writes `patch` as raw text can only set simple values beside it.
const parameters = Schema.Struct({
  request: Schema.String.annotate({
    description: "What the user asked for that this change serves, in one sentence. Say so if they did not ask for it.",
  }),
  why: Schema.String.annotate({
    description:
      "Why you changed this code in this way, in one or two sentences a reviewer can check. Name the decision, not the edit. Changes made for different reasons go in separate calls.",
  }),
  before: Schema.String.annotate({ description: "What this code did before, in one sentence. Not the code itself." }),
  after: Schema.String.annotate({ description: "What this code does now, in one sentence. Not the code itself." }),
})

/** An edit tool's input, asking for a reason too when the review graph is on. */
export const input = <Fields extends Schema.Struct.Fields>(tool: Schema.Struct<Fields>, enabled: boolean) =>
  enabled ? Schema.Struct({ ...tool.fields, ...parameters.fields }) : tool

const decode = Schema.decodeUnknownOption(Info)

/** Puts the reason a call gave on each file it changed. */
export const attach = <File extends object>(files: ReadonlyArray<File>, input: unknown) =>
  Option.match(decode(input), {
    onNone: () => files,
    onSome: (reason) => files.map((file) => ({ ...file, reason })),
  })
