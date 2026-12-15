import { loadAffiliateFromOrder } from "./loadAffiliateFromOrder"

export async function getAffiliateCommissionContext(order_id: string) {
  const tracking = await loadAffiliateFromOrder(order_id)
  const saved = tracking.metadata.quote?.affiliate
  if (!tracking.commercialCode || !saved) return null
  if (!saved.id || saved.code !== tracking.commercialCode ||
      saved.commissionType !== "percentage" || !Number.isFinite(saved.commissionValue) ||
      saved.commissionValue < 0 || saved.commissionValue > 100) {
    throw new Error("invalid_order_affiliate")
  }
  return {
    tracking,
    affiliate: { id: saved.id, code: saved.code, commissionPercent: saved.commissionValue }
  }
}
