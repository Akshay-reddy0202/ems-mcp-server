import { describe, it, expect, vi, afterEach } from "vitest";
import { EmsApiClient, EmsApiError } from "../src/clients/ems-api.client.js";

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

describe("EmsApiClient", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("throws 401 EmsApiError without calling fetch when token is missing", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const client = new EmsApiClient(undefined, "http://localhost:3000/api");

    await expect(client.get("/employees")).rejects.toMatchObject({
      name: "EmsApiError",
      statusCode: 401,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends Bearer token and skips undefined/empty query params on GET", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse({ success: true, data: [] }));
    vi.stubGlobal("fetch", fetchMock);

    const client = new EmsApiClient("test-jwt", "http://localhost:3000/api/");
    const result = await client.get("/employees", {
      page: 1,
      pageSize: 20,
      search: "",
      departmentId: undefined,
    });

    expect(result).toEqual({ success: true, data: [] });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [calledUrl, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toBe(
      "http://localhost:3000/api/employees?page=1&pageSize=20",
    );
    expect(init.method).toBe("GET");
    expect(init.headers).toEqual({
      Accept: "application/json",
      Authorization: "Bearer test-jwt",
    });
  });

  it("sends JSON body on POST/PATCH and omits body on DELETE", async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(() => Promise.resolve(jsonResponse({ success: true })));
    vi.stubGlobal("fetch", fetchMock);

    let currentToken = "token-1";
    const client = new EmsApiClient(
      () => currentToken,
      "http://localhost:3000/api",
    );

    await client.post("/departments", { name: "QA", code: "QA" });
    currentToken = "token-2";
    await client.patch("/departments/1", { status: "Inactive" });
    await client.delete("/departments/1");

    expect(fetchMock).toHaveBeenCalledTimes(3);

    const [, postInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(postInit.method).toBe("POST");
    expect(postInit.body).toBe(JSON.stringify({ name: "QA", code: "QA" }));
    expect(postInit.headers).toMatchObject({
      "Content-Type": "application/json",
      Authorization: "Bearer token-1",
    });

    const [, patchInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(patchInit.method).toBe("PATCH");
    expect(patchInit.headers).toMatchObject({
      Authorization: "Bearer token-2",
    });

    const [, deleteInit] = fetchMock.mock.calls[2] as [string, RequestInit];
    expect(deleteInit.method).toBe("DELETE");
    expect(deleteInit.body).toBeUndefined();
  });

  it("maps EMS JSON error responses (403/409) to EmsApiError", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonResponse(
          { success: false, message: "You do not have permission" },
          403,
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const client = new EmsApiClient("emp-jwt", "http://localhost:3000/api");

    await expect(client.patch("/employees/1", { salary: 5000 })).rejects.toEqual(
      new EmsApiError("You do not have permission", 403),
    );
  });

  it("falls back to status message on non-JSON errors", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response("Bad Gateway", { status: 502 }));
    vi.stubGlobal("fetch", fetchMock);

    const client = new EmsApiClient("jwt", "http://localhost:3000/api");

    await expect(client.get("/dashboard")).rejects.toMatchObject({
      statusCode: 502,
      message: "Request failed with status 502",
    });
  });

  it("maps TimeoutError to 504 and network errors to 502", async () => {
    const timeoutErr = new Error("aborted");
    timeoutErr.name = "TimeoutError";

    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(timeoutErr)
      .mockRejectedValueOnce(new TypeError("ECONNREFUSED"));
    vi.stubGlobal("fetch", fetchMock);

    const client = new EmsApiClient("jwt", "http://localhost:3000/api");

    await expect(client.get("/profile")).rejects.toMatchObject({
      statusCode: 504,
    });
    await expect(client.get("/profile")).rejects.toMatchObject({
      statusCode: 502,
      message: "Failed to reach EMS API: ECONNREFUSED",
    });
  });
});
