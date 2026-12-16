import { contentMatchesType } from "@/lib/file-sniff";
import { after, NextResponse } from "next/server";
import { notifyPolicyPublished } from "@/lib/notifications";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { canManagePeople } from "@/lib/roles";
import { ALLOWED_POLICY_TYPES, MAX_POLICY_BYTES, MAX_POLICY_TITLE } from "@/lib/policies";

/** Uploads a policy document. HR and admins only. */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  if (!canManagePeople(session.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const form = await request.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Invalid request" }, { status: 400 });

  const title = String(form.get("title") ?? "").trim();
  const file = form.get("file");
  if (!title) return NextResponse.json({ error: "Enter a title" }, { status: 400 });
  if (title.length > MAX_POLICY_TITLE) {
    return NextResponse.json({ error: `Keep the title under ${MAX_POLICY_TITLE} characters` }, { status: 400 });
  }
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "Choose a file to upload" }, { status: 400 });
  }
  if (!ALLOWED_POLICY_TYPES.includes(file.type)) {
    return NextResponse.json({ error: "The file must be a PDF, a Word document or an image" }, { status: 400 });
  }
  if (file.size > MAX_POLICY_BYTES) {
    return NextResponse.json({ error: "The file must be 4 MB or smaller" }, { status: 400 });
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  if (!contentMatchesType(bytes, file.type)) {
    return NextResponse.json({ error: "The file's contents don't match its type" }, { status: 400 });
  }

  const doc = await prisma.policyDocument.create({
    data: {
      title,
      fileName: file.name.slice(0, 200) || "policy",
      mimeType: file.type,
      sizeBytes: file.size,
      data: bytes,
      uploadedByName: session.name,
    },
    select: { id: true },
  });
  after(() => notifyPolicyPublished(title, session.employeeId));
  return NextResponse.json({ id: doc.id }, { status: 201 });
}
