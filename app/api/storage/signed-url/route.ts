import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

export const runtime = "nodejs"

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function POST(req: Request) {
  try {
    const token = req.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1]
    if (!token) return NextResponse.json({ error: "unauthorized" }, { status: 401 })

    const { data: { user }, error: authError } = await supabase.auth.getUser(token)
    if (authError || !user?.email) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 })
    }

    const { data: admin, error: adminError } = await supabase
      .from("admin_users")
      .select("email")
      .eq("email", user.email)
      .maybeSingle()

    if (adminError) return NextResponse.json({ error: "authorization_failed" }, { status: 500 })
    if (!admin) return NextResponse.json({ error: "forbidden" }, { status: 403 })

    const body = await req.json().catch(() => null)
    const bucket = body?.bucket
    const path = body?.path

    if (bucket !== "kyc-documents") {
      return NextResponse.json({ error: "bucket_not_allowed" }, { status: 403 })
    }
    if (typeof path !== "string" || !/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\/\d+-(front|back|selfie)$/.test(path)) {
      return NextResponse.json({ error: "invalid_path" }, { status: 400 })
    }

    const { data: references, error: referenceError } = await supabase.from("kyc").select("id")
      .or(`document_url.eq.${path},document_front_url.eq.${path},document_back_url.eq.${path},selfie_url.eq.${path}`).limit(1)
    if (referenceError) return NextResponse.json({ error: "document_lookup_failed" }, { status: 503 })
    if (!references?.length) return NextResponse.json({ error: "document_not_found" }, { status: 404 })
    const { data, error } = await supabase.storage
      .from("kyc-documents")
      .createSignedUrl(path, 60 * 5)

    if (error || !data?.signedUrl) {
      return NextResponse.json({ error: "signed_url_failed" }, { status: 404 })
    }

    return NextResponse.json({ url: data.signedUrl }, {
      headers: { "Cache-Control": "private, no-store" }
    })
  } catch {
    return NextResponse.json({ error: "signed_url_error" }, { status: 500 })
  }
}
