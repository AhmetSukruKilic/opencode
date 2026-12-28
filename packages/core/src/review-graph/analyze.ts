export * as ReviewGraphAnalyze from "./analyze.js"

import type { ReviewGraph } from "@opencode/schema/review-graph"
import { ReviewGraphServices, type Reader, type Service } from "./services.js"
import { analyzeRange, titleOf } from "./vendor/analyze.js"
import { Repo, resolveRange, type Hunk, type Range } from "./vendor/git.js"
import { TEST_DIR, type Analysis, type ChangeNode } from "./vendor/graph.js"
import { languageOf } from "./vendor/languages/index.js"
import { slicesOf } from "./vendor/render.js"
import { Resolver } from "./vendor/resolve.js"

export interface Input {
  readonly directory: string
  /** Compared with its first parent. Omitted for uncommitted changes. */
  readonly commit?: string
  /** Compared with instead of the parent, for a range of commits. */
  readonly base?: string
}

// Git's empty tree, the base of a commit that has no parent.
const EMPTY_TREE = "4b825dc642cb6eb9a060e54bf8d69288fbee4904"
const MAX_SEARCHED_FILES = 1000

type SideName = "base" | "head"

interface Line {
  readonly hunk: number
  readonly index: number
  readonly side: SideName
  readonly number: number
  readonly text: string
}

interface Draft {
  readonly id: string
  readonly name: string
  readonly node: ChangeNode
  readonly lines: Line[]
}

export interface Graph extends Omit<ReviewGraph.Info, "reasons"> {
  /** When the commit the change is compared with was made, in milliseconds. */
  readonly since: number
}

export async function graph(input: Input): Promise<Graph> {
  const change = await load(input, false)
  const { repo, range } = change
  return {
    root: repo.root,
    title: titleOf(repo, range),
    rows: rowsOf(change),
    edges: edgesOf(change),
    unlisted: unlistedOf(change),
    // The empty tree has no date.
    since: Number(repo.tryRun(["show", "-s", "--format=%ct", `${range.base}^{commit}`]) ?? 0) * 1000,
  }
}

const MAX_FILE_CHARS = 2_000_000

export async function file(input: Input & { readonly path: string }): Promise<ReviewGraph.File> {
  const { repo, range, analysis, drafts } = await load(input, false)
  const owned = drafts.filter((draft) => draft.node.file === input.path)
  // Only files in the change, so this cannot be used to read any other.
  if (!owned.length) throw new Error(`Not part of this change: ${input.path}`)
  const text = repo.read(range.head, input.path) ?? ""
  if (text.length > MAX_FILE_CHARS) throw new Error("This file is too large to show whole")
  if (text.includes("\0")) throw new Error("This file is not text")

  const rows = new Map(
    owned.flatMap((draft) => draft.lines.map((line) => [`${line.hunk}:${line.index}`, draft.id] as const)),
  )
  const hunks = [...new Set(owned.flatMap((draft) => draft.lines.map((line) => line.hunk)))]
    .map((id) => analysis.hunks.get(id)!)
    .toSorted((a, b) => a.newStart - b.newStart)
  const source = text === "" ? [] : text.replace(/\n$/, "").split("\n")
  const result: ReviewGraph.File["lines"][number][] = []
  const same = (from: number, to: number) =>
    source.slice(from, to).forEach((line) => result.push({ status: "same", text: line }))
  let at = 0
  for (const hunk of hunks) {
    const changed = numberLines(hunk).flatMap((line) => line ?? [])
    const added = changed.filter((line) => line.side === "head").length
    // Git places a hunk that only removes lines after line `newStart`, and any other one at it.
    const start = added ? hunk.newStart - 1 : hunk.newStart
    same(at, start)
    for (const line of changed) {
      const row = rows.get(`${hunk.id}:${line.index}`)
      result.push({
        status: line.side === "head" ? "added" : "removed",
        text: line.text,
        ...(row === undefined ? {} : { row }),
      })
    }
    at = start + added
  }
  same(at, source.length)
  return { lines: result }
}

const COMMITS = 30
// GitHub lists no more than this for a pull request either.
const RANGE_COMMITS = 250

