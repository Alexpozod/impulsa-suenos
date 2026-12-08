import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { sendNotification } from "@/lib/notifications/sendNotification"

export const runtime = "nodejs"

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false, autoRefreshToken: false } }
)
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const errors: Record<string, { message: string; status: number }> = {
  invalid_input: { message: "Datos bancarios inválidos", status: 400 },
  invalid_otp: { message: "OTP inválido o expirado", status: 403 },
  pending_payout_exists: { message: "Tienes retiros en proceso. No puedes modificar tus cuentas.", status: 409 },
  bank_not_found: { message: "Cuenta no disponible", status: 404 },
  last_bank_account: { message: "Debes tener al menos una cuenta bancaria", status: 400 }
}
function failure(reason: string) {
  const result = errors[reason] || { message: "No se pudo realizar la operación", status: 500 }
  return NextResponse.json({ error: result.message }, { status: result.status })
}
export async function POST(req: Request) {
  try {
    const token = req.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1]
    if (!token) return NextResponse.json({ error: "unauthorized" }, { status: 401 })
    const { data: { user }, error: authError } = await supabase.auth.getUser(token)
    if (authError || !user?.email) return NextResponse.json({ error: "invalid session" }, { status: 401 })
    const user_email = user.email.toLowerCase()
    const body = await req.json().catch(() => null)
    if (!body || typeof body !== "object" || Array.isArray(body)) return failure("invalid_input")
    const { bank_id, otp_code } = body
    if (typeof otp_code !== "string" || !/^\d{6}$/.test(otp_code)) return failure("invalid_otp")

    if (typeof bank_id !== "string" || !uuid.test(bank_id)) return failure("invalid_input")
    const { data, error } = await supabase.rpc("crowdfunding_change_bank", {
      p_user_email: user_email, p_bank_id: bank_id, p_action: "delete", p_payload: {}, p_otp_code: otp_code
    })
    if (error || !data?.ok) return failure(error?.message || "unknown")
    try {
      await sendNotification({
        user_email, type: "bank_deleted", title: "Cuenta bancaria eliminada",
        message: "Eliminaste una cuenta bancaria de tu perfil",
        metadata: { bank_name: data.bank_name }, sendEmail: true
      })
    } catch { console.error("bank_notification_failed") }
    return NextResponse.json({ ok: true })
  } catch {
    return failure("unknown")
  }
}
