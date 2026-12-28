export * as ReviewGraphReasons from "./reasons.js"

import path from "node:path"
import { and, desc, eq, lte, sql } from "drizzle-orm"
import { Effect, Option, Schema } from "effect"
import type { Project } from "@opencode/schema/project"
import type { ReviewGraph } from "@opencode/schema/review-graph"
import type { Database } from "../database/database.js"
import { SessionMessageTable, SessionPartTable, SessionTable } from "../session/sql.js"
import { ChangeReason } from "../tool/plugin/change-reason.js"

// Newest first, so a long history loses its oldest edits.
const MAX_CALLS = 2000

export interface Edit {
  readonly file: string
  readonly patch: string
  /** The same object on every file one call changed for one reason. */
  readonly reason: Omit<ReviewGraph.Reason, "rows">
}

// The direct edit tools and Code Mode's execute call both list their diffs under `files`.
const decodeCall = Schema.decodeUnknownOption(
  Schema.Struct({
    state: Schema.Struct({ metadata: Schema.Struct({ files: Schema.Array(Schema.Unknown) }) }),
  }),
)
const decodeFile = Schema.decodeUnknownOption(
  Schema.Struct({ file: Schema.String, patch: Schema.String, reason: ChangeReason.Info }),
)

/** The project's explained edits, newest first. Reads what the tools saved with their results. */
export const list = Effect.fn("ReviewGraphReasons.list")(function* (
  db: Database.Service["Service"]["db"],
  projectID: Project.ID,
) {
  const calls = yield* db
    .select({
      callID: SessionPartTable.call_id,
      data: SessionPartTable.data,
      time: SessionPartTable.time_created,
      seq: SessionMessageTable.seq,
      sessionID: SessionTable.id,
      parentID: SessionTable.parent_id,
      directory: SessionTable.directory,
      started: SessionTable.time_created,
    })
    .from(SessionPartTable)
    .innerJoin(SessionTable, eq(SessionTable.id, SessionPartTable.session_id))
    .innerJoin(SessionMessageTable, eq(SessionMessageTable.id, SessionPartTable.message_id))
    .where(
      and(
        eq(SessionTable.project_id, projectID),
        eq(SessionPartTable.type, "tool"),
        // Cheap enough to skip decoding every other tool call.
        sql`instr(${SessionPartTable.data}, '"reason":{"request":') > 0`,
      ),
    )
    .orderBy(desc(SessionPartTable.time_created), desc(SessionMessageTable.seq), desc(SessionPartTable.ordinal))
    .limit(MAX_CALLS)
    .all()
    .pipe(Effect.orDie)

  const prompts = new Map<string, string | undefined>()
  const lastPrompt = Effect.fnUntraced(function* (call: (typeof calls)[number]) {
    const key = `${call.sessionID}:${call.seq}`
    if (prompts.has(key)) return prompts.get(key)
    const text = yield* promptBefore(db, call)
    prompts.set(key, text)
    return text
  })

  // A fork copies its parent's messages, so one call can be stored twice. The original comes last.
  const unique = [...new Map(calls.map((call, index) => [call.callID ?? index, call])).values()]
  const edits = yield* Effect.forEach(unique, (call) =>
    Effect.gen(function* () {
      const files = Option.match(decodeCall(call.data), {
        onNone: () => [],
        onSome: (part) => part.state.metadata.files.flatMap((file) => Option.toArray(decodeFile(file))),
      })
      if (files.length === 0) return []
      const prompt = yield* lastPrompt(call)
      return [...Map.groupBy(files, (file) => JSON.stringify(file.reason)).values()]
        .flatMap((group) => {
          const reason = {
            ...group[0].reason,
            ...(prompt === undefined ? {} : { prompt }),
            sessionID: call.sessionID,
            time: call.time,
          }
          return group.map((file) => ({
            file: path.resolve(call.directory, file.file).replaceAll("\\", "/"),
            patch: file.patch,
            reason,
          }))
        })
        .toReversed()
    }),
  )
  return edits.flat()
})

