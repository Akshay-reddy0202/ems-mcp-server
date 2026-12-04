import { describe, it, expect, vi, afterEach } from "vitest";
import { createMcpHandler } from "@modelcontextprotocol/server";
import {
  createDepartmentInputSchema,
  deleteDepartmentInputSchema,
  getDepartmentInputSchema,
  listDepartmentsInputSchema,
  updateDepartmentInputSchema,
} from "../src/schemas/department.schema.js";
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

describe("department read schemas", () => {
  it("accepts empty object for listDepartmentsInputSchema", () => {
    expect(listDepartmentsInputSchema.parse({})).toEqual({});
  });

  it("trims valid id and rejects empty or whitespace-only id", () => {
    expect(getDepartmentInputSchema.parse({ id: "  dept_1  " })).toEqual({
      id: "dept_1",
    });
    expect(getDepartmentInputSchema.safeParse({ id: "" }).success).toBe(false);
    expect(getDepartmentInputSchema.safeParse({ id: "   " }).success).toBe(
      false,
    );
  });
});

describe("department read MCP tools", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("registers list_departments and get_department with read-only annotations", async () => {
    const handler = createMcpHandler(createEmsMcpServer);

    const res = await callMcp(handler, {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/list",
    });

    expect(res.status).toBe(200);
    const payload = await parseMcpResponse(res);

    const listTool = payload.result.tools.find(
      (t: { name: string }) => t.name === "list_departments",
    );
    const getTool = payload.result.tools.find(
      (t: { name: string }) => t.name === "get_department",
    );

    expect(listTool).toBeDefined();
    expect(listTool.annotations).toMatchObject({
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
    });

    expect(getTool).toBeDefined();
    expect(getTool.annotations).toMatchObject({
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
    });
    expect(getTool.inputSchema.properties).toHaveProperty("id");

    await handler.close();
  });

  it("forwards Bearer JWT to GET /departments in list_departments", async () => {
    const apiBody = {
      success: true,
      message: "Departments retrieved successfully",
      data: [{ id: "dept_1", name: "Engineering", code: "ENG", status: "Active" }],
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
        params: { name: "list_departments", arguments: {} },
      },
      "user-jwt",
    );

    const payload = await parseMcpResponse(res);
    expect(payload.result.isError).toBeUndefined();
    expect(JSON.parse(payload.result.content[0].text)).toEqual(apiBody);

    const [calledUrl, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toBe("http://localhost:3000/api/departments");
    expect(init.method).toBe("GET");
    expect(init.headers).toMatchObject({ Authorization: "Bearer user-jwt" });

    await handler.close();
  });

  it("forwards encoded id and Bearer JWT to GET /departments/:id", async () => {
    const apiBody = {
      success: true,
      message: "Department retrieved successfully",
      data: {
        id: "dept_1",
        name: "Engineering",
        code: "ENG",
        employees: [],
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
        id: 3,
        method: "tools/call",
        params: { name: "get_department", arguments: { id: "dept/1" } },
      },
      "user-jwt",
    );

    const payload = await parseMcpResponse(res);
    expect(payload.result.isError).toBeUndefined();
    expect(JSON.parse(payload.result.content[0].text)).toEqual(apiBody);

    const [calledUrl] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toBe("http://localhost:3000/api/departments/dept%2F1");

    await handler.close();
  });

  it("surfaces 404 Department not found and 401 missing token errors", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ success: false, message: "Department not found" }),
        {
          status: 404,
          headers: { "content-type": "application/json" },
        },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const handler = createMcpHandler(createEmsMcpServer);

    const notFoundRes = await callMcp(
      handler,
      {
        jsonrpc: "2.0",
        id: 4,
        method: "tools/call",
        params: { name: "get_department", arguments: { id: "missing_id" } },
      },
      "user-jwt",
    );
    const notFoundPayload = await parseMcpResponse(notFoundRes);
    expect(notFoundPayload.result.isError).toBe(true);
    expect(notFoundPayload.result.content[0].text).toBe(
      "EMS API error (404): Department not found",
    );

    const unauthRes = await callMcp(handler, {
      jsonrpc: "2.0",
      id: 5,
      method: "tools/call",
      params: { name: "list_departments", arguments: {} },
    });
    const unauthPayload = await parseMcpResponse(unauthRes);
    expect(unauthPayload.result.isError).toBe(true);
    expect(unauthPayload.result.content[0].text).toContain(
      "EMS API error (401)",
    );

    await handler.close();
  });
});

