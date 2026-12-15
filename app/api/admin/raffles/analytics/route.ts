import { NextResponse }
from "next/server"

import { createClient }
from "@supabase/supabase-js"

import { requireAdminAccess }
from "@/lib/raffles/admin/requireAdminAccess"

export const runtime = "nodejs"

const supabase =
  createClient(

    process.env
      .NEXT_PUBLIC_SUPABASE_URL!,

    process.env
      .SUPABASE_SERVICE_ROLE_KEY!
  )

export async function GET(
  req: Request
) {

  try {

/* =========================
   AUTH
========================= */

const auth =
  await requireAdminAccess(
    req
  )

if (!auth.authorized) {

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

    const scope = new URL(req.url).searchParams.get("scope") || "sales"
    if (!["all","sales","tests"].includes(scope)) return NextResponse.json({error:"invalid_scope"},{status:400})
    const days=new URL(req.url).searchParams.get("days")
    if(days!==null){
      if(!["0","1","7","30"].includes(days))return NextResponse.json({error:"invalid_days"},{status:400})
      const query=new URL(req.url).searchParams
      const db=supabase.schema("raffles")
      const args={p_scope:scope,p_days:Number(days)}
      const [{data:rows,error},summary]=await Promise.all([
        db.rpc("performance_v1",args),
        db.rpc("acquisition_v1",{...args,p_raffle:query.get("raffle")||null,p_source:query.get("source")||null,p_campaign:query.get("campaign")||null})
      ])
      if(summary.error||!summary.data)throw Error("acquisition_unavailable")
      if(error||!Array.isArray(rows))throw Error("performance_unavailable")
      return NextResponse.json({rows,summary:summary.data},{headers:{"Cache-Control":"private, no-store"}})
    }
    const db=supabase.schema("raffles")
    const [{data,error},first]=await Promise.all([
      db.rpc("admin_metrics_v1",{p_scope:scope}),
      scope==="sales"?db.rpc("first_sale_review_v1"):Promise.resolve(null)
    ])
    if (error || !data) throw error || new Error("admin_metrics_unavailable")
    return NextResponse.json({...data,scope,firstSale:first?.data??null},{headers:{"Cache-Control":"private, no-store"}})
  } catch {
    return NextResponse.json({error:"admin_metrics_unavailable"},{status:500})
  }
}
