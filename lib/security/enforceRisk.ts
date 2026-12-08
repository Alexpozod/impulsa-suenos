import "server-only"
import { createClient } from "@supabase/supabase-js"
import { emitCrowdfundingAuditEvent } from "@/lib/events/crowdfundingAudit"

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)
type EnforceContext = {
  campaign: any
  payout?: any
  actor_id?: string
  admin_email?: string
  risk: { score: number; flags: string[]; safe: boolean }
}

export async function enforceRiskActions(ctx: EnforceContext) {
  const { campaign, payout, risk, actor_id, admin_email } = ctx
  if (risk.score >= 80) {
    if (!payout?.id || !actor_id || !admin_email) throw new Error("risk_hold_context_required")
    const { data, error } = await supabase.rpc("crowdfunding_hold_risky_payout", {
      p_payout_id: payout.id, p_campaign_id: campaign.id,
      p_score: Math.min(risk.score, 100), p_flags: risk.flags,
      p_admin_email: admin_email, p_actor_id: actor_id
    })
    if (error || !data?.ok) throw new Error("risk_hold_failed")
    return { blocked: true, level: "critical" }
  }
  if (risk.score >= 50) {
    const saved = await emitCrowdfundingAuditEvent("system.campaign_warning", {
      entity: "campaign", id: campaign.id, payout_id: payout?.id || null,
      actor_id, severity: "warning", score: risk.score, flags: risk.flags
    })
    if (!saved) throw new Error("risk_warning_audit_failed")
    return { blocked: false, level: "warning" }
  }
  return { blocked: false, level: "safe" }
}
