import { z } from "zod";

export const listDesignationsInputSchema = z.object({});

export type DesignationItem = {
  id: string;
  name: string;
  description: string | null;
  status: "Active" | "Inactive";
  createdAt: string;
  updatedAt: string;
};

export type ListDesignationsResponse = {
  success: boolean;
  message: string;
  data: DesignationItem[];
};

export const createDesignationInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Designation name must be at least 2 characters")
    .describe("Designation title (at least 2 characters, must be unique)"),

  status: z
    .enum(["Active", "Inactive"])
    .default("Active")
    .describe("Designation status ('Active' or 'Inactive', default: 'Active')"),
});

export type CreateDesignationInput = z.infer<
  typeof createDesignationInputSchema
>;

export type CreateDesignationResponse = {
  success: boolean;
  message: string;
  data: DesignationItem;
};

export const updateDesignationInputSchema = z
  .object({
    id: z
      .string()
      .trim()
      .min(1, "Designation ID is required")
      .describe(
        "Designation database record ID (cuid, e.g. from list_designations `id` field)",
      ),

    name: z
      .string()
      .trim()
      .min(2, "Designation name must be at least 2 characters")
      .optional()
      .describe("Updated designation title (at least 2 characters, unique)"),

    status: z
      .enum(["Active", "Inactive"])
      .optional()
      .describe("Updated designation status ('Active' or 'Inactive')"),
  })
  .refine((data) => data.name !== undefined || data.status !== undefined, {
    message: "At least one field (name or status) must be provided for update",
  });

export type UpdateDesignationInput = z.infer<
  typeof updateDesignationInputSchema
>;
export type UpdateDesignationResponse = CreateDesignationResponse;
