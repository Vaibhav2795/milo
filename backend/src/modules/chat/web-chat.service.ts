import type { PrismaClient } from "../../generated/prisma/client.js"
import type { Assistant, Reply, StoredPart } from "../assistant/assistant.js"
import type { PhotoInput } from "../vision/photo-reader.js"
import type { InboundMessage } from "./inbound-message.js"
import type { DraftView } from "../assistant/drafts.js"

/** A card in a reply. Draft cards carry the draft's current state. */
export type PartView =
  | { type: "drafts"; drafts: DraftView[] }
  | Exclude<StoredPart, { type: "drafts" }>

export type WebChatMessageView = {
  id: string
  role: "USER" | "ASSISTANT"
  content: string
  parts: PartView[]
  /** The language of Milo's reply; cards use it for their words. Null on user messages and older replies. */
  language: string | null
  createdAt: Date
}

export type WebConversationView = { id: string; channel: "WEB" }

type Exchange = {
  conversation: WebConversationView
  userMessage: WebChatMessageView
  assistantMessage: WebChatMessageView
}

type StoredMessage = Omit<WebChatMessageView, "parts"> & { parts: unknown }

const messageSelect = { id: true, role: true, content: true, parts: true, language: true, createdAt: true } as const

function isUniqueConstraintError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002"
}

/**
 * Milo in the web app. Each user has one WEB conversation; messages are stored
 * like Telegram's, and replies come from the same pipeline.
 */