/** What the user last wrote before a call. A subagent's own prompt comes from its parent, so look there instead. */
const promptBefore = Effect.fnUntraced(function* (
  db: Database.Service["Service"]["db"],
  call: {
    readonly sessionID: typeof SessionTable.$inferSelect.id
    readonly parentID: typeof SessionTable.$inferSelect.parent_id
    readonly started: number
    readonly seq: number
  },
) {
  const find = (condition: ReturnType<typeof and>) =>
    db
      .select({ text: sql<string | null>`json_extract(${SessionMessageTable.data}, '$.text')` })
      .from(SessionMessageTable)
      .where(and(eq(SessionMessageTable.type, "user"), condition))
      .orderBy(desc(SessionMessageTable.seq))
      .limit(1)
      .get()
      .pipe(Effect.orDie)

  if (!call.parentID) {
    const own = yield* find(
      and(eq(SessionMessageTable.session_id, call.sessionID), lte(SessionMessageTable.seq, call.seq)),
    )
    return own?.text ?? undefined
  }
  let session = { id: call.parentID, started: call.started }
  while (true) {
    const parent = yield* db
      .select({ parentID: SessionTable.parent_id, started: SessionTable.time_created })
      .from(SessionTable)
      .where(eq(SessionTable.id, session.id))
      .get()
      .pipe(Effect.orDie)
    if (!parent?.parentID) break
    session = { id: parent.parentID, started: parent.started }
  }
  const asked = yield* find(
    and(eq(SessionMessageTable.session_id, session.id), lte(SessionMessageTable.time_created, session.started)),
  )
  return asked?.text ?? undefined
})

/**
 * Puts each edit on the rows holding its lines. `since` is when the base commit was made: a line that is gone from the
 * diff can only be traced through edits made after it.
 */
export function match(rows: ReadonlyArray<ReviewGraph.Row>, edits: ReadonlyArray<Edit>, since: number) {
  const found = new Map<Edit["reason"], Set<string>>()
  const explained = new Map<string, Set<string>>()

  for (const [file, owned] of Map.groupBy(rows, (row) => row.file)) {
    const lines = new Map(owned.map((row) => [row.id, changedLines(row.patch)]))
    const inDiff = index(lines)
    // Lines a later edit took away again, by the row that edit belongs to.
    const replaced = new Map<string, Set<string>>()

    for (const edit of edits.filter((item) => item.file.endsWith(`/${file}`))) {
      const changed = changedLines(edit.patch)
      const direct = best(changed, inDiff)
      const owners = direct.length || edit.reason.time < since ? direct : best(changed, replaced)
      for (const row of owners) {
        found.set(edit.reason, (found.get(edit.reason) ?? new Set()).add(row))
        const covered = explained.get(row) ?? new Set<string>()
        changed.forEach((line) => covered.add(line))
        explained.set(row, covered)
        for (const line of changed) {
          if (line[0] !== "-") continue
          const added = `+${line.slice(1)}`
          replaced.set(added, (replaced.get(added) ?? new Set()).add(row))
        }
      }
    }
  }

  return {
    // `edits` are newest first.
    reasons: [...new Set(edits.map((edit) => edit.reason))].toReversed().flatMap((reason): ReviewGraph.Reason[] => {
      const owners = found.get(reason)
      return owners ? [{ ...reason, rows: [...owners] }] : []
    }),
    rows: rows.map((row) => {
      const covered = explained.get(row.id)
      if (!covered) return row
      return { ...row, unexplained: changedLines(row.patch).filter((line) => !covered.has(line)).length }
    }),
  }
}

/** The rows whose lines an edit wrote. Lines in one row only decide; shared ones, such as `return`, are a fallback. */
function best(changed: ReadonlyArray<string>, rows: ReadonlyMap<string, ReadonlySet<string>>) {
  const found = changed.flatMap((line) => rows.get(line) ?? [])
  const certain = found.filter((item) => item.size === 1)
  return [...new Set((certain.length ? certain : found).flatMap((item) => [...item]))]
}

function index(lines: ReadonlyMap<string, ReadonlyArray<string>>) {
  const result = new Map<string, Set<string>>()
  for (const [row, owned] of lines) for (const line of owned) result.set(line, (result.get(line) ?? new Set()).add(row))
  return result
}

/** Added and removed lines without their indentation, which `patch` trims. Lines of punctuation say nothing. */
function changedLines(patch: string) {
  const lines = patch.split("\n")
  // The file header before the first hunk also starts with + and -.
  return lines.slice(lines.findIndex((line) => line.startsWith("@@"))).flatMap((line) => {
    const text = line.slice(1).trim()
    return (line[0] === "+" || line[0] === "-") && /[\p{L}\p{N}]/u.test(text) ? [line[0] + text] : []
  })
}
