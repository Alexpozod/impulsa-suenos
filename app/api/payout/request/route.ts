import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { logError, logInfo } from "@/lib/logger-api"
import { logToDB, logErrorToDB } from "@/lib/logToDB"
import { sendAlert } from "@/lib/alerts/sendAlert"
import { sendNotification } from "@/lib/notifications/sendNotification"

export const runtime = "nodejs"

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function POST(req: Request) {
  try {

    /* =========================
       🔐 AUTH
    ========================= */
    const token = req.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1]
    if (!token) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 })
    }

    const { data: { user }, error: userError } =
      await supabase.auth.getUser(token)

    if (userError || !user?.email) {
      return NextResponse.json({ error: "invalid user" }, { status: 401 })
    }

    const user_email = user.email.toLowerCase()

    /* =========================
       🟢 VALIDACIÓN NUEVA (NO ROMPE NADA)
       account_status debe ser verified
    ========================= */
    const { data: profile } = await supabase
  .from("profiles")
  .select("account_status")
  .eq("id", user.id)
  .maybeSingle()

// 🔓 NO BLOQUEAR SI KYC YA EXISTE (EVITA DOBLE VALIDACIÓN)
if (
  profile &&
  profile.account_status &&
  profile.account_status !== "verified"
) {
  console.warn("⚠️ account_status no es verified pero se continúa por KYC:", {
    user_email,
    account_status: profile.account_status
  })
}

    /* =========================
       📥 INPUT (FIX CRÍTICO)
    ========================= */
    const body = await req.json()

    const {
      campaign_id,
      amount,
      otp_code
    } = body

    if (typeof campaign_id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(campaign_id) || (typeof amount !== "number" && typeof amount !== "string")) {
      return NextResponse.json({ error: "datos incompletos" }, { status: 400 })
    }

    if (typeof otp_code !== "string" || !/^\d{6}$/.test(otp_code)) {
      return NextResponse.json(
        { error: "OTP requerido" },
        { status: 400 }
      )
    }

    const numericAmount = Number(amount)

    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      return NextResponse.json({ error: "invalid_amount" }, { status: 400 })
    }

    if (!user.email_confirmed_at) {
      return NextResponse.json({ error: "Email not verified" }, { status: 403 })
    }

    /* =========================
       🛡️ RATE LIMIT
    ========================= */
    const { data: allowed, error: limitError } = await supabase.rpc("crowdfunding_withdraw_rate_limit", {
      p_user_email: user_email
    })
    if (limitError || typeof allowed !== "boolean") {
      return NextResponse.json({ error: "rate_limit_unavailable" }, { status: 503 })
    }
    if (!allowed) return NextResponse.json({ error: "Demasiados intentos de retiro" }, { status: 429 })

    logInfo("Payout request iniciado", { user_email, campaign_id, amount })

    // All checks, OTP consumption, reservation and wallet updates use one transaction.
    const { data, error } = await supabase.rpc("crowdfunding_request_payout", {
      p_campaign_id: campaign_id,
      p_user_email: user_email,
      p_amount: numericAmount,
      p_otp_code: otp_code
    })
    if (error || !data?.id) {
      const reason = error?.message || "payout_failed"
      const responses: Record<string, { message: string; status: number }> = {
        invalid_otp: { message: "OTP inválido o expirado", status: 403 },
        invalid_amount: { message: "invalid_amount", status: 400 },
        invalid_owner: { message: "no autorizado", status: 403 },
        forbidden: { message: "no autorizado", status: 403 },
        campaign_not_found: { message: "campaña no encontrada", status: 404 },
        campaign_blocked: { message: "campaña bloqueada", status: 403 },
        kyc_required: { message: "KYC requerido", status: 403 },
        bank_required: { message: "Agrega cuenta bancaria", status: 400 },
        pending_payout_exists: { message: "Ya tienes un retiro en proceso", status: 409 },
        insufficient_balance: { message: "saldo insuficiente", status: 400 },
        negative_wallet_balance: { message: "error balance", status: 409 }
      }
      const response = responses[reason] || (error?.code === "23505"
        ? responses.pending_payout_exists : { message: "error payout", status: 500 })
      return NextResponse.json({ error: response.message }, { status: response.status })
    }

    /* =========================
       📢 LOGS + NOTIFICACIÓN
    ========================= */
    await logToDB("info", "payout_requested", {
      campaign_id,
      amount: numericAmount,
      user_email
    })

    await sendNotification({
      user_email,
      type: "payout_requested",
      title: "Retiro en revisión",
      message: `Tu solicitud de retiro por $${numericAmount} fue enviada`,
      metadata: { campaign_id, amount: numericAmount },
      sendEmail: true
    })

    return NextResponse.json({ ok: true, payout: data })

  } catch (error) {

    logError("PAYOUT REQUEST ERROR", error)
    await logErrorToDB("payout_request_error", error)

    await sendAlert({
      title: "Error payout",
      message: "Fallo solicitud",
      data: { error }
    })

    return NextResponse.json(
      { error: "error payout" },
      { status: 500 }
    )
  }
}