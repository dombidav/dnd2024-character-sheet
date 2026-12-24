# Foundry MCP connection test

The [Foundry module](../packages/foundry-mcp) pairs one local GM browser tab with the [Node.js server](../packages/foundry-mcp-server). The only MCP tool, `foundry_status`, reads the connection state and the four identifiers sent during pairing. It makes no new Foundry requests. The module registers a single `ready` hook at load time. The GM menu appears after readiness and opens a socket only when the GM submits a code.

## Local test

1. Install the dependencies with `npm ci`. Extract the contents of the module ZIP into `Data/modules/foundry-mcp/` in a local Foundry v14 installation. Enable **Foundry MCP Bridge** in a test world and sign in as GM.
2. Open the world at `http://localhost:30000` or `http://127.0.0.1:30000`. If Foundry uses another local port, set `FOUNDRY_MCP_ORIGIN` to the exact HTTP origin before starting the process.
3. Run `npm run mcp:server` from the repository root in an interactive terminal. Keep the process running. Copy the one-time pairing code from the terminal. It expires after five minutes.
4. In Foundry, open **Configure Settings**, find **Local MCP bridge** under **Foundry MCP Bridge** and select **Pair or disconnect**. Paste the code and select **Pair**. Wait for the confirmation notification.
5. Reopen the menu and choose **Disconnect**. The server clears the paired status and issues a new code. A page refresh also ends the connection. Stop the local process with Ctrl+C.

The browser connects to `ws://127.0.0.1:17345/foundry-mcp`. The bridge checks the request path, host and origin before accepting a single connection. Pairing codes stay out of MCP tool responses. Only use this test with a trusted local world and trusted modules.

## MCP client

For an MCP client that starts the process over stdio, use `npm` with arguments `--silent run mcp:server` from the repository root. The client must expose the server's stderr privately to the operator for pairing. The manual terminal test and the MCP client launch are alternative ways to start the same process. Only one instance can own the port.

Call `foundry_status` without arguments. Verify the disconnected state before pairing and after disconnecting. Between those calls, check the world ID, system ID, Foundry version and module version. The server stores the pairing information in memory only.

Run `npm run test:foundry-mcp` for offline checks. The [local packaging instructions](build-and-release.md#local-zip-packaging) cover version increments. The ZIP contains the browser module only.