/** The commits made before `commit`, or the latest ones, newest first. */
export function commits(input: Input): ReviewGraph.Commit[] {
  const repo = Repo.open(input.directory)
  const after = !input.commit
    ? ["HEAD"]
    : input.base
      ? [`${input.base}..${input.commit}`]
      : ["--skip=1", `${input.commit}^{commit}`]
  // A repository without commits has no HEAD to list.
  const log = repo.tryRun([
    "log",
    "-n",
    String(input.base ? RANGE_COMMITS : COMMITS),
    "--format=%H%x00%ct%x00%s",
    ...after,
    "--",
  ])
  return (log ?? "")
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [id, time, title] = line.split("\0")
      return { id, title, time: Number(time) * 1000 }
    })
}

/** Slower than the graph: it searches the rest of the repository. */
export async function uses(input: Input): Promise<ReviewGraph.Uses> {
  const change = await load(input, true)
  const imported = [...(change.analysis.outside?.uses ?? [])].flatMap(([row, found]) =>
    found.map((use) => ({
      row,
      file: use.path,
      line: use.line,
      ...(use.within ? { within: use.within } : {}),
      code: use.code,
    })),
  )
  const services = serviceUses(change)
  const ids = new Set(change.drafts.map((draft) => draft.id))
  return {
    capped: (change.analysis.outside?.capped ?? false) || services.capped,
    uses: [...imported, ...services.uses].filter((use) => ids.has(use.row)),
  }
}

type Change = Awaited<ReturnType<typeof load>>

async function load(input: Input, search: boolean) {
  const repo = Repo.open(input.directory)
  const range = rangeOf(repo, input)
  const analysis = await analyzeRange(repo, range, search ? {} : { findFiles: undefined })
  const reader = (rev: string | null) => {
    const read = (path: string) => repo.read(rev, path)
    return ReviewGraphServices.make(new Resolver(repo.listFiles(rev), read), read)
  }
  const readers = { base: reader(range.base), head: reader(range.head) }
  const oldPaths = new Map(
    analysis.files.map((file) => [
      file.path,
      file.status === "renamed" ? previousPath(repo, range, file.path) : file.path,
    ]),
  )
  const pathOn = (side: SideName, file: string) => (side === "head" ? file : (oldPaths.get(file) ?? file))
  const drafts = analysis.order.flatMap(({ node }) => split(analysis, node, readers, pathOn))
  return { repo, range, analysis, readers, pathOn, drafts: withContainers(analysis, drafts) }
}

/** Gives each named function inside a changed declaration its own row, so a service layer is not one block. */
function split(
  analysis: Analysis,
  node: ChangeNode,
  readers: Record<SideName, Reader>,
  pathOn: (side: SideName, file: string) => string,
): Draft[] {
  const lines = [...node.slices].flatMap(([hunk, indexes]) => {
    const numbered = numberLines(analysis.hunks.get(hunk)!)
    return indexes.flatMap((index) => numbered[index] ?? [])
  })
  const groups = Map.groupBy(lines, (line) => {
    if (!node.code) return node.symbol
    const unit = readers[line.side].unitAt(pathOn(line.side, node.file), line.number)
    return unit?.top === node.symbol ? unit.name : node.symbol
  })
  return [...groups].map(([name, owned]) => ({ id: `${node.file}#${name}`, name, node, lines: owned }))
}

/** Keeps a row for a split declaration that another change uses, even when all its changes moved to inner rows. */
function withContainers(analysis: Analysis, drafts: Draft[]) {
  const ids = new Set(drafts.map((draft) => draft.id))
  const used = new Set(analysis.order.flatMap(({ node }) => [...node.deps.keys()]))
  return [
    ...drafts,
    ...analysis.order.flatMap(({ node }) =>
      used.has(node.id) && !ids.has(node.id) ? [{ id: node.id, name: node.symbol, node, lines: [] }] : [],
    ),
  ]
}

