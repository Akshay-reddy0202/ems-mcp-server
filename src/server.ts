import {
  McpServer,
  type McpRequestContext,
} from "@modelcontextprotocol/server";
import { EmsApiClient } from "./clients/ems-api.client.js";
import { env } from "./config/env.js";
import { extractBearerToken } from "./utils/auth.js";
import { registerEmployeeTools } from "./tools/employee.tools.js";
import { registerDepartmentTools } from "./tools/department.tools.js";
import { registerDesignationTools } from "./tools/designation.tools.js";
import { registerDashboardTools } from "./tools/dashboard.tools.js";
import { registerProfileTools } from "./tools/profile.tools.js";

export const createEmsMcpServer = (ctx?: McpRequestContext): McpServer => {
  const server = new McpServer(
    {
      name: "ems-mcp-server",
      version: "1.0.0",
    },
    {
      capabilities: {
        tools: {},
      },
    },
  );

  // HTTP requests must supply their own Authorization header;
  // only STDIO (no requestInfo) falls back to EMS_ACCESS_TOKEN.
  const token = ctx?.requestInfo
    ? extractBearerToken(ctx.requestInfo.headers.get("authorization"))
    : env.EMS_ACCESS_TOKEN;

  const apiClient = new EmsApiClient(token);
  registerEmployeeTools(server, apiClient);
  registerDepartmentTools(server, apiClient);
  registerDesignationTools(server, apiClient);
  registerDashboardTools(server, apiClient);
  registerProfileTools(server, apiClient);
  return server;
};
