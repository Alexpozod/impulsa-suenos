import { requireCrowdfundingAdmin } from "@/lib/auth/requireCrowdfundingAdmin"
import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function GET(req: Request) {
  const crowdfundingAdminDenied = await requireCrowdfundingAdmin(req)
  if (crowdfundingAdminDenied) return crowdfundingAdminDenied

  try {

    /* =========================
       📥 LEDGER
    ========================= */
    const { data: ledger, error } = await supabase
      .from("financial_ledger")
      .select(`
        user_email,
        amount,
        type,
        campaign_id,
        campaigns (
          user_email
        )
      `)
      .eq("status", "confirmed")

    const { data: wallets } = await supabase
      .from("wallets")
      .select("*")

    if (error || !ledger || !wallets) {
      console.error("ledger error", error)
      return NextResponse.json({
        users: [],
        issues: [],
        total: 0
      })
    }

    /* =========================
       🧠 MAPA FINANCIERO REAL
    ========================= */
    const map: Record<string, {
      income: number
      withdrawn: number
      balance: number
    }> = {}

    for (const row of ledger as any[]) {

  const campaignOwner =
    row.campaigns?.user_email || null

  const userEmail =
    campaignOwner ||
    row.user_email

  const amount = Math.abs(Number(row.amount || 0))

  /* =========================
     👤 INICIALIZAR
  ========================= */
  if (userEmail && !map[userEmail]) {
    map[userEmail] = {
      income: 0,
      withdrawn: 0,
      balance: 0
    }
  }

  /* =========================
     💰 GANANCIA CREADOR
  ========================= */
  if (
    row.type === "creator_net" &&
    userEmail
  ) {

    map[userEmail].balance += amount
    map[userEmail].income += amount
  }

  /* =========================
     💸 RETIROS
  ========================= */
  if (
    (
      row.type === "withdraw" ||
      row.type === "withdraw_pending"
    ) &&
    userEmail
  ) {

    map[userEmail].balance -=
      Math.abs(amount)

    map[userEmail].withdrawn +=
      Math.abs(amount)
  }

  /* =========================
     🏦 PLATFORM
  ========================= */
  if (
  row.type === "tip" ||
  row.type === "fee_platform" ||
  row.type === "fee_platform_iva"
) {

  if (!map["platform"]) {
    map["platform"] = {
      income: 0,
      withdrawn: 0,
      balance: 0
    }
  }

  map["platform"].balance +=
    Math.abs(amount)
}

  /* =========================
     💳 MP EXTERNO
  ========================= */
  if (row.type === "fee_mp") {
    continue
  }
}
    /* =========================
       🔍 RESULTADO FINAL
    ========================= */
    const allEmails = new Set([
  ...wallets.map(w => w.user_email || "platform"),
  ...Object.keys(map)
])

const result = Array.from(allEmails).map(email => {

  const walletRow = wallets.find(
    w => (w.user_email || "platform") === email
  )

  const ledgerData = map[email] || {
    income: 0,
    withdrawn: 0,
    balance: 0
  }

  const walletBalance = Number(walletRow?.balance || 0)
  const ledgerBalance = ledgerData.balance

  const diff = Math.abs(walletBalance - ledgerBalance)

  let status = "ok"

  if (diff > 1) status = "mismatch"
  if (diff > 10) status = "critical"

  return {
    user_email: email,

    wallet_balance: walletBalance,
    ledger_balance: ledgerBalance,
    difference: diff,

    total_received: ledgerData.income,
    total_withdrawn: ledgerData.withdrawn,

    available: Number(walletRow?.available_balance || 0),
    pending: Number(walletRow?.pending_balance || 0),

    status
  }
})

    const issues = result.filter(r => r.status !== "ok")

    return NextResponse.json({
      users: result,
      issues,
      total: result.length
    })

  } catch (error) {
    console.error("wallet users error", error)

    return NextResponse.json({
      users: [],
      issues: [],
      total: 0
    })
  }
}