function rowsOf(change: Change): ReviewGraph.Row[] {
  const { analysis, drafts, repo, range, pathOn } = change
  const files = new Map(analysis.files.map((file) => [file.path, file.status]))
  const declared = new Map<string, boolean>()

  // The diff cannot tell a new function from one that only gained lines, so look for it on the other side.
  const existsOn = (side: SideName, draft: Draft) => {
    const key = `${side}:${draft.id}`
    const known = declared.get(key)
    if (known !== undefined) return known
    const path = pathOn(side, draft.node.file)
    const text = repo.read(side === "base" ? range.base : range.head, path)
    const found =
      text !== null &&
      (draft.name === draft.node.symbol
        ? !!languageOf(path)
            ?.analyze(path, text, false)
            .decls.some((item) => item.name === draft.name)
        : change.readers[side].hasUnit(path, draft.name))
    declared.set(key, found)
    return found
  }
  const status = (draft: Draft): ReviewGraph.Status => {
    const file = files.get(draft.node.file)
    if (file === "added" || file === "deleted") return file === "added" ? "added" : "removed"
    if (!draft.node.code || draft.node.kind === "module") return "modified"
    if (!existsOn("head", draft)) return "removed"
    return existsOn("base", draft) ? "modified" : "added"
  }

  return drafts.map((draft) => ({
    id: draft.id,
    file: draft.node.file,
    name: draft.name,
    kind: draft.node.kind,
    status: status(draft),
    test: draft.node.test,
    additions: draft.lines.filter((line) => line.side === "head").length,
    deletions: draft.lines.filter((line) => line.side === "base").length,
    patch: patchOf(analysis, draft),
  }))
}

function patchOf(analysis: Analysis, draft: Draft) {
  const slices = new Map(
    [...Map.groupBy(draft.lines, (line) => line.hunk)].map(([hunk, lines]) => [hunk, lines.map((line) => line.index)]),
  )
  return slicesOf(analysis, { index: 0, node: { ...draft.node, hunks: [...slices.keys()], slices } }, new Set())
    .flatMap((slice) => [slice.header, ...slice.lines])
    .join("\n")
}

function unlistedOf({ repo, range, drafts }: Change) {
  const listed = new Set(drafts.map((draft) => draft.node.file))
  const names = repo.run(["diff", "--name-only", "-z", "-M", range.base, ...(range.head ? [range.head] : [])])
  return [...new Set([...names.split("\0"), ...(range.untracked ?? [])])].filter((name) => name && !listed.has(name))
}

function edgesOf(change: Change): ReviewGraph.Edge[] {
  const { analysis, drafts, readers, pathOn } = change
  const rows = new Map(drafts.map((draft) => [draft.id, draft]))
  const byNode = Map.groupBy(drafts, (draft) => draft.node.id)
  const found = new Map<string, ReviewGraph.Edge>()
  const add = (from: string, to: string, via: ReviewGraph.Edge["via"]) => {
    const source = rows.get(from)
    const target = rows.get(to)
    if (!source || !target || from === to || found.has(`${from}\0${to}`)) return
    // Real code never uses a test's stand-in, though both implement the same service.
    if (target.node.test && !source.node.test) return
    found.set(`${from}\0${to}`, { from, to, via })
  }

  for (const { node } of analysis.order)
    for (const [to, names] of node.deps) {
      const parts = byNode.get(node.id) ?? []
      const words = [...names].map((name) => name.split(".").at(-1)!)
      const naming = parts.filter((part) => part.lines.some((line) => words.some((word) => hasWord(line.text, word))))
      for (const part of naming.length ? naming : parts) add(part.id, to, "import")
    }

  for (const side of ["base", "head"] as const) {
    const reader = readers[side]
    const rowAt = new Map(
      drafts.flatMap((draft) =>
        draft.lines.filter((line) => line.side === side).map((line) => [`${draft.node.file}:${line.number}`, draft.id]),
      ),
    )
    const files = Map.groupBy(
      drafts.filter((draft) => draft.node.code),
      (draft) => draft.node.file,
    )
    const implemented = Map.groupBy(implementationsOf(change, side), (item) => keyOf(item.service, item.method))
    for (const [file, owned] of files) {
      const path = pathOn(side, file)
      const lines = new Set(
        owned.flatMap((draft) => draft.lines.flatMap((line) => (line.side === side ? line.number : []))),
      )
      for (const use of reader.uses(path)) {
        const from = rowAt.get(`${file}:${use.line}`)
        if (from) implemented.get(keyOf(use.service, use.method))?.forEach((item) => add(from, item.row, "service"))
      }
      for (const use of reader.localUses(path, lines)) {
        const from = rowAt.get(`${file}:${use.line}`)
        if (from) add(from, `${file}#${use.unit.name}`, "import")
      }
    }
  }
  return [...found.values()]
}

