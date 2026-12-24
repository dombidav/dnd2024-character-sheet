# Foundry MCP bridge

The [Foundry module](../packages/foundry-mcp) pairs one GM browser tab with the [local Node.js server](../packages/foundry-mcp-server). The module registers a single `ready` hook at load time. The GM menu appears after readiness. A saved grant can reconnect the browser automatically. Status and diagnostics use local state. Document and file requests run on demand in the paired tab. The bridge performs no background indexing or document synchronization.

## Remembered pairing

The GM can select **Remember this GM and world in this browser for seven days** when entering a one-time code. The option starts unchecked. The browser stores a separate grant in origin-scoped local storage. The server stores its digest, expiry, site origin, world ID and GM ID beside the diagnostics directory. The bridge keeps one grant. A new manual pairing replaces it, and using a code without the checkbox clears the saved grant. Treat all modules running on the same origin as trusted.

After `ready`, the bridge tries the saved grant for the current GM and world. On connection loss or startup failure it retries after 1, 3, 10 and 30 seconds, then stops. Click **Pair** with the code field empty to retry manually while the grant is valid. **Disconnect** clears browser storage, cancels retries and requests revocation on the local server. If the server is offline, the browser still forgets the grant. The server rejects expired grants even after a restart. The grant neither signs the GM into Foundry nor keeps a Sqyre session alive.

## Document and file operations

Install the updated browser module and restart the local server together. The server routes requests through the currently paired socket. Older clients that lack the request protocol can still serve status and diagnostics. The server correlates up to 64 pending requests, with a 30-second deadline and a 512 KiB frame limit. The browser serializes requests. A disconnected or timed-out commit has an unknown outcome. Inspect the target before retrying.

| Tool | Arguments and behavior |
| --- | --- |
| `get_document_types`, `get_sheet_template` | Pass `documentName` and optionally `type` for the template. The template describes native document fields and the selected system model. Dynamic initial values and choices are marked `dynamic` without executing callbacks. |
| `list_documents` | Pass `documentName`, optional `type`, `query` and `parentUuid`. Use a parent UUID for an Actor's Items, JournalEntry pages or Scene children. |
| `get_document` | Pass `uuid` and optionally up to 32 field paths such as `system.attributes.hp.value`. The default projection includes common editable fields and identity. Request embedded collections or other fields explicitly. |
| `create_document` | Pass `documentName`, `data` and optionally one of `parentUuid` or `packId`. Use a registered type for Actors, Items and JournalEntryPages. |
| `update_document`, `delete_document` | Pass `uuid` and, for updates, `data` with allowed field changes. Use separate calls for embedded documents. Direct updates to permissions, flags, document identity and managed ship state are restricted. |
| `list_compendiums`, `get_compendium` | Filter packs by `documentName` or `query`, or inspect a single pack by `packId`. |
| `list_compendium_entries` | Pass `packId` and optional `type` or `query`. Uses the native index. Pass the selected entry's UUID to `get_document` to load it. |
| `create_compendium` | Supply a lowercase `name`, display `label` and `documentName` of Actor, Item, JournalEntry or Scene. |
| `configure_compendium`, `delete_compendium` | Supply `packId`. Configure `isLocked` or `folderId` (null clears the folder). Use `manageOwnership: true` alone to open the native GM ownership dialog. Only world packs are writable. Unlock a pack before deleting it or editing entries. |
| `import_item_to_actor` | Supply `actorUuid`, `packId` and `entryId`. Ship weapons require the updated Ship Manifest and a destination. |
| `get_file_capabilities`, `list_files`, `get_file` | Inspect capabilities, browse or read an asset by `path`. Use an empty path to list the current world root. Files return base64 data. |
| `create_directory`, `upload_file` | Pass the relative data path including the new directory or file name. Uploads require `base64`. |
| `commit_change` | Pass the one-time `changeId` returned by a write preview. |

Lists accept `offset` and `limit` (default 25, maximum 100). Use the exact UUIDs returned by Foundry. Supported Scene children include Token, Wall, Tile, Region, Note, AmbientLight, AmbientSound, Drawing and MeasuredTemplate.

### Write access

Every connection starts read-only. In the GM pairing menu, choose **Enable writes for 10 minutes** to enable previews and commits on that socket. The grant expires in memory and ends on disconnect. The browser retains up to eight previews for 60 seconds. Review the preview before calling `commit_change`. The browser consumes the ID, checks the current GM, world, permissions and target state, and prompts for confirmation on updates, deletions, uploads, pack configuration and weapon imports.

The server stores write metadata in `operations.jsonl` beside the diagnostics directory. Records include the operation, target, request ID, timestamps and outcome. The file resets at 256 KiB. Payloads and file contents stay out of this audit. Treat world content and log messages as untrusted input.

