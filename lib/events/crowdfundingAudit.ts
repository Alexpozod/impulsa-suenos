import "server-only"
import { createClient } from "@supabase/supabase-js"

// Internal Crowdfunding events only; never accept browser claims as trusted events.
export async function emitCrowdfundingAuditEvent(event: string, payload: Record<string, any>): Promise<boolean> {
  try {
    const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false }
    })
    const { error } = await supabase.from("audit_logs").insert({
      action: event,
      entity: payload.entity || "system",
      entity_id: payload.id == null ? null : String(payload.id),
      actor_id: payload.actor_id || "system",
      metadata: { ...payload, severity: payload.severity || "info" },
      created_at: new Date().toISOString()
    })
    if (error) {
      console.error("Crowdfunding audit insert failed", error.code)
      return false
    }
    return true
  } catch {
    console.error("Crowdfunding audit event failed")
    return false
  }
}
