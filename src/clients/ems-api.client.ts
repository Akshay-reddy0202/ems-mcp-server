import { env } from "../config/env.js";

export type QueryParams = Record<string, string | number | boolean | undefined>;

export class EmsApiError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = "EmsApiError";
    this.statusCode = statusCode;
  }
}

type RequestOptions = {
  method: "GET" | "POST" | "PATCH" | "DELETE";
  path: string;
  query?: QueryParams;
  body?: unknown;
};

export class EmsApiClient {
  private readonly baseUrl: string;
  private readonly getToken: () => string | undefined;

  constructor(
    tokenOrResolver: string | undefined | (() => string | undefined),
    baseUrl = env.EMS_API_BASE_URL,
  ) {
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.getToken =
      typeof tokenOrResolver === "function"
        ? tokenOrResolver
        : () => tokenOrResolver;
  }
  private buildUrl(path: string, query?: QueryParams): string {
    const normalizedPath = path.startsWith("/") ? path : `/${path}`;
    const url = new URL(`${this.baseUrl}${normalizedPath}`);

    if (query) {
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined && value !== "") {
          url.searchParams.set(key, String(value));
        }
      }
    }

    return url.toString();
  }

  private async request<T>(options: RequestOptions): Promise<T> {
    const token = this.getToken();
    if (!token) {
      throw new EmsApiError(
        "Missing Bearer access token. Provide Authorization: Bearer <jwt> (HTTP) or EMS_ACCESS_TOKEN (STDIO).",
        401,
      );
    }

    const url = this.buildUrl(options.path, options.query);
    const headers: Record<string, string> = {
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
    };

    let serializedBody: string | undefined;
    if (options.body !== undefined) {
      headers["Content-Type"] = "application/json";
      serializedBody = JSON.stringify(options.body);
    }

    let response: Response;

    try {
      response = await fetch(url, {
        method: options.method,
        headers,
        body: serializedBody,
        signal: AbortSignal.timeout(env.EMS_REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      if (error instanceof Error && error.name === "TimeoutError") {
        throw new EmsApiError(
          `Request to EMS API timed out after ${env.EMS_REQUEST_TIMEOUT_MS}ms`,
          504,
        );
      }

      const reason = error instanceof Error ? error.message : "Network error";
      throw new EmsApiError(`Failed to reach EMS API: ${reason}`, 502);
    }

    const contentType = response.headers.get("content-type") ?? "";
    const isJson = contentType.includes("application/json");
    const payload = isJson ? await response.json().catch(() => null) : null;

    if (!response.ok) {
      const apiMessage =
        payload &&
        typeof payload === "object" &&
        "message" in payload &&
        typeof payload.message === "string"
          ? payload.message
          : `Request failed with status ${response.status}`;

      throw new EmsApiError(apiMessage, response.status);
    }

    return payload as T;
  }

  public get<T>(path: string, query?: QueryParams): Promise<T> {
    return this.request<T>({ method: "GET", path, query });
  }

  public post<T>(path: string, body: unknown): Promise<T> {
    return this.request<T>({ method: "POST", path, body });
  }

  public patch<T>(path: string, body: unknown): Promise<T> {
    return this.request<T>({ method: "PATCH", path, body });
  }

  public delete<T>(path: string): Promise<T> {
    return this.request<T>({ method: "DELETE", path });
  }
}
