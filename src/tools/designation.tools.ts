import type { McpServer } from "@modelcontextprotocol/server";
import type { EmsApiClient } from "../clients/ems-api.client.js";
import {
  createDesignationInputSchema,
  listDesignationsInputSchema,
  updateDesignationInputSchema,
  type CreateDesignationResponse,
  type ListDesignationsResponse,
  type UpdateDesignationResponse,
} from "../schemas/designation.schema.js";
import { toolError, toolSuccess } from "../utils/tool-result.js";

export const registerDesignationTools = (
  server: McpServer,
  apiClient: EmsApiClient,
): void => {
  server.registerTool(
    "list_designations",
    {
      title: "List Designations",
      description:
        "Retrieve all designations (job titles) in EMS ordered from newest to oldest, including each designation's id, name, description, and status.",
      inputSchema: listDesignationsInputSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async () => {
      try {
        const result =
          await apiClient.get<ListDesignationsResponse>("/designations");
        return toolSuccess(result);
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.registerTool(
    "create_designation",
    {
      title: "Create Designation",
      description:
        "Create a new designation (job title) in EMS (Admin only). Requires a unique name (at least 2 characters).",
      inputSchema: createDesignationInputSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async (args) => {
      try {
        const result = await apiClient.post<CreateDesignationResponse>(
          "/designations",
          {
            name: args.name,
            status: args.status,
          },
        );
        return toolSuccess(result);
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.registerTool(
    "update_designation",
    {
      title: "Update Designation",
      description:
        "Update an existing designation's name or status (Admin only). Requires the designation's internal record `id` (from list_designations).",
      inputSchema: updateDesignationInputSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (args) => {
      try {
        const { id, ...updates } = args;
        const result = await apiClient.patch<UpdateDesignationResponse>(
          `/designations/${encodeURIComponent(id)}`,
          updates,
        );
        return toolSuccess(result);
      } catch (error) {
        return toolError(error);
      }
    },
  );
};