describe("createDepartmentInputSchema", () => {
  it("applies default description and status and trims inputs", () => {
    expect(
      createDepartmentInputSchema.parse({
        name: "  Quality Assurance  ",
        code: "  QA  ",
      }),
    ).toEqual({
      name: "Quality Assurance",
      code: "QA",
      description: "",
      status: "Active",
    });
  });

  it("rejects short name/code, long code, and over-100-char description", () => {
    expect(
      createDepartmentInputSchema.safeParse({ name: "A", code: "ENG" }).success,
    ).toBe(false);
    expect(
      createDepartmentInputSchema.safeParse({ name: "Engineering", code: "E" })
        .success,
    ).toBe(false);
    expect(
      createDepartmentInputSchema.safeParse({
        name: "Engineering",
        code: "TOOLONGCODE",
      }).success,
    ).toBe(false);
    expect(
      createDepartmentInputSchema.safeParse({
        name: "Engineering",
        code: "ENG",
        description: "x".repeat(101),
      }).success,
    ).toBe(false);
  });
});

describe("create_department MCP tool", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("registers create_department with non-idempotent write annotations", async () => {
    const handler = createMcpHandler(createEmsMcpServer);

    const res = await callMcp(handler, {
      jsonrpc: "2.0",
      id: 10,
      method: "tools/list",
    });

    const payload = await parseMcpResponse(res);
    const tool = payload.result.tools.find(
      (t: { name: string }) => t.name === "create_department",
    );

    expect(tool).toBeDefined();
    expect(tool.annotations).toMatchObject({
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
    });
    expect(tool.inputSchema.properties).toHaveProperty("name");
    expect(tool.inputSchema.properties).toHaveProperty("code");
    expect(tool.inputSchema.properties).toHaveProperty("description");
    expect(tool.inputSchema.properties).toHaveProperty("status");

    await handler.close();
  });

  it("forwards POST /departments body and Admin Bearer JWT", async () => {
    const apiBody = {
      success: true,
      message: "Department created successfully",
      data: {
        id: "dept_2",
        name: "Quality Assurance",
        code: "QA",
        description: "",
        status: "Active",
      },
    };
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(apiBody), {
        status: 201,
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
          name: "create_department",
          arguments: { name: "Quality Assurance", code: "QA" },
        },
      },
      "admin-jwt",
    );

    const payload = await parseMcpResponse(res);
    expect(payload.result.isError).toBeUndefined();
    expect(JSON.parse(payload.result.content[0].text)).toEqual(apiBody);

    const [calledUrl, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toBe("http://localhost:3000/api/departments");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({
      name: "Quality Assurance",
      code: "QA",
      description: "",
      status: "Active",
    });
    expect(init.headers).toMatchObject({ Authorization: "Bearer admin-jwt" });

    await handler.close();
  });

  it("surfaces 403 RBAC and 409 duplicate department errors", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: false,
            message: "You do not have permission to perform this action",
          }),
          { status: 403, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: false,
            message: "A department with this name or code already exists",
          }),
          { status: 409, headers: { "content-type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const handler = createMcpHandler(createEmsMcpServer);

    const forbiddenRes = await callMcp(
      handler,
      {
        jsonrpc: "2.0",
        id: 12,
        method: "tools/call",
        params: {
          name: "create_department",
          arguments: { name: "Security", code: "SEC" },
        },
      },
      "employee-jwt",
    );
    const forbiddenPayload = await parseMcpResponse(forbiddenRes);
    expect(forbiddenPayload.result.isError).toBe(true);
    expect(forbiddenPayload.result.content[0].text).toBe(
      "EMS API error (403): You do not have permission to perform this action",
    );

    const conflictRes = await callMcp(
      handler,
      {
        jsonrpc: "2.0",
        id: 13,
        method: "tools/call",
        params: {
          name: "create_department",
          arguments: { name: "Engineering", code: "ENG" },
        },
      },
      "admin-jwt",
    );
    const conflictPayload = await parseMcpResponse(conflictRes);
    expect(conflictPayload.result.isError).toBe(true);
    expect(conflictPayload.result.content[0].text).toBe(
      "EMS API error (409): A department with this name or code already exists",
    );

    await handler.close();
  });
});

