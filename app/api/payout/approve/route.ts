import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

import { evaluateCampaignRisk } from "@/lib/risk/riskEngine"
import { evaluateFraudAlert } from "@/lib/alerts/alertEngine"
import { enforceRiskActions } from "@/lib/security/enforceRisk"
import { reconcileCampaign } from "@/lib/finance/reconcilePayments"
import { logInfo, logError } from "@/lib/logger-api"
import { logToDB, logErrorToDB } from "@/lib/logToDB"
import { sendAlert } from "@/lib/alerts/sendAlert"
import { logSystemEvent } from "@/lib/system/logger"
import { sendNotification } from "@/lib/notifications/sendNotification"

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function POST(req: Request) {
  try {
    const { payout_id } = await req.json()

    if (typeof payout_id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(payout_id)) {
      return NextResponse.json({ error: "payout_id requerido" }, { status: 400 })
    }

    const token = req.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1]
    if (!token) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 })
    }

    const { data: { user }, error: authError } = await supabase.auth.getUser(token)
    if (authError || !user?.email) {
      return NextResponse.json({ error: "invalid session" }, { status: 401 })
    }

    const { data: admin, error: adminError } = await supabase
      .from("admin_users")
      .select("email")
      .eq("email", user.email)
      .maybeSingle()

    if (adminError) {
      return NextResponse.json({ error: "authorization_failed" }, { status: 500 })
    }
    if (!admin) {
      return NextResponse.json({ error: "forbidden" }, { status: 403 })
    }

    /* =========================
       🔐 IDEMPOTENCIA (ANTES DE TODO)
    ========================= */
    const { data: existingPaid } = await supabase
      .from("payouts")
      .select("status")
      .eq("id", payout_id)
      .maybeSingle()

    if (!existingPaid) {
      return NextResponse.json({ error: "payout not found" }, { status: 404 })
    }

    if (existingPaid.status === "paid") {
      return NextResponse.json({ ok: true, message: "already processed" })
    }

    const { data: payout } = await supabase
      .from("payouts")
      .select("*")
      .eq("id", payout_id)
      .maybeSingle()

    if (!payout) {
      return NextResponse.json({ error: "payout not found" }, { status: 404 })
    }

    if (payout.status === "paid") {
      return NextResponse.json({ ok: true, message: "already processed" })
    }

    if (payout.status !== "pending") {
      return NextResponse.json({ error: "invalid_status" }, { status: 409 })
    }

    if (!Number.isFinite(Number(payout.amount)) || Number(payout.amount) <= 0) {
      return NextResponse.json({ error: "invalid_amount" }, { status: 400 })
    }

    const reconciliation = await reconcileCampaign(payout.campaign_id)

    if (!reconciliation.ok || typeof reconciliation.balance !== "number") {
      return NextResponse.json({ error: "reconciliation_failed" }, { status: 500 })
    }

    /* =========================
       🔍 BALANCE REAL DESDE LEDGER
    ========================= */
    
    const { data: campaign } = await supabase
      .from("campaigns")
      .select("*")
      .eq("id", payout.campaign_id)
      .eq("type", "crowdfunding")
      .maybeSingle()

    if (!campaign) {
      return NextResponse.json({ error: "campaign not found" }, { status: 404 })
    }

    const risk = evaluateCampaignRisk(campaign)

    const fraud = await evaluateFraudAlert({
      campaign: { ...campaign, balance: reconciliation.balance },
      payout,
      actor_id: user.id
    })

    const enforcement = await enforceRiskActions({
      campaign,
      payout,
      actor_id: user.id,
      admin_email: user.email,
      risk: fraud.block ? fraud.risk : {
        ...risk,
        score: Math.min(100, (risk.flags?.length || 0) * 30)
      }
    })

    if (enforcement.blocked) {
      return NextResponse.json({ error: "blocked" }, { status: 403 })
    }

    const { data: decision, error: decisionError } = await supabase.rpc("crowdfunding_decide_payout", {
      p_payout_id: payout_id,
      p_action: "approve",
      p_admin_email: user.email
    })

    if (decisionError || !decision?.ok) {
      const reason = decisionError?.message || "decision_failed"
      const conflicts = ["invalid_status", "reservation_mismatch", "existing_final_ledger", "insufficient_balance", "negative_wallet_balance", "owner_mismatch", "campaign_blocked"]
      return NextResponse.json({ error: conflicts.includes(reason) ? reason : "decision_failed" }, { status: conflicts.includes(reason) ? 409 : 500 })
    }
    if (decision.already_processed) {
      return NextResponse.json({ ok: true, message: "already processed" })
    }

    /* =========================
       📧 NOTIFICACIÓN
    ========================= */
    try {
      await sendNotification({
        user_email: campaign.user_email,
        type: "payout_paid",
        title: "Retiro aprobado",
        message: `Tu retiro de $${payout.amount} fue aprobado`,
        metadata: { payout_id },
        sendEmail: true
      })
    } catch {
      console.error("payout_notification_failed", { payout_id })
    }

    logInfo("Payout aprobado", { payout_id })

    return NextResponse.json({
      ok: true,
      message: "Payout aprobado correctamente"
    })

  } catch (error) {

    logError("APPROVE ERROR", error)
    await logErrorToDB("approve_payout_error", error)

    await sendAlert({
      title: "Error payout",
      message: "Fallo aprobación",
      data: { error }
    })

    return NextResponse.json(
      { error: "error approve payout" },
      { status: 500 }
    )
  }
}