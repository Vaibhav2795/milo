import { env } from "../../../config/env.js"
import type { Assistant } from "../assistant/assistant.js"
import { DraftConflictError, DraftNotFoundError, InvalidDraftError, type DraftView } from "../assistant/drafts.js"
import type { ReplyLanguage } from "../assistant/language.js"
import { preferencesService, telegramLinkService, userService } from "../index.js"
import { fromTelegram } from "../chat/inbound-message.js"
import { telegramAccountConnectionMessage } from "./telegram-connection.js"
import { parseLinkCommand } from "./telegram.parser.js"
import { ChatMessageRepository } from "./chat-message.repository.js"
import { TelegramClient } from "./telegram.client.js"
import { candidateId, parseCardAction, renderDraft, renderReply } from "./telegram-render.js"
import type { TelegramCallbackQuery, TelegramMessage } from "./telegram.types.js"

/** The part of the assistant Telegram talks to: the same one behind the web chat. */
export type TelegramAssistant = Pick<Assistant, "respond" | "drafts">

/**
 * Milo on Telegram. Messages go through the same assistant as the web chat, so
 * both understand the same things; cards that wait for a decision come with
 * buttons, and a tap confirms, discards or undoes them.
 */
export class TelegramHandler {
  constructor(
    private readonly telegramClient: TelegramClient,
    private readonly chatMessageRepository: ChatMessageRepository,
    /** Built on first use: the assistant's dependencies load asynchronously. */
    private readonly assistant: () => Promise<TelegramAssistant>,
    private readonly webUrl: string = env.MILO_WEB_URL,
  ) {}

  async handleMessage(message: TelegramMessage): Promise<void> {
    // Only private chats are supported.
    if (message.chat.type !== "private") {
      if (message.chat.id) {
        await this.telegramClient.sendMessage(message.chat.id, "Milo currently works only in private chats.")
      }
      return
    }

    // Ignore messages without a Telegram user, and anything that isn't text.
    if (!message.from || !message.text) return

    const linkCommand = parseLinkCommand(message.text)

    if (linkCommand) {
      const reply =
        linkCommand.kind === "invalid"
          ? "That linking code is invalid."
          : await telegramLinkService.replyForChallenge(linkCommand.token, {
              telegramUserId: String(message.from.id),
              telegramUsername: message.from.username,
              firstName: message.from.first_name,
              lastName: message.from.last_name,
            })

      await this.telegramClient.sendMessage(message.chat.id, reply)
      return
    }

    const user = await userService.resolveTelegramUser({
      telegramUserId: String(message.from.id),
      firstName: message.from.first_name,
      lastName: message.from.last_name,
      telegramUsername: message.from.username,
    })

    if (!user) {
      await this.telegramClient.sendMessage(message.chat.id, telegramAccountConnectionMessage(this.webUrl))
      return
    }

    // A duplicate (source, externalMessageId) was already handled: answering again
    // would add the same transaction twice.
    const persisted = await this.chatMessageRepository.createUserMessage({
      userId: user.id,
      externalMessageId: String(message.message_id),
      content: message.text,
    })
    if (!persisted.created) return

    const assistant = await this.assistant()
    const reply = await assistant.respond(user.id, fromTelegram(message))

    await this.chatMessageRepository.createAssistantMessage({
      userId: user.id,
      content: reply.content,
      language: reply.language,
      parts: reply.parts,
    })

    await this.telegramClient.sendMessage(message.chat.id, renderReply(reply.content, reply.parts, this.webUrl))

    // Each card on its own message, so its buttons sit right under it.
    const draftIds = reply.parts.flatMap((part) => (part.type === "drafts" ? part.draftIds : []))
    if (draftIds.length === 0) return
    const views = await assistant.drafts.views(user.id, draftIds)
    for (const id of draftIds) {
      const view = views.get(id)
      if (!view) continue
      const card = renderDraft(view, reply.language, this.webUrl)
      await this.telegramClient.sendMessage(message.chat.id, card.text, card.buttons)
    }
  }

  /** A tap on a card's button: Save, Discard, Undo, Paid / Not paid, or which one. */
  async handleCallback(query: TelegramCallbackQuery): Promise<void> {
    const action = parseCardAction(query.data)
    const card = query.message
    if (!action || !card || card.chat.type !== "private") {
      await this.answer(query.id)
      return
    }

    const user = await userService.resolveTelegramUser({
      telegramUserId: String(query.from.id),
      firstName: query.from.first_name,
      lastName: query.from.last_name,
      telegramUsername: query.from.username,
    })
    if (!user) {
      await this.answer(query.id, "Connect your Milo account first.")
      return
    }

    const { drafts } = await this.assistant()
    let view: DraftView

    try {
      if (action.action === "pick") {
        const current = await drafts.view(user.id, action.draftId)
        const choiceId = candidateId(current, action.index)
        if (!choiceId) {
          await this.answer(query.id)
          return
        }
        view = await drafts.confirm(user.id, action.draftId, { choiceId })
      } else if (action.action === "save") view = await drafts.confirm(user.id, action.draftId)
      else if (action.action === "discard") view = await drafts.discard(user.id, action.draftId)
      else view = await drafts.undo(user.id, action.draftId)
    } catch (error) {
      if (error instanceof DraftNotFoundError) {
        await this.answer(query.id, "That card isn't there any more.")
        return
      }
      if (error instanceof InvalidDraftError) {
        await this.answer(query.id, "Something's missing. Fill it in on Milo.")
        return
      }
      if (!(error instanceof DraftConflictError)) throw error
      // Already decided (another tap, or the web app): show where it stands.
      view = await drafts.view(user.id, action.draftId)
    }

    const language = ((await preferencesService.find(user.id))?.language ?? "ENGLISH") as ReplyLanguage
    const updated = renderDraft(view, language, this.webUrl)
    try {
      await this.telegramClient.editMessageText(card.chat.id, card.message_id, updated.text, updated.buttons)
    } catch {
      // "Message is not modified" (a second tap on a decided card) changes nothing.
    }
    await this.answer(query.id)
  }

  private async answer(id: string, text?: string): Promise<void> {
    try {
      await this.telegramClient.answerCallbackQuery(id, text)
    } catch {
      // An expired tap can't be answered; the card was still updated.
    }
  }
}