describe("updateDepartmentInputSchema", () => {
  it("accepts partial department updates and trims strings", () => {
    expect(
      updateDepartmentInputSchema.parse({
        id: "  dept_1  ",
        name: "  Platform Engineering  ",
        status: "Inactive",
      }),
    ).toEqual({
      id: "dept_1",
      name: "Platform Engineering",
      status: "Inactive",
    });
  });

  it("rejects empty updates and invalid field bounds", () => {
    expect(updateDepartmentInputSchema.safeParse({ id: "dept_1" }).success).toBe(
      false,
    );
    expect(
      updateDepartmentInputSchema.safeParse({ id: "dept_1", name: "X" })
        .success,
    ).toBe(false);
    expect(
      updateDepartmentInputSchema.safeParse({ id: "dept_1", code: "A" })
        .success,
    ).toBe(false);
  });
});

describe("update_department MCP tool", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("registers update_department with idempotent write annotations", async () => {
    const handler = createMcpHandler(createEmsMcpServer);

    const res = await callMcp(handler, {
      jsonrpc: "2.0",
      id: 20,
      method: "tools/list",
    });

    const payload = await parseMcpResponse(res);
    const tool = payload.result.tools.find(
      (t: { name: string }) => t.name === "update_department",
    );

    expect(tool).toBeDefined();
    expect(tool.annotations).toMatchObject({
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
    });
    expect(tool.inputSchema.properties).toHaveProperty("id");
    expect(tool.inputSchema.properties).toHaveProperty("name");
    expect(tool.inputSchema.properties).toHaveProperty("code");

    await handler.close();
  });

  it("forwards PATCH /departments/:id body and Admin Bearer JWT", async () => {
    const apiBody = {
      success: true,
      message: "Department updated successfully",
      data: {
        id: "dept_1",
        name: "Platform Engineering",
        code: "PLAT",
        description: "Core infra",
        status: "Active",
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
        id: 21,
        method: "tools/call",
        params: {
          name: "update_department",
          arguments: {
            id: "dept_1",
            name: "Platform Engineering",
            code: "PLAT",
          },
        },
      },
      "admin-jwt",
    );

    const payload = await parseMcpResponse(res);
    expect(payload.result.isError).toBeUndefined();
    expect(JSON.parse(payload.result.content[0].text)).toEqual(apiBody);

    const [calledUrl, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toBe("http://localhost:3000/api/departments/dept_1");
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(init.body as string)).toEqual({
      name: "Platform Engineering",
      code: "PLAT",
    });
    expect(init.headers).toMatchObject({ Authorization: "Bearer admin-jwt" });

    await handler.close();
  });

  it("surfaces 403, 404, and 409 errors from PATCH /departments/:id", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: false,
            message: "You do not have permission to perform this action",
          }),
          { status: 403, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ success: false, message: "Department not found" }),
          { status: 404, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: false,
            message: "A department with this name or code already exists",
          }),
          { status: 409, headers: { "content-type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const handler = createMcpHandler(createEmsMcpServer);

    const forbidden = await parseMcpResponse(
      await callMcp(
        handler,
        {
          jsonrpc: "2.0",
          id: 22,
          method: "tools/call",
          params: {
            name: "update_department",
            arguments: { id: "dept_1", status: "Inactive" },
          },
        },
        "employee-jwt",
      ),
    );
    expect(forbidden.result.isError).toBe(true);
    expect(forbidden.result.content[0].text).toContain("403");

    const notFound = await parseMcpResponse(
      await callMcp(
        handler,
        {
          jsonrpc: "2.0",
          id: 23,
          method: "tools/call",
          params: {
            name: "update_department",
            arguments: { id: "missing", name: "New Name" },
          },
        },
        "admin-jwt",
      ),
    );
    expect(notFound.result.isError).toBe(true);
    expect(notFound.result.content[0].text).toBe(
      "EMS API error (404): Department not found",
    );

    const conflict = await parseMcpResponse(
      await callMcp(
        handler,
        {
          jsonrpc: "2.0",
          id: 24,
          method: "tools/call",
          params: {
            name: "update_department",
            arguments: { id: "dept_1", code: "HR" },
          },
        },
        "admin-jwt",
      ),
    );
    expect(conflict.result.isError).toBe(true);
    expect(conflict.result.content[0].text).toBe(
      "EMS API error (409): A department with this name or code already exists",
    );

    await handler.close();
  });
});

