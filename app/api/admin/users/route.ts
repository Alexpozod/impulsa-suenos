import { requireCrowdfundingAdmin } from "@/lib/auth/requireCrowdfundingAdmin"
import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

export const runtime = "nodejs"

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

/* =========================
   📥 GET USERS
========================= */
export async function GET(req: Request) {
  const crowdfundingAdminDenied = await requireCrowdfundingAdmin(req)
  if (crowdfundingAdminDenied) return crowdfundingAdminDenied

  try {

    /* =========================
       👥 USERS
    ========================= */
    const { data: users, error } = await supabase
      .from("profiles")
      .select(`
        id,
        email,
        role,
        created_at,
        full_name,
        phone,
        kyc_status
      `)
      .order("created_at", {
        ascending: false
      })

    if (error) throw error
    const { data: admins, error: registryError } = await supabase.from("admin_users").select("email,role")
    if (registryError) throw registryError
    const registry = new Map((admins || []).map(a => [a.email, a.role]))

    /* =========================
       🏦 BANK ACCOUNTS
    ========================= */
    const { data: bankAccounts, error: bankError } = await supabase
      .from("bank_accounts")
      .select(`
        user_email,
        bank_name,
        account_number,
        account_type,
        holder_name,
        rut,
        is_default
      `)
      .order("is_default", { ascending: true, nullsFirst: true })
      .order("created_at", { ascending: true })
    if (bankError) throw bankError

    /* =========================
       🧠 MAP CUENTAS
    ========================= */
    const bankMap = Object.fromEntries(
      (bankAccounts || []).map((b) => [
        b.user_email?.toLowerCase(),
        {
          bank_name: b.bank_name,
          account_number: b.account_number,
          account_type: b.account_type,
          holder_name: b.holder_name,
          rut: b.rut
        }
      ])
    )

    /* =========================
       🔥 COMBINAR
    ========================= */
    const finalUsers = (users || []).map((u) => {

      const bank =
        bankMap[u.email?.toLowerCase()] || {}

      return {
        ...u,
        role: registry.has(u.email) ? "admin" : u.role === "contador" ? "contador" : "user",
        crowdfunding_admin_role: registry.get(u.email) || null,
        ...bank
      }

    })

    return NextResponse.json(finalUsers, { headers: { "Cache-Control": "private, no-store" } })

  } catch (error) {

    console.error(error)

    return NextResponse.json(
      { error: "error fetching users" },
      { status: 500 }
    )

  }
}
  
export async function POST(req: Request) {
  const denied = await requireCrowdfundingAdmin(req)
  if (denied) return denied
  return NextResponse.json({
    error: "Gestión de privilegios suspendida hasta separar los roles compartidos de Crowdfunding y Sorteos."
  }, { status: 409, headers: { "Cache-Control": "private, no-store" } })
}
