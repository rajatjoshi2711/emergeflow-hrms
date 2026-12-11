import type { Role } from "@/generated/prisma/enums";

export const ROLE_HOME: Record<Role, string> = {
  admin: "/admin",
  hr: "/hr",
  employee: "/employee",
};

/** Roles that can manage people and the holiday calendar. HR can't touch admin accounts. */
export function canManagePeople(role: Role | string | undefined): boolean {
  return role === "admin" || role === "hr";
}

export const ROLE_LABEL: Record<Role, string> = {
  admin: "Admin",
  hr: "HR",
  employee: "Employee",
};
