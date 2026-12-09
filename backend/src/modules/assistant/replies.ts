import type { ReplyLanguage } from "./language.js"
import type { Period } from "./slash.js"

/**
 * Milo's short lines, in the language the user wrote in. The numbers live in
 * the cards; these lines stay short so translating them costs nothing.
 */

/** Every line has English, Hindi and Hinglish; the other languages are filled in as they're translated. */
export type Lines = Record<"ENGLISH" | "HINDI" | "HINGLISH", string> & Partial<Record<ReplyLanguage, string>>

/** A line not translated yet: Marathi readers get Hindi (same script), everyone else English. */
const FALLBACK: Partial<Record<ReplyLanguage, ReplyLanguage>> = { MARATHI: "HINDI" }

export const pick = (language: ReplyLanguage, lines: Lines): string =>
  lines[language] ?? lines[FALLBACK[language] ?? "ENGLISH"] ?? lines.ENGLISH

export function formatInr(value: { toString(): string } | string | number): string {
  const raw = String(value)
  const negative = raw.startsWith("-")
  const [whole = "0", fraction = ""] = raw.replace(/^-/, "").split(".")
  const grouped =
    whole.length > 3
      ? `${whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${whole.slice(-3)}`
      : whole
  const cents = fraction.replace(/0+$/, "")

  return `${negative ? "-" : ""}₹${grouped}${cents ? `.${cents.padEnd(2, "0")}` : ""}`
}

type ListPart =
  | { type: "budgets"; items: { category: string; amount: string; spent: string; percentage: number }[] }
  | { type: "goals"; items: { saved: string }[] }
  | { type: "recurring"; items: { amount: string; type: string; isActive: boolean; frequency: "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY" }[] }
  | { type: "rules"; items: unknown[] }
  | { type: "insights"; items: unknown[] }

const PER_MONTH = { DAILY: 30, WEEKLY: 52 / 12, MONTHLY: 1, YEARLY: 1 / 12 } as const

/** Whole rupees, for lines that sum or compare. */
const rupees = (value: number) => formatInr(String(Math.round(value)))

