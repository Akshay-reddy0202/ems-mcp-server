import { describe, it, expect, vi, afterEach } from "vitest";
import { createMcpHandler } from "@modelcontextprotocol/server";
import {
  createDesignationInputSchema,
  listDesignationsInputSchema,
  updateDesignationInputSchema,
} from "../src/schemas/designation.schema.js";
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

describe("designation read schema", () => {
  it("accepts empty object for listDesignationsInputSchema", () => {
    expect(listDesignationsInputSchema.parse({})).toEqual({});
  });
});

describe("list_designations MCP tool", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("registers list_designations with read-only annotations in tools/list", async () => {
    const handler = createMcpHandler(createEmsMcpServer);

    const res = await callMcp(handler, {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/list",
    });

    expect(res.status).toBe(200);
    const payload = await parseMcpResponse(res);
    const tool = payload.result.tools.find(
      (t: { name: string }) => t.name === "list_designations",
    );

    expect(tool).toBeDefined();
    expect(tool.annotations).toMatchObject({
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
    });

    await handler.close();
  });

  it("forwards Bearer JWT to GET /designations", async () => {
    const apiBody = {
      success: true,
      message: "Designations retrieved successfully",
      data: [
        { id: "des_1", name: "Software Engineer", status: "Active" },
      ],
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
        params: { name: "list_designations", arguments: {} },
      },
      "user-jwt",
    );

    const payload = await parseMcpResponse(res);
    expect(payload.result.isError).toBeUndefined();
    expect(JSON.parse(payload.result.content[0].text)).toEqual(apiBody);

    const [calledUrl, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toBe("http://localhost:3000/api/designations");
    expect(init.method).toBe("GET");
    expect(init.headers).toMatchObject({ Authorization: "Bearer user-jwt" });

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
      params: { name: "list_designations", arguments: {} },
    });

    const payload = await parseMcpResponse(res);
    expect(payload.result.isError).toBe(true);
    expect(payload.result.content[0].text).toContain("EMS API error (401)");
    expect(fetchMock).not.toHaveBeenCalled();

    await handler.close();
  });
});

describe("createDesignationInputSchema", () => {
  it("trims name and defaults status to Active", () => {
    expect(
      createDesignationInputSchema.parse({ name: "  Tech Lead  " }),
    ).toEqual({
      name: "Tech Lead",
      status: "Active",
    });
  });

  it("rejects short names and invalid status", () => {
    expect(createDesignationInputSchema.safeParse({ name: "A" }).success).toBe(
      false,
    );
    expect(
      createDesignationInputSchema.safeParse({
        name: "Tech Lead",
        status: "Archived",
      }).success,
    ).toBe(false);
  });
});

describe("create_designation MCP tool", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("registers create_designation with non-idempotent write annotations", async () => {
    const handler = createMcpHandler(createEmsMcpServer);

    const res = await callMcp(handler, {
      jsonrpc: "2.0",
      id: 10,
      method: "tools/list",
    });

    const payload = await parseMcpResponse(res);
    const tool = payload.result.tools.find(
      (t: { name: string }) => t.name === "create_designation",
    );

    expect(tool).toBeDefined();
    expect(tool.annotations).toMatchObject({
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
    });
    expect(tool.inputSchema.properties).toHaveProperty("name");
    expect(tool.inputSchema.properties).toHaveProperty("status");

    await handler.close();
  });

  it("forwards POST /designations body and Admin Bearer JWT", async () => {
    const apiBody = {
      success: true,
      message: "Designation created successfully",
      data: { id: "des_2", name: "Tech Lead", status: "Active" },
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
          name: "create_designation",
          arguments: { name: "Tech Lead" },
        },
      },
      "admin-jwt",
    );

    const payload = await parseMcpResponse(res);
    expect(payload.result.isError).toBeUndefined();
    expect(JSON.parse(payload.result.content[0].text)).toEqual(apiBody);

    const [calledUrl, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toBe("http://localhost:3000/api/designations");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({
      name: "Tech Lead",
      status: "Active",
    });
    expect(init.headers).toMatchObject({ Authorization: "Bearer admin-jwt" });

    await handler.close();
  });

  it("surfaces 403 RBAC and 409 duplicate designation errors", async () => {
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
            message: "A designation with this name already exists",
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
          id: 12,
          method: "tools/call",
          params: {
            name: "create_designation",
            arguments: { name: "VP Engineering" },
          },
        },
        "employee-jwt",
      ),
    );
    expect(forbidden.result.isError).toBe(true);
    expect(forbidden.result.content[0].text).toContain("403");

    const conflict = await parseMcpResponse(
      await callMcp(
        handler,
        {
          jsonrpc: "2.0",
          id: 13,
          method: "tools/call",
          params: {
            name: "create_designation",
            arguments: { name: "Software Engineer" },
          },
        },
        "admin-jwt",
      ),
    );
    expect(conflict.result.isError).toBe(true);
    expect(conflict.result.content[0].text).toBe(
      "EMS API error (409): A designation with this name already exists",
    );

    await handler.close();
  });
});

