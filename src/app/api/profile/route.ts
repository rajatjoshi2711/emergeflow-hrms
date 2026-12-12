import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { BLOOD_GROUPS, isValidPhone, MAX_ADDRESS_LENGTH } from "@/lib/onboarding";

/** Updates the signed-in person's own profile details. Nobody else can change them. */
export async function PATCH(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const text = (key: string) => String(body?.[key] ?? "").trim();
  const phone = text("phone");
  const personalEmail = text("personalEmail");
  const dateOfBirthRaw = text("dateOfBirth");
  const emergencyContact = text("emergencyContact");
  const bloodGroup = text("bloodGroup");
  const permanentAddress = text("permanentAddress");
  const currentAddress = text("currentAddress");

  if (!isValidPhone(phone)) return NextResponse.json({ error: "Enter a valid phone number (10 to 15 digits)" }, { status: 400 });
  if (personalEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(personalEmail)) {
    return NextResponse.json({ error: "Enter a valid personal email, or leave it blank" }, { status: 400 });
  }
  let dateOfBirth: Date | null = null;
  if (dateOfBirthRaw) {
    dateOfBirth = new Date(`${dateOfBirthRaw}T00:00:00.000Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirthRaw) || Number.isNaN(dateOfBirth.getTime()) || dateOfBirth > new Date()) {
      return NextResponse.json({ error: "Enter a valid date of birth" }, { status: 400 });
    }
  }
  if (!isValidPhone(emergencyContact)) {
    return NextResponse.json({ error: "Enter a valid emergency contact number (10 to 15 digits)" }, { status: 400 });
  }
  if (phone.replace(/\D/g, "") === emergencyContact.replace(/\D/g, "")) {
    return NextResponse.json({ error: "The emergency contact must be a different number from your own" }, { status: 400 });
  }
  if (!(BLOOD_GROUPS as readonly string[]).includes(bloodGroup)) {
    return NextResponse.json({ error: "Choose your blood group" }, { status: 400 });
  }
  if (!permanentAddress) return NextResponse.json({ error: "Enter your permanent address" }, { status: 400 });
  if (!currentAddress) return NextResponse.json({ error: "Enter your temporary address" }, { status: 400 });
  if (permanentAddress.length > MAX_ADDRESS_LENGTH || currentAddress.length > MAX_ADDRESS_LENGTH) {
    return NextResponse.json({ error: `Keep each address under ${MAX_ADDRESS_LENGTH} characters` }, { status: 400 });
  }

  await prisma.employee.update({
    where: { id: session.employeeId },
    data: {
      phone,
      personalEmail: personalEmail || null,
      dateOfBirth,
      emergencyContact,
      bloodGroup,
      permanentAddress,
      currentAddress,
    },
  });
  return NextResponse.json({ ok: true });
}
