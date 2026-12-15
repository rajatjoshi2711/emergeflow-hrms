import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { canManagePeople } from "@/lib/roles";
import { prisma } from "@/lib/db";

const assignSchema = z.object({ assignedAdminId: z.string() });

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session || !canManagePeople(session.role)) {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = assignSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const [target, newAdmin] = await Promise.all([
    prisma.employee.findUnique({ where: { id } }),
    prisma.employee.findUnique({ where: { id: parsed.data.assignedAdminId } }),
  ]);

  if (!target || target.role === "admin") {
    return NextResponse.json({ error: "Employee not found or is an admin" }, { status: 404 });
  }
  if (!newAdmin || newAdmin.role !== "admin" || newAdmin.status !== "active") {
    return NextResponse.json({ error: "Choose an active admin" }, { status: 400 });
  }
  // Nobody picks their own approver.
  if (target.id === session.employeeId) {
    return NextResponse.json({ error: "You can't change your own approving admin" }, { status: 403 });
  }

  const updated = await prisma.employee.update({
    where: { id },
    data: { assignedAdminId: newAdmin.id },
    select: { id: true, assignedAdminId: true },
  });

  return NextResponse.json({ employee: updated });
}
