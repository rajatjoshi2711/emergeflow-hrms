import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { BLOOD_GROUPS, isValidPhone, MAX_ADDRESS_LENGTH } from "@/lib/onboarding";

/** Saves a new hire's onboarding form. Each person can submit it once. */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  if (session.mustChangePassword) {
    return NextResponse.json({ error: "Set your own password first" }, { status: 403 });
  }
  if (!session.needsOnboarding) {
    return NextResponse.json({ error: "You have already completed onboarding" }, { status: 409 });
  }

  const body = await request.json().catch(() => null);
  const phone = String(body?.phone ?? "").trim();
  const emergencyContact = String(body?.emergencyContact ?? "").trim();
  const bloodGroup = String(body?.bloodGroup ?? "");
  const permanentAddress = String(body?.permanentAddress ?? "").trim();
  const sameAddress = body?.sameAddress === true;
  const currentAddress = sameAddress ? permanentAddress : String(body?.currentAddress ?? "").trim();

  if (!isValidPhone(phone)) {
    return NextResponse.json({ error: "Enter a valid phone number (10 to 15 digits)" }, { status: 400 });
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
    data: { phone, emergencyContact, bloodGroup, permanentAddress, currentAddress, onboardedAt: new Date() },
  });
  return NextResponse.json({ ok: true });
}
