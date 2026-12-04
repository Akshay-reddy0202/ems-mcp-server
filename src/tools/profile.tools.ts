import type { McpServer } from "@modelcontextprotocol/server";
import type { EmsApiClient } from "../clients/ems-api.client.js";
import {
  getMyProfileInputSchema,
  updateMyProfileInputSchema,
  type GetMyProfileResponse,
  type UpdateMyProfileResponse,
} from "../schemas/profile.schema.js";
import { toolError, toolSuccess } from "../utils/tool-result.js";

export const registerProfileTools = (
  server: McpServer,
  apiClient: EmsApiClient,
): void => {
  server.registerTool(
    "get_my_profile",
    {
      title: "Get My Profile",
      description:
        "Retrieve the currently authenticated EMS user's profile (employeeId, role, contact info, skills, department, designation, and manager).",
      inputSchema: getMyProfileInputSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async () => {
      try {
        const result = await apiClient.get<GetMyProfileResponse>("/profile");
        return toolSuccess(result);
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.registerTool(
    "update_my_profile",
    {
      title: "Update My Profile",
      description:
        "Update the currently authenticated EMS user's own profile fields: skills, address, phoneNumber, or dateOfBirth.",
      inputSchema: updateMyProfileInputSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (args) => {
      try {
        const result = await apiClient.patch<UpdateMyProfileResponse>(
          "/profile",
          args,
        );
        return toolSuccess(result);
      } catch (error) {
        return toolError(error);
      }
    },
  );
};
