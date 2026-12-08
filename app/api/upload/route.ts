import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

export const runtime = "nodejs"
const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false }
})
const imageTypes = new Set(["image/jpeg","image/jpg","image/png","image/webp","image/avif","image/heic","image/heif","image/gif"])
function matchesImageHeader(bytes: Buffer, mime: string) {
  if (mime === "image/jpeg" || mime === "image/jpg") return bytes.length > 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
  if (mime === "image/png") return bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
  if (mime === "image/webp") return bytes.toString("ascii",0,4) === "RIFF" && bytes.toString("ascii",8,12) === "WEBP"
  if (mime === "image/gif") return ["GIF87a","GIF89a"].includes(bytes.toString("ascii",0,6))
  if (["image/avif","image/heic","image/heif"].includes(mime)) {
    if (bytes.toString("ascii",4,8) !== "ftyp" || bytes.length < 16) return false
    const brands = mime === "image/avif" ? ["avif","avis"] : ["heic","heix","hevc","hevx","mif1","msf1"]
    const boxSize = bytes.readUInt32BE(0)
    if (boxSize < 16 || boxSize > bytes.length) return false
    if (brands.includes(bytes.toString("ascii",8,12))) return true
    for (let offset=16; offset+4<=Math.min(boxSize,128); offset+=4) {
      if (brands.includes(bytes.toString("ascii",offset,offset+4))) return true
    }
  }
  return false
}
export async function POST(req: Request) {
  try {
    const token = req.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1]
    if (!token) return NextResponse.json({ error: "unauthorized" }, { status: 401 })
    const { data: { user }, error: authError } = await supabase.auth.getUser(token)
    if (authError || !user) return NextResponse.json({ error: "unauthorized" }, { status: 401 })
    const formData = await req.formData()
    const file = formData.get("file")
    const bucket = formData.get("bucket")
    const path = formData.get("path")
    if (!(file instanceof File) || typeof bucket !== "string" || typeof path !== "string" || !path || path.length>500 ||
        path.split("/").some(part => !part || part==="." || part===".." ) || /[\\\x00-\x1f\x7f]/.test(path)) {
      return NextResponse.json({ error: "invalid_upload" }, { status: 400 })
    }
    if (!["campaign-images","avatars","kyc-documents"].includes(bucket)) return NextResponse.json({ error: "bucket inválido" }, { status: 403 })
    if (bucket === "kyc-documents") {
      const parts = path.split("/")
      if (parts.length !== 2 || parts[0] !== user.id || !/^\d+-(front|back|selfie)$/.test(parts[1])) return NextResponse.json({ error: "invalid_kyc_path" }, { status: 403 })
    }
    if (bucket === "avatars" && (path.split("/").length!==2 || path.split("/")[0]!==user.id)) return NextResponse.json({error:"invalid_avatar_path"},{status:403})
    const mime = file.type.toLowerCase()
    if (!imageTypes.has(mime) || (bucket==="kyc-documents" && mime==="image/gif") || file.size===0 || file.size>5*1024*1024) {
      return NextResponse.json({ error: "Formato no permitido o máximo 5MB" }, { status: 400 })
    }
    const buffer = Buffer.from(await file.arrayBuffer())
    if (!matchesImageHeader(buffer,mime)) return NextResponse.json({error:"invalid_image_content"},{status:400})
    // Public uploads use the caller's existing Storage RLS policies, not service-role.
    const client = bucket==="kyc-documents" ? supabase : createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,{
      auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:`Bearer ${token}`}}
    })
    const {error}=await client.storage.from(bucket).upload(path,buffer,{contentType:mime,upsert:false})
    if(error) return NextResponse.json({error:"upload_failed"},{status:500})
    const headers={"Cache-Control":"private, no-store"}
    if(bucket==="kyc-documents") return NextResponse.json({path},{headers})
    const {data}=client.storage.from(bucket).getPublicUrl(path)
    return NextResponse.json({path,url:data.publicUrl},{headers})
  } catch {
    return NextResponse.json({error:"upload_failed"},{status:500})
  }
}
