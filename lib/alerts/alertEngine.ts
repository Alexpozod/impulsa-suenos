import { evaluateCampaignRisk } from "@/lib/risk/riskEngine"
import { emitCrowdfundingAuditEvent as emitEvent } from "@/lib/events/crowdfundingAudit"
import { createClient } from "@supabase/supabase-js"

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

type AlertContext = {
  campaign: any
  payout?: any
  actor_id?: string
}

export async function evaluateFraudAlert(ctx: AlertContext) {

  const risk = evaluateCampaignRisk(ctx.campaign)

  let score = (risk as any).score || 0
  const flags = [...risk.flags]

  /* =========================
     💸 RETIRO SOSPECHOSO
  ========================= */
  if (ctx.payout && ctx.payout.amount > ctx.campaign.balance * 0.8) {
    score += 30
    flags.push("high_withdraw_ratio")
  }

  if (score > 100) score = 100

  /* =========================
     🔴 CRÍTICO
  ========================= */
  if (score >= 80) {

    // Critical payout holds are committed by enforceRiskActions using the owner lock.
    return {
      block: true,
      reason: "high_risk_detected",
      risk: { score, flags, safe: false }
    }
  }

  /* =========================
     🟡 WARNING
  ========================= */
  if (score >= 50) {

    const { error: alertError } = await supabase.from("fraud_alerts").insert({
      campaign_id: ctx.campaign.id,
      payout_id: ctx.payout?.id || null,
      severity: "warning",
      type: "risk_warning",
      flags,
      score,
      metadata: { actor_id: ctx.actor_id || null }
    })
    if (alertError) throw new Error("risk_alert_write_failed")

    const saved = await emitEvent("alert.risk_warning", {
      entity: "campaign", id: ctx.campaign.id, actor_id: ctx.actor_id, severity: "warning",
      campaign_id: ctx.campaign.id,
      flags,
      score
    })
    if (!saved) throw new Error("risk_warning_audit_failed")

    return {
      block: false,
      warning: true,
      risk: { score, flags, safe: score < 60 }
    }
  }

  return {
    block: false,
    risk: { score, flags, safe: true }
  }
}