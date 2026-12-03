import { Readable } from "node:stream";
import type { IncomingMessage, ServerResponse } from "node:http";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

type NodeRequestHandler = (
  req: IncomingMessage,
  res: ServerResponse,
) => Promise<void> | void;

const createMockResponse = () => {
  let statusCode = 200;
  let headers: Record<string, string | string[]> = {};
  const chunks: string[] = [];
  let resolveDone!: () => void;
  const done = new Promise<void>((resolve) => {
    resolveDone = resolve;
  });

  const res = {
    destroyed: false,
    headersSent: false,
    writeHead: vi.fn((code: number, hdrs?: Record<string, string | string[]>) => {
      statusCode = code;
      res.headersSent = true;
      if (hdrs) {
        headers = { ...headers, ...hdrs };
      }
      return res;
    }),
    write: vi.fn((chunk: string | Uint8Array) => {
      chunks.push(
        typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8"),
      );
      return true;
    }),
    end: vi.fn((chunk?: string | Uint8Array) => {
      if (chunk !== undefined) {
        chunks.push(
          typeof chunk === "string"
            ? chunk
            : Buffer.from(chunk).toString("utf8"),
        );
      }
      resolveDone();
      return res;
    }),
    on: vi.fn(() => res),
  };

  return {
    res: res as unknown as ServerResponse,
    done,
    getStatus: () => statusCode,
    getHeaders: () => headers,
    getBody: () => chunks.join(""),
  };
};

const createMockRequest = (options: {
  method: string;
  url: string;
  headers?: Record<string, string>;
  body?: unknown;
}): IncomingMessage => {
  const payload =
    options.body !== undefined ? JSON.stringify(options.body) : undefined;
  const stream = Readable.from(payload ? [Buffer.from(payload)] : []);

  return Object.assign(stream, {
    method: options.method,
    url: options.url,
    headers: options.headers ?? {},
  }) as unknown as IncomingMessage;
};

describe("http server routing and security guards", () => {
  let requestHandler: NodeRequestHandler;

  beforeEach(async () => {
    vi.resetModules();

    vi.doMock("node:http", () => ({
      createServer: vi.fn((handler: NodeRequestHandler) => {
        requestHandler = handler;
        return {
          listen: vi.fn((_port: number, _host: string, cb?: () => void) => {
            cb?.();
          }),
          close: vi.fn((cb?: () => void) => cb?.()),
        };
      }),
    }));

    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(process, "on").mockImplementation(() => process);

    await import("../src/http.js");
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.doUnmock("node:http");
  });

  it("returns 200 on GET /health", async () => {
    const req = createMockRequest({
      method: "GET",
      url: "/health",
      headers: { host: "127.0.0.1:3001" },
    });
    const mockRes = createMockResponse();

    requestHandler(req, mockRes.res);
    await mockRes.done;

    expect(mockRes.getStatus()).toBe(200);
    expect(JSON.parse(mockRes.getBody())).toEqual({
      status: "ok",
      server: "ems-mcp-server",
    });
  });

  it("returns 400 for malformed request URL", async () => {
    const req = createMockRequest({
      method: "GET",
      url: "http://[invalid",
      headers: { host: "127.0.0.1:3001" },
    });
    const mockRes = createMockResponse();

    requestHandler(req, mockRes.res);
    await mockRes.done;

    expect(mockRes.getStatus()).toBe(400);
    expect(JSON.parse(mockRes.getBody())).toEqual({
      error: "Invalid request URL",
    });
  });

  it("returns 404 for unknown routes", async () => {
    const req = createMockRequest({
      method: "GET",
      url: "/unknown",
      headers: { host: "127.0.0.1:3001" },
    });
    const mockRes = createMockResponse();

    requestHandler(req, mockRes.res);
    await mockRes.done;

    expect(mockRes.getStatus()).toBe(404);
    expect(JSON.parse(mockRes.getBody())).toEqual({ error: "Not found" });
  });

  it("rejects /mcp requests with disallowed Host header (403)", async () => {
    const req = createMockRequest({
      method: "POST",
      url: "/mcp",
      headers: { host: "evil.example.com:3001" },
    });
    const mockRes = createMockResponse();

    requestHandler(req, mockRes.res);
    await mockRes.done;

    expect(mockRes.getStatus()).toBe(403);
    expect(JSON.parse(mockRes.getBody())).toMatchObject({
      jsonrpc: "2.0",
      error: { code: -32000 },
    });
  });

  it("rejects /mcp requests with disallowed Origin header (403)", async () => {
    const req = createMockRequest({
      method: "POST",
      url: "/mcp",
      headers: {
        host: "127.0.0.1:3001",
        origin: "https://malicious.example.com",
      },
    });
    const mockRes = createMockResponse();

    requestHandler(req, mockRes.res);
    await mockRes.done;

    expect(mockRes.getStatus()).toBe(403);
    expect(JSON.parse(mockRes.getBody())).toMatchObject({
      jsonrpc: "2.0",
      error: { code: -32000 },
    });
  });

  it("handles valid localhost /mcp initialize requests through toNodeHandler", async () => {
    const req = createMockRequest({
      method: "POST",
      url: "/mcp",
      headers: {
        host: "127.0.0.1:3001",
        origin: "http://localhost:6274",
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: {
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-03-26",
          capabilities: {},
          clientInfo: { name: "vitest-http", version: "1.0.0" },
        },
      },
    });
    const mockRes = createMockResponse();

    requestHandler(req, mockRes.res);
    await mockRes.done;

    expect(mockRes.getStatus()).toBe(200);
    expect(mockRes.getBody()).toContain("ems-mcp-server");
  });
});
