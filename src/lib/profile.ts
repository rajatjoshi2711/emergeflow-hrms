import { prisma } from "@/lib/db";
import { canManagePeople } from "@/lib/roles";
import type { SessionPayload } from "@/lib/auth";

export const FILE_META = {
  id: true,
  kind: true,
  docType: true,
  title: true,
  fileName: true,
  mimeType: true,
  sizeBytes: true,
  uploadedAt: true,
} as const;

/**
 * Who may see a person's profile: the person, admins, and HR for anyone who is not an admin.
 * HR never sees or changes admin accounts, as on the People page.
 */
export function canViewProfile(viewer: SessionPayload, owner: { id: string; role: string }): boolean {
  if (viewer.employeeId === owner.id) return true;
  if (viewer.role === "admin") return true;
  return canManagePeople(viewer.role) && owner.role !== "admin";
}

export async function loadProfile(employeeId: string) {
  const employee = await prisma.employee.findUnique({
    where: { id: employeeId },
    include: { assignedAdmin: { select: { name: true } } },
  });
  if (!employee) return null;
  const files = await prisma.profileFile.findMany({
    where: { employeeId },
    select: FILE_META,
    orderBy: { uploadedAt: "desc" },
  });
  return { employee, files };
}
