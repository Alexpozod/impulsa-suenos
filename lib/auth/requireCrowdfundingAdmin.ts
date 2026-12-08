import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

// Only for Crowdfunding routes. Raffles uses its own admin registry.
export async function requireCrowdfundingAdmin(req: Request): Promise<NextResponse | null> {
  try {
    const token = req.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1]
    if (!token) return NextResponse.json({ error: "unauthorized" }, { status: 401 })
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } }
    )
    const { data: { user }, error: authError } = await supabase.auth.getUser(token)
    if (authError || !user?.email || user.is_anonymous) return NextResponse.json({ error: "invalid user" }, { status: 401 })
    if (!user.email_confirmed_at) return NextResponse.json({ error: "email_not_verified" }, { status: 403 })
    const { data: admin, error: adminError } = await supabase
      .from("admin_users").select("email").eq("email", user.email).maybeSingle()
    if (adminError) return NextResponse.json({ error: "authorization_failed" }, { status: 503 })
    if (!admin) return NextResponse.json({ error: "forbidden" }, { status: 403 })
    return null
  } catch {
    return NextResponse.json({ error: "authorization_failed" }, { status: 503 })
  }
}
