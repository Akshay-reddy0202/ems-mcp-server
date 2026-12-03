import { describe, it, expect, vi, afterEach } from "vitest";
import { createMcpHandler } from "@modelcontextprotocol/server";
import * as EmsClientModule from "../src/clients/ems-api.client.js";
import { createEmsMcpServer } from "../src/server.js";

describe("createEmsMcpServer", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("extracts Bearer token from ctx.requestInfo on HTTP requests", () => {
    const clientSpy = vi.spyOn(EmsClientModule, "EmsApiClient");

    const server = createEmsMcpServer({
      era: "modern",
      requestInfo: new Request("http://127.0.0.1:3001/mcp", {
        headers: { authorization: "Bearer http-user-jwt" },
      }),
    });

    expect(server).toBeDefined();
    expect(clientSpy).toHaveBeenCalledWith("http-user-jwt");
  });

  it("does NOT fall back to EMS_ACCESS_TOKEN when HTTP request has no Authorization header", async () => {
    vi.doMock("../src/config/env.js", () => ({
      env: {
        NODE_ENV: "test",
        EMS_API_BASE_URL: "http://localhost:3000/api",
        MCP_HOST: "127.0.0.1",
        MCP_PORT: 3001,
        EMS_REQUEST_TIMEOUT_MS: 10000,
        EMS_ACCESS_TOKEN: "stdio-only-secret-token",
      },
    }));

    const clientMod = await import("../src/clients/ems-api.client.js");
    const clientSpy = vi.spyOn(clientMod, "EmsApiClient");
    const { createEmsMcpServer: createMockedServer } = await import(
      "../src/server.js"
    );

    createMockedServer({
      era: "modern",
      requestInfo: new Request("http://127.0.0.1:3001/mcp"),
    });

    expect(clientSpy).toHaveBeenCalledWith(undefined);
  });

  it("falls back to EMS_ACCESS_TOKEN in STDIO mode (no requestInfo)", async () => {
    vi.doMock("../src/config/env.js", () => ({
      env: {
        NODE_ENV: "test",
        EMS_API_BASE_URL: "http://localhost:3000/api",
        MCP_HOST: "127.0.0.1",
        MCP_PORT: 3001,
        EMS_REQUEST_TIMEOUT_MS: 10000,
        EMS_ACCESS_TOKEN: "stdio-only-secret-token",
      },
    }));

    const clientMod = await import("../src/clients/ems-api.client.js");
    const clientSpy = vi.spyOn(clientMod, "EmsApiClient");
    const { createEmsMcpServer: createMockedServer } = await import(
      "../src/server.js"
    );

    createMockedServer();

    expect(clientSpy).toHaveBeenCalledWith("stdio-only-secret-token");
  });

  it("responds to MCP initialize over createMcpHandler", async () => {
    const handler = createMcpHandler(createEmsMcpServer);

    const response = await handler.fetch(
      new Request("http://127.0.0.1:3001/mcp", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "initialize",
          params: {
            protocolVersion: "2025-03-26",
            capabilities: {},
            clientInfo: { name: "vitest-client", version: "1.0.0" },
          },
        }),
      }),
    );

    expect(response.status).toBe(200);
    const body = await response.text();
    expect(body).toContain("ems-mcp-server");
    await handler.close();
  });
});
