import { requireCrowdfundingAdmin } from "@/lib/auth/requireCrowdfundingAdmin"
import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)

export async function GET(req: Request) {
  const denied = await requireCrowdfundingAdmin(req)
  if (denied) return denied
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
  const { count, error } = await supabase.from("financial_ledger")
    .select("id", { count: "exact", head: true })
    .eq("flow_type", "in").eq("status", "pending").lte("created_at", cutoff)
  if (error) return NextResponse.json({ error: "release_lookup_failed" }, { status: 503 })
  if (count) return NextResponse.json({ error: "release_requires_accounting_review", eligible: count, released: 0 }, { status: 409 })
  return NextResponse.json({ ok: true, eligible: 0, released: 0 }, { headers: { "Cache-Control": "private, no-store" } })
}
