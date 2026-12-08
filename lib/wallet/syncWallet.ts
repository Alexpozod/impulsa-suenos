import "server-only"
import { createClient } from "@supabase/supabase-js"

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false, autoRefreshToken: false } }
)

// All wallet calculations are performed in PostgreSQL using numeric arithmetic.
// The same owner transaction lock is used by Crowdfunding payout operations.
export async function syncWallet(user_email: string): Promise<void> {
  if (!user_email) throw new Error("wallet_owner_required")
  const { data, error } = await supabase.rpc("crowdfunding_sync_wallet", {
    p_user_email: user_email,
    p_apply: true
  })
  if (error || !data?.ok) {
    console.error("crowdfunding_wallet_sync_failed", error?.code)
    throw new Error("crowdfunding_wallet_sync_failed")
  }
}
