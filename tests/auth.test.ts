import { describe, it, expect } from "vitest";
import { extractBearerToken } from "../src/utils/auth.js";

describe("extractBearerToken", () => {
  it("returns undefined for missing or empty headers", () => {
    expect(extractBearerToken(undefined)).toBeUndefined();
    expect(extractBearerToken(null)).toBeUndefined();
    expect(extractBearerToken("")).toBeUndefined();
  });

  it("returns undefined for non-Bearer schemes or blank tokens", () => {
    expect(extractBearerToken("Basic abc123")).toBeUndefined();
    expect(extractBearerToken("Bearer ")).toBeUndefined();
    expect(extractBearerToken("Bearer    ")).toBeUndefined();
  });

  it("extracts token regardless of Bearer casing and surrounding spaces", () => {
    expect(extractBearerToken("Bearer my.jwt.token")).toBe("my.jwt.token");
    expect(extractBearerToken("bearer   my.jwt.token  ")).toBe("my.jwt.token");
  });
});
