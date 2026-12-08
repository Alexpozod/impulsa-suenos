import { requireCrowdfundingAdmin } from "@/lib/auth/requireCrowdfundingAdmin"
import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { emitCrowdfundingAuditEvent as emitEvent } from "@/lib/events/crowdfundingAudit"

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function GET(req: Request) {
  const crowdfundingAdminDenied = await requireCrowdfundingAdmin(req)
  if (crowdfundingAdminDenied) return crowdfundingAdminDenied

  try {
    const { data: ledger, error: ledgerError } = await supabase.from("financial_ledger").select("*")
    const { data: processed, error: paymentError } = await supabase.from("payments").select("*").eq("status", "approved")
    if (ledgerError || paymentError) return NextResponse.json({ error: "reconciliation_query_failed" }, { status: 503 })

    const issues: any[] = []
    let critical = 0

    const ledgerMap = new Map()
    const processedSet = new Set()

    for (const l of ledger || []) {
      if (l.payment_id && l.type === "payment" && l.status === "confirmed") ledgerMap.set(l.payment_id, l)
    }

    for (const p of processed || []) {
      processedSet.add(p.payment_id)
    }

    // 🔴 CRITICAL
    for (const p of processed || []) {
      if (!ledgerMap.has(p.payment_id)) {
        critical++
        issues.push({
          payment_id: p.payment_id,
          issue_type: "missing_in_ledger",
          severity: "critical"
        })
      }
    }

    // 🟡 WARNING
    for (const l of ledger || []) {
      if (l.type === "payment" && l.payment_id && !processedSet.has(l.payment_id)) {
        issues.push({
          payment_id: l.payment_id,
          issue_type: "missing_in_gateway",
          severity: "warning"
        })
      }
    }

    // 🔁 DUPLICATES
    const seen = new Set()
    for (const l of ledger || []) {
      if (!l.payment_id) continue

      const entryKey = JSON.stringify([l.payment_id, l.type])
      if (seen.has(entryKey)) {
        issues.push({
          payment_id: l.payment_id,
          issue_type: "duplicate",
          severity: "warning"
        })
      } else {
        seen.add(entryKey)
      }
    }

    if (issues.length > 0) {
      await supabase.from("reconciliation_logs").insert(
        issues.map(i => ({ ...i, status: "open" }))
      )
    }

    if (critical > 0) {
      await emitEvent("system.critical_reconciliation", {
        critical_issues: critical
      })

      // 🚫 BLOQUEO AUTOMÁTICO
      for (const issue of issues) {
        if (issue.severity === "critical") {

          const { data: row } = await supabase
            .from("financial_ledger")
            .select("campaign_id")
            .eq("payment_id", issue.payment_id)
            .maybeSingle()

          if (row?.campaign_id) {
            await supabase
              .from("campaigns")
              .update({
                status: "blocked",
                blocked_reason: "reconciliation_failure"
              })
              .eq("id", row.campaign_id)
          }
        }
      }
    }

    let status = "healthy"
    if (critical > 0) status = "critical"
    else if (issues.length > 0) status = "warning"

    await supabase.from("system_health").insert({
      last_reconciliation: new Date().toISOString(),
      issues_detected: issues.length,
      critical_issues: critical,
      status
    })

    return NextResponse.json({
      ok: true,
      issues: issues.length,
      critical,
      status
    })

  } catch (error) {
    console.error("❌ AUTO RECON ERROR:", error)
    return NextResponse.json({ error: "auto reconcile error" }, { status: 500 })
  }
}