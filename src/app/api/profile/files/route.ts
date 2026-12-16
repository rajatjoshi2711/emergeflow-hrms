import { contentMatchesType } from "@/lib/file-sniff";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import { isRequiredDocument, MAX_PROFILE_FILE_BYTES, PROFILE_FILE_TYPES, type ProfileFileKind } from "@/lib/profile-rules";

const MAX_TITLE = 150;

/** Uploads a file to the signed-in person's own profile. */
/** Enough for any real training history, while stopping the database filling up. */
const MAX_CERTIFICATIONS = 50;

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const form = await request.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Invalid request" }, { status: 400 });

  const kind = String(form.get("kind") ?? "") as ProfileFileKind;
  const file = form.get("file");
  if (!(kind in PROFILE_FILE_TYPES)) return NextResponse.json({ error: "Unknown file type" }, { status: 400 });
  if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: "Choose a file to upload" }, { status: 400 });
  const rule = PROFILE_FILE_TYPES[kind];
  if (!(rule.mime as readonly string[]).includes(file.type)) {
    return NextResponse.json({ error: `The file must be ${rule.hint}` }, { status: 400 });
  }
  if (file.size > MAX_PROFILE_FILE_BYTES) return NextResponse.json({ error: "The file must be 4 MB or smaller" }, { status: 400 });

  let docType: string | null = null;
  let title: string | null = null;
  if (kind === "document") {
    docType = String(form.get("docType") ?? "");
    if (!isRequiredDocument(docType)) return NextResponse.json({ error: "Unknown document" }, { status: 400 });
  }
  if (kind === "certification") {
    title = String(form.get("title") ?? "").trim();
    if (!title) return NextResponse.json({ error: "Enter the certification's name" }, { status: 400 });
    if (title.length > MAX_TITLE) return NextResponse.json({ error: `Keep the name under ${MAX_TITLE} characters` }, { status: 400 });
  }

  if (kind === "certification") {
    const count = await prisma.profileFile.count({ where: { employeeId: session.employeeId, kind: "certification" } });
    if (count >= MAX_CERTIFICATIONS) {
      return NextResponse.json({ error: `You can keep up to ${MAX_CERTIFICATIONS} certifications. Remove one first.` }, { status: 400 });
    }
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  if (!contentMatchesType(bytes, file.type)) {
    return NextResponse.json({ error: `The file's contents don't match its type. It must be ${rule.hint}` }, { status: 400 });
  }

  const data = {
    employeeId: session.employeeId,
    kind,
    docType,
    title,
    fileName: file.name.slice(0, 200) || kind,
    mimeType: file.type,
    sizeBytes: file.size,
    data: bytes,
  };

  try {
    if (kind === "photo") {
      // One photo at a time: the new one replaces the old.
      await prisma.$transaction([
        prisma.profileFile.deleteMany({ where: { employeeId: session.employeeId, kind: "photo" } }),
        prisma.profileFile.create({ data, select: { id: true } }),
      ]);
    } else {
      await prisma.profileFile.create({ data, select: { id: true } });
    }
  } catch (error) {
    // The unique (employee, docType) index stops a document being uploaded twice.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "This document is already on file and can't be replaced" }, { status: 409 });
    }
    throw error;
  }
  return NextResponse.json({ ok: true }, { status: 201 });
}
