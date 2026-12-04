import { z } from "zod";

export const getDashboardInputSchema = z.object({});

export type DashboardSummary = {
  totalEmployees: number;
  totalActiveEmployees: number;
  totalDepartments: number;
  totalSalary?: number;
};

export type DepartmentDistributionItem = {
  id: string;
  name: string;
  employeeCount: number;
};

export type EmployeeGrowthItem = {
  month: string;
  employees: number;
};

export type RecentEmployeeItem = {
  id: string;
  employeeId: string;
  fullName: string;
  joiningDate: string;
  department: { name: string } | null;
  designation: { name: string } | null;
};

export type DashboardData = {
  summary: DashboardSummary;
  departmentDistribution: DepartmentDistributionItem[];
  employeeGrowth: EmployeeGrowthItem[];
  recentEmployees: RecentEmployeeItem[];
};

export type GetDashboardResponse = {
  success: boolean;
  message: string;
  data: DashboardData;
};
