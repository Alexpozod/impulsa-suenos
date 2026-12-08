import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { requireCrowdfundingAdmin } from "@/lib/auth/requireCrowdfundingAdmin"
import { emitCrowdfundingAuditEvent } from "@/lib/events/crowdfundingAudit"

export async function POST(req: Request) {
  const denied = await requireCrowdfundingAdmin(req)
  if (denied) return denied
  try {
    const token = req.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1]
    if (!token) return NextResponse.json({ error: "unauthorized" }, { status: 401 })
    const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
    const { data: { user }, error } = await supabase.auth.getUser(token)
    if (error || !user) return NextResponse.json({ error: "unauthorized" }, { status: 401 })
    const body = await req.json()
    if (typeof body?.action !== "string" || !body.action.trim() || body.action.length > 120 ||
        (body.entity != null && (typeof body.entity !== "string" || body.entity.length > 120)) ||
        (body.entity_id != null && (typeof body.entity_id !== "string" || body.entity_id.length > 200))) {
      return NextResponse.json({ error: "invalid_event" }, { status: 400 })
    }
    const metadata = body.metadata && typeof body.metadata === "object" && !Array.isArray(body.metadata)
      ? body.metadata : {}
    if (JSON.stringify(metadata).length > 20000) return NextResponse.json({ error: "metadata_too_large" }, { status: 400 })
    const severity = ["info", "warning", "error", "critical"].includes(body.severity) ? body.severity : "info"
    const ok = await emitCrowdfundingAuditEvent(body.action, {
      entity: body.entity, id: body.entity_id, actor_id: user.id,
      severity, details: metadata
    })
    return NextResponse.json(ok ? { ok: true } : { error: "audit_failed" }, { status: ok ? 200 : 500 })
  } catch {
    return NextResponse.json({ error: "audit_error" }, { status: 500 })
  }
}