const PERIOD_WORDS: Record<Period, Lines> = {
  today: { ENGLISH: "today", HINDI: "आज", HINGLISH: "aaj" },
  yesterday: { ENGLISH: "yesterday", HINDI: "कल", HINGLISH: "kal" },
  this_week: { ENGLISH: "this week", HINDI: "इस हफ़्ते", HINGLISH: "is hafte" },
  last_7_days: { ENGLISH: "in the last 7 days", HINDI: "पिछले 7 दिनों में", HINGLISH: "pichhle 7 din mein" },
  this_month: { ENGLISH: "this month", HINDI: "इस महीने", HINGLISH: "is mahine" },
  last_month: { ENGLISH: "last month", HINDI: "पिछले महीने", HINGLISH: "pichhle mahine" },
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

export const replies = {
  saved(language: ReplyLanguage, amount: string, merchant: string | null, type: string) {
    const what = merchant ?? ""
    const from = what ? ` (${what})` : ""
    if (type === "INCOME") {
      return pick(language, {
        ENGLISH: `Saved ${formatInr(amount)} income${what ? ` from ${what}` : ""}.`,
        HINDI: `${formatInr(amount)} की आय जोड़ दी${what ? ` (${what})` : ""}।`,
        HINGLISH: `${formatInr(amount)} income add kar di${what ? ` (${what})` : ""}.`,
        BENGALI: `${formatInr(amount)} আয় যোগ করা হয়েছে${from}।`,
        MARATHI: `${formatInr(amount)} उत्पन्न जोडले${from}.`,
        TELUGU: `${formatInr(amount)} ఆదాయం జోడించాను${from}.`,
        TAMIL: `${formatInr(amount)} வருமானம் சேர்க்கப்பட்டது${from}.`,
        GUJARATI: `${formatInr(amount)} આવક ઉમેરી${from}.`,
        URDU: `${formatInr(amount)} آمدنی شامل کر دی${from}۔`,
        KANNADA: `${formatInr(amount)} ಆದಾಯ ಸೇರಿಸಲಾಗಿದೆ${from}.`,
        ODIA: `${formatInr(amount)} ଆୟ ଯୋଡ଼ାଗଲା${from}।`,
        MALAYALAM: `${formatInr(amount)} വരുമാനം ചേർത്തു${from}.`,
      })
    }
    if (type === "TRANSFER") {
      return pick(language, {
        ENGLISH: `Saved ${formatInr(amount)} sent${what ? ` to ${what}` : ""}.`,
        HINDI: `${formatInr(amount)} का ट्रांसफ़र दर्ज कर दिया${what ? ` (${what})` : ""}।`,
        HINGLISH: `${formatInr(amount)} transfer record kar diya${what ? ` (${what})` : ""}.`,
        BENGALI: `${formatInr(amount)} ট্রান্সফার লেখা হয়েছে${from}।`,
        MARATHI: `${formatInr(amount)} ट्रान्सफर नोंदवले${from}.`,
        TELUGU: `${formatInr(amount)} బదిలీ నమోదు చేశాను${from}.`,
        TAMIL: `${formatInr(amount)} பரிமாற்றம் பதிவு செய்யப்பட்டது${from}.`,
        GUJARATI: `${formatInr(amount)} ટ્રાન્સફર નોંધ્યું${from}.`,
        URDU: `${formatInr(amount)} کی منتقلی درج کر دی${from}۔`,
        KANNADA: `${formatInr(amount)} ವರ್ಗಾವಣೆ ದಾಖಲಿಸಲಾಗಿದೆ${from}.`,
        ODIA: `${formatInr(amount)} ଟ୍ରାନ୍ସଫର ଲେଖାଗଲା${from}।`,
        MALAYALAM: `${formatInr(amount)} ട്രാൻസ്ഫർ രേഖപ്പെടുത്തി${from}.`,
      })
    }
    return pick(language, {
      ENGLISH: `Saved ${formatInr(amount)}${what ? ` at ${what}` : ""}.`,
      HINDI: `${formatInr(amount)}${what ? ` ${what} में` : ""} जोड़ दिया।`,
      HINGLISH: `${formatInr(amount)}${what ? ` ${what} mein` : ""} add kar diya.`,
      BENGALI: `${formatInr(amount)}${from} খরচ যোগ করা হয়েছে।`,
      MARATHI: `${formatInr(amount)}${from} खर्च जोडला.`,
      TELUGU: `${formatInr(amount)}${from} ఖర్చు జోడించాను.`,
      TAMIL: `${formatInr(amount)}${from} செலவு சேர்க்கப்பட்டது.`,
      GUJARATI: `${formatInr(amount)}${from} ખર્ચ ઉમેર્યો.`,
      URDU: `${formatInr(amount)}${from} خرچ شامل کر دیا۔`,
      KANNADA: `${formatInr(amount)}${from} ಖರ್ಚು ಸೇರಿಸಲಾಗಿದೆ.`,
      ODIA: `${formatInr(amount)}${from} ଖର୍ଚ୍ଚ ଯୋଡ଼ାଗଲା।`,
      MALAYALAM: `${formatInr(amount)}${from} ചെലവ് ചേർത്തു.`,
    })
  },

  savedMany(language: ReplyLanguage, count: number) {
    return pick(language, {
      ENGLISH: `Saved ${count} transactions.`,
      HINDI: `${count} लेन-देन जोड़ दिए।`,
      HINGLISH: `${count} transactions add kar diye.`,
      BENGALI: `${count}টি লেনদেন যোগ করা হয়েছে।`,
      MARATHI: `${count} व्यवहार जोडले.`,
      TELUGU: `${count} లావాదేవీలు జోడించాను.`,
      TAMIL: `${count} பரிவர்த்தனைகள் சேர்க்கப்பட்டன.`,
      GUJARATI: `${count} વ્યવહાર ઉમેર્યા.`,
      URDU: `${count} لین دین شامل کر دیے۔`,
      KANNADA: `${count} ವಹಿವಾಟುಗಳನ್ನು ಸೇರಿಸಲಾಗಿದೆ.`,
      ODIA: `${count}ଟି କାରବାର ଯୋଡ଼ାଗଲା।`,
      MALAYALAM: `${count} ഇടപാടുകൾ ചേർത്തു.`,
    })
  },

  checkThis(language: ReplyLanguage, count: number) {
    return count > 1
      ? pick(language, {
          ENGLISH: "Are these right? Nothing is saved until you confirm.",
          HINDI: "क्या ये सही हैं? पुष्टि करने पर ही सेव होंगे।",
          HINGLISH: "Kya ye sahi hain? Confirm karne par hi save honge.",
          BENGALI: "এগুলো ঠিক আছে? নিশ্চিত না করা পর্যন্ত কিছু সেভ হবে না।",
          MARATHI: "हे बरोबर आहे का? तुम्ही खात्री करेपर्यंत काहीही सेव्ह होणार नाही.",
          TELUGU: "ఇవి సరైనవేనా? మీరు నిర్ధారించే వరకు ఏదీ సేవ్ కాదు.",
          TAMIL: "இவை சரியா? நீங்கள் உறுதிசெய்யும் வரை எதுவும் சேமிக்கப்படாது.",
          GUJARATI: "શું આ બરાબર છે? તમે પુષ્ટિ કરો ત્યાં સુધી કંઈ સેવ નહીં થાય.",
          URDU: "کیا یہ درست ہیں؟ تصدیق کرنے تک کچھ محفوظ نہیں ہوگا۔",
          KANNADA: "ಇವು ಸರಿಯೇ? ನೀವು ಖಚಿತಪಡಿಸುವವರೆಗೆ ಏನೂ ಉಳಿಸಲಾಗುವುದಿಲ್ಲ.",
          ODIA: "ଏଗୁଡ଼ିକ ଠିକ୍ କି? ଆପଣ ନିଶ୍ଚିତ ନକରିବା ପର୍ଯ୍ୟନ୍ତ କିଛି ସେଭ୍ ହେବ ନାହିଁ।",
          MALAYALAM: "ഇവ ശരിയാണോ? നിങ്ങൾ സ്ഥിരീകരിക്കുന്നത് വരെ ഒന്നും സേവ് ചെയ്യില്ല.",
        })
      : pick(language, {
          ENGLISH: "Is this right? It's saved once you confirm.",
          HINDI: "क्या यह सही है? पुष्टि करने पर सेव होगा।",
          HINGLISH: "Kya ye sahi hai? Confirm karne par save hoga.",
          BENGALI: "এটা ঠিক আছে? নিশ্চিত করলেই সেভ হবে।",
          MARATHI: "हे बरोबर आहे का? खात्री केल्यावर सेव्ह होईल.",
          TELUGU: "ఇది సరైనదేనా? మీరు నిర్ధారించగానే సేవ్ అవుతుంది.",
          TAMIL: "இது சரியா? உறுதிசெய்ததும் சேமிக்கப்படும்.",
          GUJARATI: "શું આ બરાબર છે? પુષ્ટિ કરતાં જ સેવ થશે.",
          URDU: "کیا یہ درست ہے؟ تصدیق کرتے ہی محفوظ ہو جائے گا۔",
          KANNADA: "ಇದು ಸರಿಯೇ? ಖಚಿತಪಡಿಸಿದ ತಕ್ಷಣ ಉಳಿಸಲಾಗುತ್ತದೆ.",
          ODIA: "ଏହା ଠିକ୍ କି? ନିଶ୍ଚିତ କଲେ ସେଭ୍ ହେବ।",
          MALAYALAM: "ഇത് ശരിയാണോ? സ്ഥിരീകരിച്ചാൽ സേവ് ആകും.",
        })
  },

  confirmEdit(language: ReplyLanguage) {
    return pick(language, {
      ENGLISH: "Here's the change. Confirm to apply it.",
      HINDI: "यह बदलाव है। लागू करने के लिए पुष्टि करें।",
      HINGLISH: "Ye change hai. Apply karne ke liye confirm karein.",
      BENGALI: "এই পরিবর্তনটি। প্রয়োগ করতে নিশ্চিত করুন।",
      MARATHI: "हा बदल आहे. लागू करण्यासाठी खात्री करा.",
      TELUGU: "ఇదే మార్పు. అమలు చేయడానికి నిర్ధారించండి.",
      TAMIL: "இதுதான் மாற்றம். செயல்படுத்த உறுதிசெய்யவும்.",
      GUJARATI: "આ ફેરફાર છે. લાગુ કરવા પુષ્ટિ કરો.",
      URDU: "یہ تبدیلی ہے۔ لاگو کرنے کے لیے تصدیق کریں۔",
      KANNADA: "ಇದೇ ಬದಲಾವಣೆ. ಅನ್ವಯಿಸಲು ಖಚಿತಪಡಿಸಿ.",
      ODIA: "ଏହା ହେଉଛି ପରିବର୍ତ୍ତନ। ଲାଗୁ କରିବାକୁ ନିଶ୍ଚିତ କରନ୍ତୁ।",
      MALAYALAM: "ഇതാണ് മാറ്റം. പ്രയോഗിക്കാൻ സ്ഥിരീകരിക്കുക.",
    })
  },

  confirmDelete(language: ReplyLanguage) {
    return pick(language, {
      ENGLISH: "Delete this? Nothing changes until you confirm.",
      HINDI: "क्या इसे हटाना है? पुष्टि करने पर ही हटेगा।",
      HINGLISH: "Ise delete karna hai? Confirm karne par hi hatega.",
      BENGALI: "এটা মুছবেন? নিশ্চিত না করা পর্যন্ত কিছু বদলাবে না।",
      MARATHI: "हे हटवायचे? खात्री करेपर्यंत काहीही बदलणार नाही.",
      TELUGU: "దీన్ని తొలగించాలా? మీరు నిర్ధారించే వరకు ఏదీ మారదు.",
      TAMIL: "இதை நீக்கவா? உறுதிசெய்யும் வரை எதுவும் மாறாது.",
      GUJARATI: "આ કાઢી નાખવું છે? પુષ્ટિ કરો ત્યાં સુધી કંઈ બદલાશે નહીં.",
      URDU: "اسے حذف کریں؟ تصدیق تک کچھ نہیں بدلے گا۔",
      KANNADA: "ಇದನ್ನು ಅಳಿಸಬೇಕೆ? ಖಚಿತಪಡಿಸುವವರೆಗೆ ಏನೂ ಬದಲಾಗುವುದಿಲ್ಲ.",
      ODIA: "ଏହାକୁ ହଟାଇବେ କି? ନିଶ୍ଚିତ ନକରିବା ପର୍ଯ୍ୟନ୍ତ କିଛି ବଦଳିବ ନାହିଁ।",
      MALAYALAM: "ഇത് ഇല്ലാതാക്കണോ? സ്ഥിരീകരിക്കുന്നത് വരെ ഒന്നും മാറില്ല.",
    })
  },

  budgetSet(language: ReplyLanguage, category: string, amount: string, updated: boolean) {
    return pick(language, {
      ENGLISH: `${updated ? "Updated" : "Set"} your ${category} budget to ${formatInr(amount)} a month.`,
      HINDI: `${category} का मासिक बजट ${formatInr(amount)} ${updated ? "कर दिया" : "रख दिया"}।`,
      HINGLISH: `${category} budget ${formatInr(amount)} per month ${updated ? "update kar diya" : "set kar diya"}.`,
      BENGALI: `${category} বাজেট মাসে ${formatInr(amount)} ঠিক করা হয়েছে।`,
      MARATHI: `${category} बजेट दरमहा ${formatInr(amount)} ठेवले.`,
      TELUGU: `${category} బడ్జెట్ నెలకు ${formatInr(amount)}గా సెట్ చేశాను.`,
      TAMIL: `${category} பட்ஜெட் மாதம் ${formatInr(amount)} ஆக அமைக்கப்பட்டது.`,
      GUJARATI: `${category} બજેટ મહિને ${formatInr(amount)} રાખ્યું.`,
      URDU: `${category} کا ماہانہ بجٹ ${formatInr(amount)} رکھ دیا۔`,
      KANNADA: `${category} ಬಜೆಟ್ ತಿಂಗಳಿಗೆ ${formatInr(amount)} ಎಂದು ಹೊಂದಿಸಲಾಗಿದೆ.`,
      ODIA: `${category} ବଜେଟ୍ ମାସକୁ ${formatInr(amount)} ରଖାଗଲା।`,
      MALAYALAM: `${category} ബജറ്റ് മാസം ${formatInr(amount)} ആയി സജ്ജമാക്കി.`,
    })
  },

  goalCreated(language: ReplyLanguage, name: string, amount: string) {
    return pick(language, {
      ENGLISH: `New goal: ${name}, ${formatInr(amount)}. Tell me whenever you save towards it.`,
      HINDI: `नया लक्ष्य: ${name}, ${formatInr(amount)}। जब भी बचत करें, बता दीजिए।`,
      HINGLISH: `Naya goal: ${name}, ${formatInr(amount)}. Jab bhi save karo, bata dena.`,
      BENGALI: `নতুন লক্ষ্য: ${name}, ${formatInr(amount)}। যখনই জমাবেন, জানাবেন।`,
      MARATHI: `नवे उद्दिष्ट: ${name}, ${formatInr(amount)}. जेव्हा बचत कराल तेव्हा सांगा.`,
      TELUGU: `కొత్త లక్ష్యం: ${name}, ${formatInr(amount)}. పొదుపు చేసినప్పుడల్లా చెప్పండి.`,
      TAMIL: `புதிய இலக்கு: ${name}, ${formatInr(amount)}. சேமிக்கும்போதெல்லாம் சொல்லுங்கள்.`,
      GUJARATI: `નવું લક્ષ્ય: ${name}, ${formatInr(amount)}. જ્યારે પણ બચત કરો, જણાવજો.`,
      URDU: `نیا ہدف: ${name}، ${formatInr(amount)}۔ جب بھی بچت کریں، بتا دیں۔`,
      KANNADA: `ಹೊಸ ಗುರಿ: ${name}, ${formatInr(amount)}. ಉಳಿತಾಯ ಮಾಡಿದಾಗಲೆಲ್ಲ ತಿಳಿಸಿ.`,
      ODIA: `ନୂଆ ଲକ୍ଷ୍ୟ: ${name}, ${formatInr(amount)}। ଯେତେବେଳେ ସଞ୍ଚୟ କରିବେ, ଜଣାନ୍ତୁ।`,
      MALAYALAM: `പുതിയ ലക്ഷ്യം: ${name}, ${formatInr(amount)}. സമ്പാദിക്കുമ്പോഴെല്ലാം പറയൂ.`,
    })
  },

  savingAdded(language: ReplyLanguage, amount: string, goal: string) {
    return pick(language, {
      ENGLISH: `Added ${formatInr(amount)} to ${goal}.`,
      HINDI: `${goal} में ${formatInr(amount)} जोड़ दिए।`,
      HINGLISH: `${goal} mein ${formatInr(amount)} add kar diye.`,
    })
  },

  /** When a repeating payment with an end date finishes: last date, payments and money left. */
  recurringEnds(language: ReplyLanguage, name: string, last: string, left: number, remaining: string) {
    return pick(language, {
      ENGLISH: `${name} ends on ${last}: ${left} ${left === 1 ? "payment" : "payments"} left, ${remaining} in all.`,
      HINDI: `${name} ${last} को पूरा होगा: ${left} किस्तें बाकी, कुल ${remaining}।`,
      HINGLISH: `${name} ${last} ko complete hoga: ${left} ${left === 1 ? "payment" : "payments"} baaki, total ${remaining}.`,
    })
  },

  recurringEnded(language: ReplyLanguage, name: string, last: string) {
    return pick(language, {
      ENGLISH: `${name} is complete: the last payment was on ${last}.`,
      HINDI: `${name} पूरा हो गया: आखिरी किस्त ${last} को थी।`,
      HINGLISH: `${name} complete ho gaya: last payment ${last} ko tha.`,
    })
  },

  /** No end date saved yet: ask for it, the way Milo understands it. */
  recurringNoEnd(language: ReplyLanguage, name: string) {
    return pick(language, {
      ENGLISH: `I don't know when ${name} ends yet. Tell me, like “${name} ends in March 2028” or “${name}: 24 payments left”.`,
      HINDI: `${name} कब खत्म होगा, यह मुझे अभी नहीं पता। बताइए, जैसे “${name} March 2028 में खत्म होगा” या “${name} की 24 किस्तें बाकी हैं”।`,
      HINGLISH: `${name} kab khatam hoga, abhi pata nahi. Batao, jaise “${name} March 2028 mein khatam hoga” ya “${name} ki 24 EMI baaki hain”.`,
    })
  },

  recurringCreated(language: ReplyLanguage, name: string) {
    return pick(language, {
      ENGLISH: `I'll ask you about ${name} on each due date.`,
      HINDI: `${name} की हर तारीख पर मैं याद दिलाऊँगा।`,
      HINGLISH: `${name} ki har due date par yaad dila dunga.`,
      BENGALI: `${name}-এর প্রতিটি নির্ধারিত দিনে মনে করিয়ে দেব।`,
      MARATHI: `${name} च्या प्रत्येक देय तारखेला मी आठवण करून देईन.`,
      TELUGU: `${name} ప్రతి గడువు తేదీన గుర్తు చేస్తాను.`,
      TAMIL: `${name} ஒவ்வொரு கட்டண நாளிலும் நினைவூட்டுவேன்.`,
      GUJARATI: `${name}ની દરેક નિયત તારીખે યાદ અપાવીશ.`,
      URDU: `${name} کی ہر مقررہ تاریخ پر یاد دلاؤں گا۔`,
      KANNADA: `${name} ಪ್ರತಿ ಬಾಕಿ ದಿನಾಂಕದಂದು ನೆನಪಿಸುತ್ತೇನೆ.`,
      ODIA: `${name}ର ପ୍ରତ୍ୟେକ ଧାର୍ଯ୍ୟ ତାରିଖରେ ମନେ ପକାଇବି।`,
      MALAYALAM: `${name} ഓരോ അടയ്ക്കേണ്ട തീയതിയിലും ഓർമ്മിപ്പിക്കാം.`,
    })
  },

  recurringPaused(language: ReplyLanguage, name: string, active: boolean) {
    return active
      ? pick(language, {
          ENGLISH: `Resumed ${name}.`,
          HINDI: `${name} फिर से शुरू कर दिया।`,
          HINGLISH: `${name} phir se shuru kar diya.`,
        })
      : pick(language, {
          ENGLISH: `Paused ${name}. Nothing is logged until you resume it.`,
          HINDI: `${name} रोक दिया। फिर से शुरू करने तक कुछ दर्ज नहीं होगा।`,
          HINGLISH: `${name} pause kar diya. Resume karne tak kuch record nahi hoga.`,
        })
  },

  ruleSet(language: ReplyLanguage, merchant: string, category: string) {
    return pick(language, {
      ENGLISH: `From now on, ${merchant} goes under ${category}.`,
      HINDI: `अब से ${merchant} ${category} में जाएगा।`,
      HINGLISH: `Ab se ${merchant} ${category} mein jayega.`,
    })
  },

  notFound(language: ReplyLanguage, what: string) {
    return pick(language, {
      ENGLISH: `I couldn't find ${what}.`,
      HINDI: `मुझे ${what} नहीं मिला।`,
      HINGLISH: `Mujhe ${what} nahi mila.`,
    })
  },

  unknownCategory(language: ReplyLanguage, name: string) {
    return pick(language, {
      ENGLISH: `I don't have a category called “${name}”. Make it with /category ${name}, or try Food, Shopping or Bills.`,
      HINDI: `“${name}” नाम की कोई श्रेणी नहीं है। /category ${name} लिखकर बनाइए, या Food, Shopping, Bills आज़माएँ।`,
      HINGLISH: `“${name}” naam ki koi category nahi hai. /category ${name} likhkar banaiye, ya Food, Shopping, Bills try karein.`,
    })
  },

  categoryMade(language: ReplyLanguage, name: string) {
    return pick(language, {
      ENGLISH: `Made ${name}. Pick it from the category on any card, or say “put Swiggy in ${name}”.`,
      HINDI: `${name} बना दी। किसी भी कार्ड की श्रेणी से इसे चुनें।`,
      HINGLISH: `${name} bana di. Kisi bhi card ki category se ise chuniye.`,
    })
  },

  categoryExists(language: ReplyLanguage, name: string) {
    return pick(language, {
      ENGLISH: `You already have ${name}.`,
      HINDI: `${name} पहले से है।`,
      HINGLISH: `${name} pehle se hai.`,
    })
  },

  categoryNeedsName(language: ReplyLanguage) {
    return pick(language, {
      ENGLISH: "What should it be called? Try /category Food and Supplements.",
      HINDI: "इसका नाम क्या रखें? जैसे /category Food and Supplements",
      HINGLISH: "Iska naam kya rakhein? Jaise /category Food and Supplements",
    })
  },

  categoryList(language: ReplyLanguage, own: string[]) {
    if (own.length === 0) {
      return pick(language, {
        ENGLISH: "You haven't made any categories yet. Try /category Food and Supplements.",
        HINDI: "आपने अभी कोई श्रेणी नहीं बनाई। जैसे /category Food and Supplements",
        HINGLISH: "Aapne abhi koi category nahi banayi. Jaise /category Food and Supplements",
      })
    }
    return pick(language, {
      ENGLISH: `Your categories: ${own.join(", ")}. Rename or delete them in Settings.`,
      HINDI: `आपकी श्रेणियाँ: ${own.join(", ")}। Settings में नाम बदलें या हटाएँ।`,
      HINGLISH: `Aapki categories: ${own.join(", ")}. Settings mein naam badlein ya hatayein.`,
    })
  },

  needCategory(language: ReplyLanguage, merchant: string) {
    return pick(language, {
      ENGLISH: `Which category should ${merchant} go under?`,
      HINDI: `${merchant} किस श्रेणी में जाए?`,
      HINGLISH: `${merchant} kis category mein jaye?`,
    })
  },

  list(language: ReplyLanguage, topic: "budgets" | "goals" | "recurring" | "rules" | "insights", count: number) {
    if (count > 0) {
      return topic === "insights"
        ? pick(language, {
            ENGLISH: "Here's what stands out this month.",
            HINDI: "इस महीने ये बातें ध्यान देने लायक हैं।",
            HINGLISH: "Is mahine ye cheezein dhyan dene wali hain.",
          })
        : pick(language, { ENGLISH: "Here they are.", HINDI: "ये रहे।", HINGLISH: "Ye rahe." })
    }
    const empty: Record<typeof topic, Lines> = {
      budgets: {
        ENGLISH: "No budgets yet. Try “Food budget 10000”.",
        HINDI: "अभी कोई बजट नहीं है। “Food budget 10000” लिखकर देखें।",
        HINGLISH: "Abhi koi budget nahi hai. “Food budget 10000” try karein.",
      },
      goals: {
        ENGLISH: "No goals yet. Try “Save 2 lakh for a bike by December”.",
        HINDI: "अभी कोई लक्ष्य नहीं है। “दिसंबर तक बाइक के लिए 2 लाख बचाने हैं” लिखकर देखें।",
        HINGLISH: "Abhi koi goal nahi hai. “December tak bike ke liye 2 lakh save karne hain” try karein.",
      },
      recurring: {
        ENGLISH: "Nothing repeats yet. Try “Rent 25000 every month”.",
        HINDI: "अभी कुछ भी दोहराया नहीं जाता। “Rent 25000 हर महीने” लिखकर देखें।",
        HINGLISH: "Abhi kuch repeat nahi hota. “Rent 25000 har mahine” try karein.",
      },
      rules: {
        ENGLISH: "No rules yet. Try “Remember Zepto as Groceries”.",
        HINDI: "अभी कोई नियम नहीं है। “Zepto को Groceries याद रखो” लिखकर देखें।",
        HINGLISH: "Abhi koi rule nahi hai. “Zepto ko Groceries yaad rakho” try karein.",
      },
      insights: {
        ENGLISH: "Nothing stands out yet. Log a few more transactions and ask again.",
        HINDI: "अभी कुछ खास नहीं। कुछ और लेन-देन जोड़कर फिर पूछें।",
        HINGLISH: "Abhi kuch khaas nahi. Kuch aur transactions add karke phir poochein.",
      },
    }
    return pick(language, empty[topic])
  },

  /** The line above a list: how many, and the one thing worth knowing about them. */
  listLine(language: ReplyLanguage, part: ListPart): string {
    const n = part.items.length
    switch (part.type) {
      case "budgets": {
        const over = part.items
          .filter((item) => item.percentage >= 100)
          .sort((a, b) => Number(b.spent) - Number(b.amount) - (Number(a.spent) - Number(a.amount)))
        const close = part.items.filter((item) => item.percentage >= 80 && item.percentage < 100)
        const count = pick(language, { ENGLISH: n === 1 ? "1 budget" : `${n} budgets`, HINDI: `${n} बजट`, HINGLISH: `${n} budget` })
        if (over.length === 1) {
          const by = rupees(Number(over[0]!.spent) - Number(over[0]!.amount))
          const name = over[0]!.category
          return `${count} · ${pick(language, { ENGLISH: `${name} is ${by} over.`, HINDI: `${name} ${by} ऊपर है।`, HINGLISH: `${name} ${by} over hai.` })}`
        }
        if (over.length > 1) {
          const k = over.length
          return `${count} · ${pick(language, { ENGLISH: `${k} are over.`, HINDI: `${k} सीमा से ऊपर हैं।`, HINGLISH: `${k} over hain.` })}`
        }
        if (close.length > 0) {
          const name = close[0]!.category
          return `${count} · ${pick(language, { ENGLISH: `${name} is close to its limit.`, HINDI: `${name} सीमा के करीब है।`, HINGLISH: `${name} limit ke paas hai.` })}`
        }
        return `${count} · ${pick(language, { ENGLISH: n === 1 ? "Within the limit." : "All within limits.", HINDI: "सब सीमा में हैं।", HINGLISH: "Sab limit mein hain." })}`
      }
      case "goals": {
        const saved = rupees(part.items.reduce((sum, item) => sum + Number(item.saved), 0))
        return pick(language, {
          ENGLISH: `${n === 1 ? "1 goal" : `${n} goals`} · ${saved} saved so far.`,
          HINDI: `${n} लक्ष्य · अब तक ${saved} बचाए।`,
          HINGLISH: `${n} goal · ab tak ${saved} save hue.`,
        })
      }
      case "recurring": {
        const monthly = part.items
          .filter((item) => item.isActive && item.type === "EXPENSE")
          .reduce((sum, item) => sum + Number(item.amount) * PER_MONTH[item.frequency], 0)
        const count = pick(language, {
          ENGLISH: n === 1 ? "1 repeating payment" : `${n} repeating payments`,
          HINDI: `${n} नियमित भुगतान`,
          HINGLISH: `${n} repeating payment`,
        })
        if (monthly <= 0) return `${count}.`
        const about = rupees(monthly)
        return `${count} · ${pick(language, { ENGLISH: `about ${about} a month going out.`, HINDI: `हर महीने लगभग ${about} जाता है।`, HINGLISH: `har mahine lagbhag ${about} jaata hai.` })}`
      }
      case "rules":
        return pick(language, { ENGLISH: n === 1 ? "1 merchant rule." : `${n} merchant rules.`, HINDI: `${n} नियम।`, HINGLISH: `${n} merchant rule.` })
      case "insights":
        return replies.list(language, "insights", n)
    }
  },

  welcome(language: ReplyLanguage) {
    return pick(language, {
      ENGLISH: "Hi! Tell me what you spent or earned, or ask me about your money.",
      HINDI: "नमस्ते! बताइए क्या खर्च किया या कमाया, या पैसों के बारे में कुछ भी पूछिए।",
      HINGLISH: "Hi! Batao kya kharch kiya ya kamaya, ya paise ke baare mein kuch bhi poocho.",
    })
  },

  whichOne(language: ReplyLanguage) {
    return pick(language, {
      ENGLISH: "A few transactions match. Which one?",
      HINDI: "कुछ लेन-देन मिलते हैं। कौन-सा?",
      HINGLISH: "Kuch transactions match ho rahe hain. Kaunsa?",
      BENGALI: "কয়েকটি লেনদেন মিলছে। কোনটি?",
      MARATHI: "काही व्यवहार जुळतात. कोणता?",
      TELUGU: "కొన్ని లావాదేవీలు సరిపోలుతున్నాయి. ఏది?",
      TAMIL: "சில பரிவர்த்தனைகள் பொருந்துகின்றன. எது?",
      GUJARATI: "થોડા વ્યવહાર મેળ ખાય છે. કયો?",
      URDU: "کچھ لین دین ملتے ہیں۔ کون سا؟",
      KANNADA: "ಕೆಲವು ವಹಿವಾಟುಗಳು ಹೊಂದಿಕೆಯಾಗುತ್ತವೆ. ಯಾವುದು?",
      ODIA: "କିଛି କାରବାର ମେଳ ଖାଉଛି। କେଉଁଟି?",
      MALAYALAM: "ചില ഇടപാടുകൾ ഒത്തുവരുന്നു. ഏതാണ്?",
    })
  },

  /** An edit that named the transaction but not the change. */
  whatToChange(language: ReplyLanguage, channel: "WEB" | "TELEGRAM") {
    return channel === "TELEGRAM"
      ? pick(language, {
          ENGLISH: "What should change? Tell me, like “make salary 160000” or “move it to 1 Dec”.",
          HINDI: "क्या बदलना है? बताइए, जैसे “salary 160000 कर दो” या “तारीख 1 दिसंबर कर दो”।",
          HINGLISH: "Kya badalna hai? Batao, jaise “salary 160000 kar do” ya “date 1 Dec kar do”.",
        })
      : pick(language, {
          ENGLISH: "Tap the one to change and edit it, or tell me, like “make salary 160000”.",
          HINDI: "जिसे बदलना है उस पर टैप करके बदलें, या बताइए, जैसे “salary 160000 कर दो”।",
          HINGLISH: "Jo badalna hai us par tap karke edit karo, ya batao, jaise “salary 160000 kar do”.",
        })
  },

  noMatch(language: ReplyLanguage) {
    return pick(language, {
      ENGLISH: "I couldn't find a matching transaction.",
      HINDI: "मुझे ऐसा कोई लेन-देन नहीं मिला।",
      HINGLISH: "Mujhe aisa koi transaction nahi mila.",
      BENGALI: "মেলে এমন কোনো লেনদেন পাইনি।",
      MARATHI: "जुळणारा व्यवहार सापडला नाही.",
      TELUGU: "సరిపోలే లావాదేవీ దొరకలేదు.",
      TAMIL: "பொருந்தும் பரிவர்த்தனை கிடைக்கவில்லை.",
      GUJARATI: "મેળ ખાતો કોઈ વ્યવહાર મળ્યો નહીં.",
      URDU: "کوئی ملتا جلتا لین دین نہیں ملا۔",
      KANNADA: "ಹೊಂದುವ ವಹಿವಾಟು ಸಿಗಲಿಲ್ಲ.",
      ODIA: "ମେଳ ଖାଉଥିବା କୌଣସି କାରବାର ମିଳିଲା ନାହିଁ।",
      MALAYALAM: "ഒത്തുവരുന്ന ഇടപാട് കണ്ടെത്താനായില്ല.",
    })
  },

  summary(language: ReplyLanguage) {
    return pick(language, {
      ENGLISH: "Here's your month so far.",
      HINDI: "इस महीने का हाल यह है।",
      HINGLISH: "Is mahine ka haal ye hai.",
    })
  },

  transactions(language: ReplyLanguage, count: number) {
    return count === 0
      ? pick(language, {
          ENGLISH: "No transactions match that.",
          HINDI: "ऐसा कोई लेन-देन नहीं मिला।",
          HINGLISH: "Aisa koi transaction nahi mila.",
        })
      : pick(language, {
          ENGLISH: "Here they are.",
          HINDI: "ये रहे।",
          HINGLISH: "Ye rahe.",
        })
  },

  /** "12 expenses this month." — the count, what kind, and when, with how many are shown when not all. */
  transactionsLine(
    language: ReplyLanguage,
    found: { total: number; shown: number; type: "EXPENSE" | "INCOME" | "TRANSFER" | null; period: Period | null; filter?: string | null },
  ) {
    const { total, shown, type, period } = found
    // "9 Food expenses", "3 Swiggy expenses"
    const what = found.filter ? `${capitalize(found.filter)} ` : ""
    const nouns = {
      ENGLISH:
        type === "EXPENSE" ? (total === 1 ? "expense" : "expenses") : type === "INCOME" ? (total === 1 ? "income entry" : "income entries") : total === 1 ? "transaction" : "transactions",
      HINDI: type === "EXPENSE" ? "खर्च" : type === "INCOME" ? "आमदनी" : "लेन-देन",
      HINGLISH: type === "EXPENSE" ? (total === 1 ? "kharcha" : "kharche") : type === "INCOME" ? "income entries" : "transactions",
    }
    const when = period ? PERIOD_WORDS[period] : null
    const line = pick(language, {
      ENGLISH: `${total} ${what}${nouns.ENGLISH}${when ? ` ${when.ENGLISH}` : ""}.`,
      HINDI: `${when ? `${when.HINDI} ` : ""}${total} ${what}${nouns.HINDI}।`,
      HINGLISH: `${when ? `${capitalize(when.HINGLISH)} ` : ""}${total} ${what}${nouns.HINGLISH}.`,
    })
    if (shown >= total) return line
    return `${line} ${pick(language, {
      ENGLISH: `Showing the latest ${shown}.`,
      HINDI: `ताज़ा ${shown} दिखा रहा हूँ।`,
      HINGLISH: `Latest ${shown} dikha raha hoon.`,
    })}`
  },

  help(language: ReplyLanguage, commands: { command: string; what: string }[]) {
    const intro = pick(language, {
      ENGLISH: "Type / in the box to pick one, or just write what you spent.",
      HINDI: "बॉक्स में / लिखकर कोई चुनें, या बस लिखें कि क्या खर्च किया।",
      HINGLISH: "Box mein / likhkar koi chuniye, ya bas likhiye kya kharcha kiya.",
    })
    return [intro, "", ...commands.map(({ command, what }) => `${command} — ${what}`)].join("\n")
  },

  unknownCommand(language: ReplyLanguage, name: string) {
    return pick(language, {
      ENGLISH: `I don't know /${name}. Type / to see what I can do.`,
      HINDI: `/${name} मुझे नहीं आता। / लिखकर देखें कि मैं क्या कर सकता हूँ।`,
      HINGLISH: `/${name} mujhe nahi aata. / likhkar dekhiye main kya kar sakta hoon.`,
    })
  },

  /** "Saved 3 from your messages. 1 was already saved. Couldn't read 1." */
  smsBatch(language: ReplyLanguage, saved: number, duplicates: number, unread: number) {
    const parts = [
      saved > 0
        ? pick(language, { ENGLISH: `Saved ${saved} from your messages.`, HINDI: `आपके मैसेज से ${saved} सेव किए।`, HINGLISH: `Aapke messages se ${saved} save kiye.` })
        : pick(language, { ENGLISH: "Nothing new to save.", HINDI: "सेव करने को कुछ नया नहीं।", HINGLISH: "Save karne ko kuch naya nahi." }),
      duplicates > 0
        ? pick(language, {
            ENGLISH: duplicates === 1 ? "1 was already saved." : `${duplicates} were already saved.`,
            HINDI: `${duplicates} पहले से सेव थे।`,
            HINGLISH: `${duplicates} pehle se save the.`,
          })
        : "",
      unread > 0
        ? pick(language, { ENGLISH: `Couldn't read ${unread}.`, HINDI: `${unread} पढ़ नहीं पाया।`, HINGLISH: `${unread} padh nahi paaya.` })
        : "",
    ]
    return parts.filter(Boolean).join(" ")
  },

  photoRead(language: ReplyLanguage, count: number, duplicates: number) {
    const line =
      count === 1
        ? pick(language, {
            ENGLISH: "Here's what I read from your photo. Check it and save.",
            HINDI: "फ़ोटो से मैंने ये पढ़ा। देखकर सेव करें।",
            HINGLISH: "Photo se maine ye padha. Check karke save karein.",
          })
        : pick(language, {
            ENGLISH: `I read ${count} payments from your photo. Check each and save.`,
            HINDI: `फ़ोटो से ${count} भुगतान पढ़े। हर एक देखकर सेव करें।`,
            HINGLISH: `Photo se ${count} payments padhe. Har ek check karke save karein.`,
          })
    if (duplicates === 0) return line
    return `${line} ${pick(language, {
      ENGLISH: duplicates === 1 ? "1 was already saved, so I left it out." : `${duplicates} were already saved, so I left them out.`,
      HINDI: `${duplicates} पहले से सेव थे, उन्हें छोड़ दिया।`,
      HINGLISH: `${duplicates} pehle se save the, unhe chhod diya.`,
    })}`
  },

  notAPayment(language: ReplyLanguage) {
    return pick(language, {
      ENGLISH: "I couldn't find a payment in that photo. Try a receipt or a UPI payment screen, with the amount in view.",
      HINDI: "इस फ़ोटो में कोई भुगतान नहीं मिला। रसीद या UPI भुगतान की स्क्रीन भेजें, जिसमें रकम दिख रही हो।",
      HINGLISH: "Is photo mein koi payment nahi mila. Receipt ya UPI payment screen bhejiye, jisme amount dikh raha ho.",
    })
  },

  photosOff(language: ReplyLanguage) {
    return pick(language, {
      ENGLISH: "Reading photos isn't set up yet. You can paste the bank SMS instead.",
      HINDI: "फ़ोटो पढ़ना अभी चालू नहीं है। बैंक SMS पेस्ट कर सकते हैं।",
      HINGLISH: "Photo padhna abhi chalu nahi hai. Bank SMS paste kar sakte hain.",
    })
  },

  /** A pasted payment that matches one already saved: asked, not added. `when` is like "8 Dec". */
  maybeRepeat(language: ReplyLanguage, amount: string, merchant: string | null, when: string) {
    const at = merchant ? ` at ${merchant}` : ""
    const m = merchant ? ` (${merchant})` : ""
    return pick(language, {
      ENGLISH: `You already added ${formatInr(amount)}${at} on ${when}. Add it again? Save to add it, or Discard if it's the same payment.`,
      HINDI: `${formatInr(amount)}${merchant ? ` (${merchant})` : ""} ${when} को पहले ही जोड़ा जा चुका है। फिर से जोड़ें? जोड़ने के लिए Save, वही पेमेंट हो तो Discard।`,
      HINGLISH: `${formatInr(amount)}${merchant ? ` (${merchant})` : ""} aap ${when} ko pehle hi add kar chuke ho. Dobara add karein? Save se add hoga, wahi payment hai to Discard.`,
      BENGALI: `${formatInr(amount)}${m} ${when}-এ আগেই যোগ করেছেন। আবার যোগ করবেন?`,
      MARATHI: `${formatInr(amount)}${m} ${when} रोजी आधीच जोडले आहे. पुन्हा जोडायचे?`,
      TELUGU: `${formatInr(amount)}${m} ${when}న ఇప్పటికే జోడించారు. మళ్లీ జోడించాలా?`,
      TAMIL: `${formatInr(amount)}${m} ${when} அன்று ஏற்கனவே சேர்த்துள்ளீர்கள். மீண்டும் சேர்க்கவா?`,
      GUJARATI: `${formatInr(amount)}${m} ${when}ના રોજ પહેલેથી ઉમેર્યું છે. ફરી ઉમેરવું છે?`,
      URDU: `${formatInr(amount)}${m} ${when} کو پہلے ہی شامل کر چکے ہیں۔ دوبارہ شامل کریں؟`,
      KANNADA: `${formatInr(amount)}${m} ${when} ರಂದು ಈಗಾಗಲೇ ಸೇರಿಸಿದ್ದೀರಿ. ಮತ್ತೆ ಸೇರಿಸಬೇಕೆ?`,
      ODIA: `${formatInr(amount)}${m} ${when}ରେ ପୂର୍ବରୁ ଯୋଡ଼ିଛନ୍ତି। ପୁଣି ଯୋଡ଼ିବେ କି?`,
      MALAYALAM: `${formatInr(amount)}${m} ${when}ന് ഇതിനകം ചേർത്തിട്ടുണ്ട്. വീണ്ടും ചേർക്കണോ?`,
    })
  },

  /** A repeating payment's day came. `when` is "today" or "on 8 Dec". */
  recurringDue(language: ReplyLanguage, amount: string, merchant: string | null, when: string) {
    const what = merchant ?? "A repeating payment"
    return pick(language, {
      ENGLISH: `${what} (${formatInr(amount)}) was due ${when}. Did you pay it?`,
      HINDI: `${what} (${formatInr(amount)}) ${when === "today" ? "आज" : when} देय था। क्या आपने भुगतान किया?`,
      HINGLISH: `${what} (${formatInr(amount)}) ${when === "today" ? "aaj" : when} due tha. Pay kar diya?`,
    })
  },

  /** Several came due at once. */
  recurringsDue(language: ReplyLanguage, count: number) {
    return pick(language, {
      ENGLISH: `${count} repeating payments came due. Did you pay them? Paid records one; Not paid skips it this time.`,
      HINDI: `${count} नियमित भुगतान देय हैं। क्या आपने इन्हें भरा?`,
      HINGLISH: `${count} repeating payments due ho gaye. Pay kar diye?`,
    })
  },

  /** In a pasted batch, how many look like payments already saved. */
  repeatsInBatch(language: ReplyLanguage, count: number) {
    return pick(language, {
      ENGLISH: count === 1 ? "One looks already saved, so it's waiting for you: Save or Discard." : `${count} look already saved, so they're waiting for you: Save or Discard.`,
      HINDI: `${count} पहले से सेव लगते हैं: Save या Discard चुनें।`,
      HINGLISH: `${count} pehle se save lagte hain: Save ya Discard chuniye.`,
    })
  },

  alreadyRecorded(language: ReplyLanguage) {
    return pick(language, {
      ENGLISH: "This one is already saved, so I didn't add it again.",
      HINDI: "यह पहले से सेव है, इसलिए दोबारा नहीं जोड़ा।",
      HINGLISH: "Ye pehle se save hai, isliye dobara add nahi kiya.",
      BENGALI: "এটা আগেই সেভ করা আছে, তাই আবার যোগ করিনি।",
      MARATHI: "हे आधीच सेव्ह आहे, म्हणून पुन्हा जोडले नाही.",
      TELUGU: "ఇది ఇప్పటికే సేవ్ అయింది, అందుకే మళ్లీ జోడించలేదు.",
      TAMIL: "இது ஏற்கனவே சேமிக்கப்பட்டுள்ளது, அதனால் மீண்டும் சேர்க்கவில்லை.",
      GUJARATI: "આ પહેલેથી સેવ છે, એટલે ફરી ઉમેર્યું નથી.",
      URDU: "یہ پہلے سے محفوظ ہے، اس لیے دوبارہ شامل نہیں کیا۔",
      KANNADA: "ಇದು ಈಗಾಗಲೇ ಉಳಿಸಲಾಗಿದೆ, ಆದ್ದರಿಂದ ಮತ್ತೆ ಸೇರಿಸಲಿಲ್ಲ.",
      ODIA: "ଏହା ପୂର୍ବରୁ ସେଭ୍ ହୋଇଛି, ତେଣୁ ପୁଣି ଯୋଡ଼ିଲି ନାହିଁ।",
      MALAYALAM: "ഇത് ഇതിനകം സേവ് ചെയ്തതാണ്, അതിനാൽ വീണ്ടും ചേർത്തില്ല.",
    })
  },

  cardPayment(language: ReplyLanguage) {
    return pick(language, {
      ENGLISH: "This looks like a credit-card bill payment, so I didn't record it as spending.",
      HINDI: "यह क्रेडिट कार्ड बिल भुगतान लग रहा है, इसलिए मैंने इसे खर्च में नहीं जोड़ा।",
      HINGLISH: "Ye credit card bill payment lag raha hai, isliye ise kharch mein nahi joda.",
    })
  },

  badDate(language: ReplyLanguage) {
    return pick(language, {
      ENGLISH: "I couldn't work out those dates. Try “this month” or “last 7 days”.",
      HINDI: "तारीख़ समझ नहीं आई। “इस महीने” या “पिछले 7 दिन” लिखकर देखें।",
      HINGLISH: "Date samajh nahi aayi. “this month” ya “last 7 days” try karein.",
    })
  },

  /** The free plan's AI uses are gone for today; what still works without the AI. */
  aiLimit(language: ReplyLanguage, limit: number) {
    return pick(language, {
      ENGLISH: `You've used today's ${limit} free AI messages; they're back at midnight. Until then, quick entries still work: “450 Swiggy”, “/income 120000 salary”, /summary, or paste a bank SMS.`,
      HINDI: `आज के ${limit} मुफ़्त AI मैसेज पूरे हो गए; आधी रात को फिर मिलेंगे। तब तक “450 Swiggy”, /summary या बैंक SMS से काम चलता रहेगा।`,
      HINGLISH: `Aaj ke ${limit} free AI messages ho gaye; raat 12 baje phir milenge. Tab tak “450 Swiggy”, /summary ya bank SMS se kaam chalta rahega.`,
      BENGALI: `আজকের ${limit}টি ফ্রি AI মেসেজ শেষ; মাঝরাতে আবার পাবেন। ততক্ষণ “450 Swiggy”, /summary বা ব্যাংক SMS কাজ করবে।`,
      MARATHI: `आजचे ${limit} मोफत AI मेसेज संपले; मध्यरात्री पुन्हा मिळतील. तोपर्यंत “450 Swiggy”, /summary किंवा बँक SMS चालतील.`,
      TELUGU: `ఈరోజు ${limit} ఉచిత AI సందేశాలు అయిపోయాయి; అర్ధరాత్రి మళ్లీ వస్తాయి. అప్పటి వరకు “450 Swiggy”, /summary లేదా బ్యాంక్ SMS పనిచేస్తాయి.`,
      TAMIL: `இன்றைய ${limit} இலவச AI செய்திகள் முடிந்தன; நள்ளிரவில் மீண்டும் கிடைக்கும். அதுவரை “450 Swiggy”, /summary அல்லது வங்கி SMS வேலை செய்யும்.`,
      GUJARATI: `આજના ${limit} મફત AI મેસેજ પૂરા થયા; મધરાતે ફરી મળશે. ત્યાં સુધી “450 Swiggy”, /summary અથવા બેંક SMS ચાલશે.`,
      URDU: `آج کے ${limit} مفت AI پیغامات ختم ہو گئے؛ آدھی رات کو پھر ملیں گے۔ تب تک “450 Swiggy”، /summary یا بینک SMS کام کریں گے۔`,
      KANNADA: `ಇಂದಿನ ${limit} ಉಚಿತ AI ಸಂದೇಶಗಳು ಮುಗಿದಿವೆ; ಮಧ್ಯರಾತ್ರಿ ಮತ್ತೆ ಸಿಗುತ್ತವೆ. ಅಲ್ಲಿಯವರೆಗೆ “450 Swiggy”, /summary ಅಥವಾ ಬ್ಯಾಂಕ್ SMS ಕೆಲಸ ಮಾಡುತ್ತವೆ.`,
      ODIA: `ଆଜିର ${limit}ଟି ମାଗଣା AI ମେସେଜ୍ ସରିଗଲା; ମଧ୍ୟରାତ୍ରିରେ ପୁଣି ମିଳିବ। ସେପର୍ଯ୍ୟନ୍ତ “450 Swiggy”, /summary କିମ୍ବା ବ୍ୟାଙ୍କ SMS କାମ କରିବ।`,
      MALAYALAM: `ഇന്നത്തെ ${limit} സൗജന്യ AI സന്ദേശങ്ങൾ തീർന്നു; അർദ്ധരാത്രി വീണ്ടും ലഭിക്കും. അതുവരെ “450 Swiggy”, /summary അല്ലെങ്കിൽ ബാങ്ക് SMS പ്രവർത്തിക്കും.`,
    })
  },

  photoLimit(language: ReplyLanguage, limit: number) {
    return pick(language, {
      ENGLISH: `You've read today's ${limit} free photos; more at midnight. You can type it instead, like “450 Swiggy”, or paste the bank SMS.`,
      HINDI: `आज की ${limit} मुफ़्त फ़ोटो हो गईं; आधी रात को और मिलेंगी। अभी “450 Swiggy” लिखें या बैंक SMS पेस्ट करें।`,
      HINGLISH: `Aaj ki ${limit} free photos ho gayi; raat 12 baje aur milengi. Abhi “450 Swiggy” likhiye ya bank SMS paste kariye.`,
    })
  },

  notUnderstood(language: ReplyLanguage) {
    return pick(language, {
      ENGLISH: "I didn't get that. Try “450 Swiggy” or “How much did I spend this month?”",
      HINDI: "मैं समझ नहीं पाया। “450 Swiggy” या “इस महीने कितना खर्च हुआ?” लिखकर देखें।",
      HINGLISH: "Samajh nahi aaya. “450 Swiggy” ya “Is mahine kitna kharch hua?” try karein.",
      BENGALI: "বুঝতে পারিনি। “450 Swiggy” লিখুন বা জিজ্ঞেস করুন “এই মাসে কত খরচ হলো?”",
      MARATHI: "समजले नाही. “450 Swiggy” लिहा किंवा विचारा “या महिन्यात किती खर्च झाला?”",
      TELUGU: "అర్థం కాలేదు. “450 Swiggy” అని రాయండి లేదా “ఈ నెల ఎంత ఖర్చు అయింది?” అని అడగండి.",
      TAMIL: "புரியவில்லை. “450 Swiggy” என்று எழுதுங்கள் அல்லது “இந்த மாதம் எவ்வளவு செலவானது?” என்று கேளுங்கள்.",
      GUJARATI: "સમજાયું નહીં. “450 Swiggy” લખો અથવા પૂછો “આ મહિને કેટલો ખર્ચ થયો?”",
      URDU: "سمجھ نہیں آیا۔ “450 Swiggy” لکھیں یا پوچھیں “اس مہینے کتنا خرچ ہوا؟”",
      KANNADA: "ಅರ್ಥವಾಗಲಿಲ್ಲ. “450 Swiggy” ಎಂದು ಬರೆಯಿರಿ ಅಥವಾ “ಈ ತಿಂಗಳು ಎಷ್ಟು ಖರ್ಚಾಯಿತು?” ಎಂದು ಕೇಳಿ.",
      ODIA: "ବୁଝିପାରିଲି ନାହିଁ। “450 Swiggy” ଲେଖନ୍ତୁ କିମ୍ବା ପଚାରନ୍ତୁ “ଏହି ମାସରେ କେତେ ଖର୍ଚ୍ଚ ହେଲା?”",
      MALAYALAM: "മനസ്സിലായില്ല. “450 Swiggy” എന്ന് എഴുതൂ, അല്ലെങ്കിൽ “ഈ മാസം എത്ര ചെലവായി?” എന്ന് ചോദിക്കൂ.",
    })
  },

  failed(language: ReplyLanguage) {
    return pick(language, {
      ENGLISH: "Something went wrong saving that. Try again in a moment.",
      HINDI: "सेव करने में दिक्कत हुई। थोड़ी देर में फिर कोशिश करें।",
      HINGLISH: "Save karne mein dikkat hui. Thodi der mein phir try karein.",
      BENGALI: "সেভ করতে সমস্যা হয়েছে। একটু পরে আবার চেষ্টা করুন।",
      MARATHI: "सेव्ह करताना अडचण आली. थोड्या वेळाने पुन्हा प्रयत्न करा.",
      TELUGU: "సేవ్ చేయడంలో సమస్య వచ్చింది. కొద్దిసేపటి తర్వాత మళ్లీ ప్రయత్నించండి.",
      TAMIL: "சேமிப்பதில் சிக்கல். சிறிது நேரத்தில் மீண்டும் முயற்சிக்கவும்.",
      GUJARATI: "સેવ કરવામાં તકલીફ થઈ. થોડી વાર પછી ફરી પ્રયાસ કરો.",
      URDU: "محفوظ کرنے میں مسئلہ ہوا۔ تھوڑی دیر میں دوبارہ کوشش کریں۔",
      KANNADA: "ಉಳಿಸುವಲ್ಲಿ ತೊಂದರೆಯಾಯಿತು. ಸ್ವಲ್ಪ ಸಮಯದ ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
      ODIA: "ସେଭ୍ କରିବାରେ ସମସ୍ୟା ହେଲା। କିଛି ସମୟ ପରେ ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।",
      MALAYALAM: "സേവ് ചെയ്യുന്നതിൽ പ്രശ്നം. കുറച്ച് കഴിഞ്ഞ് വീണ്ടും ശ്രമിക്കൂ.",
    })
  },
}
