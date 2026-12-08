import { requireCrowdfundingAdmin } from "@/lib/auth/requireCrowdfundingAdmin"
import { NextResponse } from "next/server"

export async function POST(req: Request) {
  const denied = await requireCrowdfundingAdmin(req)
  if (denied) return denied
  return NextResponse.json({
    error: "Creación administrativa suspendida: el alta debe verificar el correo del titular. El registro público continúa disponible."
  }, { status: 409, headers: { "Cache-Control": "private, no-store" } })
}
