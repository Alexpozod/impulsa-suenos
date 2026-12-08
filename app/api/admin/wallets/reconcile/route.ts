import { requireCrowdfundingAdmin } from "@/lib/auth/requireCrowdfundingAdmin"
import { NextResponse } from "next/server"

export async function POST(req: Request) {
  const denied = await requireCrowdfundingAdmin(req)
  if (denied) return denied
  // Legacy writer is held until an atomic, reconciled replacement is verified.
  return NextResponse.json({ error: "wallet_rebuild_requires_accounting_review" }, { status: 409, headers: { "Cache-Control": "private, no-store" } })
}
