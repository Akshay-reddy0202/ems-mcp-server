import { z } from "zod";

export const getMyProfileInputSchema = z.object({});

export type ProfileData = {
  id: string;
  employeeId: string;
  fullName: string;
  emailID: string;
  phoneNumber: string | null;
  address: string | null;
  profileImageUrl: string | null;
  skills: string[];
  role: "Admin" | "Employee";
  status: "Active" | "Inactive";
  theme: "light" | "dark";
  dateOfBirth: string | null;
  joiningDate: string;
  salary: number | null;
  department: { id: string; name: string; code: string } | null;
  designation: { id: string; name: string } | null;
  manager: { id: string; employeeId: string; fullName: string } | null;
};

export type GetMyProfileResponse = {
  success: boolean;
  message: string;
  data: ProfileData;
};

export const updateMyProfileInputSchema = z
  .object({
    skills: z
      .array(z.string().trim())
      .optional()
      .describe("Updated list of skills (e.g. ['TypeScript', 'Angular'])"),

    address: z
      .string()
      .trim()
      .optional()
      .describe("Updated residential address"),

    phoneNumber: z
      .string()
      .trim()
      .optional()
      .describe("Updated phone number"),

    dateOfBirth: z
      .string()
      .trim()
      .refine((val) => !Number.isNaN(Date.parse(val)), {
        message: "dateOfBirth must be a valid date string (e.g. '1998-05-14')",
      })
      .optional()
      .describe("Updated date of birth in ISO format (e.g. '1998-05-14')"),
  })
  .refine(
    (data) =>
      data.skills !== undefined ||
      data.address !== undefined ||
      data.phoneNumber !== undefined ||
      data.dateOfBirth !== undefined,
    {
      message: "At least one field is required to update the profile",
    },
  );

export type UpdateMyProfileInput = z.infer<typeof updateMyProfileInputSchema>;

export type UpdateMyProfileResponse = {
  success: boolean;
  message: string;
  data: ProfileData & { updatedAt: string };
};
