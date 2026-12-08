import { requireCrowdfundingAdmin } from "@/lib/auth/requireCrowdfundingAdmin"
import { NextResponse } from "next/server"

export async function POST(req: Request) {
  const denied = await requireCrowdfundingAdmin(req)
  if (denied) return denied
  return NextResponse.json({
    error: "Gestión de privilegios suspendida hasta separar los roles compartidos de Crowdfunding y Sorteos."
  }, { status: 409, headers: { "Cache-Control": "private, no-store" } })
}
