# EMS MCP Server

Standalone TypeScript Model Context Protocol (MCP) server for the **Employee Management System** REST API (`http://localhost:3000/api`), built with `@modelcontextprotocol/server`, `@modelcontextprotocol/node`, Zod, and Vitest.

## Structure

```text
ems-mcp-server/
├── src/
│   ├── config/env.ts              # Zod-validated environment configuration
│   ├── clients/ems-api.client.ts  # REST client with Bearer JWT forwarding
│   ├── schemas/                   # Zod input schemas & response types per module
│   ├── tools/                     # MCP tool registrations (employees, departments, designations, dashboard, profile)
│   ├── utils/                     # Bearer token extraction & MCP tool result helpers
│   ├── server.ts                  # Transport-agnostic McpServer factory
│   ├── index.ts                   # STDIO entrypoint
│   └── http.ts                    # Streamable HTTP entrypoint (/mcp & /health)
├── tests/                         # Vitest unit tests
└── .env.example
```

## Setup

```powershell
npm install
Copy-Item .env.example .env
npm run build
```

Ensure the EMS Express backend is running at `EMS_API_BASE_URL` (default `http://localhost:3000/api`).

## Transports & Auth

- **Streamable HTTP** (`http://127.0.0.1:3001/mcp`, health check at `/health`):
  ```powershell
  npm run dev:http   # or: npm run start:http
  ```
  Callers must send `Authorization: Bearer <accessToken>` on every request; Express enforces `Admin` / `Employee` RBAC.
- **STDIO** (for CLI clients & MCP Inspector):
  ```powershell
  npm run inspect    # or: npm run dev / npm start
  ```
  Set `EMS_ACCESS_TOKEN` in `.env` for local STDIO testing. *(HTTP requests never fall back to `EMS_ACCESS_TOKEN`.)*

## Available Tools

- **Employees**: `list_employees` *(Auth)*, `update_employee` *(Admin)*
- **Departments**: `list_departments` *(Auth)*, `get_department` *(Auth)*, `create_department` *(Admin)*, `update_department` *(Admin)*, `delete_department` *(Admin)*
- **Designations**: `list_designations` *(Auth)*, `create_designation` *(Admin)*, `update_designation` *(Admin)*
- **Dashboard**: `get_dashboard` *(Auth; includes `totalSalary` for `Admin`)*
- **Profile**: `get_my_profile` *(Auth)*, `update_my_profile` *(Auth)*

## Scripts

| Script | Description |
|---|---|
| `npm run dev` / `npm start` | Run STDIO server (dev watch / built `dist/index.js`) |
| `npm run dev:http` / `npm start:http` | Run Streamable HTTP server on `MCP_PORT` (`3001`) |
| `npm run typecheck` | Type-check `src/` and `tests/` (`tsc --noEmit`) |
| `npm run build` | Compile `src/` to `dist/` (`tsconfig.build.json`) |
| `npm test` / `npm run test:coverage` | Run Vitest unit tests |
| `npm run inspect` | Launch MCP Inspector against `dist/index.js` |
