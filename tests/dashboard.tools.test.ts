import { describe, it, expect, vi, afterEach } from "vitest";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { getDashboardInputSchema } from "../src/schemas/dashboard.schema.js";
import { createEmsMcpServer } from "../src/server.js";

const parseMcpResponse = async (res: Response) => {
  const text = await res.text();
  const dataLine = text.split("\n").find((line) => line.startsWith("data: "));
  return JSON.parse(dataLine ? dataLine.slice(6) : text);
};

const callMcp = (
  handler: ReturnType<typeof createMcpHandler>,
  body: unknown,
  token?: string,
) =>
  handler.fetch(
    new Request("http://127.0.0.1:3001/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    }),
  );

describe("dashboard schema", () => {
  it("accepts empty object for getDashboardInputSchema", () => {
    expect(getDashboardInputSchema.parse({})).toEqual({});
  });
});

describe("get_dashboard MCP tool", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("registers get_dashboard with read-only annotations in tools/list", async () => {
    const handler = createMcpHandler(createEmsMcpServer);

    const res = await callMcp(handler, {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/list",
    });

    expect(res.status).toBe(200);
    const payload = await parseMcpResponse(res);
    const tool = payload.result.tools.find(
      (t: { name: string }) => t.name === "get_dashboard",
    );

    expect(tool).toBeDefined();
    expect(tool.annotations).toMatchObject({
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
    });

    await handler.close();
  });

  it("forwards Bearer JWT to GET /dashboard and returns analytics", async () => {
    const apiBody = {
      success: true,
      message: "Dashboard data retrieved successfully",
      data: {
        summary: {
          totalEmployees: 10,
          totalActiveEmployees: 9,
          totalDepartments: 3,
          totalSalary: 950000,
        },
        departmentDistribution: [
          { id: "dept_1", name: "Engineering", employeeCount: 6 },
        ],
        employeeGrowth: [{ month: "2026-12-01T00:00:00.000Z", employees: 10 }],
        recentEmployees: [],
      },
    };
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(apiBody), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const handler = createMcpHandler(createEmsMcpServer);
    const res = await callMcp(
      handler,
      {
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: { name: "get_dashboard", arguments: {} },
      },
      "admin-jwt",
    );

    const payload = await parseMcpResponse(res);
    expect(payload.result.isError).toBeUndefined();
    expect(JSON.parse(payload.result.content[0].text)).toEqual(apiBody);

    const [calledUrl, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toBe("http://localhost:3000/api/dashboard");
    expect(init.method).toBe("GET");
    expect(init.headers).toMatchObject({ Authorization: "Bearer admin-jwt" });

    await handler.close();
  });

  it("returns 401 when Authorization header is missing", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const handler = createMcpHandler(createEmsMcpServer);
    const res = await callMcp(handler, {
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: { name: "get_dashboard", arguments: {} },
    });

    const payload = await parseMcpResponse(res);
    expect(payload.result.isError).toBe(true);
    expect(payload.result.content[0].text).toContain("EMS API error (401)");
    expect(fetchMock).not.toHaveBeenCalled();

    await handler.close();
  });
});
