import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function POST(req: Request) {
  try {
    const token = req.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1]
    if (!token) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 })
    }

    const { data: { user }, error: authError } = await supabase.auth.getUser(token)
    if (authError || !user?.email) {
      return NextResponse.json({ error: "invalid session" }, { status: 401 })
    }

    const { data: admin, error: adminError } = await supabase
      .from("admin_users")
      .select("email")
      .eq("email", user.email)
      .maybeSingle()

    if (adminError) {
      return NextResponse.json({ error: "authorization_failed" }, { status: 500 })
    }
    if (!admin) {
      return NextResponse.json({ error: "forbidden" }, { status: 403 })
    }

    // The legacy refund RPC depends on absent relations.
    // Keep this route closed until the provider refund and ledger
    // reconciliation workflow is reviewed and tested end to end.
    return NextResponse.json(
      { error: "refund_temporarily_unavailable" },
      { status: 503 }
    )
  } catch {
    return NextResponse.json({ error: "refund_error" }, { status: 500 })
  }
}
