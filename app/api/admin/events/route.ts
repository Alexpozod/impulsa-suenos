import { requireCrowdfundingAdmin } from "@/lib/auth/requireCrowdfundingAdmin"
import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

export const dynamic = "force-dynamic" // evita cache en Next

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function GET(req: Request) {
  const crowdfundingAdminDenied = await requireCrowdfundingAdmin(req)
  if (crowdfundingAdminDenied) return crowdfundingAdminDenied

  try {

    const { data, error } = await supabase
      .from("system_events")
      .select("*")
      .gte(
        "created_at",
        new Date(Date.now() - 1000 * 60 * 60 * 24 * 3).toISOString()
      )
      .order("created_at", { ascending: false })
      .limit(100)

    if (error) {
      console.error("❌ error fetching events:", error)

      return NextResponse.json(
        { error: "error fetching events" },
        { status: 500 }
      )
    }

    return NextResponse.json(data || [])

  } catch (err) {

    console.error("❌ route crash:", err)

    return NextResponse.json(
      { error: "server error" },
      { status: 500 }
    )
  }
}