import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

export const runtime = "nodejs"

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

/* =========================
   🔵 GET → OBTENER UPDATES
========================= */
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const campaign_id = searchParams.get("campaign_id")

    if (!campaign_id) {
      return NextResponse.json([])
    }

    const { data, error } = await supabase
      .from("campaign_updates")
      .select("*")
      .eq("campaign_id", campaign_id)
      .in("status", ["approved", "published"]) // 🔥 FIX REAL
      .order("created_at", { ascending: false })

    if (error) {
      console.error("GET updates error:", error)
      return NextResponse.json([])
    }

    return NextResponse.json(data || [])

  } catch (error) {
    console.error("GET error:", error)
    return NextResponse.json([])
  }
}

/* =========================
   🟢 POST → CREAR UPDATE
========================= */
export async function POST(req: Request) {
  try {

    /* =========================
       🔐 AUTH
    ========================= */
    const authHeader =
  req.headers.get("authorization") ||
  req.headers.get("Authorization")

    if (!authHeader) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 })
    }

    const token = authHeader.replace("Bearer ", "")

    const { data: { user }, error: userError } =
      await supabase.auth.getUser(token)

    if (userError || !user?.email) {
      return NextResponse.json({ error: "invalid user" }, { status: 401 })
    }

    const user_email = user.email.toLowerCase()

    /* =========================
       📥 BODY
    ========================= */
    const body = await req.json()

    const {
      id,
      title,
      description,
      image_url,
      images
    } = body

    if (!id) {
      return NextResponse.json({ error: "ID requerido" }, { status: 400 })
    }

    /* =========================
       🔐 VALIDAR DUEÑO
    ========================= */
    const { data: campaignOwner } = await supabase
      .from("campaigns")
      .select("user_email")
      .eq("id", id)
      .maybeSingle()

    if (!campaignOwner || campaignOwner.user_email !== user_email) {
      return NextResponse.json({ error: "no autorizado" }, { status: 403 })
    }

    /* =========================
       📊 CAMPAÑA
    ========================= */
    // Check real payment records and the ledger, not a nonexistent column.
    // Fail closed on either lookup error; never treat an error as zero donations.
    const [paymentsResult, ledgerResult] = await Promise.all([
      supabase.from("payments").select("id")
        .eq("campaign_id", id).eq("status", "approved").limit(1),
      supabase.from("financial_ledger").select("id")
        .eq("campaign_id", id).eq("type", "payment")
        .eq("status", "confirmed").limit(1)
    ])

    if (paymentsResult.error || ledgerResult.error) {
      return NextResponse.json({ error: "payment_verification_failed" }, { status: 503 })
    }

    const hasMoney = Boolean(paymentsResult.data?.length || ledgerResult.data?.length)

    /* =========================
       🧠 NORMALIZAR
    ========================= */
    const finalImages = images?.length ? images : [image_url]
    const cover = finalImages?.[0] || null

    /* =========================
       🔥 SIN DINERO → EDITA
    ========================= */
    if (!hasMoney) {
      const { data: updated, error: updateError } = await supabase
        .from("campaigns")
        .update({
          title,
          description,
          image_url: cover,
          images: finalImages,
          updated_at: new Date().toISOString()
        })
        .eq("id", id)
        .eq("user_email", user_email)
        .select("id")
        .maybeSingle()

      if (updateError || !updated) {
        return NextResponse.json({ error: "campaign_update_failed" }, { status: 500 })
      }

      return NextResponse.json({ ok: true, mode: "direct" })
    }

    /* =========================
       🚨 CON DINERO → UPDATE
    ========================= */
    const { error: insertError } = await supabase
      .from("campaign_updates")
      .insert({
        campaign_id: id,
        title,
        description,
        image_url: cover,
        images: finalImages,
        status: "approved" // 🔥 IMPORTANTE (VISIBLE)
      })

    if (insertError) {
      console.error("INSERT ERROR:", insertError)
      return NextResponse.json({ error: "Error guardando update" }, { status: 500 })
    }

    return NextResponse.json({
      ok: true,
      mode: "approved"
    })

  } catch (err: any) {
    console.error("POST ERROR:", err)
    return NextResponse.json(
      { error: err.message },
      { status: 500 }
    )
  }
}