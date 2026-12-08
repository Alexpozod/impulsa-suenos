import { requireCrowdfundingAdmin } from "@/lib/auth/requireCrowdfundingAdmin"
import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { sendNotification } from "@/lib/notifications/sendNotification"

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function POST(req: Request) {
  const crowdfundingAdminDenied = await requireCrowdfundingAdmin(req)
  if (crowdfundingAdminDenied) return crowdfundingAdminDenied

  try {

    const authHeader = req.headers.get("authorization")

    if (!authHeader) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 })
    }

    const token = authHeader.replace("Bearer ", "")

    const { data: { user } } = await supabase.auth.getUser(token)

    if (!user) {
      return NextResponse.json({ error: "invalid session" }, { status: 401 })
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle()

    if (profile?.role !== "admin") {
      return NextResponse.json({ error: "forbidden" }, { status: 403 })
    }

    const {
      user_email,
      status,
      admin_note
    } = await req.json()

    if (!user_email || !status) {
      return NextResponse.json({ error: "missing data" }, { status: 400 })
    }

    const allowedStatus = [
      "pending",
      "approved",
      "rejected",
      "needs_info"
    ]

    if (!allowedStatus.includes(status)) {
      return NextResponse.json({ error: "invalid status" }, { status: 400 })
    }

    // Approval requires actual files assigned to the account, not just a submitted path.
    const { data: record, error: lookupError } = await supabase.from("kyc").select("id,status,document_url,document_front_url,document_back_url,selfie_url").eq("user_email",user_email).maybeSingle()
    if (lookupError) return NextResponse.json({error:"kyc_lookup_failed"},{status:503})
    if (!record) return NextResponse.json({error:"kyc_not_found"},{status:404})
    if (status==="approved" && record.status!=="approved") {
      const {data:owner,error:ownerError}=await supabase.from("profiles").select("id").eq("email",user_email).maybeSingle()
      if (ownerError || !owner) return NextResponse.json({error:"kyc_owner_unverified"},{status:409})
      const files = [{path:record.document_url||record.document_front_url,kind:"front"},{path:record.document_back_url,kind:"back"},{path:record.selfie_url,kind:"selfie"}]
      if (!files[0].path) return NextResponse.json({error:"front_required"},{status:409})
      for (const file of files) {
        if (!file.path) continue
        const parts=file.path.split("/")
        if (parts.length!==2 || parts[0]!==owner.id || !new RegExp("^\\d+-"+file.kind+"$").test(parts[1])) return NextResponse.json({error:"invalid_document_owner"},{status:409})
        const {data:objects,error:objectError}=await supabase.storage.from("kyc-documents").list(parts[0],{search:parts[1],limit:100})
        if (objectError) return NextResponse.json({error:"document_lookup_failed"},{status:503})
        if (!objects?.some(o=>o.name===parts[1])) return NextResponse.json({error:"document_not_found"},{status:409})
      }
    }
    let update = supabase.from("kyc").update({
        status,
        admin_note: admin_note || null,
        reviewed_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .eq("id", record.id)
    for (const field of ["status","document_url","document_front_url","document_back_url","selfie_url"] as const) {
      update = record[field] == null ? update.is(field,null) : update.eq(field,record[field])
    }
    const {data:updated,error}=await update.select("id").maybeSingle()
    if (!error && !updated) return NextResponse.json({error:"kyc_changed_retry"},{status:409})

    if (error) {
      return NextResponse.json({ error: "update failed" }, { status: 500 })
    }

    /* =========================
       🔔 NOTIFICACIONES USUARIO
    ========================= */
    if (status === "approved") {

      // 🟢 MARCAR USUARIO COMO VERIFIED (SOLO AQUÍ)
      try {
        await supabase
          .from("profiles")
          .update({ account_status: "verified" })
          .eq("email", user_email)
      } catch (e) {
        console.error("⚠️ Error actualizando account_status:", e)
        // no rompe flujo
      }

      await sendNotification({
        user_email,
        type: "kyc_approved",
        title: "KYC aprobado",
        message: "Tu identidad fue verificada. Ya puedes crear campañas y retirar fondos.",
        metadata: { status },
        sendEmail: true
      })
    }

if (status === "needs_info") {

  try {

    await supabase
      .from("profiles")
      .update({
        account_status: "unverified"
      })
      .eq("email", user_email)

  } catch (e) {

    console.error(
      "⚠️ Error desbloqueando KYC:",
      e
    )

  }

  await sendNotification({
    user_email,
    type: "kyc_needs_info",
    title: "Información adicional requerida",
    message:
      admin_note ||
      "Necesitamos información adicional para continuar tu verificación.",
    metadata: {
      status,
      admin_note
    },
    sendEmail: true
  })

}

    if (status === "rejected") {
      await sendNotification({
        user_email,
        type: "kyc_rejected",
        title: "KYC rechazado",
        message: "Tu verificación fue rechazada. Revisa los documentos y vuelve a intentarlo.",
        metadata: { status },
        sendEmail: true
      })
    }

    /* =========================
       👑 NOTIFICACIÓN ADMIN (OPCIONAL)
    ========================= */
    if (status === "pending") {
      await sendNotification({
        user_email: "admin@impulsasuenos.com",
        type: "kyc_submitted",
        title: "Nuevo KYC pendiente",
        message: `El usuario ${user_email} envió verificación`,
        metadata: { user_email },
        sendEmail: false
      })
    }

    return NextResponse.json({
      ok: true,
      message: `KYC actualizado a ${status}`
    })

  } catch (err) {

    console.error("KYC ADMIN ERROR:", err)

    return NextResponse.json(
      { error: "server error" },
      { status: 500 }
    )
  }
}