import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

import { logError, logInfo } from "@/lib/logger-api"
import { logToDB, logErrorToDB } from "@/lib/logToDB"
import { sendAlert } from "@/lib/alerts/sendAlert"
import { sendNotification } from "@/lib/notifications/sendNotification"

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function POST(req: Request) {
  try {

    const body = await req.json()
    const payout_id = body?.payout_id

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
       📦 PAYOUT
    ========================= */
    const { data: payout } = await supabase
      .from("payouts")
      .select("*")
      .eq("id", payout_id)
      .single()

    if (!payout) {
      return NextResponse.json({ error: "not found" }, { status: 404 })
    }

    if (payout.status === "rejected") {
      return NextResponse.json({ ok: true, message: "already processed" })
    }
    if (payout.status !== "pending") {
      return NextResponse.json({ error: "invalid_status" }, { status: 400 })
    }

    const amount = Number(payout.amount)
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: "invalid_amount" }, { status: 400 })
    }

    /* =========================
       👤 CAMPAÑA
    ========================= */
    const { data: campaign } = await supabase
      .from("campaigns")
      .select("user_email")
      .eq("id", payout.campaign_id)
      .single()

    if (!campaign) {
      return NextResponse.json({ error: "campaign not found" }, { status: 404 })
    }

    const user_email = campaign.user_email

    const { data: decision, error: decisionError } = await supabase.rpc("crowdfunding_decide_payout", {
      p_payout_id: payout_id,
      p_action: "reject",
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
       🔔 NOTIFICACIÓN
    ========================= */
   await sendNotification({
      user_email,
      type: "payout_rejected",
      title: "Retiro rechazado",
      message: `Tu retiro de $${amount} fue rechazado`,
      metadata: { payout_id },
      sendEmail: true
    })

    logInfo("Payout rechazado", { payout_id })

    return NextResponse.json({ ok: true })

  } catch (error) {

    logError("REJECT ERROR", error)
    await logErrorToDB("reject_payout_error", error)

    await sendAlert({
      title: "Error reject payout",
      message: "Fallo rechazo",
      data: { error }
    })

    return NextResponse.json(
      { error: "error reject payout" },
      { status: 500 }
    )
  }
}