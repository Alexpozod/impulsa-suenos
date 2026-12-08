import { requireCrowdfundingAdmin } from "@/lib/auth/requireCrowdfundingAdmin"
import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { Parser } from "json2csv"

export const runtime = "nodejs"

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function GET(req: Request) {
  const crowdfundingAdminDenied = await requireCrowdfundingAdmin(req)
  if (crowdfundingAdminDenied) return crowdfundingAdminDenied

  try {

    const params = new URL(req.url).searchParams
    const from = params.get("from")
    const to = params.get("to")
    if ((from && !Number.isFinite(Date.parse(from))) || (to && !Number.isFinite(Date.parse(to))) ||
        (from && to && Date.parse(from) > Date.parse(to))) {
      return NextResponse.json({ error: "invalid_date_range" }, { status: 400 })
    }
    let query = supabase
      .from("financial_ledger")
      .select(`
        *,
        campaigns (
          title
        )
      `)
      .order("created_at", { ascending: false })
    if (from) query = query.gte("created_at", new Date(from).toISOString())
    if (to) query = query.lte("created_at", new Date(to).toISOString())
    const { data, error } = await query
    if (error) throw error

    const rows = (data || []).map((l: any) => {

      const amount = Number(l.amount || 0)

      return {
        Fecha: l.accounting_date || l.created_at,
        Tipo: l.type,
        Flow: l.flow_type,

        // ✅ FIX: nombre campaña (fallback seguro)
        Campaña: l.campaigns?.title || l.campaign_id,

        Usuario: l.user_email,

        Debe: amount > 0 ? amount : 0,
        Haber: amount < 0 ? Math.abs(amount) : 0,

        // ✅ FIX: moneda SIEMPRE CLP
        Moneda: "CLP",

        Proveedor: l.provider || "mercadopago",
        PaymentID: l.payment_id,

        // 🔥 mejora: descripción más útil (sin romper nada)
        Descripción: `${l.type} (${l.flow_type})`
      }
    })

    const parser = new Parser({ fields: ["Fecha","Tipo","Flow","Campaña","Usuario","Debe","Haber","Moneda","Proveedor","PaymentID","Descripción"] })
    const csv = parser.parse(rows)

    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv",
        "Cache-Control": "private, no-store",
        "Content-Disposition": "attachment; filename=impulsasuenos_contabilidad.csv"
      }
    })

  } catch (error) {

    console.error("❌ EXPORT ERROR:", error)

    return NextResponse.json(
      { error: "export error" },
      { status: 500 }
    )
  }
}