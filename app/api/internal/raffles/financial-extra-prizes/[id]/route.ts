import { guardRaffleAdminRequest } from "@/lib/raffles/auth/guardRaffleAdminRequest"
import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function DELETE(

  req: Request,

  context: {
    params: Promise<{
      id:string
    }>
  }

){
  const accessDenied = await guardRaffleAdminRequest(req)
  if (accessDenied) return accessDenied


  try{

    const { id } =
      await context.params

    const {error}=await supabase
      .schema("raffles")
      .from("financial_extra_prizes")
      .delete()
      .eq(
        "id",
        id
      ).select("id").single()
    if(error) throw error

    return NextResponse.json({

      ok:true

    })

  }

  catch(error){

    console.error(error)

    return NextResponse.json(

      {

        error:
          "server_error"

      },

      {

        status:500

      }

    )

  }

}