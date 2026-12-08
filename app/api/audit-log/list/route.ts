import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { requireCrowdfundingAdmin } from "@/lib/auth/requireCrowdfundingAdmin"

export async function GET(req: Request) {
  const denied = await requireCrowdfundingAdmin(req)
  if (denied) return denied
  try {
    const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
    const { data, error } = await supabase.from("audit_logs")
      .select("id,action,entity,entity_id,metadata,actor_id,created_at,organization_id")
      .order("created_at", { ascending: false }).limit(100)
    if (error) return NextResponse.json({ error: "failed_to_fetch_logs" }, { status: 500 })
    const logs = (data || []).map(row => ({
      ...row,
      severity: ["info","warning","error","critical"].includes(row.metadata?.severity)
        ? row.metadata.severity : "info"
    }))
    return NextResponse.json({ logs }, { headers: { "Cache-Control": "private, no-store" } })
  } catch {
    return NextResponse.json({ error: "failed_to_fetch_logs" }, { status: 500 })
  }
}
