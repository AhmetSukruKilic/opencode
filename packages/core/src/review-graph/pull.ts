export * as ReviewGraphPull from "./pull.js"

import { ReviewGraph } from "@opencode/schema/review-graph"
import { AppProcess } from "@opencode/util/process"
import { Effect, Schema } from "effect"
import { ChildProcess } from "effect/process"

export class PullError extends Schema.TaggedError<PullError>()("ReviewGraph.PullError", {
  message: Schema.String,
}) {}

const View = Schema.fromJsonString(
  Schema.Struct({
    number: Schema.Int,
    title: Schema.String,
    url: Schema.String,
    state: Schema.Literals(["OPEN", "CLOSED", "MERGED"]),
    isDraft: Schema.Boolean,
    author: Schema.Struct({ login: Schema.String }),
    headRefOid: Schema.String,
    baseRefOid: Schema.String,
  }),
)

const Posted = Schema.fromJsonString(Schema.Struct({ html_url: Schema.String }))

/** What GitHub says when it refuses a review. */
const Refused = Schema.fromJsonString(
  Schema.Struct({
    message: Schema.String,
    errors: Schema.optional(Schema.Array(Schema.Unknown)),
  }),
)

/** Reads a pull request and fetches its commits, without touching the user's branches or files. */
export const load = Effect.fn("ReviewGraphPull.load")(function* (
  proc: AppProcess.Interface,
  input: { readonly directory: string; readonly pull: string },
) {
  const pull = yield* view(proc, input)
  const git = (args: string[]) => command(proc, input.directory, "git", args)
  const has = (id: string) =>
    git(["cat-file", "-e", `${id}^{commit}`]).pipe(Effect.map((result) => result.exitCode === 0))
  const missing = !(yield* has(pull.head)) || !(yield* has(pull.target))
  if (missing) {
    const fetched = yield* git([
      // Private repositories need a login. gh has one, so git does not have to ask for another.
      "-c",
      "credential.https://github.com.helper=",
      "-c",
      "credential.https://github.com.helper=!gh auth git-credential",
      "fetch",
      "--quiet",
      "--no-tags",
      "--no-write-fetch-head",
      `https://github.com/${pull.repo}.git`,
      pull.head,
      pull.target,
    ])
    if (fetched.exitCode !== 0) return yield* new PullError({ message: `Could not fetch it: ${fetched.stderr}` })
  }
  const base = yield* git(["merge-base", pull.target, pull.head])
  if (base.exitCode !== 0)
    return yield* new PullError({ message: "Could not find where this pull request branched off" })
  const current = yield* git(["rev-parse", "HEAD"])
  const push = yield* command(proc, input.directory, "gh", ["api", `repos/${pull.repo}`, "--jq", ".permissions.push"])
  const { target, ...info } = pull
  return {
    ...info,
    base: base.stdout,
    canWrite: push.exitCode === 0 && push.stdout === "true",
    checkedOut: current.stdout === pull.head,
  } satisfies ReviewGraph.Pull
})

/** Posts the review as it was shown, or refuses when what it was shown for is no longer true. */
export const submit = Effect.fn("ReviewGraphPull.submit")(function* (
  proc: AppProcess.Interface,
  input: ReviewGraph.PullReview & { readonly directory: string },
) {
  const pull = yield* view(proc, input)
  if (pull.head !== input.head)
    return yield* new PullError({ message: "New commits were pushed to this pull request. Reload to review them." })
  if (pull.account !== input.account)
    return yield* new PullError({
      message: `gh is now signed in as ${pull.account}, not ${input.account}. Reload to check before posting.`,
    })
  const result = yield* command(
    proc,
    input.directory,
    "gh",
    ["api", "--method", "POST", `repos/${pull.repo}/pulls/${pull.number}/reviews`, "--input", "-"],
    JSON.stringify({
      commit_id: input.head,
      event: { approve: "APPROVE", request_changes: "REQUEST_CHANGES", comment: "COMMENT" }[input.event],
      body: input.body,
      comments: input.comments,
    }),
  )
  if (result.exitCode !== 0) {
    const refused = Schema.decodeUnknownOption(Refused)(result.stdout)
    const details =
      refused._tag === "Some"
        ? [
            refused.value.message,
            ...(refused.value.errors ?? []).map((error) => (typeof error === "string" ? error : JSON.stringify(error))),
          ].join(". ")
        : result.stderr
    if (details.includes("without explicit repository access"))
      return yield* new PullError({
        message: `Not posted. ${pull.repo} only lets people it has given access approve or request changes, and ${input.account} is not one of them.`,
      })
    return yield* new PullError({ message: `Not posted. GitHub did not accept the review: ${details}` })
  }
  const posted = yield* Schema.decodeUnknownEffect(Posted)(result.stdout).pipe(
    Effect.mapError(() => new PullError({ message: "Posted, but GitHub's answer could not be read" })),
  )
  return { url: posted.html_url }
})

