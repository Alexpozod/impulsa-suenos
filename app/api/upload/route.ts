import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function POST(req: Request) {
  try {

    const formData = await req.formData()

    const file = formData.get("file") as File
    const bucket = String(formData.get("bucket") || "")
    const path = formData.get("path") as string

    if (!file) {
      return NextResponse.json({ error: "file requerido" }, { status: 400 })
    }

    if (!bucket) {
      return NextResponse.json({ error: "bucket requerido" }, { status: 400 })
    }

    if (!path) {
      return NextResponse.json({ error: "path requerido" }, { status: 400 })
    }

const allowedBuckets = [
  "campaign-images",
  "avatars",
  "kyc-documents"
]

if (!allowedBuckets.includes(bucket)) {
  return NextResponse.json(
    { error: "bucket inválido" },
    { status: 403 }
  )
}

if (
  path.includes("..") ||
  path.includes("//")
) {
  return NextResponse.json(
    { error: "path inválido" },
    { status: 400 }
  )
}

    // Private KYC uploads must belong to the authenticated account.
    // Existing public campaign/avatar upload behavior is preserved.
    if (bucket === "kyc-documents") {
      const token = req.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1]
      if (!token) return NextResponse.json({ error: "unauthorized" }, { status: 401 })

      const { data: { user }, error: authError } = await supabase.auth.getUser(token)
      if (authError || !user) {
        return NextResponse.json({ error: "unauthorized" }, { status: 401 })
      }

      const parts = path.split("/")
      if (parts.length !== 2 || parts[0] !== user.id || !/^\d+-(front|back|selfie)$/.test(parts[1])) {
        return NextResponse.json({ error: "invalid_kyc_path" }, { status: 403 })
      }
      if (!["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"].includes(file.type.toLowerCase())) {
        return NextResponse.json({ error: "invalid_kyc_file_type" }, { status: 400 })
      }
    }

    /* =========================
       VALIDACIONES
    ========================= */
    if (!file.type.startsWith("image/")) {
      return NextResponse.json({ error: "solo imágenes" }, { status: 400 })
    }

    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json({ error: "máx 5MB" }, { status: 400 })
    }

    /* =========================
       CONVERTIR FILE → BUFFER
    ========================= */
    const arrayBuffer = await file.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)

    /* =========================
       SUBIR A STORAGE (DINÁMICO)
    ========================= */
    const { error } = await supabase.storage
      .from(bucket)
      .upload(path, buffer, {
        contentType: file.type,
        upsert: false
      })

    if (error) {
      console.error("UPLOAD ERROR:", error)
      return NextResponse.json({ error: "upload error" }, { status: 500 })
    }

    if (bucket === "kyc-documents") {
      return NextResponse.json({ path }, { headers: { "Cache-Control": "private, no-store" } })
    }

    const { data } = supabase.storage
      .from(bucket)
      .getPublicUrl(path)

    return NextResponse.json({
      url: data.publicUrl,
      path
    })

  } catch (error) {

    console.error("UPLOAD ERROR:", error)

    return NextResponse.json(
      { error: "error upload" },
      { status: 500 }
    )
  }
}