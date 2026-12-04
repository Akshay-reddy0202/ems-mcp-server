import { z } from "zod";

export const listDepartmentsInputSchema = z.object({});

export const getDepartmentInputSchema = z.object({
  id: z
    .string()
    .trim()
    .min(1, "Department ID is required")
    .describe(
      "Department database record ID (cuid, e.g. from list_departments `id` field)",
    ),
});

export type GetDepartmentInput = z.infer<typeof getDepartmentInputSchema>;

export type DepartmentItem = {
  id: string;
  name: string;
  code: string;
  description: string | null;
  status: "Active" | "Inactive";
  createdAt: string;
  updatedAt: string;
};

export type DepartmentEmployeeSummary = {
  id: string;
  employeeId: string;
  fullName: string;
  designation: { name: string } | null;
};

export type DepartmentDetail = DepartmentItem & {
  employees: DepartmentEmployeeSummary[];
};

export type ListDepartmentsResponse = {
  success: boolean;
  message: string;
  data: DepartmentItem[];
};

export type GetDepartmentResponse = {
  success: boolean;
  message: string;
  data: DepartmentDetail;
};

export const createDepartmentInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Department name must be at least 2 characters")
    .describe("Department name (at least 2 characters, must be unique)"),

  code: z
    .string()
    .trim()
    .min(2, "Department code must be at least 2 characters")
    .max(10, "Department code cannot exceed 10 characters")
    .describe("Short unique department code (2 to 10 characters, e.g. 'ENG')"),

  description: z
    .string()
    .trim()
    .max(100, "Description cannot exceed 100 characters")
    .default("")
    .describe("Short description of the department (max 100 characters)"),

  status: z
    .enum(["Active", "Inactive"])
    .default("Active")
    .describe("Department status ('Active' or 'Inactive', default: 'Active')"),
});

export type CreateDepartmentInput = z.infer<typeof createDepartmentInputSchema>;

export type CreateDepartmentResponse = {
  success: boolean;
  message: string;
  data: DepartmentItem;
};

export const updateDepartmentInputSchema = z
  .object({
    id: z
      .string()
      .trim()
      .min(1, "Department ID is required")
      .describe(
        "Department database record ID (cuid, e.g. from list_departments `id` field)",
      ),

    name: z
      .string()
      .trim()
      .min(2, "Department name must be at least 2 characters")
      .optional()
      .describe("Updated department name (at least 2 characters, unique)"),

    code: z
      .string()
      .trim()
      .min(2, "Department code must be at least 2 characters")
      .max(10, "Department code cannot exceed 10 characters")
      .optional()
      .describe("Updated department code (2 to 10 characters, unique)"),

    description: z
      .string()
      .trim()
      .max(100, "Description cannot exceed 100 characters")
      .optional()
      .describe("Updated department description (max 100 characters)"),

    status: z
      .enum(["Active", "Inactive"])
      .optional()
      .describe("Updated department status ('Active' or 'Inactive')"),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.code !== undefined ||
      data.description !== undefined ||
      data.status !== undefined,
    {
      message: "At least one field must be provided for update",
    },
  );

export type UpdateDepartmentInput = z.infer<typeof updateDepartmentInputSchema>;
export type UpdateDepartmentResponse = CreateDepartmentResponse;

export const deleteDepartmentInputSchema = z.object({
  id: z
    .string()
    .trim()
    .min(1, "Department ID is required")
    .describe(
      "Department database record ID to delete (cuid, from list_departments `id` field)",
    ),
});

export type DeleteDepartmentInput = z.infer<typeof deleteDepartmentInputSchema>;

export type DeleteDepartmentResponse = {
  success: boolean;
  message: string;
};
