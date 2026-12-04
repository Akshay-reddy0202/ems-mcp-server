import type { McpServer } from "@modelcontextprotocol/server";
import type { EmsApiClient } from "../clients/ems-api.client.js";
import {
  getDashboardInputSchema,
  type GetDashboardResponse,
} from "../schemas/dashboard.schema.js";
import { toolError, toolSuccess } from "../utils/tool-result.js";

export const registerDashboardTools = (
  server: McpServer,
  apiClient: EmsApiClient,
): void => {
  server.registerTool(
    "get_dashboard",
    {
      title: "Get Dashboard",
      description:
        "Retrieve EMS dashboard analytics: headcount summary, department distribution, 12-month employee growth, and the 5 most recent employees. Also includes totalSalary when called by an Admin.",
      inputSchema: getDashboardInputSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async () => {
      try {
        const result = await apiClient.get<GetDashboardResponse>("/dashboard");
        return toolSuccess(result);
      } catch (error) {
        return toolError(error);
      }
    },
  );
};
