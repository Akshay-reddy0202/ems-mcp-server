import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import { createMcpHandler } from "@modelcontextprotocol/server";
import {
  localhostHostValidation,
  localhostOriginValidation,
  toNodeHandler,
} from "@modelcontextprotocol/node";
import { env } from "./config/env.js";
import { createEmsMcpServer } from "./server.js";

const validateHost = localhostHostValidation();
const validateOrigin = localhostOriginValidation();

const mcpHandler = createMcpHandler(createEmsMcpServer, {
  onerror: (error) => {
    console.error("MCP HTTP handler error:", error);
  },
});

const nodeMcpHandler = toNodeHandler(mcpHandler, {
  onerror: (error) => {
    console.error("Node MCP adapter error:", error);
  },
});

const handleHttpRequest = async (
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> => {
  let pathname: string;
  try {
    pathname = new URL(req.url ?? "/", "http://localhost").pathname;
  } catch {
    res.writeHead(400, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Invalid request URL" }));
    return;
  }

  if (req.method === "GET" && pathname === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ status: "ok", server: "ems-mcp-server" }));
    return;
  }

  if (pathname === "/mcp") {
    if (!validateHost(req, res) || !validateOrigin(req, res)) {
      return;
    }

    await nodeMcpHandler(req, res);
    return;
  }

  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "Not found" }));
};

const httpServer = createServer((req, res) => {
  void handleHttpRequest(req, res).catch((error) => {
    console.error("Unhandled HTTP request error:", error);
    if (!res.headersSent) {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Internal server error" }));
    } else if (!res.destroyed) {
      res.end();
    }
  });
});

httpServer.listen(env.MCP_PORT, env.MCP_HOST, () => {
  console.error(
    `EMS MCP Streamable HTTP server listening at http://${env.MCP_HOST}:${env.MCP_PORT}/mcp`,
  );
});

let isShuttingDown = false;

const shutdown = async () => {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;

  try {
    await mcpHandler.close();
  } catch (error) {
    console.error("Error closing MCP HTTP handler:", error);
  }

  httpServer.close(() => {
    process.exit(0);
  });
};

process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());
