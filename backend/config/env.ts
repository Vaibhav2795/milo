import dotenv from "dotenv"
import { z } from "zod"

dotenv.config({
  quiet: process.env.NODE_ENV === "test" || process.env.DOTENV_CONFIG_QUIET === "true",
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

  AI_PROVIDER: z.enum(["openai", "deepseek", "gemini", "ollama"]).optional(),

  OPENAI_API_KEY: optionalSecret,
  OPENAI_MODEL: z.string().min(1).default("gpt-4o-mini"),

  DEEPSEEK_API_KEY: optionalSecret,
  DEEPSEEK_MODEL: z.string().min(1).default("deepseek-chat"),

  GEMINI_API_KEY: optionalSecret,
  GEMINI_MODEL: z.string().min(1).default("gemini-3.1-flash-lite"),

  OLLAMA_BASE_URL: z.string().min(1).default("http://localhost:11434"),
  OLLAMA_MODEL: optionalSecret,

  PORT: z.coerce.number().int().positive().default(4000),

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
