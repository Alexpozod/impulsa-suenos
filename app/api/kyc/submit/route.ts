import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

export const runtime = "nodejs"
const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.SUPABASE_SERVICE_ROLE_KEY!,{auth:{persistSession:false,autoRefreshToken:false}})
export async function POST(req: Request) {
  try {
    const token=req.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1]
    if(!token)return NextResponse.json({error:"unauthorized"},{status:401})
    const {data:{user},error:authError}=await supabase.auth.getUser(token)
    if(authError || !user?.email)return NextResponse.json({error:"unauthorized"},{status:401})
    const body=await req.json().catch(()=>null)
    if(!body || typeof body.full_name!=="string" || typeof body.rut!=="string" || typeof body.document_type!=="string" || typeof body.document_url!=="string" || [body.document_back_url,body.selfie_url].some(v=>v!=null && typeof v!=="string"))return NextResponse.json({error:"Datos de verificación inválidos"},{status:400})
    const {data,error}=await supabase.rpc("crowdfunding_submit_kyc",{
      p_user_id:user.id,p_email:user.email.toLowerCase(),p_name:body.full_name,p_document:body.rut,p_document_type:body.document_type,
      p_front:body.document_url,p_back:body.document_back_url||null,p_selfie:body.selfie_url||null
    })
    if(error || !data?.ok){
      const reason=error?.message
      const conflicts=["kyc_already_exists","duplicate_kyc_requires_review"]
      const invalid=["invalid_kyc_input","front_required","invalid_document_owner","document_not_found","owner_mismatch"]
      return NextResponse.json({error:conflicts.includes(reason||"")?"Ya existe una verificación; contacta a soporte si necesitas corregirla":invalid.includes(reason||"")?"Revisa tus datos y documentos":"No se pudo enviar la verificación"},{status:conflicts.includes(reason||"")?409:invalid.includes(reason||"")?400:503})
    }
    return NextResponse.json({ok:true,status:"pending"},{headers:{"Cache-Control":"private, no-store"}})
  }catch{return NextResponse.json({error:"No se pudo enviar la verificación"},{status:500})}
}
