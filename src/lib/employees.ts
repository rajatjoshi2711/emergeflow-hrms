import { appraisalMonthFor } from "@/lib/appraisal-rules";
import { todayInIndia } from "@/lib/today";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { creditMenstrualWfh } from "@/lib/accrual";
import type { EmploymentType, Gender, Role } from "@/generated/prisma/enums";
import type { EmployeeModel } from "@/generated/prisma/models/Employee";

/**
 * The only employee fields that pages may send to the browser for lists and pickers.
 * Never pass a full Employee row to a client component: it carries the password hash
 * and personal details.
 */
export const DIRECTORY_SELECT = {
  id: true,
  name: true,
  email: true,
  employeeCode: true,
  role: true,
  employmentType: true,
  gender: true,
  joinDate: true,
  appraisalMonth: true,
  assignedAdminId: true,
} as const;

export type DirectoryEmployee = {
  id: string;
  name: string;
  email: string;
  employeeCode: string;
  role: Role;
  employmentType: EmploymentType;
  gender: Gender | null;
  joinDate: Date;
  appraisalMonth: number | null;
  assignedAdminId: string | null;
};

/** Just enough to name someone in a list. */
export const NAME_SELECT = { name: true, employeeCode: true } as const;
export type NamedEmployee = { name: string; employeeCode: string };

export type CreateEmployeeInput = {
  email: string;
  name: string;
  employeeCode: string;
  role: Role;
  employmentType: EmploymentType;
  gender: Gender;
  joinDate: Date;
  /** Employee id of the approving admin. Required for non-admins. */
  assignedAdminId?: string | null;
  /** New joiners complete the first-day checklist before using the portal. */
  isNewJoiner?: boolean;
  /** Omit to have one generated. */
  password?: string;
};

export type CreateEmployeeResult =
  | { ok: true; employee: EmployeeModel; password: string; generated: boolean }
  | { ok: false; status: number; error: string };

export function generatePassword(): string {
  return randomBytes(12).toString("base64url");
}

export async function createEmployee(input: CreateEmployeeInput): Promise<CreateEmployeeResult> {
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim();
  const employeeCode = input.employeeCode.trim();

  if (!email || !name || !employeeCode) {
    return { ok: false, status: 400, error: "Name, email, and employee code are required" };
  }
  if (Number.isNaN(input.joinDate.getTime())) {
    return { ok: false, status: 400, error: "Join date is not a valid date" };
  }

  const [emailTaken, codeTaken] = await Promise.all([
    prisma.employee.findUnique({ where: { email } }),
    prisma.employee.findUnique({ where: { employeeCode } }),
  ]);
  if (emailTaken) return { ok: false, status: 409, error: `${email} is already registered` };
  if (codeTaken) return { ok: false, status: 409, error: `Employee code ${employeeCode} is already taken` };

  // Admins approve for themselves; everyone else needs an approver or their
  // requests would have nowhere to go.
  let assignedAdminId: string | null = null;
  if (input.role === "admin") {
    if (input.assignedAdminId) {
      return { ok: false, status: 400, error: "Admins do not get an approving admin" };
    }
  } else {
    if (!input.assignedAdminId) {
      return { ok: false, status: 400, error: "Choose the admin who will approve their requests" };
    }
    const admin = await prisma.employee.findUnique({ where: { id: input.assignedAdminId } });
    if (!admin || admin.role !== "admin") {
      return { ok: false, status: 400, error: "Approver must be an existing admin" };
    }
    assignedAdminId = admin.id;
  }

  const generated = !input.password;
  const password = input.password ?? generatePassword();
  const passwordHash = await bcrypt.hash(password, 10);

  const employee = await prisma.employee.create({
    data: {
      employeeCode,
      name,
      email,
      passwordHash,
      role: input.role,
      employmentType: input.employmentType,
      gender: input.gender,
      joinDate: input.joinDate,
      appraisalMonth: appraisalMonthFor(input.joinDate),
      assignedAdminId,
      isNewJoiner: input.isNewJoiner ?? false,
      // A generated password is a one-time password: it must be replaced at first sign-in.
      mustChangePassword: generated,
    },
  });

  // Credit this month's menstrual WFH now rather than at the next monthly run,
  // since anything owed for the joining month would lapse before then.
  await creditMenstrualWfh(employee, todayInIndia());

  return { ok: true, employee, password, generated };
}
