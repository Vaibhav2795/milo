import { normalizeMerchant } from "../transaction-input/merchant-normalizer.js"
import type { MerchantRuleRepository } from "./merchant-rule.repository.js"

export class MerchantRuleService {
  constructor(private readonly merchantRuleRepository: MerchantRuleRepository) {}

  async upsertRule(input: {
    userId: string
    merchant: string
    categoryId: string
  }) {
    const canonicalMerchant = normalizeMerchant(input.merchant) ?? input.merchant.trim()
    const merchantPattern = patternKey(canonicalMerchant)

    if (!merchantPattern) {
      return null
    }

    return this.merchantRuleRepository.upsert({
      userId: input.userId,
      merchantPattern,
      canonicalMerchant,
      categoryId: input.categoryId,
    })
  }

  async listRules(userId: string) {
    return this.merchantRuleRepository.listByUser(userId)
  }

  async deleteRule(userId: string, merchant: string) {
    const canonicalMerchant = normalizeMerchant(merchant) ?? merchant.trim()
    const merchantPattern = patternKey(canonicalMerchant)

    if (!merchantPattern) {
      return false
    }

    return this.merchantRuleRepository.deleteByPattern(userId, merchantPattern)
  }

  /**
   * The user's rule for this merchant, if any. `raw` is the name before it was
   * cleaned: a rule saved under the bank's name ("BLINKMERCEPVTLTD") before
   * names were cleaned still matches.
   */
  async apply(userId: string, merchant: string | null, raw?: string | null) {
    if (!merchant) {
      return { merchant: null, categoryId: null as string | null }
    }

    let rule = await this.merchantRuleRepository.findByPattern(userId, patternKey(merchant))
    const rawKey = raw ? patternKey(raw) : ""
    if (!rule && rawKey && rawKey !== patternKey(merchant)) {
      rule = await this.merchantRuleRepository.findByPattern(userId, rawKey)
    }

    if (!rule) {
      return { merchant, categoryId: null as string | null }
    }

    return { merchant: rule.canonicalMerchant, categoryId: rule.categoryId }
  }
}

export function patternKey(merchant: string): string {
  return merchant.trim().replace(/\s+/g, " ").toLowerCase()
}
