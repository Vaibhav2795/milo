import dotenv from "dotenv"
import { z } from "zod"

dotenv.config({
  quiet:
    process.env.NODE_ENV === "test" ||
    process.env.DOTENV_CONFIG_QUIET === "true",
})

const optionalSecret = z
  .string()
  .optional()
  .transform((value) => {
    const trimmed = value?.trim()
    return trimmed ? trimmed : undefined
  })

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),

  TELEGRAM_BOT_TOKEN: z.string().min(1),
  TELEGRAM_WEBHOOK_SECRET: z.string().min(1),
  TELEGRAM_WEBHOOK_URL: z.string().url(),

  AI_PROVIDER: z
    .enum(["openai", "deepseek", "gemini", "ollama", "isoquant"])
    .optional(),

  OPENAI_API_KEY: optionalSecret,
  OPENAI_MODEL: z.string().min(1).default("gpt-4o-mini"),

  DEEPSEEK_API_KEY: optionalSecret,
  DEEPSEEK_MODEL: z.string().min(1).default("deepseek-chat"),

  GEMINI_API_KEY: optionalSecret,
  GEMINI_MODEL: z.string().min(1).default("gemini-3.1-flash-lite"),

  ISOQUANT_API_KEY: optionalSecret,
  ISOQUANT_MODEL: z.string().min(1).default("glm-5.3-flash"),

  // Photos of receipts and UPI screenshots are read with Gemini (GEMINI_API_KEY). Defaults to gemini-3.1-flash-lite.
  PHOTO_MODEL: optionalSecret,

  // Voice notes: speech-to-text provider. Unset means no microphone in the app.
  STT_PROVIDER: z.enum(["sarvam", "groq", "openai"]).optional(),
  STT_MODEL: optionalSecret,
  SARVAM_API_KEY: optionalSecret,
  GROQ_API_KEY: optionalSecret,

  OLLAMA_BASE_URL: z.string().min(1).default("http://localhost:11434"),
  OLLAMA_MODEL: optionalSecret,

  PORT: z.coerce.number().int().positive().default(4000),

  AUTH_SESSION_TTL_DAYS: z.coerce.number().int().positive().default(30),
  TELEGRAM_LINK_TTL_MINUTES: z.coerce.number().int().positive().default(10),
  MILO_WEB_URL: z.string().url().default("http://localhost:3000"),

  GOOGLE_CLIENT_ID: optionalSecret,
  GOOGLE_CLIENT_SECRET: optionalSecret,
  GOOGLE_REDIRECT_URI: z.string().url().optional(),
  GOOGLE_AUTH_SUCCESS_REDIRECT: z.string().url().optional(),

  // The free plan's daily allowance (in the user's own day). PRO has none.
  FREE_DAILY_AI_USES: z.coerce.number().int().min(0).default(10),
  FREE_DAILY_PHOTOS: z.coerce.number().int().min(0).default(2),
  // Comma-separated emails that can open the admin page (AI spend, plans).
  ADMIN_EMAILS: z
    .string()
    .optional()
    .transform((value) =>
      (value ?? "")
        .split(",")
        .map((email) => email.trim().toLowerCase())
        .filter(Boolean),
    ),
  // Price overrides as JSON, per model (see modules/usage/ai-prices.ts).
  AI_PRICES: optionalSecret,
  // For showing AI spend in rupees as well as dollars.
  USD_TO_INR: z.coerce.number().positive().default(88),

  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
})

const parsed = envSchema.safeParse(process.env)

if (!parsed.success) {
  console.error("Invalid environment configuration:")
  console.error(parsed.error.flatten().fieldErrors)
  process.exit(1)
}

if (
  parsed.data.NODE_ENV !== "development" &&
  !parsed.data.TELEGRAM_WEBHOOK_URL.startsWith("https://")
) {
  console.error("TELEGRAM_WEBHOOK_URL must use HTTPS outside development.")
  process.exit(1)
}

export const env = parsed.data