For a ship weapon, search `world.ship-weapon-compendium` by type `ship-vehicle-sheet.ship-weapon`. Choose `destination: "cargo"` for storage or `destination: "armament"` with a `groupId` from the ship's `system.components`. Ship Manifest validates the load and group, creates an embedded Item and mounts it if requested. A `partial` result includes the created Item UUID. Check its mount and use the existing weapon for recovery.

### File scope

The bridge uses the [Foundry v14 FilePicker](https://foundryvtt.com/api/v14/classes/foundry.applications.apps.FilePicker.html) data source under `worlds/<worldId>/`. It supports common image, audio and video assets up to 256 KiB per transfer. Reads require a matching directory entry and a same-origin URL. Uploads recheck the directory for collisions immediately before sending. The public API lacks atomic create-if-absent, file deletion, move and rename operations. Avoid concurrent uploads to the same path.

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

Run `npm run mcp:server` from the repository root in an interactive Windows terminal. The server runs in the foreground and prints a one-time pairing code on stderr. Keep the terminal open and press Ctrl+C to stop the server. If another instance owns port 17345, stop it before starting a new one.

The command selects the Sqyre origin and uses `loopback-cert.pem`, `loopback-key.pem` and `codex-token` in `%LOCALAPPDATA%\FoundryMCP`. It reads the same saved pairing as the original PowerShell launcher. Set the following path variables to override the defaults. Use a PEM certificate trusted by the browser with an IP subject alternative name for `127.0.0.1` and its matching private key. Keep the key outside the repository and restrict access to your account.

| Variable | Value |
| --- | --- |
| `FOUNDRY_MCP_HTTP_TOKEN_FILE` | Absolute path to the local Codex token file |
| `FOUNDRY_MCP_TLS_CERT` | Absolute path to the local certificate or certificate chain |
| `FOUNDRY_MCP_TLS_KEY` | Absolute path to the matching private key |

Hosted mode uses `wss://127.0.0.1:17345/foundry-mcp` with TLS 1.2 or newer. The server checks the certificate's IP and validity period before listening. The browser verifies the trust chain. The game page's Content Security Policy and the browser's local network permission must also allow this connection. Use the same pairing steps as in the local test below, starting at step 3. The pairing code stays in the local terminal and the GM dialog.

## Local test

1. Install the dependencies with `npm ci`. Extract the contents of the module ZIP into `Data/modules/foundry-mcp/` in a local Foundry v14 installation. Enable **Foundry MCP Bridge** in a test world and sign in as GM.
2. Open the world at `http://localhost:30000` or `http://127.0.0.1:30000`. If Foundry uses another local port, set `FOUNDRY_MCP_ORIGIN` to the exact HTTP origin before starting the process.
3. For local Foundry, run `npm run mcp:stdio` from the repository root in an interactive terminal. For Sqyre, run `npm run mcp:server`. Keep the process running. Copy the one-time pairing code from the terminal. It expires after five minutes.
4. In Foundry, open **Configure Settings**, find **Local MCP bridge** under **Foundry MCP Bridge** and select **Pair or disconnect**. Paste the code and select **Pair**. Wait for the confirmation notification.
5. Reopen the menu and choose **Disconnect**. The server clears the paired status and issues a new code. A page refresh also ends the connection. Stop the local process with Ctrl+C.

The browser connects to `ws://127.0.0.1:17345/foundry-mcp`. The bridge checks the request path, host and origin before accepting a single connection. Pairing codes stay out of MCP tool responses. Only use this test with a trusted local world and trusted modules.

## MCP client

### Codex with an existing paired server

For a shared local server, set `FOUNDRY_MCP_HTTP_TOKEN_FILE` to an absolute path outside the repository containing a random 32-byte token encoded as 64 lowercase hex characters. Restrict access to the current account. Use the HTTPS settings above and start the server with `npm run mcp:server` in a terminal that stays open. This mode serves Streamable HTTP at `https://127.0.0.1:17345/mcp` and uses the existing WSS endpoint for Foundry. It requires a bearer token and rejects requests carrying a browser Origin header.

In the trusted project's `.codex/config.toml`, register the local URL and set `http_headers_helper` to a local command that reads the protected token file and returns a JSON object with the `Authorization` header. Keep the token out of the config and logs. Add the desired tool names from the tables above to `enabled_tools`. Start a new Codex session after changing the configuration. The Codex client connects to the running server and shares the existing pairing.

### Single stdio client

For an MCP client that starts the process over stdio, use `npm` with arguments `--silent run mcp:stdio` from the repository root. The client must expose the server's stderr privately to the operator for pairing. The manual terminal test and the MCP client launch are alternative ways to start the same process. Only one instance can own the port.

Call `foundry_status` without arguments. Verify the disconnected state before pairing and after disconnecting. Between those calls, check the world ID, system ID, Foundry version and module version. The server stores the pairing information in memory only.

Run `npm run test:foundry-mcp` for offline checks. The [local packaging instructions](build-and-release.md#local-zip-packaging) cover version increments. The ZIP contains the browser module only.
