import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { createEmsMcpServer } from "./server.js";

const handle = serveStdio(createEmsMcpServer, {
  onerror: (error) => {
    console.error("STDIO transport error:", error);
  },
});

console.error("EMS MCP server listening on STDIO");
const shutdown = async () => {
  await handle.close();
  process.exit(0);
};

process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());
