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
function validateIBAN(iban: string) {
  return /^[A-Z0-9]{15,34}$/.test(iban.replace(/\s/g, ""))
}

function validateSWIFT(swift: string) {
  return /^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(swift)
}

function validateRut(rut: string) {
  if (!/^\d{1,8}-[0-9kK]$/.test(rut)) return false

  const [num, dv] = rut.split("-")
  let suma = 0
  let multiplo = 2

  for (let i = num.length - 1; i >= 0; i--) {
    suma += Number(num[i]) * multiplo
    multiplo = multiplo === 7 ? 2 : multiplo + 1
  }

  const dvEsperado = 11 - (suma % 11)

  const dvFinal =
    dvEsperado === 11 ? "0" :
    dvEsperado === 10 ? "K" :
    dvEsperado.toString()

  return dvFinal === dv.toUpperCase()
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

    if (bank_id != null && (typeof bank_id !== "string" || !uuid.test(bank_id))) return failure("invalid_input")
    const payload: Record<string, string | boolean | null> = {}
    for (const field of ["account_number","account_type","bank_name","holder_name","country","rut","document_type","document_number","swift","iban"]) {
      const value = body[field]
      if (value === undefined) continue
      if (value === null && (field === "swift" || field === "iban")) { payload[field] = null; continue }
      if (typeof value !== "string" || value.length > 300) return failure("invalid_input")
      if (!value.trim() && field !== "swift" && field !== "iban") continue
      payload[field] = value.trim()
    }
    if (body.is_default !== undefined) {
      if (typeof body.is_default !== "boolean") return failure("invalid_input")
      payload.is_default = body.is_default
    }
    if (typeof payload.rut === "string") payload.rut = payload.rut.toUpperCase()
    if (payload.document_type === "rut" && (typeof payload.rut !== "string" || !validateRut(payload.rut))) return NextResponse.json({error:"RUT inválido"}, {status:400})
    if (typeof payload.swift === "string") {
      payload.swift = payload.swift.toUpperCase() || null
      if (payload.swift && !validateSWIFT(payload.swift)) return NextResponse.json({error:"SWIFT inválido"}, {status:400})
    }
    if (typeof payload.iban === "string") {
      payload.iban = payload.iban.replace(/\s/g, "").toUpperCase() || null
      if (payload.iban && !validateIBAN(payload.iban)) return NextResponse.json({error:"IBAN inválido"}, {status:400})
    }
    const action = bank_id ? "update" : "create"
    const { data, error } = await supabase.rpc("crowdfunding_change_bank", {
      p_user_email: user_email, p_bank_id: bank_id || null, p_action: action, p_payload: payload, p_otp_code: otp_code
    })
    if (error || !data?.ok) return failure(error?.message || "unknown")
    // Notification failure must not misreport a committed banking operation.
    try {
      await sendNotification({
        user_email,
        type: bank_id ? "bank_updated" : "bank_created",
        title: bank_id ? "Cuenta bancaria actualizada" : "Cuenta bancaria agregada",
        message: bank_id ? "Tu cuenta bancaria fue modificada correctamente" : "Tu cuenta bancaria fue registrada correctamente",
        metadata: { bank_name: data.bank_name },
        sendEmail: true
      })
    } catch { console.error("bank_notification_failed") }
    return NextResponse.json({ ok: true })
  } catch {
    return failure("unknown")
  }
}
