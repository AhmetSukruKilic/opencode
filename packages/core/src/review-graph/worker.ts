import { parentPort, workerData } from "node:worker_threads"
import type { ReviewGraph } from "@opencode/schema/review-graph"
import { ReviewGraphAnalyze } from "./analyze.js"

export type Request = ReviewGraphAnalyze.Input &
  ({ readonly part: "graph" | "uses" | "commits" } | { readonly part: "file"; readonly path: string })
export type Reply =
  | { readonly _tag: "Graph"; readonly result: ReviewGraphAnalyze.Graph }
  | { readonly _tag: "Uses"; readonly result: ReviewGraph.Uses }
  | { readonly _tag: "Commits"; readonly result: ReadonlyArray<ReviewGraph.Commit> }
  | { readonly _tag: "File"; readonly result: ReviewGraph.File }
  | { readonly _tag: "Failed"; readonly message: string }

const port = parentPort
if (port) {
  const request = workerData as Request
  const run = async (): Promise<Reply> => {
    if (request.part === "graph") return { _tag: "Graph", result: await ReviewGraphAnalyze.graph(request) }
    if (request.part === "uses") return { _tag: "Uses", result: await ReviewGraphAnalyze.uses(request) }
    if (request.part === "file") return { _tag: "File", result: await ReviewGraphAnalyze.file(request) }
    return { _tag: "Commits", result: ReviewGraphAnalyze.commits(request) }
  }
  void run()
    .catch((error): Reply => ({ _tag: "Failed", message: error instanceof Error ? error.message : String(error) }))
    .then((message) => port.postMessage(message))
}
