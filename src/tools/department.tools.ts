import type { McpServer } from "@modelcontextprotocol/server";
import type { EmsApiClient } from "../clients/ems-api.client.js";
import {
  createDepartmentInputSchema,
  deleteDepartmentInputSchema,
  getDepartmentInputSchema,
  listDepartmentsInputSchema,
  updateDepartmentInputSchema,
  type CreateDepartmentResponse,
  type DeleteDepartmentResponse,
  type GetDepartmentResponse,
  type ListDepartmentsResponse,
  type UpdateDepartmentResponse,
} from "../schemas/department.schema.js";
import { toolError, toolSuccess } from "../utils/tool-result.js";

export const registerDepartmentTools = (
  server: McpServer,
  apiClient: EmsApiClient,
): void => {
  server.registerTool(
    "list_departments",
    {
      title: "List Departments",
      description:
        "Retrieve all departments in EMS ordered from newest to oldest, including each department's id, name, code, description, and status.",
      inputSchema: listDepartmentsInputSchema,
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
          await apiClient.get<ListDepartmentsResponse>("/departments");
        return toolSuccess(result);
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.registerTool(
    "get_department",
    {
      title: "Get Department",
      description:
        "Retrieve a single department by its database record `id`, including its assigned employees and their designations.",
      inputSchema: getDepartmentInputSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (args) => {
      try {
        const result = await apiClient.get<GetDepartmentResponse>(
          `/departments/${encodeURIComponent(args.id)}`,
        );
        return toolSuccess(result);
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.registerTool(
    "create_department",
    {
      title: "Create Department",
      description:
        "Create a new department in EMS (Admin only). Requires a unique name (min 2 chars) and unique code (2-10 chars).",
      inputSchema: createDepartmentInputSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async (args) => {
      try {
        const result = await apiClient.post<CreateDepartmentResponse>(
          "/departments",
          {
            name: args.name,
            code: args.code,
            description: args.description,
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
    "update_department",
    {
      title: "Update Department",
      description:
        "Update an existing department's name, code, description, or status (Admin only). Requires the department's internal record `id` (from list_departments).",
      inputSchema: updateDepartmentInputSchema,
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
        const result = await apiClient.patch<UpdateDepartmentResponse>(
          `/departments/${encodeURIComponent(id)}`,
          updates,
        );
        return toolSuccess(result);
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.registerTool(
    "delete_department",
    {
      title: "Delete Department",
      description:
        "Delete a department by its database record `id` (Admin only). Fails with 409 if any employees are still assigned to the department.",
      inputSchema: deleteDepartmentInputSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (args) => {
      try {
        const result = await apiClient.delete<DeleteDepartmentResponse>(
          `/departments/${encodeURIComponent(args.id)}`,
        );
        return toolSuccess(result);
      } catch (error) {
        return toolError(error);
      }
    },
  );
};