/** Changed rows that implement a service method. */
function implementationsOf(change: Change, side: SideName) {
  const rows = new Set(change.drafts.map((draft) => draft.id))
  // A method wired up in place, as in `Service.of({ connect: other.connect })`, has no function of its own.
  const inPlace = new Map(
    change.drafts.flatMap((draft) =>
      draft.lines.flatMap((line) =>
        line.side === side ? [[`${draft.node.file}:${line.number}`, draft.id] as const] : [],
      ),
    ),
  )
  const files = new Set(change.drafts.flatMap((draft) => (draft.node.code ? [draft.node.file] : [])))
  return [...files].flatMap((file) => {
    const path = change.pathOn(side, file)
    return change.readers[side].implementations(path).flatMap((item) => {
      const unit = change.readers[side].unitAt(path, item.line)
      const named = unit && `${file}#${unit.name}`
      const row = named && rows.has(named) ? named : inPlace.get(`${file}:${item.line}`)
      return row ? [{ service: item.service, method: item.method, row }] : []
    })
  })
}

function serviceUses(change: Change) {
  const { repo, range, readers } = change
  const targets = implementationsOf(change, "head").filter((item) => !TEST_DIR.test(item.row))
  if (!targets.length) return { uses: [], capped: false }
  const byMethod = Map.groupBy(targets, (item) => keyOf(item.service, item.method))
  const changed = new Set(
    change.drafts.flatMap((draft) =>
      draft.lines.flatMap((line) => (line.side === "head" ? `${draft.node.file}:${line.number}` : [])),
    ),
  )
  const extensions = [".ts", ".tsx"]
  const mentions = new Set(repo.filesWith(range.head, ["Service", "Interface"], extensions))
  const files = repo
    .filesWith(range.head, [...new Set(targets.map((item) => item.method))], extensions)
    .filter((file) => mentions.has(file))
  return {
    capped: files.length > MAX_SEARCHED_FILES,
    uses: files.slice(0, MAX_SEARCHED_FILES).flatMap((file) => {
      const text = (repo.read(range.head, file) ?? "").split("\n")
      return readers.head.uses(file).flatMap((use) => {
        if (changed.has(`${file}:${use.line}`)) return []
        const within = readers.head.unitAt(file, use.line)?.name
        return (byMethod.get(keyOf(use.service, use.method)) ?? []).map((item) => ({
          row: item.row,
          file,
          line: use.line,
          ...(within ? { within } : {}),
          code: (text[use.line - 1] ?? "").trim(),
        }))
      })
    }),
  }
}

const keyOf = (service: Service, method: string) => `${service.file}#${service.name}.${method}`

const hasWord = (text: string, word: string) => new Set<string>(text.match(/[\w$]+/g)).has(word)

/** The file line each hunk line sits on. Hunks have no context lines, only additions and deletions. */
function numberLines(hunk: Hunk): (Line | undefined)[] {
  const next = { base: hunk.oldStart, head: hunk.newStart }
  return hunk.lines.map((text, index) => {
    const side = text[0] === "+" ? "head" : text[0] === "-" ? "base" : undefined
    return side && { hunk: hunk.id, index, side, number: next[side]++, text: text.slice(1) }
  })
}

function previousPath(repo: Repo, range: Range, path: string) {
  const args = ["diff", "--name-status", "-z", "-M", "--diff-filter=R", range.base, ...(range.head ? [range.head] : [])]
  const fields = (repo.tryRun(args) ?? "").split("\0")
  const at = fields.findIndex((field, index) => index % 3 === 2 && field === path)
  return at === -1 ? path : fields[at - 1]
}

function rangeOf(repo: Repo, { commit, base }: Input): Range {
  if (commit === undefined) return { ...resolveRange(repo, undefined, true), untracked: repo.untracked() }
  const head = repo.revParse(commit)
  if (!head) throw new Error(`Unknown commit: ${commit}`)
  const from = repo.revParse(base ?? `${head}^1`)
  if (base !== undefined && !from) throw new Error(`Unknown commit: ${base}`)
  return { base: from ?? EMPTY_TREE, head, label: head.slice(0, 10) }
}
