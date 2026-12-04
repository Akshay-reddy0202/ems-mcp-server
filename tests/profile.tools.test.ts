import { describe, it, expect, vi, afterEach } from "vitest";
import { createMcpHandler } from "@modelcontextprotocol/server";
import {
  getMyProfileInputSchema,
  updateMyProfileInputSchema,
} from "../src/schemas/profile.schema.js";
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

describe("profile read schema", () => {
  it("accepts empty object for getMyProfileInputSchema", () => {
    expect(getMyProfileInputSchema.parse({})).toEqual({});
  });
});

describe("get_my_profile MCP tool", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("registers get_my_profile with read-only annotations in tools/list", async () => {
    const handler = createMcpHandler(createEmsMcpServer);

    const res = await callMcp(handler, {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/list",
    });

    expect(res.status).toBe(200);
    const payload = await parseMcpResponse(res);
    const tool = payload.result.tools.find(
      (t: { name: string }) => t.name === "get_my_profile",
    );

    expect(tool).toBeDefined();
    expect(tool.annotations).toMatchObject({
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
    });

    await handler.close();
  });

  it("forwards Bearer JWT to GET /profile", async () => {
    const apiBody = {
      success: true,
      message: "Profile retrieved successfully",
      data: {
        id: "emp_2",
        employeeId: "E0002",
        fullName: "Grace Hopper",
        emailID: "grace@example.com",
        role: "Employee",
        skills: ["TypeScript"],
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
        params: { name: "get_my_profile", arguments: {} },
      },
      "employee-jwt",
    );

    const payload = await parseMcpResponse(res);
    expect(payload.result.isError).toBeUndefined();
    expect(JSON.parse(payload.result.content[0].text)).toEqual(apiBody);

    const [calledUrl, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toBe("http://localhost:3000/api/profile");
    expect(init.method).toBe("GET");
    expect(init.headers).toMatchObject({ Authorization: "Bearer employee-jwt" });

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
      params: { name: "get_my_profile", arguments: {} },
    });

    const payload = await parseMcpResponse(res);
    expect(payload.result.isError).toBe(true);
    expect(payload.result.content[0].text).toContain("EMS API error (401)");
    expect(fetchMock).not.toHaveBeenCalled();

    await handler.close();
  });
});

describe("updateMyProfileInputSchema", () => {
  it("accepts partial profile updates and trims strings", () => {
    expect(
      updateMyProfileInputSchema.parse({
        skills: ["  TypeScript ", " Node.js "],
        phoneNumber: "  +91-9876543210  ",
        dateOfBirth: "1998-05-14",
      }),
    ).toEqual({
      skills: ["TypeScript", "Node.js"],
      phoneNumber: "+91-9876543210",
      dateOfBirth: "1998-05-14",
    });
  });

  it("rejects empty updates and invalid dateOfBirth", () => {
    expect(updateMyProfileInputSchema.safeParse({}).success).toBe(false);
    expect(
      updateMyProfileInputSchema.safeParse({ dateOfBirth: "invalid-date" })
        .success,
    ).toBe(false);
  });
});

describe("update_my_profile MCP tool", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("registers update_my_profile with idempotent write annotations", async () => {
    const handler = createMcpHandler(createEmsMcpServer);

    const res = await callMcp(handler, {
      jsonrpc: "2.0",
      id: 10,
      method: "tools/list",
    });

    const payload = await parseMcpResponse(res);
    const tool = payload.result.tools.find(
      (t: { name: string }) => t.name === "update_my_profile",
    );

    expect(tool).toBeDefined();
    expect(tool.annotations).toMatchObject({
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
    });
    expect(tool.inputSchema.properties).toHaveProperty("skills");
    expect(tool.inputSchema.properties).toHaveProperty("address");
    expect(tool.inputSchema.properties).toHaveProperty("phoneNumber");
    expect(tool.inputSchema.properties).toHaveProperty("dateOfBirth");

    await handler.close();
  });

  it("forwards PATCH /profile body and Employee Bearer JWT", async () => {
    const apiBody = {
      success: true,
      message: "Profile updated successfully",
      data: {
        id: "emp_2",
        employeeId: "E0002",
        skills: ["TypeScript", "Angular"],
        address: "Pune, India",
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
        id: 11,
        method: "tools/call",
        params: {
          name: "update_my_profile",
          arguments: {
            skills: ["TypeScript", "Angular"],
            address: "Pune, India",
          },
        },
      },
      "employee-jwt",
    );

    const payload = await parseMcpResponse(res);
    expect(payload.result.isError).toBeUndefined();
    expect(JSON.parse(payload.result.content[0].text)).toEqual(apiBody);

    const [calledUrl, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toBe("http://localhost:3000/api/profile");
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(init.body as string)).toEqual({
      skills: ["TypeScript", "Angular"],
      address: "Pune, India",
    });
    expect(init.headers).toMatchObject({ Authorization: "Bearer employee-jwt" });

    await handler.close();
  });

  it("returns 401 when Authorization header is missing", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const handler = createMcpHandler(createEmsMcpServer);
    const res = await callMcp(handler, {
      jsonrpc: "2.0",
      id: 12,
      method: "tools/call",
      params: {
        name: "update_my_profile",
        arguments: { address: "Pune, India" },
      },
    });

    const payload = await parseMcpResponse(res);
    expect(payload.result.isError).toBe(true);
    expect(payload.result.content[0].text).toContain("EMS API error (401)");
    expect(fetchMock).not.toHaveBeenCalled();

    await handler.close();
  });
});
