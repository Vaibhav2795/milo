import { BRANDS } from "./merchant-brands.js"

/**
 * Turns the name a bank or UPI app prints into the one people know:
 *
 *   BLINKMERCEPVTLTD          → Blinkit       (a known brand, by its legal name)
 *   RAZ*BUNDL TECHNOLOGIES    → Swiggy
 *   ONLY WHATS NEEDED         → Only Whats Needed
 *   SHARMA GENERAL STORE PVT LTD → Sharma General Store
 *   rahul.sharma@okaxis       → Rahul Sharma
 *
 * Unknown names keep their words; only the noise goes (gateway prefixes,
 * reference numbers, "Pvt Ltd") and SHOUTING becomes Title Case.
 */
export function normalizeMerchant(merchant: string | null | undefined): string | null {
  if (merchant == null) return null

  let text = merchant.replace(/\s+/g, " ").trim()
  // A UPI handle: the name is before the @. A bare phone number says less than the whole ID, so that stays.
  if (/^[\w.-]+@[a-z][\w.]*$/i.test(text)) {
    const handle = text.split("@")[0]!
    if (/^\d+$/.test(handle)) return text.toLowerCase()
    text = handle.replace(/[._-]+/g, " ")
  }

  text = text
    .replace(/^[*.,:;|/\\_-]+|[*.,:;|/\\_-]+$/g, "")
    .replace(GATEWAY_PREFIX, "")
    .replace(CHANNEL_PREFIX, "")
    .trim()
  if (!text) return null

  const brand = findBrand(text)
  if (brand) return brand

  const cleaned = tidy(text)
  if (!cleaned) return null
  return findBrand(cleaned) ?? cleaned
}

/** "RAZ*", "PAYU*", "BD*": the payment gateway, not the shop. */
const GATEWAY_PREFIX = /^(?:razorpay|razp|raz|payu|pyu|ccavenue|cca|billdesk|bd|cashfree|cf|paytm|ptm|juspay|easebuzz|instamojo)\s*[*\-/:]\s*/i
/** "UPI-", "POS ", "ECOM/": how it was paid. */
const CHANNEL_PREFIX = /^(?:upi|pos|ecom|imps|neft|nach|ach|vps|vin)\s*[-/:*]\s*|^(?:pos|ecom)\s+/i

/** Company endings, as separate words. */
const SUFFIX_WORDS = /(?:\s+(?:pvt|pvt\.|private|ltd|ltd\.|limited|llp|inc|inc\.|corp|corporation|co|co\.|opc))+$/i
/** Company endings run into the name, as banks squash them: "BLINKMERCEPVTLTD". */
const GLUED_SUFFIX = /(?<=[a-z]{4})(?:pvtltd|privatelimited|pvt|ltd)$/i

function tidy(text: string): string {
  let result = text
    .replace(/[*_|]+/g, " ")
    // Reference numbers and long codes: "SWIGGY 634512345678", "AB12345678".
    .replace(/\b(?=[a-z]*\d)[a-z\d]{8,}\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim()

  let previous: string
  do {
    previous = result
    result = result.replace(SUFFIX_WORDS, "").trim()
    result = result
      .split(" ")
      .map((word, index, words) => (index === words.length - 1 ? word.replace(GLUED_SUFFIX, "") : word))
      .join(" ")
      .replace(/[\s,.&-]+$/, "")
      .trim()
  } while (result !== previous && result.length > 0)

  // Nothing left but the suffix (a shop called "Limited"?): keep what was there.
  if (!/[a-z]/i.test(result)) result = text.replace(/[*_|]+/g, " ").trim()
  return caseWords(result)
}

/** Small words that read as words, not initials, when a name is in capitals. */
const SMALL_WORDS = new Set(
  (
    "and the of for pay by to in on at new old big mr dr ji di de da la le my one two bar pub inn day way hub car bus " +
    "tea pan pet gym spa art box cab fit hot ice joy key kid man mat max oil pro sun top toy van web wok zoo all gas " +
    "bag bed bun cup dog egg eye fan fun hat hut law map net pal pen pie pot red sea sip sky tap tin tip yum mom dad " +
    "son ma pa bro sis aunty uncle shop wala bhai"
  ).split(" "),
)

/** SHOUTING and all-lowercase become Title Case; names someone cased themselves ("iPhone Store") stay. */
function caseWords(text: string): string {
  const letters = text.replace(/[^a-z]/gi, "")
  const shouting = letters.length > 1 && letters === letters.toUpperCase()
  const whispering = letters.length > 1 && letters === letters.toLowerCase()
  if (!shouting && !whispering) return text
  // One short word in capitals is an acronym: "SIP", "EMI", "LIC".
  if (shouting && /^[a-z]{2,4}$/i.test(text)) return text
  return text
    .split(" ")
    .map((word) => {
      // Initials stay initials: "ABC", "HP", "KFC" (when the name was in capitals).
      if (shouting && /^[a-z]{1,3}$/i.test(word) && !SMALL_WORDS.has(word.toLowerCase())) return word.toUpperCase()
      return word.toLowerCase().replace(/(^|[-'(/&.])([a-z])/g, (_, before: string, letter: string) => before + letter.toUpperCase())
    })
    .join(" ")
}

type Key = { brand: string; spaced: string; compact: string; length: number }

const KEYS: Key[] = BRANDS.flatMap((brand) =>
  brand.keys.map((key) => {
    const spaced = key.toLowerCase()
    return { brand: brand.name, spaced, compact: spaced.replace(/[^a-z0-9]/g, ""), length: spaced.length }
  }),
).sort((a, b) => b.length - a.length)

/** Words a company name carries that don't tell one shop from another. */
const FILLER = new Set(
  (
    "pvt private ltd limited llp inc co corp corporation india internet online services service systems " +
    "technologies technology tech payments payment retail commerce ecommerce e marketplace digital food foods " +
    "the com www in bill billing order orders upi"
  ).split(" "),
)

/**
 * The best-known brand named in the text, if any: the longest key that
 * matches. Only when the rest is company filler: "BLINKIT INTERNET PVT LTD" is
 * Blinkit, but "Airtel WiFi" says more than "Airtel" and stays as it is.
 */
export function findBrand(text: string): string | null {
  const words = text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean)
  const spaced = ` ${words.join(" ")} `
  const compact = words.join("")
  for (const key of KEYS) {
    let rest: string[] | null = null
    if (spaced.includes(` ${key.spaced} `)) {
      const keyWords = key.spaced.split(" ")
      rest = words.filter((word) => !keyWords.includes(word))
    } else if (key.compact.length >= 5 && compact.includes(key.compact)) {
      // Run together ("BLINKMERCEPVTLTD"): the words holding the match are the brand.
      rest = words.filter((word) => !word.includes(key.compact) && !key.compact.includes(word))
    }
    if (rest === null) continue
    return rest.every((word) => FILLER.has(word) || /^\d+$/.test(word)) ? key.brand : null
  }
  return null
}
