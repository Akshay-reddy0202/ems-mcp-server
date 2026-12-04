import { describe, it, expect, vi, afterEach } from "vitest";
import { createMcpHandler } from "@modelcontextprotocol/server";
import {
  listEmployeesInputSchema,
  updateEmployeeInputSchema,
} from "../src/schemas/employee.schema.js";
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

describe("listEmployeesInputSchema", () => {
  it("applies default page and pageSize", () => {
    expect(listEmployeesInputSchema.parse({})).toEqual({
      page: 1,
      pageSize: 20,
    });
  });

  it("rejects out-of-range pagination and blank search", () => {
    expect(listEmployeesInputSchema.safeParse({ page: 0 }).success).toBe(false);
    expect(listEmployeesInputSchema.safeParse({ pageSize: 101 }).success).toBe(
      false,
    );
    expect(listEmployeesInputSchema.safeParse({ search: "   " }).success).toBe(
      false,
    );
  });
});

describe("list_employees MCP tool", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("registers list_employees with read-only annotations in tools/list", async () => {
    const handler = createMcpHandler(createEmsMcpServer);

    const res = await callMcp(handler, {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/list",
    });

    expect(res.status).toBe(200);
    const payload = await parseMcpResponse(res);
    const tool = payload.result.tools.find(
      (t: { name: string }) => t.name === "list_employees",
    );

    expect(tool).toBeDefined();
    expect(tool.annotations).toMatchObject({
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
    });
    expect(tool.inputSchema.properties).toHaveProperty("page");
    expect(tool.inputSchema.properties).toHaveProperty("search");

    await handler.close();
  });

  it("forwards query params and Bearer JWT to GET /employees", async () => {
    const apiBody = {
      success: true,
      message: "Employees retrieved successfully",
      data: [{ id: "emp_1", employeeId: "E0001", fullName: "Ada Lovelace" }],
      page: 2,
      pageSize: 10,
      totalCount: 1,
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
        params: {
          name: "list_employees",
          arguments: {
            page: 2,
            pageSize: 10,
            search: "E0001",
            departmentId: "dept_1",
          },
        },
      },
      "user-jwt",
    );

    expect(res.status).toBe(200);
    const payload = await parseMcpResponse(res);
    expect(payload.result.isError).toBeUndefined();
    expect(JSON.parse(payload.result.content[0].text)).toEqual(apiBody);

    const [calledUrl, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toBe(
      "http://localhost:3000/api/employees?page=2&pageSize=10&search=E0001&departmentId=dept_1",
    );
    expect(init.headers).toMatchObject({
      Authorization: "Bearer user-jwt",
    });

    await handler.close();
  });

  it("returns 401 tool error when Authorization header is missing", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const handler = createMcpHandler(createEmsMcpServer);
    const res = await callMcp(handler, {
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: {
        name: "list_employees",
        arguments: {},
      },
    });

    const payload = await parseMcpResponse(res);
    expect(payload.result.isError).toBe(true);
    expect(payload.result.content[0].text).toContain("EMS API error (401)");
    expect(fetchMock).not.toHaveBeenCalled();

    await handler.close();
  });

  it("surfaces backend 401 error when JWT is expired or invalid", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: false,
          message: "Invalid or expired access token",
        }),
        {
          status: 401,
          headers: { "content-type": "application/json" },
        },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const handler = createMcpHandler(createEmsMcpServer);
    const res = await callMcp(
      handler,
      {
        jsonrpc: "2.0",
        id: 4,
        method: "tools/call",
        params: { name: "list_employees", arguments: {} },
      },
      "expired-jwt",
    );

    const payload = await parseMcpResponse(res);
    expect(payload.result.isError).toBe(true);
    expect(payload.result.content[0].text).toBe(
      "EMS API error (401): Invalid or expired access token",
    );

    await handler.close();
  });
});

describe("updateEmployeeInputSchema", () => {
  it("accepts partial updates including managerId: null and valid joiningDate", () => {
    expect(
      updateEmployeeInputSchema.parse({
        id: "emp_1",
        managerId: null,
        salary: 75000,
        joiningDate: "2026-01-15",
      }),
    ).toEqual({
      id: "emp_1",
      managerId: null,
      salary: 75000,
      joiningDate: "2026-01-15",
    });
  });

  it("rejects empty updates, non-positive salary, and invalid joiningDate", () => {
    expect(updateEmployeeInputSchema.safeParse({ id: "emp_1" }).success).toBe(
      false,
    );
    expect(
      updateEmployeeInputSchema.safeParse({ id: "emp_1", salary: 0 }).success,
    ).toBe(false);
    expect(
      updateEmployeeInputSchema.safeParse({
        id: "emp_1",
        joiningDate: "not-a-date",
      }).success,
    ).toBe(false);
  });
});

describe("update_employee MCP tool", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("registers update_employee with write annotations in tools/list", async () => {
    const handler = createMcpHandler(createEmsMcpServer);

    const res = await callMcp(handler, {
      jsonrpc: "2.0",
      id: 10,
      method: "tools/list",
    });

    expect(res.status).toBe(200);
    const payload = await parseMcpResponse(res);
    const tool = payload.result.tools.find(
      (t: { name: string }) => t.name === "update_employee",
    );

    expect(tool).toBeDefined();
    expect(tool.annotations).toMatchObject({
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
    });
    expect(tool.inputSchema.properties).toHaveProperty("id");
    expect(tool.inputSchema.properties).toHaveProperty("salary");
    expect(tool.inputSchema.properties).toHaveProperty("managerId");

    await handler.close();
  });

  it("forwards PATCH body including managerId: null and Bearer JWT", async () => {
    const apiBody = {
      success: true,
      message: "Employee updated successfully",
      data: { id: "emp_1", employeeId: "E0002", salary: 85000, manager: null },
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
        id: 11,
        method: "tools/call",
        params: {
          name: "update_employee",
          arguments: {
            id: "emp_1",
            salary: 85000,
            managerId: null,
          },
        },
      },
      "admin-jwt",
    );

    expect(res.status).toBe(200);
    const payload = await parseMcpResponse(res);
    expect(payload.result.isError).toBeUndefined();
    expect(JSON.parse(payload.result.content[0].text)).toEqual(apiBody);

    const [calledUrl, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toBe("http://localhost:3000/api/employees/emp_1");
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(init.body as string)).toEqual({
      salary: 85000,
      managerId: null,
    });
    expect(init.headers).toMatchObject({
      Authorization: "Bearer admin-jwt",
    });

    await handler.close();
  });

  it("surfaces 403 RBAC error when a non-Admin Employee calls update_employee", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: false,
          message: "You do not have permission to perform this action",
        }),
        {
          status: 403,
          headers: { "content-type": "application/json" },
        },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const handler = createMcpHandler(createEmsMcpServer);
    const res = await callMcp(
      handler,
      {
        jsonrpc: "2.0",
        id: 12,
        method: "tools/call",
        params: {
          name: "update_employee",
          arguments: { id: "emp_1", status: "Inactive" },
        },
      },
      "employee-jwt",
    );

    const payload = await parseMcpResponse(res);
    expect(payload.result.isError).toBe(true);
    expect(payload.result.content[0].text).toBe(
      "EMS API error (403): You do not have permission to perform this action",
    );

    await handler.close();
  });
});
