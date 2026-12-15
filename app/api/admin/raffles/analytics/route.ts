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
    const {data,error} = await supabase.schema("raffles").rpc("admin_metrics_v1",{p_scope:scope})
    if (error || !data) throw error || new Error("admin_metrics_unavailable")
    return NextResponse.json({...data,scope},{headers:{"Cache-Control":"private, no-store"}})
  } catch {
    return NextResponse.json({error:"admin_metrics_unavailable"},{status:500})
  }
}
