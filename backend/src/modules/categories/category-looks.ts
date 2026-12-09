/**
 * The icon and colour for a category someone makes themselves, picked from its
 * name: "Food and Supplements" gets the health icon, "Petrol" the fuel pump.
 * The glyph names are the web app's icon set (Glyph.tsx); keep them in step.
 */
export type CategoryLook = { glyph: string; tone: string }

/** Most specific first: "Food and Supplements" is about the supplements. */
const LOOKS: [RegExp, CategoryLook][] = [
  [/\b(suppl[ei]ment|protien|protein|whey|vitamin|medicine|medical|pharma|doctor|health|hospital|clinic|dental|dentist|chemist|lab test|therapy)/, { glyph: "heart", tone: "teal" }],
  [/\b(gym|fitness|yoga|sport|cricket|football|badminton|swim|workout|run)/, { glyph: "dumbbell", tone: "teal" }],
  [/\b(salon|spa|beauty|groom|haircut|skin ?care|cosmetic|makeup|personal care)/, { glyph: "sparkle", tone: "teal" }],
  [/\b(school|college|course|book|education|tuition|class|coaching|exam|learning|study)/, { glyph: "cap", tone: "indigo" }],
  [/\b(petrol|diesel|fuel|cng|ev charg)/, { glyph: "fuel", tone: "blue" }],
  [/\b(flight|travel|trip|holiday|vacation|hotel|tour)/, { glyph: "plane", tone: "sky" }],
  [/\b(car|bike|scooter|cab|taxi|auto|metro|bus|train|transport|commute|parking|toll|vehicle)/, { glyph: "car", tone: "blue" }],
  [/\b(grocer|vegetable|veggie|fruit|milk|dairy|kirana|ration|provision)/, { glyph: "groceries", tone: "green" }],
  [/\b(food|restaurant|dining|eat|meal|lunch|dinner|breakfast|snack|cafe|coffee|tea|chai|pizza|bakery|sweet|order)/, { glyph: "food", tone: "amber" }],
  [/\b(rent|house|home|maid|cook|furniture|repair|plumb|electrician|society|maintenance)/, { glyph: "home", tone: "yellow" }],
  [/\b(electric|water|gas|internet|wifi|broadband|phone|mobile|recharge|bill|utilit|dth)/, { glyph: "bolt", tone: "yellow" }],
  [/\b(movie|cinema|netflix|ott|music|game|gaming|party|concert|entertain|subscription|outing|fun)/, { glyph: "play", tone: "purple" }],
  [/\b(cloth|fashion|shoe|shopping|electronic|gadget|accessor|apparel)/, { glyph: "bag", tone: "pink" }],
  [/\b(gift|donation|charity|wedding|festival|diwali|puja|temple)/, { glyph: "gift", tone: "pink" }],
  [/\b(pet|dog|cat|vet)\b/, { glyph: "paw", tone: "amber" }],
  [/\b(kid|child|baby|family|parent|mom|dad|mother|father|wife|husband|son|daughter)/, { glyph: "people", tone: "pink" }],
  [/\b(invest|sip|mutual|stock|share|crypto|gold|fd|saving|ppf|nps)/, { glyph: "trend", tone: "indigo" }],
  [/\b(loan|emi|tax|insurance|bank|fine|credit card)/, { glyph: "bank", tone: "indigo" }],
  [/\b(software|app|saas|cloud|domain|hosting|tool)/, { glyph: "code", tone: "indigo" }],
  [/\b(work|office|business|client|freelanc)/, { glyph: "laptop", tone: "blue" }],
  [/\b(plant|garden|nursery)/, { glyph: "sprout", tone: "green" }],
  [/\b(shop|store|market|mall)/, { glyph: "store", tone: "pink" }],
]

/** Colours for names that match nothing: the same name always gets the same one. */
const SPARE_TONES = ["amber", "green", "blue", "pink", "purple", "sky", "teal", "indigo"]

export function pickLook(name: string): CategoryLook {
  const text = name.toLowerCase()
  for (const [pattern, look] of LOOKS) if (pattern.test(text)) return look
  let hash = 0
  for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return { glyph: "wallet", tone: SPARE_TONES[hash % SPARE_TONES.length]! }
}
