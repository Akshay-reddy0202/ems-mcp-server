import { z } from "zod";

export const listEmployeesInputSchema = z.object({
  page: z
    .number()
    .int()
    .min(1, "page must be at least 1")
    .default(1)
    .describe("Page number starting from 1 (default: 1)"),

  pageSize: z
    .number()
    .int()
    .min(1, "pageSize must be at least 1")
    .max(100, "pageSize cannot exceed 100")
    .default(20)
    .describe("Number of employees per page, between 1 and 100 (default: 20)"),

  search: z
    .string()
    .trim()
    .min(1)
    .optional()
    .describe("Search by employee full name or employeeId (e.g. 'E0001')"),

  departmentId: z
    .string()
    .trim()
    .min(1)
    .optional()
    .describe("Filter by department ID"),

  designationId: z
    .string()
    .trim()
    .min(1)
    .optional()
    .describe("Filter by designation ID"),
});

export type ListEmployeesInput = z.infer<typeof listEmployeesInputSchema>;

export type EmployeeListItem = {
  id: string;
  employeeId: string;
  fullName: string;
  emailID: string;
  role: "Admin" | "Employee";
  dateOfBirth: string | null;
  salary: number | null;
  status: "Active" | "Inactive";
  joiningDate: string;
  department: { name: string } | null;
  designation: { name: string } | null;
  manager: { fullName: string } | null;
};

export type ListEmployeesResponse = {
  success: boolean;
  message: string;
  data: EmployeeListItem[];
  page: number;
  pageSize: number;
  totalCount: number;
};

export const updateEmployeeInputSchema = z
  .object({
    id: z
      .string()
      .trim()
      .min(1, "Employee record ID is required")
      .describe(
        "Employee database record ID (cuid, e.g. from list_employees `id` field — not the human-readable `employeeId` like 'E0001')",
      ),

    managerId: z
      .string()
      .trim()
      .min(1)
      .nullable()
      .optional()
      .describe("Manager's employee record ID, or null to unassign the manager"),

    departmentId: z
      .string()
      .trim()
      .min(1)
      .optional()
      .describe("Target department record ID"),

    designationId: z
      .string()
      .trim()
      .min(1)
      .optional()
      .describe("Target designation record ID"),

    salary: z
      .number()
      .positive("Salary must be a positive number")
      .optional()
      .describe("Updated positive salary amount"),

    status: z
      .enum(["Active", "Inactive"])
      .optional()
      .describe("Employee account status ('Active' or 'Inactive')"),

    joiningDate: z
      .string()
      .trim()
      .refine((val) => !Number.isNaN(Date.parse(val)), {
        message: "joiningDate must be a valid date string (e.g. '2026-01-15')",
      })
      .optional()
      .describe("Updated joining date in ISO format (e.g. '2026-01-15')"),
  })
  .refine(
    (data) =>
      data.managerId !== undefined ||
      data.departmentId !== undefined ||
      data.designationId !== undefined ||
      data.salary !== undefined ||
      data.status !== undefined ||
      data.joiningDate !== undefined,
    {
      message: "At least one field must be provided for update",
    },
  );

export type UpdateEmployeeInput = z.infer<typeof updateEmployeeInputSchema>;

export type UpdatedEmployee = {
  id: string;
  employeeId: string;
  fullName: string;
  emailID: string;
  role: "Admin" | "Employee";
  status: "Active" | "Inactive";
  salary: number | null;
  joiningDate: string;
  department: { id: string; name: string; code: string } | null;
  designation: { id: string; name: string } | null;
  manager: { id: string; employeeId: string; fullName: string } | null;
  updatedAt: string;
};

export type UpdateEmployeeResponse = {
  success: boolean;
  message: string;
  data: UpdatedEmployee;
};

