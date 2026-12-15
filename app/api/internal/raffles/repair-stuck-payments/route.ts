import { NextResponse }
from "next/server"

import { createClient }
from "@supabase/supabase-js"

import { recoverPayment } from "@/lib/raffles/payku/recoverPayment"
export const runtime = "nodejs"

const supabase =
  createClient(

    process.env
      .NEXT_PUBLIC_SUPABASE_URL!,

    process.env
      .SUPABASE_SERVICE_ROLE_KEY!
  )

export async function POST(
  req: Request
) {

  try {

    /* =========================
       INTERNAL AUTH
    ========================= */

    const authHeader =
      req.headers.get(
        "authorization"
      )

    if (!process.env.RAFFLES_INTERNAL_API_KEY || authHeader !== `Bearer ${process.env.RAFFLES_INTERNAL_API_KEY}`) {

      return NextResponse.json(
        {
          error:
            "unauthorized"
        },
        {
          status: 401
        }
      )
    }

    /* =========================
       FIND STUCK PAYMENTS
    ========================= */

    const { data, error } = await supabase.schema("raffles").from("payments")
      .select("id,order_id").eq("provider","payku").is("processed_at",null)
      .in("status",["processing","approved"])
      .lt("updated_at", new Date(Date.now()-15*60_000).toISOString())
      .order("updated_at").limit(10)
    if (error) throw error
    const repaired = []
    const review = []
    for (const payment of data || []) {
      if (await recoverPayment(payment.id).catch(() => false)) {
        repaired.push({payment_id: payment.id, order_id: payment.order_id})
      } else {
        review.push(payment.id)
      }
    }
    return NextResponse.json({ok:true, repaired_count:repaired.length, repaired, review})
  } catch {
    return NextResponse.json({error:"repair_failed"}, {status:500})
  }
}