describe("updateDesignationInputSchema", () => {
  it("accepts partial updates and trims id and name", () => {
    expect(
      updateDesignationInputSchema.parse({
        id: "  des_1  ",
        name: "  Principal Engineer  ",
      }),
    ).toEqual({
      id: "des_1",
      name: "Principal Engineer",
    });
  });

  it("rejects empty updates, blank id, and short name", () => {
    expect(updateDesignationInputSchema.safeParse({ id: "des_1" }).success).toBe(
      false,
    );
    expect(
      updateDesignationInputSchema.safeParse({ id: "  ", status: "Inactive" })
        .success,
    ).toBe(false);
    expect(
      updateDesignationInputSchema.safeParse({ id: "des_1", name: "A" })
        .success,
    ).toBe(false);
  });
});

describe("update_designation MCP tool", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("registers update_designation with idempotent write annotations", async () => {
    const handler = createMcpHandler(createEmsMcpServer);

    const res = await callMcp(handler, {
      jsonrpc: "2.0",
      id: 20,
      method: "tools/list",
    });

    const payload = await parseMcpResponse(res);
    const tool = payload.result.tools.find(
      (t: { name: string }) => t.name === "update_designation",
    );

    expect(tool).toBeDefined();
    expect(tool.annotations).toMatchObject({
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
    });
    expect(tool.inputSchema.properties).toHaveProperty("id");
    expect(tool.inputSchema.properties).toHaveProperty("name");
    expect(tool.inputSchema.properties).toHaveProperty("status");

    await handler.close();
  });

  it("forwards PATCH /designations/:id body and Admin Bearer JWT", async () => {
    const apiBody = {
      success: true,
      message: "Designation upadted successfully",
      data: { id: "des_1", name: "Principal Engineer", status: "Active" },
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
          name: "update_designation",
          arguments: { id: "des_1", name: "Principal Engineer" },
        },
      },
      "admin-jwt",
    );

    const payload = await parseMcpResponse(res);
    expect(payload.result.isError).toBeUndefined();
    expect(JSON.parse(payload.result.content[0].text)).toEqual(apiBody);

    const [calledUrl, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toBe("http://localhost:3000/api/designations/des_1");
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(init.body as string)).toEqual({
      name: "Principal Engineer",
    });
    expect(init.headers).toMatchObject({ Authorization: "Bearer admin-jwt" });

    await handler.close();
  });

  it("surfaces 403, 404, and 409 errors from PATCH /designations/:id", async () => {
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
          JSON.stringify({ success: false, message: "Designation not found" }),
          { status: 404, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: false,
            message: "A designation with this name already exists",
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
            name: "update_designation",
            arguments: { id: "des_1", status: "Inactive" },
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
            name: "update_designation",
            arguments: { id: "missing", name: "Lead" },
          },
        },
        "admin-jwt",
      ),
    );
    expect(notFound.result.isError).toBe(true);
    expect(notFound.result.content[0].text).toBe(
      "EMS API error (404): Designation not found",
    );

    const conflict = await parseMcpResponse(
      await callMcp(
        handler,
        {
          jsonrpc: "2.0",
          id: 24,
          method: "tools/call",
          params: {
            name: "update_designation",
            arguments: { id: "des_1", name: "Software Engineer" },
          },
        },
        "admin-jwt",
      ),
    );
    expect(conflict.result.isError).toBe(true);
    expect(conflict.result.content[0].text).toBe(
      "EMS API error (409): A designation with this name already exists",
    );

    await handler.close();
  });
});
