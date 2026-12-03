import { describe, it, expect } from "vitest";
import { EmsApiError } from "../src/clients/ems-api.client.js";
import {
  formatToolError,
  toolError,
  toolSuccess,
} from "../src/utils/tool-result.js";

describe("tool-result helpers", () => {
  it("formats EmsApiError, standard Error, and unknown values", () => {
    expect(formatToolError(new EmsApiError("Forbidden", 403))).toBe(
      "EMS API error (403): Forbidden",
    );
    expect(formatToolError(new Error("Something broke"))).toBe(
      "Unexpected error: Something broke",
    );
    expect(formatToolError("weird failure")).toBe(
      "Unexpected error while calling EMS API",
    );
  });

  it("builds a formatted MCP success result", () => {
    const data = { success: true, data: [{ id: "1", name: "Engineering" }] };
    expect(toolSuccess(data)).toEqual({
      content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
    });
  });

  it("builds an MCP error result with isError: true", () => {
    const result = toolError(new EmsApiError("Admin only", 403));
    expect(result).toEqual({
      isError: true,
      content: [{ type: "text", text: "EMS API error (403): Admin only" }],
    });
  });
});