const view = Effect.fnUntraced(function* (
  proc: AppProcess.Interface,
  input: { readonly directory: string; readonly pull: string },
) {
  const [shown, user] = yield* Effect.all(
    [
      command(proc, input.directory, "gh", [
        "pr",
        "view",
        input.pull,
        "--json",
        "number,title,url,state,isDraft,author,headRefOid,baseRefOid",
      ]),
      command(proc, input.directory, "gh", ["api", "user", "--jq", ".login"]),
    ],
    { concurrency: 2 },
  )
  if (shown.exitCode !== 0 && shown.stderr.includes("Could not resolve to a PullRequest")) {
    if (!/^\d+$/.test(input.pull)) return yield* new PullError({ message: `There is no pull request at ${input.pull}` })
    // A bare number is looked up in the repository gh picks, which may not be the one the user has in mind.
    const repo = yield* command(proc, input.directory, "gh", [
      "repo",
      "view",
      "--json",
      "nameWithOwner",
      "--jq",
      ".nameWithOwner",
    ])
    return yield* new PullError({
      message: `${repo.stdout || "This repository"} has no pull request #${input.pull}. For another repository, use the pull request's full address: /review-graph https://github.com/owner/repo/pull/123`,
    })
  }
  if (shown.exitCode !== 0) return yield* new PullError({ message: shown.stderr || "gh could not read it" })
  if (user.exitCode !== 0) return yield* new PullError({ message: user.stderr || "gh is not signed in" })
  const pull = yield* Schema.decodeUnknownEffect(View)(shown.stdout).pipe(
    Effect.mapError(() => new PullError({ message: "Could not read gh's answer. Try updating gh." })),
  )
  const repo = pull.url.match(/^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/pull\/\d+$/)?.[1]
  if (!repo) return yield* new PullError({ message: "Only pull requests on github.com are supported" })
  return {
    number: pull.number,
    title: pull.title,
    url: pull.url,
    repo,
    state: pull.state,
    draft: pull.isDraft,
    author: pull.author.login,
    account: user.stdout,
    head: pull.headRefOid,
    target: pull.baseRefOid,
  }
})

const command = (proc: AppProcess.Interface, cwd: string, name: "gh" | "git", args: string[], stdin?: string) =>
  proc
    .run(
      ChildProcess.make(name, args, {
        cwd,
        // Nobody is there to answer a question from either.
        env: { GH_PROMPT_DISABLED: "1", GIT_TERMINAL_PROMPT: "0", NO_COLOR: "1" },
        extendEnv: true,
        ...(stdin === undefined ? { stdin: "ignore" as const } : {}),
      }),
      { timeout: "2 minutes", ...(stdin === undefined ? {} : { stdin }) },
    )
    .pipe(
      Effect.map((result) => ({
        exitCode: result.exitCode,
        stdout: result.stdout.toString("utf8").trim(),
        stderr: result.stderr.toString("utf8").trim(),
      })),
      Effect.mapError(
        (error) =>
          new PullError({
            message: String(error.cause).includes("ENOENT")
              ? `${name} was not found. Pull requests need the GitHub CLI: install gh, then run gh auth login.`
              : `${name} did not finish: ${error.message}`,
          }),
      ),
    )
