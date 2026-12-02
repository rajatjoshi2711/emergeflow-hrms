import type { Role } from "@/generated/prisma/enums";

export const ROLE_HOME: Record<Role, string> = {
  admin: "/admin",
  hr: "/hr",
  employee: "/employee",
};

export const ROLE_LABEL: Record<Role, string> = {
  admin: "Admin",
  hr: "HR",
  employee: "Employee",
};
