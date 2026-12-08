import { requireCrowdfundingAdmin } from "@/lib/auth/requireCrowdfundingAdmin"
import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function GET(req: Request) {
  const crowdfundingAdminDenied = await requireCrowdfundingAdmin(req)
  if (crowdfundingAdminDenied) return crowdfundingAdminDenied

  try {

    /* 🔥 TRAER PAGOS */
    const { data: ledger } = await supabase
      .from("financial_ledger")
      .select("campaign_id, amount")
      .eq("type", "payment")
      .eq("status", "confirmed")

    if (!ledger || ledger.length === 0) {
      return NextResponse.json([])
    }

    /* 🧠 AGRUPAR */
    const map: any = {}

    ledger.forEach((l) => {

      if (!l.campaign_id) return

      if (!map[l.campaign_id]) {
        map[l.campaign_id] = {
          total: 0,
          count: 0
        }
      }

      map[l.campaign_id].total += Number(l.amount || 0)
      map[l.campaign_id].count += 1
    })

    /* 🔥 OBTENER CAMPAÑAS */
    const ids = Object.keys(map)

    const { data: campaigns } = await supabase
      .from("campaigns")
      .select("id, title")
      .in("id", ids)

    const campaignMap: any = {}

    campaigns?.forEach(c => {
      campaignMap[c.id] = c.title
    })

    /* 🔥 CALCULAR TOTAL GLOBAL */
    const totalGlobal = Object.values(map).reduce(
      (acc: number, val: any) => acc + val.total,
      0
    )

    /* 🏆 RESULTADO FINAL (CON % ) */
    const result = Object.entries(map)
      .map(([campaign_id, val]: any) => ({
        campaign_id,
        title: campaignMap[campaign_id] || "Campaña",
        total: val.total,
        count: val.count,
        percentage:
          totalGlobal > 0
            ? (val.total / totalGlobal) * 100
            : 0
      }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 10)

    return NextResponse.json(result)

  } catch (error) {
    console.error("TOP CAMPAIGNS ERROR:", error)
    return NextResponse.json([])
  }
}