export class WebChatService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly assistant: Pick<Assistant, "respond" | "drafts"> & Partial<Pick<Assistant, "readPhoto" | "dueReminders">>,
  ) {}

  /** Users whose due payments are being asked about right now: two page loads at once ask once. */
  private readonly asking = new Set<string>()

  /** Repeating payments whose day came: Milo asks about them in the chat, as a message of its own. */
  private async askAboutDuePayments(userId: string, conversationId: string): Promise<void> {
    const dueReminders = this.assistant.dueReminders
    if (!dueReminders || this.asking.has(userId)) return
    this.asking.add(userId)
    try {
      const reply = await dueReminders.call(this.assistant, userId)
      if (!reply) return
      await this.prisma.chatMessage.create({
        data: {
          userId,
          conversationId,
          source: "WEB",
          role: "ASSISTANT",
          content: reply.content,
          language: reply.language,
          parts: reply.parts,
        },
      })
    } catch {
      // A reminder that fails to appear must not stop the chat from loading.
    } finally {
      this.asking.delete(userId)
    }
  }

  /**
   * A page of the conversation, oldest first. Without `before` it's the latest
   * page; with it, the page just before that message. `hasMore` says whether
   * there is anything older.
   */
  async history(
    userId: string,
    limit: number,
    before?: string,
  ): Promise<{ conversation: WebConversationView | null; messages: WebChatMessageView[]; hasMore: boolean }> {
    const conversation = await this.findConversation(userId)

    if (!conversation) {
      return { conversation: null, messages: [], hasMore: false }
    }

    const view = { id: conversation.id, channel: "WEB" as const }
    if (!before) await this.askAboutDuePayments(userId, conversation.id)
    let olderThan: { createdAt: Date; id: string } | null = null

    if (before) {
      olderThan = await this.prisma.chatMessage.findFirst({
        where: { id: before, userId, conversationId: conversation.id },
        select: { createdAt: true, id: true },
      })
      // Not this user's message, or cleared since: nothing older to show.
      if (!olderThan) return { conversation: view, messages: [], hasMore: false }
    }

    const rows = await this.prisma.chatMessage.findMany({
      where: {
        userId,
        conversationId: conversation.id,
        ...(olderThan && {
          OR: [
            { createdAt: { lt: olderThan.createdAt } },
            { createdAt: olderThan.createdAt, id: { lt: olderThan.id } },
          ],
        }),
      },
      // The id breaks ties, so a page never repeats or skips a message.
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      select: messageSelect,
    })

    const page = rows.slice(0, limit).reverse()
    return {
      conversation: view,
      messages: await this.withParts(userId, page),
      hasMore: rows.length > limit,
    }
  }

  /**
   * Empties the web chat. Only the messages go: transactions, budgets, goals and
   * everything else Milo saved stay, and so do Telegram messages.
   */
  async clear(userId: string): Promise<{ cleared: number }> {
    const conversation = await this.findConversation(userId)
    if (!conversation) return { cleared: 0 }
    const { count } = await this.prisma.chatMessage.deleteMany({
      where: { userId, conversationId: conversation.id },
    })
    return { cleared: count }
  }

  /**
   * `clientMessageId` makes retries safe: sending the same id again returns the
   * reply already given instead of running the message (and any transaction it
   * creates) a second time.
   */
  async send(userId: string, content: string, clientMessageId?: string): Promise<Exchange> {
    return this.exchange(userId, { content }, clientMessageId, (message) => this.assistant.respond(userId, message))
  }

  /**
   * A photo of a receipt or a UPI screen, with an optional caption. The user's
   * message keeps a small thumbnail (not the photo) so the chat can show it.
   */
  async sendPhoto(
    userId: string,
    input: { photo: PhotoInput; thumb: string; caption: string },
    clientMessageId?: string,
  ): Promise<Exchange> {
    const readPhoto = this.assistant.readPhoto
    if (!readPhoto) throw new Error("Photos aren't available")
    return this.exchange(userId, { content: input.caption, parts: [{ type: "image", thumb: input.thumb }] }, clientMessageId, (message) =>
      readPhoto.call(this.assistant, userId, message, input.photo),
    )
  }

  private async exchange(
    userId: string,
    sent: { content: string; parts?: StoredPart[] },
    clientMessageId: string | undefined,
    respond: (message: InboundMessage) => Promise<Reply>,
  ): Promise<Exchange> {
    const content = sent.content
    const conversation =
      (await this.findConversation(userId)) ??
      (await this.prisma.conversation.create({
        data: { userId, channel: "WEB" },
        select: { id: true },
      }))

    // Namespaced by user, so one user's ids can never collide with another's.
    const externalMessageId = clientMessageId ? `${userId}:${clientMessageId}` : undefined
    let userMessage: StoredMessage

    try {
      userMessage = await this.prisma.chatMessage.create({
        data: {
          userId,
          conversationId: conversation.id,
          source: "WEB",
          role: "USER",
          content,
          externalMessageId,
          ...(sent.parts && { parts: sent.parts }),
        },
        select: messageSelect,
      })
    } catch (error) {
      if (!externalMessageId || !isUniqueConstraintError(error)) throw error
      const existing = await this.prisma.chatMessage.findUnique({
        where: { source_externalMessageId: { source: "WEB", externalMessageId } },
        select: messageSelect,
      })
      if (!existing) throw error
      // Its reply is the first assistant message before the user's next message.
      const nextUserMessage = await this.prisma.chatMessage.findFirst({
        where: {
          userId,
          conversationId: conversation.id,
          role: "USER",
          createdAt: { gt: existing.createdAt },
        },
        orderBy: { createdAt: "asc" },
        select: { createdAt: true },
      })
      const answered = await this.prisma.chatMessage.findFirst({
        where: {
          userId,
          conversationId: conversation.id,
          role: "ASSISTANT",
          createdAt: nextUserMessage
            ? { gte: existing.createdAt, lt: nextUserMessage.createdAt }
            : { gte: existing.createdAt },
        },
        orderBy: { createdAt: "asc" },
        select: messageSelect,
      })
      if (answered) {
        const [user, assistant] = await this.withParts(userId, [existing, answered])
        return {
          conversation: { id: conversation.id, channel: "WEB" },
          userMessage: user!,
          assistantMessage: assistant!,
        }
      }
      // Saved but never answered (the first attempt failed): answer it now.
      userMessage = existing
    }

    const reply = await respond({
      channel: "WEB",
      chatKey: `web:${conversation.id}`,
      messageId: userMessage.id,
      text: content,
      sentAt: userMessage.createdAt,
    })

    const assistantMessage = await this.prisma.chatMessage.create({
      data: {
        userId,
        conversationId: conversation.id,
        source: "WEB",
        role: "ASSISTANT",
        content: reply.content,
        language: reply.language,
        ...(reply.parts.length > 0 && { parts: reply.parts }),
      },
      select: messageSelect,
    })

    await this.prisma.conversation.update({
      where: { id: conversation.id },
      data: { updatedAt: new Date() },
    })

    const [user, assistant] = await this.withParts(userId, [userMessage, assistantMessage])
    return {
      conversation: { id: conversation.id, channel: "WEB" },
      userMessage: user!,
      assistantMessage: assistant!,
    }
  }

  /** Resolves stored draft ids to the drafts' current state (confirmed, undone, …). */
  private async withParts(userId: string, messages: StoredMessage[]): Promise<WebChatMessageView[]> {
    const stored = messages.map((message) => (Array.isArray(message.parts) ? (message.parts as StoredPart[]) : []))
    const ids = stored.flatMap((parts) => parts.flatMap((part) => (part.type === "drafts" ? part.draftIds : [])))
    const drafts = await this.assistant.drafts.views(userId, ids)

    return messages.map((message, index) => ({
      ...message,
      parts: stored[index]!.map((part): PartView =>
        part.type === "drafts"
          ? { type: "drafts", drafts: part.draftIds.flatMap((id) => drafts.get(id) ?? []) }
          : part,
      ),
    }))
  }

  private findConversation(userId: string) {
    return this.prisma.conversation.findFirst({
      where: { userId, channel: "WEB" },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    })
  }
}
