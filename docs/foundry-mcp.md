# Foundry MCP connection test

The [Foundry module](../packages/foundry-mcp) pairs one GM browser tab with the [local Node.js server](../packages/foundry-mcp-server). The module registers a single `ready` hook at load time. The GM menu appears after readiness and opens a socket only when the GM submits a code. The MCP tools read cached state and local diagnostics without requesting Foundry documents.

## Remembered pairing

The GM can select **Remember this GM and world in this browser for seven days** when entering a one-time code. The option starts unchecked. The browser stores a separate grant in origin-scoped local storage. The server stores its digest, expiry, site origin, world ID and GM ID beside the diagnostics directory. The bridge keeps one grant. A new manual pairing replaces it, and using a code without the checkbox clears the saved grant. Treat all modules running on the same origin as trusted.

After `ready`, the bridge tries the saved grant for the current GM and world. On connection loss or startup failure it retries after 1, 3, 10 and 30 seconds, then stops. Click **Pair** with the code field empty to retry manually while the grant is valid. **Disconnect** clears browser storage, cancels retries and requests revocation on the local server. If the server is offline, the browser still forgets the grant. The server rejects expired grants even after a restart. The grant neither signs the GM into Foundry nor keeps a Sqyre session alive.

## Diagnostics

Each successful pairing with the updated module starts one run. Collection ends on disconnect, page exit or socket closure. The original 0.0.3 module can still pair for status checks. It does not send diagnostics. The updated client observes the [Foundry error hook](https://foundryvtt.com/api/v14/modules/hookEvents.html), window errors, unhandled Promise rejections, warning and error notifications, and direct console warnings and errors. When available, [libWrapper](https://github.com/ruipin/fvtt-lib-wrapper) manages the notification wrapper. Otherwise the collector temporarily wraps the notification instance. It forwards native calls and releases its observers on disconnect. Events before pairing and browser-internal DevTools messages fall outside this window.

The collector sends bounded text and stack traces, strips common credential patterns and URL parameters, and skips arbitrary objects. Redaction is best effort. Treat log text as untrusted data and use only trusted worlds. A burst above 20 events per second or socket backpressure can cause dropped events. The server groups by normalized message and module or system stack frame, ignoring build hashes and line numbers. Groups retain the highest severity and the first stack. Counts represent observed events.

The server stores JSONL files in the `diagnostics` directory beside the HTTP token or under `~/.foundry-mcp` for stdio. It prunes runs older than seven days at startup and new pairing, keeping at most 80 runs with 256 KiB per run and 200 distinct groups. A truncated file, write failure or interrupted run can leave incomplete data. Times are Unix milliseconds. The tools expose only the current server's local history.

| Tool | Arguments | Result |
| --- | --- | --- |
| `foundry_status` | None | Connection state and pairing metadata |
| `get_actor_types` | None | Registered Actor type identifiers from `game.documentTypes.Actor` at pairing. Older clients and disconnected sessions return `types: null`. |
| `summarize_errors` | Optional `runId`, `severity` and `limit` | Recent run IDs and grouped messages for the selected or latest run |
| `inspect_error` | `errorId` and optional `runId` | Full recorded message, sources, count and first stack |
| `compare_errors` | `baselineRunId`, `candidateRunId`, optional `includeUnchanged` and `limit` | Differences between two runs of the same world and system |

The default limit is 20 groups, with a maximum of 50. Compare similar test windows. `not_observed` means the group was absent from the candidate log. `isPartial` indicates an active run, incomplete history or dropped events.

## Sqyre HTTPS configuration

Obtain permission from Sqyre before using the bridge on its hosted game. Its [terms](https://www.sqyre.app/terms-and-conditions#prohibited-activities) restrict automated access. The hosted mode accepts only the Echoes of Mystra origin and requires an explicit server configuration. Rebuild and install the updated module before testing. The existing 0.0.2 ZIP supports local HTTP only.

Set these environment variables for the server process. Use a PEM certificate trusted by the browser with an IP subject alternative name for `127.0.0.1` and its matching private key. Keep the key outside the repository and restrict access to your account.

| Variable | Value |
| --- | --- |
| `FOUNDRY_MCP_ORIGIN` | `https://echoes-of-mystra-6e06fb28.us.sqyre.app` |
| `FOUNDRY_MCP_TLS_CERT` | Absolute path to the local certificate or certificate chain |
| `FOUNDRY_MCP_TLS_KEY` | Absolute path to the matching private key |

Hosted mode uses `wss://127.0.0.1:17345/foundry-mcp` with TLS 1.2 or newer. The server checks the certificate's IP and validity period before listening. The browser verifies the trust chain. The game page's Content Security Policy and the browser's local network permission must also allow this connection. Use the same pairing steps as in the local test below, starting at step 3. The pairing code stays in the local terminal and the GM dialog.

## Local test

1. Install the dependencies with `npm ci`. Extract the contents of the module ZIP into `Data/modules/foundry-mcp/` in a local Foundry v14 installation. Enable **Foundry MCP Bridge** in a test world and sign in as GM.
2. Open the world at `http://localhost:30000` or `http://127.0.0.1:30000`. If Foundry uses another local port, set `FOUNDRY_MCP_ORIGIN` to the exact HTTP origin before starting the process.
3. Run `npm run mcp:server` from the repository root in an interactive terminal. Keep the process running. Copy the one-time pairing code from the terminal. It expires after five minutes.
4. In Foundry, open **Configure Settings**, find **Local MCP bridge** under **Foundry MCP Bridge** and select **Pair or disconnect**. Paste the code and select **Pair**. Wait for the confirmation notification.
5. Reopen the menu and choose **Disconnect**. The server clears the paired status and issues a new code. A page refresh also ends the connection. Stop the local process with Ctrl+C.

The browser connects to `ws://127.0.0.1:17345/foundry-mcp`. The bridge checks the request path, host and origin before accepting a single connection. Pairing codes stay out of MCP tool responses. Only use this test with a trusted local world and trusted modules.

## MCP client

### Codex with an existing paired server

For a shared local server, set `FOUNDRY_MCP_HTTP_TOKEN_FILE` to an absolute path outside the repository containing a random 32-byte token encoded as 64 lowercase hex characters. Restrict access to the current account. Use the HTTPS settings above and start the server with `npm run mcp:server` in a terminal that stays open. This mode serves Streamable HTTP at `https://127.0.0.1:17345/mcp` and uses the existing WSS endpoint for Foundry. It requires a bearer token and rejects requests carrying a browser Origin header.

In the trusted project's `.codex/config.toml`, register the local URL and set `http_headers_helper` to a local command that reads the protected token file and returns a JSON object with the `Authorization` header. Keep the token out of the config and logs. Set `enabled_tools = ['foundry_status', 'summarize_errors', 'inspect_error', 'compare_errors', 'get_actor_types']`. Start a new Codex session after changing the configuration. The Codex client connects to the running server and shares the existing pairing.

### Single stdio client

For an MCP client that starts the process over stdio, use `npm` with arguments `--silent run mcp:server` from the repository root. The client must expose the server's stderr privately to the operator for pairing. The manual terminal test and the MCP client launch are alternative ways to start the same process. Only one instance can own the port.

Call `foundry_status` without arguments. Verify the disconnected state before pairing and after disconnecting. Between those calls, check the world ID, system ID, Foundry version and module version. The server stores the pairing information in memory only.

Run `npm run test:foundry-mcp` for offline checks. The [local packaging instructions](build-and-release.md#local-zip-packaging) cover version increments. The ZIP contains the browser module only.
