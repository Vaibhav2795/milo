/**
 * Cleans merchant names saved before names were cleaned on the way in
 * ("BLINKMERCEPVTLTD" → "Blinkit"). Shows what would change; changes nothing
 * unless run with --apply. The original SMS stays in each transaction's
 * rawInput, so nothing is lost.
 *
 *   npm run merchants:clean            # preview
 *   npm run merchants:clean -- --apply # rename
 */
import { prisma } from "../db/prisma.js"
import { normalizeMerchant } from "../modules/transaction-input/merchant-normalizer.js"

const apply = process.argv.includes("--apply")

async function main() {
  const rows = await prisma.transaction.findMany({
    where: { merchant: { not: null } },
    select: { id: true, merchant: true },
  })

  // old name → new name, with the ids to change
  const changes = new Map<string, { to: string; ids: string[] }>()
  for (const row of rows) {
    const to = normalizeMerchant(row.merchant)
    if (!to || to === row.merchant) continue
    const change = changes.get(row.merchant!) ?? { to, ids: [] }
    change.ids.push(row.id)
    changes.set(row.merchant!, change)
  }

  const total = [...changes.values()].reduce((sum, change) => sum + change.ids.length, 0)
  if (total === 0) {
    console.log("Every merchant name is already clean.")
    return
  }

  for (const [from, change] of [...changes.entries()].sort((a, b) => b[1].ids.length - a[1].ids.length)) {
    console.log(`${String(change.ids.length).padStart(5)}  ${from}  →  ${change.to}`)
  }
  console.log(`\n${total} transactions, ${changes.size} names.`)

  if (!apply) {
    console.log("Nothing changed. Run again with --apply to rename them.")
    return
  }

  for (const change of changes.values()) {
    await prisma.transaction.updateMany({ where: { id: { in: change.ids } }, data: { merchant: change.to } })
  }
  console.log("Renamed.")
}

main()
  .catch((error: unknown) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
