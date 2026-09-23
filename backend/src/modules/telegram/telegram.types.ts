import { z } from "zod"

const telegramUserSchema = z.object({
  id: z.number().int(),
  is_bot: z.boolean(),
  first_name: z.string(),
  last_name: z.string().optional(),
  username: z.string().optional(),
  language_code: z.string().optional(),
})

const telegramChatSchema = z.object({
  id: z.number().int(),
  type: z.enum(["private", "group", "supergroup", "channel"]),
  username: z.string().optional(),
  first_name: z.string().optional(),
  last_name: z.string().optional(),
})

const telegramMessageSchema = z.object({
  message_id: z.number().int(),

  from: telegramUserSchema.optional(),

  chat: telegramChatSchema,

  date: z.number().int(),

  text: z.string().optional(),
})

export const telegramUpdateSchema = z.object({
  update_id: z.number().int(),

  message: telegramMessageSchema.optional(),
})

export type TelegramUpdate = z.infer<typeof telegramUpdateSchema>

export type TelegramMessage = z.infer<typeof telegramMessageSchema>

export type TelegramUser = z.infer<typeof telegramUserSchema>

export type TelegramChat = z.infer<typeof telegramChatSchema>
