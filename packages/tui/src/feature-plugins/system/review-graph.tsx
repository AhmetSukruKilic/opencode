/** @jsxImportSource @opentui/solid */
import { Plugin } from "@opencode/plugin/tui"
import { openUrl } from "@opencode/util/open"
import { errorMessage } from "../../util/error"

const PULL = /^(\d+|https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/\d+)$/

async function open(context: Plugin.Context, pull?: string) {
  if (pull && !PULL.test(pull)) throw new Error("Give a pull request number or its github.com address")
  const route = context.ui.router.current()
  const session = route.type === "session" ? context.data.session.get(route.sessionID) : undefined
  const location = session?.location ?? context.data.location.default()
  const flags = await context.client.experimental.flag.get({ location })
  if (!flags.data.review_graph) throw new Error("Set experimental.review_graph to true in your config to use it")
  const [server, pairing] = await Promise.all([context.client.server.info(), context.client.server.pair()])
  if (!server.urls[0]) throw new Error("The server has no address a browser can open")
  const url = new URL("/review-graph", server.urls[0])
  // A fragment never reaches a server, so the pairing code stays out of request logs.
  url.hash = new URLSearchParams({
    pair: pairing.code,
    directory: location.directory,
    ...(pull ? { pull } : {}),
  }).toString()
  await openUrl(url.href)
}

function Commands(props: { context: Plugin.Context }) {
  props.context.keymap.layer(() => ({
    mode: "global",
    commands: [
      {
        id: "review-graph.open",
        title: "Open review graph",
        slash: { name: "review-graph", arguments: true },
        group: "VCS",
        palette: true,
        run(input) {
          props.context.ui.dialog.clear()
          // `#123` and an address copied from another tab of the pull request work too.
          const pull = input
            ?.trim()
            .replace(/^#/, "")
            .replace(/(\/pull\/\d+)[/?#].*$/, "$1")
          open(props.context, pull).catch((error) =>
            props.context.ui.toast.show({
              variant: "error",
              title: "Could not open review graph",
              message: errorMessage(error),
            }),
          )
        },
      },
    ],
  }))
  return null
}

export default Plugin.define({
  id: "opencode.review-graph",
  setup(context) {
    context.ui.slot({ append: "app", render: () => <Commands context={context} /> })
  },
})
