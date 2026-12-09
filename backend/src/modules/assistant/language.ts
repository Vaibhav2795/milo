/**
 * The languages Milo replies in. Stored on each reply (ChatMessage.language),
 * so the names stay as they were: ENGLISH, HINDI and HINGLISH came first.
 */
export const REPLY_LANGUAGES = [
  "ENGLISH",
  "HINDI",
  "HINGLISH",
  "BENGALI",
  "MARATHI",
  "TELUGU",
  "TAMIL",
  "GUJARATI",
  "URDU",
  "KANNADA",
  "ODIA",
  "MALAYALAM",
] as const

export type ReplyLanguage = (typeof REPLY_LANGUAGES)[number]

const DEVANAGARI = /[\u0900-\u097F]/

/** Each of these scripts belongs to one language here, so the script alone says which. */
const SCRIPTS: [RegExp, ReplyLanguage][] = [
  [/[\u0980-\u09FF]/, "BENGALI"],
  [/[\u0A80-\u0AFF]/, "GUJARATI"],
  [/[\u0B00-\u0B7F]/, "ODIA"],
  [/[\u0B80-\u0BFF]/, "TAMIL"],
  [/[\u0C00-\u0C7F]/, "TELUGU"],
  [/[\u0C80-\u0CFF]/, "KANNADA"],
  [/[\u0D00-\u0D7F]/, "MALAYALAM"],
  // Arabic script: in India, Urdu.
  [/[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/, "URDU"],
]

/** Marathi and Hindi share Devanagari: these everyday words (and the letter ळ) are Marathi's. */
const MARATHI_WORDS = new Set([
  "आहे", "आहेत", "नाही", "केला", "केले", "केली", "मला", "माझा", "माझी", "माझे", "झाला", "झाले", "झाली",
  "काय", "किती", "साठी", "आणि", "तुम्ही", "आम्ही", "होते", "दिले", "घेतले", "खर्च केला", "दाखवा", "सांगा",
])
const HINDI_WORDS = new Set(["है", "हैं", "नहीं", "मैंने", "किया", "किये", "किए", "का", "की", "के", "में", "मेरा", "मेरी", "दिखाओ", "बताओ"])

function devanagariLanguage(text: string): ReplyLanguage {
  const words = text.split(/[\s,.!?।]+/)
  const marathi = words.filter((word) => MARATHI_WORDS.has(word)).length + (text.includes("ळ") ? 1 : 0)
  const hindi = words.filter((word) => HINDI_WORDS.has(word)).length
  return marathi > hindi ? "MARATHI" : "HINDI"
}

/** Digits in Indian scripts and Urdu, as 0–9, so "৪৫০ Swiggy" reads like "450 Swiggy". */
const DIGIT_ZEROS = [0x0966, 0x09e6, 0x0ae6, 0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0x0660, 0x06f0]

export function toAsciiDigits(text: string): string {
  return text.replace(/[\u0966-\u096F\u09E6-\u09EF\u0AE6-\u0AEF\u0B66-\u0B6F\u0BE6-\u0BEF\u0C66-\u0C6F\u0CE6-\u0CEF\u0D66-\u0D6F\u0660-\u0669\u06F0-\u06F9]/g, (digit) => {
    const code = digit.charCodeAt(0)
    const zero = DIGIT_ZEROS.find((start) => code >= start && code <= start + 9)!
    return String(code - zero)
  })
}

// Words that are common in romanised Hindi and rare in English.
const HINGLISH_WORDS = new Set([
  "hai",
  "hain",
  "tha",
  "thi",
  "kiya",
  "kiye",
  "diya",
  "diye",
  "liya",
  "liye",
  "kar",
  "karo",
  "karna",
  "kardo",
  "mein",
  "mai",
  "maine",
  "mujhe",
  "mera",
  "meri",
  "mere",
  "kitna",
  "kitne",
  "kya",
  "kyu",
  "kyun",
  "nahi",
  "nahin",
  "aaj",
  "kal",
  "pe",
  "kharch",
  "kharcha",
  "paise",
  "rupaye",
  "bhej",
  "bheje",
  "mila",
  "mile",
  "wala",
  "wali",
  "dikhao",
  "batao",
  "ka",
  "ki",
  "ko",
  "se",
])

/** Guesses the language of a message without calling the AI. */
export function detectLanguage(text: string): ReplyLanguage {
  if (DEVANAGARI.test(text)) {
    return devanagariLanguage(text)
  }
  for (const [script, language] of SCRIPTS) {
    if (script.test(text)) return language
  }

  const words = text.toLowerCase().match(/[a-z]+/g) ?? []

  return words.some((word) => HINGLISH_WORDS.has(word)) ? "HINGLISH" : "ENGLISH"
}
