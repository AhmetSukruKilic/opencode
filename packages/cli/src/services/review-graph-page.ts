export * as ReviewGraphPage from "./review-graph-page"

// Plain strings, so the Bun and Node builds both inline them. The page holds no repository data; the script fetches it
// after signing in, and only ever inserts it as text.

export const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Review graph</title>
<style>
:root { color-scheme: light dark;
  --bg: light-dark(#f7f7f5, #121212); --card: light-dark(#fff, #1c1c1c); --line: light-dark(#dcdcd8, #363636);
  --edge: light-dark(#b9b9b3, #555); --text: light-dark(#1b1b19, #ededeb); --muted: light-dark(#63635e, #a1a19b);
  --add: light-dark(#116d43, #4cc38a); --add-bg: light-dark(#e6f6ed, #12291d);
  --del: light-dark(#c62a2f, #ff7b7f); --del-bg: light-dark(#fdeceb, #331817); --focus: light-dark(#0b62c4, #6cb6ff); }
* { box-sizing: border-box; }
[hidden] { display: none !important; }
body { margin: 0; height: 100vh; display: grid; grid-template: auto auto minmax(0, 1fr) / minmax(0, 1fr) clamp(280px, var(--side, 38%), calc(100% - 200px));
  background: var(--bg); color: var(--text); font: 14px/1.5 system-ui, sans-serif; }
body.wide { grid-template-columns: minmax(0, 1fr) clamp(280px, var(--side, 62%), calc(100% - 200px)); }
body.alone { grid-template-columns: minmax(0, 1fr); }
body.alone aside, body.alone #divider { display: none; }
#graph { grid-area: 3 / 1; } aside, #divider { grid-area: 3 / 2; }
#divider { z-index: 1; width: 12px; margin-left: -6px; cursor: col-resize; touch-action: none; }
#divider::after { content: ""; display: block; width: 3px; height: 100%; margin: 0 auto; }
#divider:hover::after, #divider:focus-visible::after, #divider.dragging::after { background: var(--focus); }
#divider:focus { outline: none; }
body:has(#divider.dragging) { cursor: col-resize; user-select: none; }
header { grid-column: 1 / -1; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 20px; padding: 12px 24px;
  border-bottom: 1px solid var(--line); background: var(--card); }
h1 { margin: 0; font-size: 16px; }
header label { margin-left: auto; }
.muted { color: var(--muted); }
#graph { overflow: auto; }
#cards { position: relative; display: flex; align-items: flex-start; gap: 80px; padding: 24px; width: max-content; min-width: 100%; }
.column { position: relative; display: flex; flex-direction: column; gap: 20px; width: 280px; }
.card { background: var(--card); border: 1px solid var(--line); border-radius: 8px; overflow: hidden; }
.card h2 { display: flex; align-items: flex-start; margin: 0; font-size: 13px; }
.close, aside .close { flex: none; width: 32px; height: 32px; padding: 0; border: 0; border-radius: 6px; background: none; color: var(--muted); font: 20px/1 system-ui, sans-serif; text-align: center; cursor: pointer; }
aside .close { float: right; margin: -6px -8px 0 8px; }
.close:hover { background: color-mix(in srgb, var(--focus) 10%, transparent); color: var(--text); }
.close:focus-visible { outline: 2px solid var(--focus); outline-offset: -2px; }
.file { display: block; width: 100%; padding: 9px 12px; border: 0; background: none; color: inherit; font: inherit;
  text-align: left; overflow-wrap: anywhere; cursor: pointer; }
.file:hover { background: color-mix(in srgb, var(--focus) 7%, transparent); }
.file:focus-visible { outline: 2px solid var(--focus); outline-offset: -2px; }
.file span { font-size: 12px; font-weight: 400; }
.file > span { display: block; }
.group { margin: 0 24px 24px; border: 0; }
.group > summary { padding: 8px 0; font-weight: 600; }
.group > div { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); align-items: start; gap: 12px; }
#all, #submit-review { padding: 3px 12px; border: 1px solid var(--line); border-radius: 6px; background: none; color: var(--focus); font: inherit; cursor: pointer; }
#all:focus-visible, #submit-review:focus-visible { outline: 2px solid var(--focus); }
.row { display: flex; justify-content: space-between; gap: 12px; width: 100%; padding: 5px 12px; border: 0; border-top: 1px solid var(--line); background: none;
  color: inherit; font: inherit; text-align: left; cursor: pointer; }
.row:hover { background: color-mix(in srgb, var(--focus) 7%, transparent); }
.row[aria-pressed=true] { background: color-mix(in srgb, var(--focus) 16%, transparent); }
.row:focus-visible { outline: 2px solid var(--focus); outline-offset: -2px; }
.quiet:not(.card), .card.quiet > * { opacity: .35; }
#commits { grid-column: 1 / -1; display: flex; gap: 6px; padding: 8px 24px; overflow-x: auto; border-bottom: 1px solid var(--line); background: var(--card); }
#commits:empty { display: none; }
#commits button, .actions button { flex: none; padding: 4px 12px; border: 1px solid var(--line); border-radius: 6px; background: none; color: inherit; font: inherit; cursor: pointer; }
#commits button { max-width: 240px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
#commits button[aria-current], .actions button[aria-pressed=true] { border-color: var(--focus); background: color-mix(in srgb, var(--focus) 14%, transparent); }
#commits button:focus-visible, .actions button:focus-visible, textarea:focus-visible { outline: 2px solid var(--focus); }
.actions { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0; }
.actions button:disabled { opacity: .5; cursor: default; }
form { margin: 12px 0; }
textarea { display: block; width: 100%; min-height: 72px; margin-top: 4px; padding: 8px; border: 1px solid var(--line); border-radius: 6px; background: var(--bg); color: inherit; font: inherit; }
.note { margin: 12px 0; padding: 8px 12px; border: 1px solid var(--line); border-radius: 6px; white-space: pre-wrap; overflow-wrap: anywhere; }
fieldset { display: flex; flex-wrap: wrap; gap: 4px 20px; margin: 12px 0; padding: 0; border: 0; }
#detail, #review { flex: 1; min-height: 0; overflow: auto; padding: 20px 24px; }
#tabs { display: flex; align-items: center; gap: 4px; padding: 6px 16px 0; border-bottom: 1px solid var(--line); }
#tabs button:not(.close) { min-width: 0; padding: 6px 10px; border-bottom: 2px solid transparent; color: var(--muted); font: inherit; }
#tabs button[aria-pressed=true] { border-color: var(--focus); color: var(--text); }
#tabs button.warn { color: var(--del); }
#tabs .close { margin: 0 0 0 auto; }
#agent { flex: 1; min-height: 0; display: flex; flex-direction: column; }
#log { flex: 1; min-height: 0; overflow: auto; padding: 16px 24px; }
#log:focus-visible { outline: 2px solid var(--focus); outline-offset: -2px; }
#composer { margin: 0; padding: 12px 24px; border-top: 1px solid var(--line); }
#composer textarea { min-height: 42px; max-height: 200px; margin: 0; resize: none; field-sizing: content; }
#composer .actions { align-items: center; margin: 8px 0 0; }
.mine { width: fit-content; max-width: 85%; margin: 16px 0 16px auto; padding: 8px 12px; border-radius: 12px 12px 2px 12px;
  background: color-mix(in srgb, var(--focus) 16%, transparent); white-space: pre-wrap; overflow-wrap: anywhere; }
.theirs { margin: 12px 0; overflow-wrap: anywhere; }
.theirs p { margin: 0 0 8px; white-space: pre-wrap; }
.theirs .item { padding-left: 1.2em; text-indent: -1.2em; margin-bottom: 4px; }
.theirs code { padding: 1px 4px; border-radius: 4px; background: var(--bg); font: 12px ui-monospace, monospace; }
.theirs pre { padding: 8px; border-radius: 6px; background: var(--bg); }
.step { font-size: 12px; color: var(--muted); overflow-wrap: anywhere; }
.request { margin: 12px 0; padding: 12px; border: 1px solid var(--focus); border-radius: 8px; }
.request .actions { margin-bottom: 0; }
.warn { color: var(--del); }
.whole [data-row] { cursor: pointer; }
.whole span::before { content: attr(data-line); display: inline-block; width: 4ch; margin-right: 1ch; color: var(--muted); text-align: right; }
.why { box-shadow: inset 3px 0 var(--focus); }
.name { display: block; font: 13px/1.45 ui-monospace, monospace; overflow-wrap: anywhere; }
.meta { flex: none; font-size: 12px; line-height: 19px; }
.add { color: var(--add); } .del { color: var(--del); }
svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
path { fill: none; stroke: var(--edge); stroke-width: 1.5; }
svg.on path { stroke: var(--focus); stroke-width: 2.5; }
aside { display: flex; flex-direction: column; min-width: 0; min-height: 0; border-left: 1px solid var(--line); background: var(--card); }
aside h2 { margin: 0; font-size: 15px; overflow-wrap: anywhere; }
aside h3 { margin: 24px 0 6px; font-size: 13px; }
pre { display: grid; grid-template-columns: minmax(max-content, 1fr); margin: 12px 0; font: 12px/1.6 ui-monospace, monospace; overflow-x: auto; }
pre span { display: block; padding: 0 8px; white-space: pre; }
pre .add { background: var(--add-bg); } pre .del { background: var(--del-bg); }
aside details { margin-top: 12px; border: 1px solid var(--line); border-left: 3px solid var(--focus); border-radius: 6px; }
summary { padding: 8px 12px; cursor: pointer; overflow-wrap: anywhere; }
summary:focus-visible { outline: 2px solid var(--focus); }
dl { margin: 0; padding: 0 12px 12px; }
dt { margin-top: 10px; font-size: 12px; color: var(--muted); }
dd { margin: 0; max-height: 200px; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; }
aside button { display: block; padding: 3px 0; border: 0; background: none; color: var(--focus); font: 13px ui-monospace, monospace;
  text-align: left; overflow-wrap: anywhere; cursor: pointer; }
aside button:focus-visible { outline: 2px solid var(--focus); }
@media (max-width: 800px) {
  body { grid-template: auto auto minmax(0, 1fr) minmax(0, 1fr) / minmax(0, 1fr); }
  body.wide { grid-template-columns: minmax(0, 1fr); }
  body.alone { grid-template-rows: auto auto minmax(0, 1fr); }
  aside { grid-area: 4 / 1; }
  #divider { display: none; }
  aside { border-left: 0; border-top: 1px solid var(--line); }
}
</style>
</head>
<body class="alone">
<header>
<h1 id="title">Review graph</h1>
<span id="summary" class="muted" role="status">Analyzing the change…</span>
<span id="progress" class="muted"></span>
<button id="all" type="button" hidden>Show all</button>
<button id="submit-review" type="button" hidden>Submit review</button>
<label id="tests" hidden><input type="checkbox" id="show-tests"> Show tests</label>
</header>
<nav id="commits" aria-label="Commits"></nav>
<main id="graph"><div id="cards"></div><div id="groups"></div></main>
<div id="divider" role="separator" tabindex="0" aria-orientation="vertical" aria-label="Side panel width" aria-controls="side" aria-valuemin="15" aria-valuemax="90" title="Drag to resize. Double-click to reset."></div>
<aside id="side" aria-label="Side panel">
<div id="tabs" hidden><button type="button" id="show-detail">Change</button><button type="button" id="show-chat"></button></div>
<div id="detail"></div>
<section id="review" aria-label="Submit review" hidden></section>
<section id="agent" aria-label="Chat with the agent" hidden>
<div id="log" role="log" tabindex="0" aria-label="Messages"></div>
<form id="composer"><textarea id="message" rows="1" aria-label="Message"></textarea>
<div class="actions"><button type="submit" id="send">Send</button><button type="button" id="stop" hidden>Stop</button><span id="chat-status" class="muted" role="status"></span></div></form>
</section>
</aside>
<script src="/review-graph.js"></script>
</body>
</html>`

export const script = String.raw`
const $ = (id) => document.getElementById(id)
const el = (tag, className, text) => {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}
const SVG = "http://www.w3.org/2000/svg"
const TOKEN = "review-graph-token"
const labels = { added: "Added", modified: "Modified", removed: "Removed" }
const titleOf = (row) => row.name === "(file)" ? "Whole file" : row.name === "(module)" ? "Imports and top level" : row.name

const params = new URLSearchParams(location.hash.slice(1))
const pair = params.get("pair")
// The code works once. Drop it from the address, so a reload uses the saved token.
params.delete("pair")
history.replaceState(null, "", location.pathname + "#" + params)
// Opening another change in the same tab only alters the hash, which does not reload the page by itself.
addEventListener("hashchange", () => location.reload())

let uses
// A function, or a file when no function is selected.
let selected
let picked
let whole = false
let graph
const wholeFiles = new Map()

async function signIn() {
  if (pair) {
    const result = await fetch("/auth/connect/" + encodeURIComponent(pair), { headers: { accept: "application/json" } })
    if (result.ok) sessionStorage.setItem(TOKEN, (await result.json()).token)
  }
  return sessionStorage.getItem(TOKEN)
}

let token

async function call(method, path, body) {
  const result = await fetch(path, {
    method,
    headers: {
      ...(token ? { authorization: "Basic " + btoa("opencode:" + token) } : {}),
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body && JSON.stringify(body),
  })
  if (result.status === 401) throw new Error("This link has expired. Run /review-graph again.")
  const text = await result.text()
  const data = text ? JSON.parse(text) : undefined
  if (!result.ok) throw new Error(data?.message || "The server answered with status " + result.status)
  return data
}

function review(part, extra) {
  const query = new URLSearchParams(extra)
  if (params.get("directory")) query.set("location[directory]", params.get("directory"))
  return "/api/experimental/review/" + part + "?" + query
}

/** The pull request under review, from the server. */
let pull

/** Which change is on screen: a commit, a whole pull request, or, with neither, the files on disk. */
function shownChange() {
  if (params.get("commit")) return { commit: params.get("commit") }
  return pull ? { commit: pull.head, base: pull.base } : {}
}
const onDisk = () => !shownChange().commit

async function get(part, extra = shownChange()) {
  return (await call("GET", review(part, extra))).data
}

// A file goes to the right of the files that use it. The visiting set stops files that use each other from looping.
function columnsOf(files, crossing) {
  const users = new Map(files.map((file) => [file, new Set()]))
  for (const [from, to] of crossing) if (users.has(from) && users.has(to)) users.get(to).add(from)
  const depths = new Map()
  const depth = (file, visiting) => {
    if (depths.has(file)) return depths.get(file)
    if (visiting.has(file)) return 0
    const next = new Set(visiting).add(file)
    const value = Math.max(0, ...[...users.get(file)].map((user) => depth(user, next) + 1))
    depths.set(file, value)
    return value
  }
  const columns = []
  for (const file of files) {
    const at = depth(file, new Set())
    columns[at] = (columns[at] || []).concat(file)
  }
  return columns.filter(Boolean)
}

const SMALL = 8
const count = (total, one) => total + " " + one + (total === 1 ? "" : "s")
// Files and groups the user opened or closed, against how they start.
const toggled = new Set()
let small
const isOpen = (file) => toggled.has(file) !== small
const flip = (file) => { if (!toggled.delete(file)) toggled.add(file) }
// What the latest drawing put on screen, for handing focus on after a redraw.
let buttonsNow
let headingsNow

function draw() {
  const showTests = $("show-tests").checked
  const shown = graph.rows.filter((row) => showTests || !row.test)
  const files = Map.groupBy(shown, (row) => row.file)
  const fileOf = new Map(shown.map((row) => [row.id, row.file]))
  if (!fileOf.has(selected)) selected = undefined

  const edges = graph.edges.filter((edge) => fileOf.has(edge.from) && fileOf.has(edge.to))
  const crossing = edges.filter((edge) => fileOf.get(edge.from) !== fileOf.get(edge.to))
  const near = new Set(selected ? [selected] : [])
  for (const edge of edges) if (edge.from === selected || edge.to === selected) near.add(edge.from).add(edge.to)

  // What other files use comes first, close to the lines that lead to it.
  const incoming = new Set(crossing.map((edge) => edge.to))
  const outgoing = new Set(crossing.map((edge) => edge.from))
  const rank = (row) => incoming.has(row.id) ? 0 : outgoing.has(row.id) ? 1 : 2

  const hidden = graph.rows.length - shown.length
  const nearFiles = new Set([...near].map((id) => fileOf.get(id)))
  $("summary").textContent = selected
    ? titleOf(graph.rows.find((row) => row.id === selected)) + " connects to " + count(nearFiles.size - 1, "other file") + ", of " + files.size
    : count(shown.length, "change") + " in " + count(files.size, "file") + (hidden ? ", " + hidden + " in tests hidden" : "")
  $("all").hidden = !selected && !picked
  const markable = shown.filter((row) => row.key)
  const reviewed = markable.filter((row) => row.mark?.verdict)
  const declined = reviewed.filter((row) => row.mark.verdict === "declined").length
  $("progress").textContent = reviewed.length + " of " + markable.length + " reviewed" + (declined ? ", " + declined + " declined" : "")

  // Decided once, so showing tests does not close everything.
  small ??= files.size <= SMALL
  const rowsOf = (file) => isOpen(file) ? files.get(file).toSorted((a, b) => rank(a) - rank(b)) : []

  const headings = new Map()
  const buttons = new Map()
  const cardOf = (file) => {
    const all = files.get(file)
    const rows = rowsOf(file)
    const card = el("section", "card")
    const slash = file.lastIndexOf("/")
    const button = el("button", "file", file.slice(slash + 1))
    button.type = "button"
    button.title = file
    button.setAttribute("aria-expanded", String(isOpen(file)))
    const total = (key) => all.reduce((sum, row) => sum + row[key], 0)
    const meta = el("span", "muted", count(all.length, "change") + " ")
    meta.append(el("span", "add", "+" + total("additions")), " ", el("span", "del", "−" + total("deletions")))
    if (slash > 0) button.append(el("span", "muted", file.slice(0, slash)))
    const done = all.filter((row) => row.mark?.verdict).length
    if (done) meta.append(" · " + done + " reviewed")
    button.append(meta)
    const close = () => {
      flip(file)
      if (picked === file) picked = undefined
      if (fileOf.get(selected) === file) selected = undefined
      render()
      headingsNow.get(file)?.focus({ preventScroll: true })
    }
    button.onclick = () => {
      // The first click on an open file only picks it out.
      if (isOpen(file) && picked === file) return close()
      if (!isOpen(file)) flip(file)
      picked = file
      selected = undefined
      view = "detail"
      render()
      headingsNow.get(file)?.focus({ preventScroll: true })
    }
    // A closed card still says that something inside has a reason.
    if (!rows.length && all.some((row) => row.unexplained !== undefined)) card.classList.add("why")
    const heading = el("h2")
    heading.append(button)
    if (isOpen(file)) heading.append(closeButton("Close " + file, close))
    headings.set(file, button)
    card.append(heading)
    card.dataset.file = file
    for (const row of rows) card.append(rowButton(row))
    return card
  }
  const rowButton = (row) => {
    const button = el("button", "row")
    button.type = "button"
    button.setAttribute("aria-pressed", String(row.id === selected))
    const meta = el("span", "meta muted", row.status === "modified" ? "" : labels[row.status] + " ")
    meta.append(el("span", "add", "+" + row.additions), " ", el("span", "del", "−" + row.deletions))
    button.append(el("span", "name", titleOf(row)), meta)
    if (row.mark) meta.append(" ", markIcon(row.mark))
    if (row.unexplained !== undefined) {
      button.classList.add("why")
      button.title = "Has a recorded reason"
    }
    if (selected && nearFiles.has(row.file) && !near.has(row.id)) button.classList.add("quiet")
    button.onclick = () => select(row.id)
    buttons.set(row.id, button)
    return button
  }

  const at = { left: $("graph").scrollLeft, top: $("graph").scrollTop }
  const cards = $("cards")
  const svg = document.createElementNS(SVG, "svg")
  svg.setAttribute("aria-hidden", "true")
  cards.replaceChildren(svg)
  const crossingFiles = crossing.map((edge) => [fileOf.get(edge.from), fileOf.get(edge.to)])
  const linked = new Set(crossingFiles.flat())
  // Selecting keeps every card in place, fades what is not connected and leaves out the other lines.
  const beside = selected ? nearFiles : new Set([picked, ...crossingFiles.filter((pair) => pair.includes(picked)).flat()])
  const inGraph = [...files.keys()].filter((file) => linked.has(file))
  for (const column of columnsOf(inGraph, crossingFiles)) {
    const box = el("div", "column")
    box.append(...column.map(cardOf))
    cards.append(box)
  }
  cards.hidden = !inGraph.length

  const groups = $("groups")
  groups.replaceChildren()
  const group = (name, members, startsOpen) => {
    if (!members.length) return
    const box = el("details", "group")
    box.open = startsOpen !== toggled.has(name)
    const summary = el("summary", "", name + " (" + members.length + ")")
    summary.onclick = () => { if (!toggled.delete(name)) toggled.add(name) }
    const list = el("div")
    list.append(...members.map(cardOf))
    box.append(summary, list)
    groups.append(box)
  }
  const alone = [...files.keys()].filter((file) => !linked.has(file))
  // Generated files and files in other languages come as one row for the whole file.
  const plain = (file) => files.get(file).every((row) => row.kind === "file")
  group("Not connected", alone.filter((file) => !plain(file)), small || !linked.size)
  if (graph.unlisted.length) {
    const box = el("details", "group")
    box.open = toggled.has("unlisted")
    const summary = el("summary", "", "Changed without lines to show (" + graph.unlisted.length + ")")
    summary.onclick = () => { if (!toggled.delete("unlisted")) toggled.add("unlisted") }
    box.append(summary, el("p", "muted", "Images, renames, permissions and empty files. Check these outside this page."), ...graph.unlisted.map((name) => el("div", "name", name)))
    groups.append(box)
  }
  group("Generated and other files", alone.filter(plain), alone.length === files.size && alone.every(plain))
  $("graph").scrollTo(at.left, at.top)

  // An edge ends at its function when that is on screen, or else at its file, where edges between two files share a line.
  const drawn = new Map()
  for (const edge of edges) {
    const from = buttons.get(edge.from) || headings.get(fileOf.get(edge.from))
    const to = buttons.get(edge.to) || headings.get(fileOf.get(edge.to))
    if (!cards.contains(from) || !cards.contains(to)) continue
    if (fileOf.get(edge.from) === fileOf.get(edge.to) && !(buttons.has(edge.from) && buttons.has(edge.to))) continue
    if (selected && edge.from !== selected && edge.to !== selected) continue
    // For a file, its lines to other files are the ones that matter.
    if (picked && (fileOf.get(edge.from) === picked) === (fileOf.get(edge.to) === picked)) continue
    const ends = drawn.get(from) || new Set()
    ends.add(to)
    drawn.set(from, ends)
  }
  svg.classList.toggle("on", !!(selected || picked))
  if (selected || picked) for (const card of document.querySelectorAll(".card")) card.classList.toggle("quiet", !beside.has(card.dataset.file))
  const lines = [...drawn].flatMap(([from, ends]) => [...ends].map((to) => {
    const path = document.createElementNS(SVG, "path")
    svg.append(path)
    return { from, to, path }
  }))
  const arrange = () => {
    const origin = cards.getBoundingClientRect()
    for (const line of lines) {
      const a = line.from.getBoundingClientRect()
      const b = line.to.getBoundingClientRect()
      const forward = b.left > a.right
      // Within one column the line bows out to the right, so it does not run through the text.
      const x1 = (forward || a.left === b.left ? a.right : a.left) - origin.left
      const x2 = (forward ? b.left : b.right) - origin.left
      const y1 = a.top + a.height / 2 - origin.top
      const y2 = b.top + b.height / 2 - origin.top
      const bend = forward ? (x2 - x1) / 2 : 30
      const c1 = forward || a.left === b.left ? x1 + bend : x1 - bend
      const c2 = forward ? x2 - bend : x2 + bend
      line.path.setAttribute("d", "M" + x1 + " " + y1 + "C" + c1 + " " + y1 + " " + c2 + " " + y2 + " " + x2 + " " + y2)
    }
  }
  arrange()
  onresize = arrange

  $("all").onclick = () => {
    const back = selected || picked
    selected = picked = undefined
    whole = false
    if (job) view = "chat"
    render()
    // Focus would otherwise be lost with the button.
    ;(buttonsNow.get(back) || headingsNow.get(fileOf.get(back) || back))?.focus({ preventScroll: true })
  }
  buttonsNow = buttons
  headingsNow = headings
}

function select(id) {
  const file = graph.rows.find((row) => row.id === id).file
  view = "detail"
  if (!isOpen(file)) flip(file)
  selected = id
  picked = undefined
  render()
  const button = buttonsNow.get(id)
  button?.scrollIntoView({ block: "nearest", inline: "nearest" })
  button?.focus({ preventScroll: true })
  $("detail").scrollTop = 0
}

/** The side panel takes room only while it shows something. */
function layout() {
  document.body.classList.toggle("wide", whole && !!(selected || picked))
  document.body.classList.toggle("alone", !selected && !picked && !job && view !== "review")
  // The lines follow the graph's width.
  onresize?.()
  $("divider").setAttribute("aria-valuenow", String(sideShare()))
}

const SIDE = "review-graph-side"
const sideShare = () => Math.round($("side").offsetWidth / innerWidth * 100)

/** Gives the side panel this share of the window, or its usual one. */
function resizeSide(share) {
  if (share === undefined) {
    localStorage.removeItem(SIDE)
    document.body.style.removeProperty("--side")
  } else {
    const kept = Math.min(90, Math.max(15, share))
    localStorage.setItem(SIDE, String(kept))
    document.body.style.setProperty("--side", kept + "%")
  }
  layout()
}

const divider = $("divider")
divider.onpointerdown = (event) => {
  if (event.button !== 0) return
  // Otherwise the drag selects text.
  event.preventDefault()
  divider.classList.add("dragging")
}
// On the window, so the drag goes on wherever the pointer gets to.
addEventListener("pointermove", (event) => {
  if (!divider.classList.contains("dragging")) return
  // The button may have been let go outside the window.
  if (!event.buttons) return divider.classList.remove("dragging")
  resizeSide((1 - event.clientX / innerWidth) * 100)
})
for (const end of ["pointerup", "pointercancel"]) addEventListener(end, () => divider.classList.remove("dragging"))
divider.ondblclick = () => resizeSide()
divider.onkeydown = (event) => {
  const step = { ArrowLeft: 4, ArrowRight: -4 }[event.key]
  if (!step) return
  event.preventDefault()
  resizeSide(sideShare() + step)
}
const savedSide = Number(localStorage.getItem(SIDE))
if (savedSide) document.body.style.setProperty("--side", savedSide + "%")

function render() {
  draw()
  layout()
  const row = graph.rows.find((item) => item.id === selected)
  if (row) detail(row)
  else if (picked) fileDetail(picked)
  else $("detail").replaceChildren()
  if (row || picked) $("detail").prepend(closeButton("Close panel", () => $("all").click()))
  showJob()
}

const markIcon = (mark) => {
  const text = { accepted: "✓", declined: "✕" }[mark.verdict] || "✎"
  const icon = el("strong", { accepted: "add", declined: "del" }[mark.verdict], text)
  icon.setAttribute("role", "img")
  icon.setAttribute("aria-label", mark.verdict || "Commented")
  icon.title = mark.comment || mark.verdict
  return icon
}

const press = (text, run, pressed) => {
  const button = el("button", "", text)
  button.type = "button"
  if (pressed !== undefined) button.setAttribute("aria-pressed", String(pressed))
  button.onclick = run
  return button
}

const closeButton = (label, run) => {
  const button = press("×", run)
  button.className = "close"
  button.title = label
  button.setAttribute("aria-label", label)
  return button
}

const wholeButton = () => press(whole ? "Show only the changes" : "Show whole file", () => {
  whole = !whole
  render()
}, whole)

function fileDetail(file) {
  const pane = $("detail")
  const rows = graph.rows.filter((row) => row.file === file && ($("show-tests").checked || !row.test))
  pane.replaceChildren(el("h2", "", file.split("/").pop()), el("div", "muted", file))
  const actions = el("div", "actions")
  const open = rows.filter((row) => row.key && !row.mark?.verdict)
  actions.append(wholeButton())
  if (open.length) actions.append(press("Accept the " + count(open.length, "change") + " left", async () => {
    try {
      for (const row of open) await save(row, { ...row.mark, verdict: "accepted" })
    } catch (error) { fail(actions, error) }
    render()
  }))
  pane.append(actions)
  if (whole) return wholeFile(pane, file)
  pane.append(el("h3", "", "Changes in this file"))
  for (const row of rows) pane.append(press(titleOf(row) + "  +" + row.additions + " −" + row.deletions, () => select(row.id)))
}

/** The full file, with everything but the selected function's changes faded. */
async function wholeFile(pane, file, id) {
  const status = el("p", "muted", "Loading the file…")
  pane.append(status)
  if (!wholeFiles.has(file)) {
    const loading = get("file", { path: file, ...shownChange() })
    wholeFiles.set(file, loading)
    loading.catch(() => wholeFiles.delete(file))
  }
  const found = await wholeFiles.get(file).catch((error) => ({ error: error.message }))
  // Something else may have been selected meanwhile.
  if (!status.isConnected) return
  if (found.error) { status.textContent = found.error; return }
  const code = el("pre", "whole")
  let number = 0
  for (const line of found.lines) {
    const sign = { added: "+", removed: "-", same: " " }[line.status]
    const item = el("span", { added: "add", removed: "del" }[line.status] || "", sign + line.text)
    item.dataset.line = line.status === "removed" ? "" : ++number
    if (line.row) item.dataset.row = line.row
    if (id && line.row !== id) item.classList.add("quiet")
    code.append(item)
  }
  code.onclick = (event) => {
    const row = event.target.closest("[data-row]")?.dataset.row
    // Selecting text to copy it also ends in a click.
    if (row && row !== id && getSelection().isCollapsed) select(row)
  }
  status.replaceWith(code)
  if (id) [...code.children].find((item) => item.dataset.row === id)?.scrollIntoView({ block: "center" })
}

async function save(row, mark) {
  await call("PUT", review("mark"), { key: row.key, ...(mark.verdict ? { verdict: mark.verdict } : {}), ...(mark.comment ? { comment: mark.comment } : {}) })
  row.mark = mark.verdict || mark.comment ? mark : undefined
}

const fail = (box, error) => box.after(el("p", "warn", error.message))

function ask(actions, label, text, send, run) {
  actions.parentNode.querySelector("form")?.remove()
  const form = el("form")
  const field = el("label", "", label)
  const input = el("textarea")
  input.value = text
  field.append(input)
  const buttons = el("div", "actions")
  const submit = el("button", "", send)
  submit.type = "submit"
  buttons.append(submit, press("Cancel", () => form.remove()))
  form.append(field, buttons)
  form.onsubmit = (event) => {
    event.preventDefault()
    run(input.value.trim()).catch((error) => fail(buttons, error))
  }
  // Escape closes the box before it leaves the function.
  form.onkeydown = (event) => {
    if (event.key === "Escape") { event.stopPropagation(); form.remove() }
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) form.requestSubmit()
  }
  actions.after(form)
  input.focus()
}

function decide(pane, row) {
  const actions = el("div", "actions")
  pane.append(actions)
  if (row.key) {
    const mark = row.mark || {}
    const store = async (next) => {
      await save(row, next)
      render()
    }
    actions.append(
      press("Accept", () => store({ ...mark, verdict: mark.verdict === "accepted" ? undefined : "accepted" }).catch((error) => fail(actions, error)), mark.verdict === "accepted"),
      press("Decline", () => {
        if (mark.verdict === "declined") return store({ ...mark, verdict: undefined }).catch((error) => fail(actions, error))
        ask(actions, "What is wrong with it? (optional)", mark.comment || "", "Decline", (comment) => store({ verdict: "declined", comment }))
      }, mark.verdict === "declined"),
      press("Comment", () => ask(actions, "Comment. Leave empty to remove it.", mark.comment || "", "Save", (comment) => store({ ...mark, comment })), !!mark.comment),
    )
    // The agent edits the files on disk, which must be the ones on screen.
    if (!pull || pull.checkedOut) actions.append(press(chats.has(row.id) ? "Open chat" : "Change with agent", () => openChat(row)))
    else pane.append(el("p", "muted", "To change it with the agent, check out this pull request's branch and reload."))
    if (mark.comment) pane.append(el("div", "note", mark.comment))
  }
  actions.append(wholeButton())
}

// One chat per function. The graph stays usable beside it, and the tab says when an edit waits for approval.
const chats = new Map()
let job
let view = "detail"

const REFUSED = ["shell", "subagent", "webfetch", "websearch", "external_directory"]
const CHATS = "review-graph-chats:" + params.get("directory") + (params.get("pull") || "")

/** Moving to another commit reloads the page, which must not lose a chat or an edit waiting in it. */
function keepChats() {
  sessionStorage.setItem(CHATS, JSON.stringify({
    open: job?.row.id,
    view: view === "chat" ? view : "detail",
    chats: [...chats.values()].filter((chat) => chat.session).map((chat) => ({ row: chat.row, session: chat.session })),
  }))
}

const newChat = (row, session) => ({
  row: { id: row.id, name: row.name, file: row.file },
  session, draft: "", messages: [], sent: [], notes: [], requests: [], answered: new Set(),
})

function openChat(row) {
  if (job) job.draft = $("message").value
  if (!chats.has(row.id)) chats.set(row.id, { ...newChat(row), draft: row.mark?.comment || "" })
  job = chats.get(row.id)
  view = "chat"
  $("message").value = job.draft
  showJob()
  // The button now says "Open chat".
  render()
  $("message").focus()
}

async function send(chat, text) {
  const other = [...chats.values()].find((item) => item !== chat && item.running)
  if (other) throw new Error("The agent is still working on " + titleOf(other.row) + ".")
  const pending = { text }
  chat.sent.push(pending)
  chat.error = undefined
  chat.stopped = false
  const starting = !chat.running
  chat.running = true
  showJob()
  try {
    // The agent edits the files on disk, whichever commit is on screen.
    if (starting) chat.before = await get("graph", {})
    if (!chat.session) await start(chat)
    // An answer in words to a proposed edit turns that edit down.
    if (chat.requests.length) {
      for (const request of chat.requests) await answer(chat, request, "reject")
      // The run being stopped would otherwise take the message down with it.
      await interrupt(chat)
      await call("POST", "/api/experimental/session/" + chat.session + "/wait")
    }
    // Stop can come before there is a run to stop.
    if (chat.stopped) throw new Error("Stopped before it was sent.")
    pending.id = (await call("POST", "/api/session/" + chat.session + "/prompt", { text })).data.id
    if (chat.stopped) await interrupt(chat)
  } catch (error) {
    chat.sent = chat.sent.filter((item) => item !== pending)
    if (starting) chat.running = false
    showJob()
    throw error
  }
  chat.again = true
  if (!chat.following) follow(chat)
}

const interrupt = (chat) => call("POST", "/api/session/" + chat.session + "/interrupt")

/** What the graph knows about a function, so the agent starts from it instead of searching from nothing. */
function connections(row) {
  const byId = new Map(graph.rows.map((item) => [item.id, item]))
  const changed = (ids) => [...new Set(ids)].filter((id) => id !== row.id).map((id) => titleOf(byId.get(id)) + " in " + byId.get(id).file)
  const unchanged = (uses?.uses || []).filter((use) => use.row === row.id).map((use) => use.file + ":" + use.line)
  // A function used everywhere must not fill the prompt.
  const list = (title, items) => items.length
    ? [title + ":\n" + items.slice(0, 40).map((item) => "- " + item).join("\n") + (items.length > 40 ? "\n- and " + (items.length - 40) + " more" : "")]
    : []
  return [
    "Connections found by reading the code. Start from these.",
    ...list("Changed code it uses", changed(graph.edges.filter((edge) => edge.from === row.id).map((edge) => edge.to))),
    ...list("Changed code that uses it", changed(graph.edges.filter((edge) => edge.to === row.id).map((edge) => edge.from))),
    ...list("Unchanged code that uses it", unchanged),
    "This list can miss uses" + (uses && !uses.capped && !uses.error ? ", such as dynamic calls" : ", and the search for unchanged code did not finish") + ". Before renaming it or changing how it is called, search the whole repository too.",
  ].join("\n\n")
}

async function start(chat) {
  const row = graph.rows.find((item) => item.id === chat.row.id)
  const [latest] = (await call("GET", "/api/session?" + new URLSearchParams({ order: "desc", limit: "1", parentID: "null" }))).data
  const session = (await call("POST", "/api/session", {
    title: "Change " + titleOf(row),
    location: { directory: graph.root },
    ...(latest?.model ? { model: latest.model } : {}),
    // The server reads this to hold the session to edits you approve.
    metadata: { review_graph: { row: row.id } },
    permissions: REFUSED.map((action) => ({ action, resource: "*", effect: "deny" })),
  })).data.id
  const reasons = graph.reasons.filter((reason) => reason.rows.includes(row.id))
  await call("POST", "/api/session/" + session + "/synthetic", {
    resume: false,
    description: "What is being reviewed",
    text: [
      "The user is reviewing a change to " + titleOf(row) + " in " + row.file + " and talks to you about it in a small chat beside the code. Keep replies short. Ask in plain text when something is unclear; the user can answer.",
      "Change only " + titleOf(row) + ". The user approves every edit before it is written. If other code must change too, say which and why before editing it.",
      "The change under review" + (onDisk() ? "" : ", from " + (params.get("commit") ? "commit " + params.get("commit") : "pull request #" + pull.number) + "; the file may differ now") + ":\n" + row.patch,
      ...reasons.map((reason) => "Reason recorded for it: " + reason.why),
      connections(row),
    ].join("\n\n"),
  })
  chat.session = session
  keepChats()
}

/** Keeps a chat current until the agent has nothing left to do. */
async function follow(chat) {
  chat.following = chat.running = true
  try {
    do {
      chat.again = false
      let waiting = true
      const finished = call("POST", "/api/experimental/session/" + chat.session + "/wait").finally(() => { waiting = false })
      // Reported by the race below, or by the next round.
      finished.catch(() => {})
      while (waiting) {
        await refresh(chat)
        await Promise.race([finished, new Promise((resolve) => setTimeout(resolve, 600))])
      }
      await finished
      await refresh(chat)
    } while (chat.again)
  } catch (error) {
    chat.error = error.message
  }
  chat.following = chat.running = false
  chat.requests = []
  showJob()
  await noteChanges(chat).catch((error) => { chat.error = error.message })
  showJob()
}

async function refresh(chat) {
  const path = "/api/session/" + chat.session
  const [requests, messages] = await Promise.all([
    call("GET", path + "/permission"),
    call("GET", path + "/message?" + new URLSearchParams({ order: "desc", limit: "100" })),
  ])
  chat.requests = requests.data.filter((item) => !chat.answered.has(item.id))
  chat.messages = messages.data.toReversed()
  const known = new Set(chat.messages.map((message) => message.id))
  chat.sent = chat.sent.filter((item) => !known.has(item.id))
  showJob()
}

/** Says in the chat which functions this round changed, and brings the graph up to date. */
async function noteChanges(chat) {
  const before = chat.before
  chat.before = undefined
  if (!before) return
  const after = await get("graph", {})
  const keys = new Map(before.rows.map((item) => [item.id, item.key]))
  const left = new Set(after.rows.map((item) => item.id))
  const changed = [
    ...after.rows.filter((item) => item.key && keys.get(item.id) !== item.key),
    ...before.rows.filter((item) => item.key && !left.has(item.id)),
  ]
  if (!changed.length) return
  chat.notes.push({ after: chat.messages.at(-1)?.id, changed })
  if (!onDisk()) return
  graph = after
  wholeFiles.clear()
  uses = undefined
  if (!left.has(selected)) selected = undefined
  render()
  loadUses()
}

async function answer(chat, request, decision) {
  await call("POST", "/api/session/" + request.sessionID + "/permission/" + request.id + "/reply", { decision })
  chat.answered.add(request.id)
  chat.requests = chat.requests.filter((item) => item !== request)
}

let shownLog

function showJob() {
  const submitting = view === "review"
  const chatting = !!job && view === "chat"
  $("tabs").hidden = !job || submitting
  $("detail").hidden = chatting || submitting
  $("review").hidden = !submitting
  $("agent").hidden = !chatting
  layout()
  keepChats()
  if (!job) return
  const waiting = job.requests.length > 0
  $("show-detail").setAttribute("aria-pressed", String(!chatting))
  $("show-chat").setAttribute("aria-pressed", String(chatting))
  $("show-chat").textContent = "Chat: " + titleOf(job.row) + (waiting ? " (edit waiting)" : job.running ? " (working…)" : "")
  $("show-chat").classList.toggle("warn", waiting && !chatting)
  $("tabs").querySelector(".close")?.remove()
  // Closing mid-run would hide edits that wait for approval.
  if (!job.running) $("tabs").append(closeButton("Close chat", () => { job.draft = $("message").value; job = undefined; view = "detail"; showJob() }))
  $("stop").hidden = !job.running
  $("send").textContent = waiting ? "Reject and reply" : "Send"
  $("message").placeholder = waiting ? "Or say what to do instead" : job.messages.length ? "Reply" : "What should change in " + titleOf(job.row) + "?"
  $("chat-status").textContent = waiting ? "Waiting for you" : job.running ? "Working…" : ""
  if (!chatting) return

  // Redrawing only on news keeps scrolling, selected text and keyboard focus where they are.
  const news = JSON.stringify([job.row.id, job.messages, job.sent, job.notes.length, job.requests, job.error])
  if (news === shownLog) return
  shownLog = news
  const log = $("log")
  const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 60
  const top = log.scrollTop
  log.replaceChildren(el("p", "muted", "About " + titleOf(job.row) + " in " + job.row.file + ". The agent can read and search the code. Each edit needs your approval."))
  for (const message of job.messages) {
    if (message.type === "user") log.append(el("div", "mine", message.text))
    if (message.type === "assistant") showReply(log, message)
    for (const note of job.notes) if (note.after === message.id) showNote(log, note)
  }
  for (const item of job.sent) log.append(el("div", "mine", item.text))
  for (const request of job.requests) showRequest(log, request)
  if (job.error) log.append(el("p", "warn", job.error))
  log.scrollTop = atEnd ? log.scrollHeight : top
}

const DOING = { read: "Read", glob: "Looked for", grep: "Searched for", edit: "Edited", write: "Wrote", patch: "Edited", execute: "Ran a tool script" }

function showReply(log, message) {
  for (const part of message.content) {
    if (part.type === "text" && part.text.trim()) log.append(prose(part.text))
    if (part.type !== "tool") continue
    const input = typeof part.state.input === "object" ? part.state.input : {}
    const failed = part.state.status === "error"
    const step = el("div", "step", (failed ? "Not done: " + part.name : part.state.status === "completed" ? DOING[part.name] || part.name : "Working on: " + part.name) + " " + (input.pattern || input.path || "") + (part.state.status === "completed" || failed ? "" : "…"))
    if (failed) step.title = part.state.error.message
    log.append(step)
  }
  if (message.error) log.append(el("p", message.error.type === "aborted" ? "step" : "warn", message.error.type === "aborted" ? "Stopped" : message.error.message))
}

/** The little formatting replies use. Everything goes in as text, never as HTML. */
function prose(text) {
  const box = el("div", "theirs")
  const inline = (node, line) => {
    for (const piece of line.split(/(\*\*.+?\*\*|\x60[^\x60]+\x60)/)) {
      if (piece.length > 4 && piece.startsWith("**") && piece.endsWith("**")) inline(node.appendChild(el("strong")), piece.slice(2, -2))
      else if (piece.length > 2 && piece[0] === "\x60" && piece.endsWith("\x60")) node.append(el("code", "", piece.slice(1, -1)))
      else node.append(piece)
    }
    return node
  }
  text.split(/^\x60\x60\x60.*$/m).forEach((block, index) => {
    if (index % 2) return box.append(el("pre", "", block.replace(/^\n|\n$/g, "")))
    for (const paragraph of block.split(/\n\s*\n/)) {
      let open
      for (const line of paragraph.split("\n")) {
        if (!line.trim()) continue
        const heading = line.match(/^#{1,6} (.*)/)
        const item = line.match(/^(\s*)([-*]|\d+\.) (.*)/)
        if (heading) { open = undefined; inline(box.appendChild(el("p")).appendChild(el("strong")), heading[1]); continue }
        if (item) {
          open = el("p", "item")
          open.style.marginLeft = item[1].length / 2 + "em"
          inline(open, (/\d/.test(item[2]) ? item[2] : "•") + " " + item[3])
          box.append(open)
          continue
        }
        if (open) { inline(open, "\n" + line); continue }
        open = inline(el("p"), line)
        box.append(open)
      }
    }
  })
  return box
}

function showNote(log, note) {
  const box = el("div", "note")
  box.append(el("strong", "", "Changed"))
  for (const item of note.changed) {
    const name = titleOf(item) + "  " + item.file + (item.id === job.row.id ? "" : "  (not the function you asked about)")
    box.append(graph.rows.some((other) => other.id === item.id) && onDisk() ? press(name, () => select(item.id)) : el("div", "", name))
  }
  if (!onDisk()) box.append(press("See uncommitted changes", () => { params.delete("pull"); openCommit() }))
  log.append(box)
}

function showRequest(log, request) {
  const box = el("div", "request")
  const chat = job
  const files = request.metadata?.files || []
  const elsewhere = request.resources.filter((path) => !("/" + path.replaceAll("\\", "/")).endsWith("/" + chat.row.file))
  box.append(el("strong", "", "The agent wants to make this edit"))
  if (elsewhere.length) box.append(el("p", "warn", "This also edits another file: " + elsewhere.join(", ")))
  for (const file of files) box.append(el("div", "muted", file.file), patchOf(file.patch.slice(Math.max(0, file.patch.indexOf("@@")))))
  if (!files.length) box.append(el("div", "note", request.action + ": " + request.resources.join(", ")))
  const actions = el("div", "actions")
  const reply = (decision) => async () => {
    try {
      await answer(chat, request, decision)
      showJob()
      $("message").focus()
    } catch (error) { fail(actions, error) }
  }
  actions.append(press("Allow this edit", reply("once")), press("Reject", reply("reject")))
  box.append(actions)
  log.append(box)
}

$("show-detail").onclick = () => { view = "detail"; showJob() }
$("show-chat").onclick = () => { view = "chat"; showJob(); $("log").scrollTop = $("log").scrollHeight }
$("stop").onclick = () => {
  const chat = job
  chat.stopped = true
  if (chat.session) interrupt(chat).catch((error) => { chat.error = error.message; showJob() })
}
$("composer").onsubmit = (event) => {
  event.preventDefault()
  const chat = job
  const text = $("message").value.trim()
  if (!text) return
  $("message").value = ""
  send(chat, text).catch((error) => {
    // Nothing typed is lost when it could not be sent.
    if (job === chat && !$("message").value) $("message").value = text
    else chat.draft = text
    chat.error = error.message
    showJob()
  })
}
$("message").onkeydown = (event) => {
  if (event.key === "Escape") event.stopPropagation()
  // Enter also confirms a word in some keyboards, which must not send.
  if (event.key !== "Enter" || event.shiftKey || event.isComposing) return
  event.preventDefault()
  $("composer").requestSubmit()
}

function restoreChats() {
  const saved = JSON.parse(sessionStorage.getItem(CHATS) || "{}")
  for (const item of saved.chats || []) {
    const chat = newChat(item.row, item.session)
    chats.set(item.row.id, chat)
    if (onDisk()) chat.before = graph
    follow(chat)
  }
  job = chats.get(saved.open)
  if (job) view = saved.view
  showJob()
}

// What the user wrote for the review. Kept through a reload, as looking at one commit causes one.
const REVIEW = "review-graph-review:" + params.get("pull")
const written = { body: "", ...JSON.parse(sessionStorage.getItem(REVIEW) || "{}") }
const EVENTS = { approve: "Approve", request_changes: "Request changes", comment: "Comment" }

/** The last changed line of a function, where GitHub shows its comment. */
function anchorOf(row) {
  let old = 0
  let now = 0
  let added
  let removed
  for (const line of row.patch.split("\n")) {
    const header = line.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)/)
    if (header) { old = Number(header[1]); now = Number(header[2]); continue }
    // "No newline at end of file" is not a line.
    if (line[0] === "\\") continue
    if (line[0] === "+") added = now
    if (line[0] === "-") removed = old
    if (line[0] !== "+") old++
    if (line[0] !== "-") now++
  }
  if (added) return { path: row.file, line: added, side: "RIGHT" }
  if (removed) return { path: row.file, line: removed, side: "LEFT" }
}

/** Exactly what would be posted. */
function reviewNow() {
  const commented = graph.rows.filter((row) => row.mark?.comment)
  const placed = commented.flatMap((row) => {
    const anchor = anchorOf(row)
    return anchor ? [{ row, comment: { ...anchor, body: row.mark.comment } }] : []
  })
  const loose = commented.filter((row) => !anchorOf(row))
  const markable = graph.rows.filter((row) => row.key)
  const suggested = markable.some((row) => row.mark?.verdict === "declined") ? "request_changes"
    : markable.length && markable.every((row) => row.mark?.verdict === "accepted") ? "approve" : "comment"
  return {
    placed,
    // GitHub takes no verdict from a pull request's author.
    event: pull.author === pull.account ? "comment" : written.event || suggested,
    body: [written.body.trim(), ...loose.map((row) => row.file + ": " + row.mark.comment)].filter(Boolean).join("\n\n"),
    loose,
    silent: markable.filter((row) => row.mark?.verdict === "declined" && !row.mark.comment),
  }
}

function showReview() {
  const pane = $("review")
  const now = reviewNow()
  const mine = pull.author === pull.account
  const keep = () => sessionStorage.setItem(REVIEW, JSON.stringify({ body: written.body, event: written.event }))
  pane.replaceChildren(
    closeButton("Close panel", () => { view = "detail"; showJob(); $("submit-review").focus() }),
    el("h2", "", "Submit review"),
    el("div", "muted", pull.repo + " #" + pull.number + ": " + pull.title),
  )
  if (pull.state !== "OPEN") pane.append(el("p", "warn", "This pull request is already " + pull.state.toLowerCase() + "."))
  if (written.posted) {
    const link = el("a", "", "See it on GitHub")
    if (written.posted.startsWith("https://github.com/")) link.href = written.posted
    link.target = "_blank"
    link.rel = "noopener"
    const done = el("p", "", "Review posted. ")
    done.setAttribute("role", "status")
    done.append(link)
    pane.append(done)
    return
  }

  const choices = el("fieldset")
  choices.append(el("legend", "", "Verdict"))
  for (const [event, name] of Object.entries(EVENTS)) {
    const label = el("label")
    const radio = el("input")
    radio.type = "radio"
    radio.name = "event"
    radio.checked = now.event === event
    radio.disabled = mine && event !== "comment"
    radio.onchange = () => { written.event = event; keep() }
    label.append(radio, " " + name)
    choices.append(label)
  }
  pane.append(choices)
  if (mine) pane.append(el("p", "muted", "This is your own pull request, so GitHub only allows comments."))

  const field = el("label", "", "Overall comment")
  const input = el("textarea")
  input.value = written.body
  input.oninput = () => { written.body = input.value; keep() }
  input.onkeydown = (event) => { if (event.key === "Escape") event.stopPropagation() }
  field.append(input)
  pane.append(field)
  if (now.silent.length) {
    pane.append(
      el("p", "muted", count(now.silent.length, "declined change") + " without a comment. GitHub will not show " + (now.silent.length === 1 ? "it" : "them") + "."),
      press("Name them in the overall comment", () => {
        written.body = [written.body.trim(), "Declined:\n" + now.silent.map((row) => "- " + titleOf(row) + " in " + row.file).join("\n")].filter(Boolean).join("\n\n")
        keep()
        showReview()
      }),
    )
  }
  if (now.loose.length) {
    pane.append(el("h3", "", "Added to the overall comment"), el("p", "muted", "GitHub has no line to show these on."))
    for (const row of now.loose) pane.append(el("div", "note", row.file + ": " + row.mark.comment))
  }

  pane.append(el("h3", "", "Comments on the code (" + now.placed.length + ")"))
  if (!now.placed.length) pane.append(el("p", "muted", "None. Use Comment or Decline on a function to add one."))
  for (const { row, comment } of now.placed) {
    pane.append(press(titleOf(row) + "  " + comment.path + ":" + comment.line + (comment.side === "LEFT" ? " (removed line)" : ""), () => select(row.id)), el("div", "note", comment.body))
  }
  if (graph.unlisted.length) pane.append(el("p", "warn", count(graph.unlisted.length, "changed file") + " had no lines to show here, such as images: " + graph.unlisted.join(", ")))
  pane.append(el("p", "muted", "Accepted marks are not sent one by one. Everything above is all that gets posted, for anyone who can see " + pull.repo + "."))

  if (!pull.canWrite) pane.append(el("p", "warn", pull.account + " has no write access to " + pull.repo + ", so this is probably someone else's project. The review would show up there under your name."))

  const actions = el("div", "actions")
  const post = press("Post to " + pull.repo + "#" + pull.number + " as " + pull.account, async () => {
    pane.querySelector("p[role=alert]")?.remove()
    const send = reviewNow()
    const refuse = (text) => { const note = el("p", "warn", text); note.setAttribute("role", "alert"); actions.after(note) }
    if (send.event === "request_changes" && !send.body) return refuse("Say in the overall comment what should change. GitHub needs it.")
    if (send.event === "comment" && !send.body && !send.placed.length) return refuse("Nothing to post yet. Write a comment first.")
    if (!pull.canWrite && !pane.querySelector(".request")) {
      const box = el("div", "request")
      const sure = el("div", "actions")
      box.setAttribute("role", "alertdialog")
      box.setAttribute("aria-label", "Confirm posting")
      const cancel = press("Cancel", () => { box.remove(); post.disabled = false; post.focus() })
      sure.append(cancel, press("Yes, post to " + pull.repo, () => { post.disabled = false; post.click() }))
      box.append(el("strong", "", "Post to someone else's project?"), el("p", "", "Everyone who can see " + pull.repo + " will see this review from " + pull.account + "."), sure)
      actions.after(box)
      post.disabled = true
      cancel.focus()
      return
    }
    pane.querySelector(".request")?.remove()
    // Also holds when the panel is closed and opened again meanwhile.
    if (written.posting) return refuse("Already posting.")
    written.posting = true
    post.disabled = input.disabled = choices.disabled = true
    post.textContent = "Posting…"
    try {
      const posted = await call("POST", review("submit"), {
        pull: pull.url, head: pull.head, account: pull.account, event: send.event, body: send.body, comments: send.placed.map((item) => item.comment),
      })
      sessionStorage.removeItem(REVIEW)
      written.posted = posted.data.url
      showReview()
    } catch (error) {
      post.disabled = input.disabled = choices.disabled = false
      post.textContent = "Post to " + pull.repo + "#" + pull.number + " as " + pull.account
      refuse(error.message)
    }
    written.posting = false
  })
  actions.append(post)
  pane.append(actions)
}

$("submit-review").onclick = () => {
  view = "review"
  showReview()
  showJob()
  $("review").querySelector("textarea")?.focus()
}

function patchOf(text) {
  const patch = el("pre")
  for (const line of text.split("\n"))
    patch.append(el("span", line[0] === "+" ? "add" : line[0] === "-" ? "del" : "muted", line || " "))
  return patch
}

function detail(row) {
  const pane = $("detail")
  const id = row.id
  const byId = new Map(graph.rows.map((item) => [item.id, item]))
  pane.replaceChildren(el("h2", "", titleOf(row)), el("div", "muted", labels[row.status] + " in " + row.file))
  why(pane, graph, row)
  decide(pane, row)
  if (whole) return wholeFile(pane, row.file, id)

  if (row.patch) pane.append(patchOf(row.patch))
  else pane.append(el("p", "muted", "Its changes are in the functions inside it, listed as separate rows."))

  const links = (title, ids) => {
    const listed = ids.filter((item) => $("show-tests").checked || !byId.get(item)?.test)
    if (!listed.length) return
    pane.append(el("h3", "", title))
    for (const item of listed) {
      const other = byId.get(item)
      pane.append(press(titleOf(other) + "  " + other.file.split("/").pop(), () => select(item)))
    }
  }
  links("Uses these changes", graph.edges.filter((edge) => edge.from === id).map((edge) => edge.to))
  links("Used by these changes", graph.edges.filter((edge) => edge.to === id).map((edge) => edge.from))

  const box = el("div")
  box.id = "uses"
  pane.append(box)
  showUses(id)
}

function why(pane, graph, row) {
  const reasons = graph.reasons.filter((reason) => reason.rows.includes(row.id))
  if (!reasons.length) {
    if (row.patch) pane.append(el("p", "muted", "No recorded reason. Only edits made by the agent with review_graph on have one."))
    return
  }
  for (const reason of reasons) {
    const box = el("details")
    const summary = el("summary")
    summary.append(el("strong", "", "Why: "), reason.why || "not given")
    const list = el("dl")
    const add = (term, text) => list.append(el("dt", "", term), el("dd", "", text))
    // The user's own words come from the session. The rest is what the agent claims.
    if (reason.prompt) add("You asked", reason.prompt)
    add("Agent's reading of it", reason.request || "Not given")
    add("Before", reason.before || "Not given")
    add("Now", reason.after || "Not given")
    if (reason.rows.length > 1) add("Same edit also changed", graph.rows.filter((item) => item.id !== row.id && reason.rows.includes(item.id)).map(titleOf).join(", "))
    add("When", new Date(reason.time).toLocaleString())
    box.append(summary, list)
    pane.append(box)
  }
  if (row.unexplained) pane.append(el("p", "muted", row.unexplained + (row.unexplained === 1 ? " changed line has" : " changed lines have") + " no recorded reason, such as edits made by hand or by a shell command."))
}

function showUses(id) {
  const box = $("uses")
  if (!box) return
  box.replaceChildren(el("h3", "", "Used by unchanged code"))
  if (!uses) return box.append(el("p", "muted", "Searching the repository…"))
  if (uses.error) return box.append(el("p", "muted", "Search failed: " + uses.error))
  const isTest = (file) => /(^|\/)tests?\/|\.test\./.test(file)
  const found = uses.uses.filter((use) => use.row === id)
  const listed = found.filter((use) => $("show-tests").checked || !isTest(use.file))
  if (!listed.length) box.append(el("p", "muted", "No uses found. Dynamic calls can be missed."))
  for (const use of listed) {
    box.append(el("div", "muted", use.file + ":" + use.line + (use.within ? " in " + use.within : "")))
    const code = el("pre")
    code.append(el("span", "", use.code))
    box.append(code)
  }
  if (found.length > listed.length) box.append(el("p", "muted", (found.length - listed.length) + " more in tests."))
  if (uses.capped) box.append(el("p", "muted", "The search stopped early, so uses may be missing."))
}

async function loadUses() {
  uses = await get("uses").catch((error) => ({ error: error.message, uses: [] }))
  if (selected) showUses(selected)
}

function openCommit(id) {
  if (id) params.set("commit", id)
  else params.delete("commit")
  location.hash = params
}

async function loadCommits(before) {
  const nav = $("commits")
  const found = await get("commits", pull ? { commit: pull.head, base: pull.base } : before ? { commit: before } : {})
  const current = params.get("commit")
  const add = (text, id, title) => {
    const button = press(text, () => openCommit(id))
    button.title = title
    if (id ? current && id.startsWith(current) : !current) button.setAttribute("aria-current", "true")
    nav.append(button)
  }
  if (!before) add(pull ? "All of #" + pull.number : "Uncommitted", undefined, pull ? pull.title : "Changes not committed yet")
  for (const commit of found) add(commit.title, commit.id, commit.title + "\n" + commit.id.slice(0, 10) + ", " + new Date(commit.time).toLocaleString())
  if (!pull && found.length === 30) nav.append(press("Older…", (event) => {
    event.target.remove()
    loadCommits(found.at(-1).id).catch((error) => { $("summary").textContent = error.message })
  }))
  nav.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "center" })
}

async function load() {
  token = await signIn()
  if (params.get("pull")) {
    $("summary").textContent = "Loading pull request…"
    pull = await get("pull", { pull: params.get("pull") })
    $("title").textContent = document.title = pull.title + " #" + pull.number
    $("summary").textContent = "Analyzing the change…"
  }
  // The list still helps when this change cannot be shown.
  loadCommits().catch(() => {})
  graph = await get("graph")
  $("title").textContent = document.title = params.get("commit") ? graph.title : pull ? pull.title + " #" + pull.number : "Uncommitted changes"
  if (!graph.rows.length && !graph.unlisted.length) {
    $("summary").textContent = "No changes to review."
    return
  }
  const tests = graph.rows.filter((row) => row.test).length
  $("tests").hidden = !tests
  $("show-tests").checked = tests === graph.rows.length
  $("show-tests").onchange = () => {
    if (graph.rows.some((row) => row.test && (row.id === selected || row.file === picked))) selected = picked = undefined
    render()
  }
  addEventListener("keydown", (event) => { if (event.key === "Escape" && (selected || picked)) $("all").click() })
  $("submit-review").hidden = !pull || !!params.get("commit")
  restoreChats()
  render()
  await loadUses()
}

load().catch((error) => { $("summary").textContent = error.message })
`
