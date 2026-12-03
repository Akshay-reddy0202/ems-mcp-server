import { EmsApiError } from "../clients/ems-api.client.js";

export const formatToolError = (error: unknown): string => {
  if (error instanceof EmsApiError) {
    return `EMS API error (${error.statusCode}): ${error.message}`;
  }

  if (error instanceof Error) {
    return `Unexpected error: ${error.message}`;
  }

  return "Unexpected error while calling EMS API";
};

export const toolSuccess = (data: unknown) => ({
  content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
});

export const toolError = (error: unknown) => ({
  isError: true,
  content: [{ type: "text" as const, text: formatToolError(error) }],
});