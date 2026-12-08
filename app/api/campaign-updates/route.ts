import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function GET(req: Request) {
  const campaign_id = new URL(req.url).searchParams.get("campaign_id")
  if (!campaign_id || !uuid.test(campaign_id)) return NextResponse.json([])
    const { data: visible, error: visibleError } = await supabase
      .from("campaigns").select("id").eq("id", campaign_id)
      .eq("type", "crowdfunding").eq("status", "active").maybeSingle()
    if (visibleError) return NextResponse.json({ error: "campaign_lookup_failed" }, { status: 503 })
    if (!visible) return NextResponse.json([])

  const { data, error } = await supabase.from("campaign_updates")
    .select("id,campaign_id,title,description,image_url,images,status,created_at")
    .eq("campaign_id", campaign_id).eq("status", "approved")
    .order("created_at", { ascending: false })
  if (error) return NextResponse.json({ error: "updates_lookup_failed" }, { status: 503 })
  return NextResponse.json(data || [])
}

export async function POST(req: Request) {
  try {
    const token = req.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1]
    if (!token) return NextResponse.json({ error: "unauthorized" }, { status: 401 })
    const { data: { user }, error: authError } = await supabase.auth.getUser(token)
    if (authError || !user?.email) return NextResponse.json({ error: "invalid session" }, { status: 401 })
    const body = await req.json().catch(() => null)
    const campaign_id = body?.campaign_id
    const content = body?.content
    if (typeof campaign_id !== "string" || !uuid.test(campaign_id) ||
        typeof content !== "string" || !content.trim() || content.length > 10000) {
      return NextResponse.json({ error: "invalid fields" }, { status: 400 })
    }
    const { data: campaign, error: campaignError } = await supabase
      .from("campaigns").select("id").eq("id", campaign_id)
      .eq("user_email", user.email.toLowerCase()).eq("type", "crowdfunding")
      .eq("status", "active").maybeSingle()
    if (campaignError) return NextResponse.json({ error: "campaign_lookup_failed" }, { status: 503 })
    if (!campaign) return NextResponse.json({ error: "forbidden" }, { status: 403 })
    // Preserve the existing business rule: the owner publishes news directly.
    const { error } = await supabase.from("campaign_updates").insert({
      campaign_id, description: content.trim(), title: "Actualización", status: "approved"
    })
    if (error) return NextResponse.json({ error: "update_failed" }, { status: 500 })
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: "internal_error" }, { status: 500 })
  }
}
