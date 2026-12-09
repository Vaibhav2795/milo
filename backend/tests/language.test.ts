import { describe, expect, it } from "vitest"

import { detectLanguage, toAsciiDigits } from "../src/modules/assistant/language.js"
import { replies } from "../src/modules/assistant/replies.js"

describe("detectLanguage", () => {
  it.each([
    ["৪৫০ টাকা Swiggy তে খরচ", "BENGALI"],
    ["450 રૂપિયા ખર્ચ્યા", "GUJARATI"],
    ["450 ଟଙ୍କା ଖର୍ଚ୍ଚ", "ODIA"],
    ["450 ரூபாய் செலவு", "TAMIL"],
    ["450 రూపాయలు ఖర్చు", "TELUGU"],
    ["450 ರೂಪಾಯಿ ಖರ್ಚು", "KANNADA"],
    ["450 രൂപ ചെലവ്", "MALAYALAM"],
    ["450 روپے خرچ کیے", "URDU"],
    ["मैंने 450 खर्च किया", "HINDI"],
    ["आज 450 खर्च झाला", "MARATHI"],
    ["मला किती खर्च आहे", "MARATHI"],
    ["aaj 450 kharch kiya", "HINGLISH"],
    ["450 swiggy", "ENGLISH"],
  ])("%s → %s", (text, language) => {
    expect(detectLanguage(text)).toBe(language)
  })
})

describe("toAsciiDigits", () => {
  it("reads digits in Indian scripts and Urdu", () => {
    expect(toAsciiDigits("৪৫০ Swiggy")).toBe("450 Swiggy")
    expect(toAsciiDigits("४५० ૪૫૦ ୪୫୦ ௪௫௦ ౪౫౦ ೪೫೦ ൪൫൦ ۴۵۰ ٤٥٠")).toBe("450 450 450 450 450 450 450 450 450")
  })
})

describe("replies in every language", () => {
  it("says a save in the user's language, and falls back for lines not translated yet", () => {
    expect(replies.saved("TAMIL", "450", "Swiggy", "EXPENSE")).toBe("₹450 (Swiggy) செலவு சேர்க்கப்பட்டது.")
    expect(replies.saved("BENGALI", "1200", null, "INCOME")).toBe("₹1,200 আয় যোগ করা হয়েছে।")
    // Not translated yet: Marathi reads the Hindi line, others English.
    expect(replies.help("MARATHI", [])).toBe(replies.help("HINDI", []))
    expect(replies.help("TELUGU", [])).toBe(replies.help("ENGLISH", []))
  })
})
