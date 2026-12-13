import { calculateCommercialNet } from "@/lib/raffles/commercial/calculateCommercialNet"
import { getFinancialSettings } from "@/lib/raffles/commercial/getFinancialSettings"

export async function sandboxCommercialAmounts(amount: number, rate: unknown) {
  if (typeof rate !== "number" || !Number.isFinite(rate) || rate < 0 || rate > 100) {
    throw new Error("payku_sandbox_fee_missing")
  }
  const { vatPercent } = await getFinancialSettings()
  return calculateCommercialNet({ grossAmount: amount, vatPercent, gatewayPercent: rate })
}