describe("deleteDepartmentInputSchema", () => {
  it("trims valid id and rejects empty or blank id", () => {
    expect(deleteDepartmentInputSchema.parse({ id: "  dept_1  " })).toEqual({
      id: "dept_1",
    });
    expect(deleteDepartmentInputSchema.safeParse({ id: "" }).success).toBe(
      false,
    );
    expect(deleteDepartmentInputSchema.safeParse({ id: "   " }).success).toBe(
      false,
    );
  });
});

describe("delete_department MCP tool", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("registers delete_department with destructiveHint: true", async () => {
    const handler = createMcpHandler(createEmsMcpServer);

    const res = await callMcp(handler, {
      jsonrpc: "2.0",
      id: 30,
      method: "tools/list",
    });

    const payload = await parseMcpResponse(res);
    const tool = payload.result.tools.find(
      (t: { name: string }) => t.name === "delete_department",
    );

    expect(tool).toBeDefined();
    expect(tool.annotations).toMatchObject({
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
    });
    expect(tool.inputSchema.properties).toHaveProperty("id");

    await handler.close();
  });

  it("forwards DELETE /departments/:id with Admin Bearer JWT", async () => {
    const apiBody = {
      success: true,
      message: "Department deleted successfully",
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
        id: 31,
        method: "tools/call",
        params: { name: "delete_department", arguments: { id: "dept_9" } },
      },
      "admin-jwt",
    );

    const payload = await parseMcpResponse(res);
    expect(payload.result.isError).toBeUndefined();
    expect(JSON.parse(payload.result.content[0].text)).toEqual(apiBody);

    const [calledUrl, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toBe("http://localhost:3000/api/departments/dept_9");
    expect(init.method).toBe("DELETE");
    expect(init.headers).toMatchObject({ Authorization: "Bearer admin-jwt" });

    await handler.close();
  });

  it("surfaces 403, 404, and 409 assigned-employees errors", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: false,
            message: "You do not have permission to perform this action",
          }),
          { status: 403, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ success: false, message: "Department not found" }),
          { status: 404, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: false,
            message:
              "Cannot delete a department that has employees assigned to it",
          }),
          { status: 409, headers: { "content-type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const handler = createMcpHandler(createEmsMcpServer);

    const forbidden = await parseMcpResponse(
      await callMcp(
        handler,
        {
          jsonrpc: "2.0",
          id: 32,
          method: "tools/call",
          params: { name: "delete_department", arguments: { id: "dept_1" } },
        },
        "employee-jwt",
      ),
    );
    expect(forbidden.result.isError).toBe(true);
    expect(forbidden.result.content[0].text).toContain("403");

    const notFound = await parseMcpResponse(
      await callMcp(
        handler,
        {
          jsonrpc: "2.0",
          id: 33,
          method: "tools/call",
          params: { name: "delete_department", arguments: { id: "missing" } },
        },
        "admin-jwt",
      ),
    );
    expect(notFound.result.isError).toBe(true);
    expect(notFound.result.content[0].text).toBe(
      "EMS API error (404): Department not found",
    );

    const conflict = await parseMcpResponse(
      await callMcp(
        handler,
        {
          jsonrpc: "2.0",
          id: 34,
          method: "tools/call",
          params: { name: "delete_department", arguments: { id: "dept_1" } },
        },
        "admin-jwt",
      ),
    );
    expect(conflict.result.isError).toBe(true);
    expect(conflict.result.content[0].text).toBe(
      "EMS API error (409): Cannot delete a department that has employees assigned to it",
    );

    await handler.close();
  });
});
