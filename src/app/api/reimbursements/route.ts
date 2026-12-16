import { contentMatchesType } from "@/lib/file-sniff";
import { after, NextResponse } from "next/server";
import { notifyClaimSubmitted } from "@/lib/notifications";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { estimatedSettlementFor } from "@/lib/reimbursements";
import { ALLOWED_PROOF_TYPES, MAX_PROOF_BYTES } from "@/lib/reimbursement-rules";

function startOfTodayUtc(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/** Raises a reimbursement claim. Sent as a form, since it can carry a proof file. */
const MAX_DETAILS_LENGTH = 1000;

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const form = await request.formData().catch(() => null);
  if (!form) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const expenseDateRaw = String(form.get("expenseDate") ?? "");
  const amountRaw = String(form.get("amount") ?? "").trim();
  const details = String(form.get("details") ?? "").trim();
  const physicalReceipt = form.get("physicalReceipt") === "true";
  const proof = form.get("proof");

  const expenseDate = new Date(`${expenseDateRaw}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expenseDateRaw) || Number.isNaN(expenseDate.getTime())) {
    return NextResponse.json({ error: "Enter the date of the expense" }, { status: 400 });
  }
  if (expenseDate.getTime() > startOfTodayUtc().getTime()) {
    return NextResponse.json({ error: "The expense date can't be in the future" }, { status: 400 });
  }

  if (!/^\d+(\.\d{1,2})?$/.test(amountRaw) || Number(amountRaw) <= 0 || Number(amountRaw) >= 100000000) {
    return NextResponse.json({ error: "Enter the amount spent, for example 1250 or 1250.50" }, { status: 400 });
  }

  if (!details) {
    return NextResponse.json({ error: "Enter the transaction details" }, { status: 400 });
  }
  if (details.length > MAX_DETAILS_LENGTH) {
    return NextResponse.json({ error: `Keep the details under ${MAX_DETAILS_LENGTH} characters` }, { status: 400 });
  }

  const file = proof instanceof File && proof.size > 0 ? proof : null;
  if (!file && !physicalReceipt) {
    return NextResponse.json(
      { error: "Upload a proof of purchase, or tick that the physical receipt went to accounts" },
      { status: 400 }
    );
  }
  if (file) {
    if (!ALLOWED_PROOF_TYPES.includes(file.type)) {
      return NextResponse.json({ error: "The proof must be a PDF or an image (JPG, PNG, WebP or HEIC)" }, { status: 400 });
    }
    if (file.size > MAX_PROOF_BYTES) {
      return NextResponse.json({ error: "The proof must be 4 MB or smaller" }, { status: 400 });
    }
  }
  const proofBytes = file ? Buffer.from(await file.arrayBuffer()) : null;
  if (file && proofBytes && !contentMatchesType(proofBytes, file.type)) {
    return NextResponse.json({ error: "The proof's contents don't match its file type" }, { status: 400 });
  }

  const estimatedSettlementDate = await estimatedSettlementFor(new Date());

  const claim = await prisma.reimbursementClaim.create({
    data: {
      employeeId: session.employeeId,
      expenseDate,
      amount: amountRaw,
      details,
      physicalReceipt,
      estimatedSettlementDate,
      ...(file && proofBytes
        ? {
            proof: {
              create: {
                fileName: file.name.slice(0, 200) || "proof",
                mimeType: file.type,
                sizeBytes: file.size,
                data: proofBytes,
              },
            },
          }
        : {}),
    },
    select: { id: true, estimatedSettlementDate: true },
  });
  after(() => notifyClaimSubmitted(claim.id));

  return NextResponse.json(
    {
      claim: { id: claim.id },
      estimatedSettlementDate: formatDate(claim.estimatedSettlementDate),
    },
    { status: 201 }
  );
}
