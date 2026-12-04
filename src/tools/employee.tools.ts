import type { McpServer } from "@modelcontextprotocol/server";
import type { EmsApiClient } from "../clients/ems-api.client.js";
import {
  listEmployeesInputSchema,
  updateEmployeeInputSchema,
  type ListEmployeesResponse,
  type UpdateEmployeeResponse,
} from "../schemas/employee.schema.js";
import { toolError, toolSuccess } from "../utils/tool-result.js";

export const registerEmployeeTools = (
  server: McpServer,
  apiClient: EmsApiClient,
): void => {
  server.registerTool(
    "list_employees",
    {
      title: "List Employees",
      description:
        "Retrieve a paginated list of employees from EMS. Supports searching by fullName or employeeId and filtering by departmentId or designationId.",
      inputSchema: listEmployeesInputSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (args) => {
      try {
        const result = await apiClient.get<ListEmployeesResponse>(
          "/employees",
          {
            page: args.page,
            pageSize: args.pageSize,
            search: args.search,
            departmentId: args.departmentId,
            designationId: args.designationId,
          },
        );
        return toolSuccess(result);
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.registerTool(
    "update_employee",
    {
      title: "Update Employee",
      description:
        "Update an employee's department, designation, manager, salary, status, or joiningDate (Admin only). Requires the employee's internal record `id` (use list_employees first if you only have a name or employeeId like 'E0001').",
      inputSchema: updateEmployeeInputSchema,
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
        const result = await apiClient.patch<UpdateEmployeeResponse>(
          `/employees/${encodeURIComponent(id)}`,
          updates,
        );
        return toolSuccess(result);
      } catch (error) {
        return toolError(error);
      }
    },
  );
};
