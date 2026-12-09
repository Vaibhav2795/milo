import { describe, expect, it, vi } from "vitest"

import { Assistant, AUTO_SAVE_LIMIT } from "../src/modules/assistant/assistant.js"
import type {
  AssistantDeps,
  BudgetRecord,
  GoalRecord,
  RecurringRecord,
  RuleRecord,
  TransactionRecord,
} from "../src/modules/assistant/deps.js"
import { ChooseOneError, DraftConflictError, InvalidDraftError } from "../src/modules/assistant/drafts.js"
import { detectLanguage } from "../src/modules/assistant/language.js"
import { quickBudget, quickCategory, quickParse, quickTopic } from "../src/modules/assistant/quick-parse.js"
import { formatInr } from "../src/modules/assistant/replies.js"
import { parseUnderstanding, type Understanding } from "../src/modules/assistant/understand.js"
import type { InboundMessage } from "../src/modules/chat/inbound-message.js"

const USER = "user-1"
const SENT_AT = new Date("2026-12-07T09:30:00.000Z")

const CATEGORIES: Record<string, { id: string; name: string }> = {
  food: { id: "cat-food", name: "Food" },
  shopping: { id: "cat-shopping", name: "Shopping" },
  other: { id: "cat-other", name: "Other" },
  salary: { id: "cat-salary", name: "Salary" },
}

function categoryFor(merchant: string | null) {
  if (!merchant) return CATEGORIES.other!
  return /swiggy|zomato|chai|blinkit/i.test(merchant) ? CATEGORIES.food! : CATEGORIES.other!
}

/** In-memory stand-ins for the database and services. */
function setup(understanding?: Partial<Understanding> | null) {
  const drafts = new Map<string, Record<string, unknown>>()
  const transactions = new Map<string, TransactionRecord>()
  const budgets = new Map<string, BudgetRecord>()
  /** Categories the user made. */
  const own = new Map<string, { id: string; name: string; userId: string; glyph: string; tone: string }>()
  const goals = new Map<string, GoalRecord & { savings: Map<string, number> }>()
  const recurring = new Map<string, RecurringRecord>()
  const rules = new Map<string, RuleRecord>()
  let n = 0
  const category = (id: string | null) => Object.values(CATEGORIES).find((c) => c.id === id) ?? null
  const goalView = (goal: GoalRecord & { savings: Map<string, number> }): GoalRecord => {
    const saved = [...goal.savings.values()].reduce((a, b) => a + b, 0)
    return { ...goal, contributedAmount: String(saved), progressPercentage: Math.round((saved / Number(goal.targetAmount)) * 100) }
  }

  const prisma = {
    chatDraft: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const row = { id: `draft-${++n}`, transactionId: null, resolvedAt: null, ...data }
        drafts.set(row.id, row)
        return row
      }),
      findMany: vi.fn(async ({ where }: { where: { id?: { in: string[] }; kind?: string; status?: string } }) =>
        where.id
          ? where.id.in.flatMap((id) => drafts.get(id) ?? [])
          : [...drafts.values()].filter((row) => row.kind === where.kind && row.status === where.status),
      ),
      findFirst: vi.fn(async ({ where }: { where: { id: string; userId: string } }) => {
        const row = drafts.get(where.id)
        return row && row.userId === where.userId ? { ...row } : null
      }),
      updateMany: vi.fn(async ({ where, data }: { where: { id: string; status: string }; data: object }) => {
        const row = drafts.get(where.id)
        if (!row || row.status !== where.status) return { count: 0 }
        Object.assign(row, data)
        return { count: 1 }
      }),
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: object }) => {
        const row = drafts.get(where.id)!
        Object.assign(row, data)
        return { ...row }
      }),
    },
  }

  const understand = vi.fn(async () =>
    understanding === null
      ? null
      : ({
          language: "ENGLISH",
          english: "",
          kind: "chat",
          about: "transaction",
          confidence: "high",
          transactions: [],
          reply: null,
          ...understanding,
        } as Understanding),
  )

  const deps: AssistantDeps = {
    prisma: prisma as never,
    understander: understanding === undefined ? null : ({ understand } as never),
    transactions: {
      create: vi.fn(async (input) => {
        const record: TransactionRecord = {
          id: `tx-${++n}`,
          type: input.type,
          amount: String(input.amount),
          merchant: input.merchant ?? null,
          transactionDate: input.transactionDate ?? SENT_AT,
          category: Object.values(CATEGORIES).find((c) => c.id === input.categoryId) ?? null,
        }
        transactions.set(record.id, record)
        return record
      }),
      update: vi.fn(async (_userId, id, input) => {
        const record = transactions.get(id)
        if (!record) return null
        Object.assign(record, input.amount ? { amount: String(input.amount) } : {})
        if (input.categoryId !== undefined) record.category = category(input.categoryId)
        return record
      }),
      delete: vi.fn(async (_userId, id) => transactions.delete(id)),
      query: vi.fn(async (input) => {
        const items = [...transactions.values()].filter(
          (t) =>
            (!input.merchant || t.merchant?.toLowerCase().includes(input.merchant.toLowerCase())) &&
            (!input.categoryId || t.category?.id === input.categoryId),
        )
        const offset = input.offset ?? 0
        const limited = items.slice(offset, offset + (input.limit ?? 10))
        return { items: limited, total: items.length, hasMore: offset + limited.length < items.length }
      }),
      hasBankReference: vi.fn(async () => false),
      findRepeat: vi.fn(async (): Promise<TransactionRecord | null> => null),
      byIds: vi.fn(async (_userId: string, ids: string[]) => ids.flatMap((id) => transactions.get(id) ?? [])),
    },
    categories: {
      categorize: vi.fn(async (_userId, merchant) => ({ merchant, category: categoryFor(merchant) })),
      byId: vi.fn(async (_userId: string, id: string) => [...Object.values(CATEGORIES), ...own.values()].find((c) => c.id === id) ?? null),
      byName: vi.fn(
        async (_userId: string, name: string) =>
          CATEGORIES[name.toLowerCase()] ?? [...own.values()].find((c) => c.name.toLowerCase() === name.toLowerCase()) ?? null,
      ),
      list: vi.fn(async () => [...Object.values(CATEGORIES).map((c) => ({ ...c, userId: null })), ...own.values()]),
      create: vi.fn(async (userId: string, name: string) => {
        const made = { id: `cat-own-${own.size + 1}`, name, userId, glyph: "heart", tone: "teal" }
        own.set(made.id, made)
        return made
      }),
      remove: vi.fn(async (_userId: string, id: string) => {
        own.delete(id)
      }),
    },
    summary: vi.fn(async () => ({ income: "50000", expenses: "12000", transfers: "0", netSavings: "38000" })),
    categoryTotals: vi.fn(async () => [
      { categoryName: "Shopping", amount: "2000" },
      { categoryName: "Food", amount: "10000" },
      { categoryName: "Bills", amount: "0" },
    ]),
    timeZone: vi.fn(async () => "Asia/Kolkata"),
    budgets: {
      list: vi.fn(async () => [...budgets.values()].map((b) => ({ ...b }))),
      create: vi.fn(async ({ categoryId, amount }) => {
        const budget: BudgetRecord = { id: `budget-${++n}`, category: category(categoryId)!, amount, spent: "0", percentage: 0, isOverBudget: false }
        budgets.set(budget.id, budget)
        return { ...budget }
      }),
      update: vi.fn(async (_userId, id, amount) => {
        const budget = budgets.get(id)
        if (!budget) return null
        budget.amount = amount
        return { ...budget }
      }),
      delete: vi.fn(async (_userId, id) => budgets.delete(id)),
    },
    goals: {
      list: vi.fn(async () => [...goals.values()].map(goalView)),
      get: vi.fn(async (_userId, id) => (goals.has(id) ? goalView(goals.get(id)!) : null)),
      create: vi.fn(async ({ name, targetAmount, targetDate }) => {
        const id = `goal-${++n}`
        goals.set(id, { id, name, targetAmount, targetDate, status: "ACTIVE", contributedAmount: "0", progressPercentage: 0, savings: new Map() })
        return { id }
      }),
      update: vi.fn(async (_userId, id, input) => {
        const goal = goals.get(id)
        if (!goal) return null
        Object.assign(goal, input)
        return goal
      }),
      delete: vi.fn(async (_userId, id) => goals.delete(id)),
      addSaving: vi.fn(async ({ goalId, amount }) => {
        const goal = goals.get(goalId)
        if (!goal) return null
        const id = `saving-${++n}`
        goal.savings.set(id, Number(amount))
        return { id }
      }),
      removeSaving: vi.fn(async (_userId, goalId, savingId) => goals.get(goalId)?.savings.delete(savingId) ?? false),
    },
    recurring: {
      list: vi.fn(async () => [...recurring.values()].map((r) => ({ ...r }))),
      create: vi.fn(async (input) => {
        const record: RecurringRecord = {
          id: `rec-${++n}`,
          type: input.type,
          amount: input.amount,
          merchant: input.merchant,
          frequency: input.frequency,
          nextRunDate: input.nextRunDate,
          endDate: input.endDate ?? null,
          isActive: true,
          category: category(input.categoryId),
        }
        recurring.set(record.id, record)
        return { ...record }
      }),
      update: vi.fn(async (_userId, id, input) => {
        const record = recurring.get(id)
        if (!record) return null
        Object.assign(record, input)
        return { ...record }
      }),
      delete: vi.fn(async (_userId, id) => recurring.delete(id)),
    },
    rules: {
      list: vi.fn(async () => [...rules.values()]),
      set: vi.fn(async ({ merchant, categoryId }) => {
        const rule = { canonicalMerchant: merchant, category: category(categoryId)! }
        rules.set(merchant.toLowerCase(), rule)
        return rule
      }),
      delete: vi.fn(async (_userId, merchant) => rules.delete(merchant.toLowerCase())),
    },
    insights: vi.fn(async () => [{ type: "TIP", title: "Food is up", description: "You spent more on food this week." }]),
  }

  const assistant = new Assistant(deps)
  const message = (text: string): InboundMessage => ({
    channel: "WEB",
    chatKey: "web:conv-1",
    messageId: "msg-1",
    text,
    sentAt: SENT_AT,
  })
  const send = (text: string) => assistant.respond(USER, message(text))
  const firstDraftId = (reply: Awaited<ReturnType<typeof send>>) => {
    const part = reply.parts.find((p) => p.type === "drafts")
    return part && part.type === "drafts" ? part.draftIds[0]! : ""
  }

  const photo = (caption = "") => assistant.readPhoto(USER, message(caption), { data: Buffer.from("x"), mimeType: "image/jpeg" })

  return { assistant, deps, understand, drafts, transactions, budgets, goals, recurring, rules, own, send, photo, firstDraftId }
}

describe("detectLanguage", () => {
  it.each([
    ["450 swiggy", "ENGLISH"],
    ["How much did I spend this month?", "ENGLISH"],
    ["swiggy pe 500 kharch kiye", "HINGLISH"],
    ["is mahine kitna kharch hua", "HINGLISH"],
    ["स्विगी पर 500 खर्च किए", "HINDI"],
  ])("%s → %s", (text, language) => {
    expect(detectLanguage(text)).toBe(language)
  })
})

describe("quickParse", () => {
  it.each([
    ["450 swiggy", { type: "EXPENSE", amount: "450", merchant: "Swiggy" }],
    ["Swiggy 450", { type: "EXPENSE", amount: "450", merchant: "Swiggy" }],
    ["chai 20", { type: "EXPENSE", amount: "20", merchant: "Chai" }],
    ["spent 1,200 on petrol", { type: "EXPENSE", amount: "1200", merchant: "Petrol" }],
    ["paid ₹5k for big bazaar", { type: "EXPENSE", amount: "5000", merchant: "Big Bazaar" }],
    ["got 2.1 lakh from salary", { type: "INCOME", amount: "210000", merchant: "Salary" }],
    ["salary 50000", { type: "INCOME", amount: "50000", merchant: "Salary" }],
    ["sent 10k to mom", { type: "TRANSFER", amount: "10000", merchant: "Mom" }],
    ["swiggy pe 500", { type: "EXPENSE", amount: "500", merchant: "Swiggy" }],
    ["zomato mein 300 kharch kiye", { type: "EXPENSE", amount: "300", merchant: "Zomato" }],
    ["add salary as 152000", { type: "INCOME", amount: "152000", merchant: "Salary" }],
    ["add salary 1.52 lakh", { type: "INCOME", amount: "152000", merchant: "Salary" }],
    ["Add my bonus of 20k", { type: "INCOME", amount: "20000", merchant: "Bonus" }],
    ["add 152000 as salary", { type: "INCOME", amount: "152000", merchant: "Salary" }],
    ["log rent 18000", { type: "EXPENSE", amount: "18000", merchant: "Rent" }],
    ["add 450 swiggy", { type: "EXPENSE", amount: "450", merchant: "Swiggy" }],
  ])("reads %s", (text, expected) => {
    expect(quickParse(text)).toMatchObject(expected)
  })

  it("reads yesterday and today", () => {
    expect(quickParse("450 swiggy yesterday")).toMatchObject({ merchant: "Swiggy", day: "yesterday" })
    expect(quickParse("450 swiggy today")?.day).toBe("today")
  })

  it.each([
    "how much on swiggy?",
    "show my food 500",
    "food budget 10000",
    "netflix 649 monthly",
    "swiggy 450 and uber 200",
    "spent 450",
    "450",
    "swiggy 500 kal",
    "delete swiggy 450",
    "I had a great day",
    "add 20k to my bike goal",
    "add goal bike 80000",
    "salary as 152000",
    "put 5000 in savings",
  ])("leaves %s to the AI", (text) => {
    expect(quickParse(text)).toBeNull()
  })
})

describe("quickBudget and quickTopic", () => {
  it.each([
    ["food budget 10000", { category: "food", amount: "10000" }],
    ["set my food budget to 10k", { category: "food", amount: "10000" }],
    ["budget for travel 5000", { category: "travel", amount: "5000" }],
  ])("reads %s", (text, expected) => {
    expect(quickBudget(text)).toEqual(expected)
  })

  it("leaves budget questions alone", () => {
    expect(quickBudget("how much is left in my food budget?")).toBeNull()
  })

  it.each([
    ["goals", "goals"],
    ["show my budgets", "budgets"],
    ["Subscriptions?", "recurring"],
    ["show all my transactions", "transactions"],
    ["how's my month", "summary"],
    ["merchant rules", "rules"],
  ])("answers %s without the AI", (text, topic) => {
    expect(quickTopic(text)).toBe(topic)
  })

  it("ignores longer questions", () => {
    expect(quickTopic("which goals am I behind on")).toBeNull()
  })
})

describe("formatInr", () => {
  it("puts the sign before the rupee symbol and groups the Indian way", () => {
    expect(formatInr("-1700")).toBe("-₹1,700")
    expect(formatInr("1234567.5")).toBe("₹12,34,567.50")
    expect(formatInr("450.00")).toBe("₹450")
  })
})

describe("parseUnderstanding", () => {
  it("accepts fenced JSON and converts shorthand amounts", () => {
    const result = parseUnderstanding(
      '```json\n{"language":"HINGLISH","english":"Spent 10000 on rent","kind":"add","confidence":"high","transactions":[{"type":"EXPENSE","amount":"10k","merchant":"Rent","date":null,"note":null}]}\n```',
    )
    expect(result?.transactions[0]).toMatchObject({ amount: "10000", merchant: "Rent", date: null })
  })

  it("treats an unknown confidence as low and a bad date as none", () => {
    const result = parseUnderstanding(
      '{"language":"ENGLISH","english":"x","kind":"add","confidence":"maybe","transactions":[{"type":"EXPENSE","amount":"5","merchant":"A","date":"kal"}]}',
    )
    expect(result?.confidence).toBe("low")
    expect(result?.transactions[0]?.date).toBeNull()
  })

  it("rejects what isn't JSON or has no kind", () => {
    expect(parseUnderstanding("sure! here you go")).toBeNull()
    expect(parseUnderstanding('{"language":"ENGLISH"}')).toBeNull()
  })
})

describe("Assistant.respond", () => {
  it("saves a simple message without calling the AI", async () => {
    const { send, understand, transactions } = setup({ kind: "chat" })
    const reply = await send("450 swiggy")

    expect(understand).not.toHaveBeenCalled()
    expect(reply.route).toBe("quick")
    expect(reply.content).toBe("Saved ₹450 at Swiggy.")
    expect([...transactions.values()]).toEqual([
      expect.objectContaining({ amount: "450", merchant: "Swiggy", category: CATEGORIES.food }),
    ])
  })

  it("replies in Hinglish to a Hinglish message", async () => {
    const { send } = setup()
    expect((await send("swiggy pe 500")).content).toBe("₹500 Swiggy mein add kar diya.")
  })

  it("dates 'yesterday' a day back", async () => {
    const { send, transactions } = setup()
    await send("450 swiggy yesterday")
    expect([...transactions.values()][0]?.transactionDate.toISOString()).toBe("2026-12-06T09:30:00.000Z")
  })

  it("asks before saving a large amount, even when the message is clear", async () => {
    const { send, transactions, drafts, firstDraftId } = setup()
    const reply = await send(`spent ${AUTO_SAVE_LIMIT + 1} on laptop`)

    expect(transactions.size).toBe(0)
    expect(drafts.get(firstDraftId(reply))?.status).toBe("PROPOSED")
    expect(reply.content).toMatch(/Is this right/)
  })

  it("picks the category again when a card is switched to income", async () => {
    const { send, deps, assistant, firstDraftId } = setup()
    const reply = await send(`spent ${AUTO_SAVE_LIMIT + 1} on laptop`)
    await assistant.drafts.confirm(USER, firstDraftId(reply), { changes: { type: "INCOME" } })
    expect(deps.categories.categorize).toHaveBeenLastCalledWith(USER, expect.anything(), "INCOME")
  })

  it("makes exactly one AI call and saves when the AI is confident", async () => {
    const { send, understand, transactions } = setup({
      kind: "add",
      language: "HINDI",
      english: "Spent 500 on Swiggy",
      transactions: [{ type: "EXPENSE", amount: "500", merchant: "Swiggy", date: null, note: null }],
    })
    const reply = await send("स्विगी पर 500 खर्च किए")

    expect(understand).toHaveBeenCalledTimes(1)
    expect(understand).toHaveBeenCalledWith("स्विगी पर 500 खर्च किए", "2026-12-07")
    expect(transactions.size).toBe(1)
    expect(reply.content).toBe("₹500 Swiggy में जोड़ दिया।")
  })

  it("shows a confirm card when the AI isn't sure", async () => {
    const { send, transactions, drafts, firstDraftId } = setup({
      kind: "add",
      confidence: "low",
      english: "Spent 500 at Swiggy (date unclear)",
      transactions: [{ type: "EXPENSE", amount: "500", merchant: "Swiggy", date: null, note: null }],
    })
    const reply = await send("kal swiggy wale ko 500 diye the")

    expect(transactions.size).toBe(0)
    const draft = drafts.get(firstDraftId(reply))!
    expect(draft.status).toBe("PROPOSED")
    expect(draft.payload).toMatchObject({ english: "Spent 500 at Swiggy (date unclear)" })
  })

  it("asks when the merchant or amount is missing", async () => {
    const { send, transactions } = setup({
      kind: "add",
      transactions: [{ type: "EXPENSE", amount: null, merchant: "Uber", date: null, note: null }],
    })
    await send("uber ka paisa diya")
    expect(transactions.size).toBe(0)
  })

  it("saves several transactions from one message", async () => {
    const { send, transactions } = setup({
      kind: "add",
      transactions: [
        { type: "EXPENSE", amount: "200", merchant: "Chai", date: null, note: null },
        { type: "EXPENSE", amount: "350", merchant: "Lunch", date: "2026-12-05", note: null },
      ],
    })
    const reply = await send("spent 200 on chai and 350 on lunch on friday")

    expect(reply.content).toBe("Saved 2 transactions.")
    expect([...transactions.values()].map((t) => t.transactionDate.toISOString())).toEqual([
      SENT_AT.toISOString(),
      "2026-12-05T12:00:00.000Z",
    ])
  })

  it("answers a summary question with a card built from the database", async () => {
    const { send } = setup({ kind: "ask", question: { topic: "summary" } as never })
    const reply = await send("how is my month going?")
    expect(reply.parts).toEqual([
      {
        type: "summary",
        year: 2026,
        month: 12,
        income: "50000",
        expenses: "12000",
        transfers: "0",
        netSavings: "38000",
        // Biggest first; categories with nothing spent are left out.
        categories: [
          { name: "Food", amount: "10000" },
          { name: "Shopping", amount: "2000" },
        ],
      },
    ])
  })

  it("answers /transactions with a list card", async () => {
    const { send } = setup()
    await send("450 swiggy")
    const reply = await send("/transactions")
    expect(reply.route).toBe("command")
    expect(reply.parts[0]).toMatchObject({ type: "transactions", total: 1, items: [{ merchant: "Swiggy" }] })
  })

  it("always asks before an edit, listing the matches", async () => {
    const { send, drafts, firstDraftId, assistant } = setup({
      kind: "edit",
      target: { merchant: "Swiggy", amount: null, date: null, latest: false },
      changes: { type: null, amount: "500", merchant: null, category: "shopping", date: null },
    })
    await send("450 swiggy")
    const reply = await send("change my swiggy one to 500 shopping")
    const draft = drafts.get(firstDraftId(reply))!

    expect(reply.content).toBe("Here's the change. Confirm to apply it.")
    expect(draft).toMatchObject({ kind: "UPDATE_TRANSACTION", status: "PROPOSED" })
    expect(draft.payload).toMatchObject({ changes: { amount: "500", categoryId: "cat-shopping", category: "Shopping" } })

    const confirmed = await assistant.drafts.confirm(USER, firstDraftId(reply))
    expect((confirmed.candidates as { amount: string }[])[0]?.amount).toBe("500")
  })

  it("asks which one when several transactions match a delete", async () => {
    const { send, assistant, firstDraftId, transactions } = setup({
      kind: "delete",
      target: { merchant: "Swiggy", amount: null, date: null, latest: false },
    })
    await send("450 swiggy")
    await send("200 swiggy")
    const reply = await send("delete my swiggy transaction")
    const id = firstDraftId(reply)

    expect(reply.content).toBe("A few transactions match. Which one?")
    await expect(assistant.drafts.confirm(USER, id)).rejects.toBeInstanceOf(ChooseOneError)
    // A failed confirm leaves the card usable.
    const chosen = [...transactions.keys()][1]!
    const done = await assistant.drafts.confirm(USER, id, { transactionId: chosen })
    expect(done.status).toBe("CONFIRMED")
    expect(transactions.has(chosen)).toBe(false)
    expect(transactions.size).toBe(1)
  })

  describe("an edit that doesn't say what to change", () => {
    const salary = (id: string, merchant: string, day: string): TransactionRecord => ({
      id,
      type: "INCOME",
      amount: "152000",
      merchant,
      transactionDate: new Date(`${day}T06:30:00Z`),
      category: CATEGORIES.salary!,
    })

    it("lists the matches and asks what to change, without a card that would change nothing", async () => {
      const { send, transactions, drafts } = setup({
        kind: "edit",
        about: "transaction",
        target: { merchant: "Salary", amount: null, date: null, latest: false },
      })
      transactions.set("s1", salary("s1", "Salary", "2026-12-01"))
      transactions.set("s2", salary("s2", "Salary", "2026-11-01"))

      const reply = await send("salary edit karna tha")

      expect(reply.content).toBe("Tap the one to change and edit it, or tell me, like “make salary 160000”.")
      expect(reply.parts).toEqual([
        { type: "transactions", items: [expect.objectContaining({ id: "s1" }), expect.objectContaining({ id: "s2" })], total: 2, hasMore: false },
      ])
      expect(drafts.size).toBe(0)
    })

    it("finds them by category when no merchant has that name", async () => {
      const { send, transactions } = setup({
        kind: "edit",
        about: "transaction",
        target: { merchant: "salary", amount: null, date: null, latest: false },
      })
      transactions.set("s1", salary("s1", "Acme Corp", "2026-12-01"))

      const reply = await send("salary edit karna hai")

      expect(reply.parts).toEqual([
        { type: "transactions", items: [expect.objectContaining({ id: "s1", merchant: "Acme Corp" })], total: 1, hasMore: false },
      ])
    })

    it("still makes a confirm card once the change is said", async () => {
      const { send, transactions, firstDraftId, assistant } = setup({
        kind: "edit",
        about: "transaction",
        target: { merchant: "salary", amount: null, date: null, latest: false },
        changes: { type: null, amount: "160000", merchant: null, category: null, date: null },
      })
      transactions.set("s1", salary("s1", "Salary", "2026-12-01"))

      const reply = await send("salary 160000 kar do")
      const card = await assistant.drafts.view(USER, firstDraftId(reply))

      expect(card.kind).toBe("UPDATE_TRANSACTION")
      expect(card.changes).toEqual({ amount: "160000" })
    })
  })

  it("says so when nothing matches an edit", async () => {
    const { send } = setup({ kind: "delete", target: { merchant: "Uber", amount: null, date: null, latest: false } })
    expect((await send("delete my uber ride")).content).toBe("I couldn't find a matching transaction.")
  })

  it("records a bank SMS once", async () => {
    const { send, deps, transactions } = setup()
    const sms = "UPI payment of Rs.500 to Blinkit. UPI Ref No 614657600111"

    expect((await send(sms)).route).toBe("sms")
    expect(transactions.size).toBe(1)

    vi.mocked(deps.transactions.hasBankReference).mockResolvedValueOnce(true)
    expect((await send(sms)).content).toMatch(/already saved/)
    expect(transactions.size).toBe(1)
  })

  it("asks before adding a receipt that looks like one already saved", async () => {
    const { send, deps, transactions, drafts, firstDraftId } = setup()
    const sms = "Hi, we've received Rs. 1179 against your Airtel Wi-Fi 032618685429_wifi. Thank you."
    expect((await send(sms)).route).toBe("sms")
    expect(transactions.size).toBe(1)

    const saved = [...transactions.values()][0]!
    vi.mocked(deps.transactions.findRepeat!).mockResolvedValueOnce(saved)
    const reply = await send(sms)
    expect(reply.content).toMatch(/already added ₹1,179 at Airtel.*Add it again\?/s)
    expect(drafts.get(firstDraftId(reply))?.status).toBe("PROPOSED")
    expect(transactions.size).toBe(1)
  })

  it("explains itself when there's no AI and the message isn't simple", async () => {
    const { send } = setup()
    expect((await send("what did I do last weekend")).content).toMatch(/I didn't get that/)
  })

  it("explains itself when the AI call fails", async () => {
    const { send } = setup(null)
    expect((await send("kuch to hua tha"))).toMatchObject({ route: "ai", language: "HINGLISH" })
  })
})

describe("Assistant: budgets, goals, savings, repeating payments and rules", () => {
  it("sets a budget without the AI, and Undo puts the old limit back", async () => {
    const { send, understand, budgets, assistant, firstDraftId } = setup({ kind: "chat" })
    expect((await send("food budget 10000")).content).toBe("Set your Food budget to ₹10,000 a month.")
    const reply = await send("set my food budget to 12k")

    expect(understand).not.toHaveBeenCalled()
    expect(reply.content).toBe("Updated your Food budget to ₹12,000 a month.")
    expect([...budgets.values()]).toEqual([expect.objectContaining({ amount: "12000" })])

    await assistant.drafts.undo(USER, firstDraftId(reply))
    expect([...budgets.values()]).toEqual([expect.objectContaining({ amount: "10000" })])
  })

  it("undoing a new budget removes it", async () => {
    const { send, budgets, assistant, firstDraftId } = setup()
    await assistant.drafts.undo(USER, firstDraftId(await send("food budget 10000")))
    expect(budgets.size).toBe(0)
  })

  it("names the categories it knows when the AI picks one that doesn't exist", async () => {
    const { send } = setup({ kind: "add", about: "budget", budget: { category: "Gadgets", amount: "5000" } })
    expect((await send("gadgets ka budget 5000")).content).toMatch(/Gadgets/)
  })

  it("creates a goal and adds savings to it", async () => {
    const { send, goals } = setup({ kind: "add", about: "goal", goal: { name: "Bike", amount: "200000", date: null, status: null, rename: null } })
    expect((await send("I want to save 2 lakh for a bike")).content).toBe(
      "New goal: Bike, ₹2,00,000. Tell me whenever you save towards it.",
    )
    expect(goals.size).toBe(1)
  })

  it("adds money to the only matching goal and undoes it", async () => {
    const ctx = setup({ kind: "add", about: "saving", saving: { goal: "bike", amount: "20000", note: null } })
    await ctx.deps.goals.create({ userId: USER, name: "Bike", targetAmount: "200000", targetDate: null })
    const reply = await ctx.send("bike ke liye 20k bachaye")

    expect(reply.content).toMatch(/₹20,000/)
    const goal = [...ctx.goals.values()][0]!
    expect(goal.savings.size).toBe(1)
    const view = await ctx.assistant.drafts.views(USER, [ctx.firstDraftId(reply)])
    expect(view.get(ctx.firstDraftId(reply))?.candidates).toEqual([expect.objectContaining({ saved: "20000", percentage: 10 })])

    await ctx.assistant.drafts.undo(USER, ctx.firstDraftId(reply))
    expect(goal.savings.size).toBe(0)
  })

  it("says so when there's no goal to add savings to", async () => {
    const { send } = setup({ kind: "add", about: "saving", saving: { goal: "car", amount: "5000", note: null } })
    expect((await send("saved 5000 for car")).content).toBe("I couldn't find a goal called “car”.")
  })

  it("asks before deleting a goal", async () => {
    const ctx = setup({ kind: "delete", about: "goal", goal: { name: "bike", amount: null, date: null, status: null, rename: null } })
    await ctx.deps.goals.create({ userId: USER, name: "Bike", targetAmount: "200000", targetDate: null })
    const reply = await ctx.send("delete the bike goal")

    expect(ctx.drafts.get(ctx.firstDraftId(reply))).toMatchObject({ kind: "DELETE_GOAL", status: "PROPOSED" })
    expect(ctx.goals.size).toBe(1)
    await ctx.assistant.drafts.confirm(USER, ctx.firstDraftId(reply))
    expect(ctx.goals.size).toBe(0)
  })

  it("sets up a repeating payment, then pauses it with Undo", async () => {
    const ctx = setup({
      kind: "add",
      about: "recurring",
      recurring: { name: "Netflix", type: "EXPENSE", amount: "649", category: null, frequency: "MONTHLY", start: null, end: null, payments: null, active: null },
    })
    expect((await ctx.send("Netflix 649 every month")).content).toBe("I'll ask you about Netflix on each due date.")
    const record = [...ctx.recurring.values()][0]!
    expect(record).toMatchObject({ amount: "649", frequency: "MONTHLY", isActive: true })

    vi.mocked(ctx.understand).mockResolvedValueOnce({
      language: "ENGLISH",
      english: "Pause Netflix",
      kind: "edit",
      about: "recurring",
      confidence: "high",
      transactions: [],
      recurring: { name: "netflix", type: "EXPENSE", amount: null, category: null, frequency: "MONTHLY", start: null, end: null, payments: null, active: false },
      reply: null,
    } as Understanding)
    const paused = await ctx.send("pause netflix")
    expect(record.isActive).toBe(false)

    await ctx.assistant.drafts.undo(USER, ctx.firstDraftId(paused))
    expect(record.isActive).toBe(true)
  })

  it("asks for the amount of a new repeating payment, and takes the frequency and date from the card", async () => {
    const ctx = setup({
      kind: "add",
      about: "recurring",
      recurring: { name: "YouTube Premium", type: "EXPENSE", amount: null, category: null, frequency: "MONTHLY", start: null, end: null, payments: null, active: null },
    })
    const reply = await ctx.send("Add monthly payment for youtube premium")
    expect(ctx.recurring.size).toBe(0)
    await ctx.assistant.drafts.confirm(USER, ctx.firstDraftId(reply), {
      changes: { amount: "149", frequency: "YEARLY", date: "2027-01-05T12:00:00.000Z" },
    })
    expect([...ctx.recurring.values()][0]).toMatchObject({ amount: "149", frequency: "YEARLY" })
  })

  it("asks on the day a repeating payment is due, and records it only when paid", async () => {
    const ctx = setup()
    const car = await ctx.deps.recurring.create({
      userId: USER, type: "EXPENSE", amount: "24020", merchant: "Car payment", categoryId: null,
      frequency: "MONTHLY", startDate: new Date("2026-11-08T06:30:00Z"), nextRunDate: new Date("2026-12-08T06:30:00Z"),
    })
    const now = new Date("2026-12-08T10:00:00Z")

    const reply = await ctx.assistant.dueReminders(USER, now)
    expect(reply?.content).toBe("Car payment (₹24,020) was due today. Did you pay it?")
    expect(ctx.transactions.size).toBe(0)
    // Asked once: loading the chat again doesn't ask again.
    expect(await ctx.assistant.dueReminders(USER, now)).toBeNull()

    const id = ctx.firstDraftId(reply!)
    await ctx.assistant.drafts.confirm(USER, id)
    const paid = [...ctx.transactions.values()][0]!
    expect(paid).toMatchObject({ amount: "24020", merchant: "Car payment" })
    expect(ctx.recurring.get(car.id)!.nextRunDate.toISOString()).toBe("2027-01-08T06:30:00.000Z")

    await ctx.assistant.drafts.undo(USER, id)
    expect(ctx.transactions.size).toBe(0)
    expect(ctx.recurring.get(car.id)!.nextRunDate.toISOString()).toBe("2026-12-08T06:30:00.000Z")
  })

  describe("when a repeating payment ends", () => {
    const carEmi = (ctx: ReturnType<typeof setup>, end: Date | null, next = new Date("2027-01-09T06:30:00Z")) =>
      ctx.deps.recurring.create({
        userId: USER, type: "EXPENSE", amount: "24020", merchant: "Car EMI", categoryId: null, frequency: "MONTHLY",
        startDate: new Date("2026-12-09T06:30:00Z"), nextRunDate: next, endDate: end,
      })
    const askAbout = (name: string) => ({
      kind: "ask" as const,
      question: { topic: "recurring" as const, merchant: name, category: null, goal: null, type: null, dateFrom: null, dateTo: null, minAmount: null, maxAmount: null, sortBy: null, limit: null },
    })

    it("works out the last date from a number of payments", async () => {
      const ctx = setup({
        kind: "add",
        about: "recurring",
        recurring: { name: "Car EMI", type: "EXPENSE", amount: "24020", category: null, frequency: "MONTHLY", start: "2026-12-09", end: null, payments: 36, active: null },
      })
      await ctx.send("car emi 24020 a month for 36 months")
      // 36 monthly payments from 9 Dec 2026: the last is 9 Nov 2029.
      expect([...ctx.recurring.values()][0]!.endDate?.toISOString().slice(0, 10)).toBe("2029-11-09")
    })

    it("says when it ends, how many payments are left and how much", async () => {
      const ctx = setup(askAbout("car emi"))
      await carEmi(ctx, new Date("2029-11-09T06:30:00Z"))
      const reply = await ctx.send("when will my car emi complete?")
      // Jan 2027 through Nov 2029: 35 payments.
      expect(reply.content).toBe("Car EMI ends on 9 Nov 2029: 35 payments left, ₹8,40,700 in all.")
      expect(reply.parts).toEqual([{ type: "recurring", items: [expect.objectContaining({ merchant: "Car EMI", endDate: "2029-11-09T06:30:00.000Z" })] }])
    })

    it("asks for the end when it doesn't know it, instead of looking for a goal", async () => {
      const ctx = setup(askAbout("car emi"))
      await carEmi(ctx, null)
      const reply = await ctx.send("when will my car emi complete?")
      expect(reply.content).toBe("I don't know when Car EMI ends yet. Tell me, like “Car EMI ends in March 2028” or “Car EMI: 24 payments left”.")
    })

    it("takes an end from \"payments left\", counted from the next payment", async () => {
      const ctx = setup({
        kind: "edit",
        about: "recurring",
        recurring: { name: "car emi", type: "EXPENSE", amount: null, category: null, frequency: "MONTHLY", start: null, end: null, payments: 12, active: null },
      })
      const car = await carEmi(ctx, null)
      const reply = await ctx.send("12 EMIs left on my car loan")
      await ctx.assistant.drafts.confirm(USER, ctx.firstDraftId(reply))
      expect(ctx.recurring.get(car.id)!.endDate?.toISOString().slice(0, 10)).toBe("2027-12-09")
    })

    it("stops after the last instalment is paid, and Undo brings it back", async () => {
      const ctx = setup()
      const last = new Date("2029-11-09T06:30:00Z")
      const car = await carEmi(ctx, last, last)
      const reply = await ctx.assistant.dueReminders(USER, new Date("2029-11-09T10:00:00Z"))
      const id = ctx.firstDraftId(reply!)

      await ctx.assistant.drafts.confirm(USER, id)
      expect(ctx.recurring.get(car.id)).toMatchObject({ isActive: false, nextRunDate: last })
      expect(await ctx.assistant.dueReminders(USER, new Date("2029-12-09T10:00:00Z"))).toBeNull()

      await ctx.assistant.drafts.undo(USER, id)
      expect(ctx.recurring.get(car.id)).toMatchObject({ isActive: true, nextRunDate: last })
    })
  })

  it("skips this one when not paid, and isn't due before its day", async () => {
    const ctx = setup()
    const rent = await ctx.deps.recurring.create({
      userId: USER, type: "EXPENSE", amount: "15000", merchant: "Rent", categoryId: null,
      frequency: "MONTHLY", startDate: new Date("2026-12-09T06:30:00Z"), nextRunDate: new Date("2026-12-09T06:30:00Z"),
    })
    expect(await ctx.assistant.dueReminders(USER, new Date("2026-12-08T10:00:00Z"))).toBeNull()

    const reply = await ctx.assistant.dueReminders(USER, new Date("2026-12-10T10:00:00Z"))
    expect(reply?.content).toMatch(/Rent \(₹15,000\) was due on 9 Dec/)
    await ctx.assistant.drafts.discard(USER, ctx.firstDraftId(reply!))
    expect(ctx.transactions.size).toBe(0)
    expect(ctx.recurring.get(rent.id)!.nextRunDate.toISOString()).toBe("2027-01-09T06:30:00.000Z")
  })

  it("remembers a merchant's category, and Undo forgets it", async () => {
    const { send, rules, assistant, firstDraftId } = setup({ kind: "add", about: "rule", rule: { merchant: "Amazon", category: "Shopping" } })
    const reply = await send("Remember Amazon as shopping")

    expect(reply.content).toBe("From now on, Amazon goes under Shopping.")
    expect(rules.size).toBe(1)
    await assistant.drafts.undo(USER, firstDraftId(reply))
    expect(rules.size).toBe(0)
  })

  it("asks which category when a rule has none", async () => {
    const { send } = setup({ kind: "add", about: "rule", rule: { merchant: "Amazon", category: null } })
    expect((await send("remember amazon")).content).toBe("Which category should Amazon go under?")
  })

  it("answers list questions with a card, and no AI call for one-word ones", async () => {
    const { send, understand } = setup({ kind: "chat" })
    await send("food budget 10000")

    const reply = await send("show my budgets")
    expect(understand).not.toHaveBeenCalled()
    expect(reply.parts).toEqual([{ type: "budgets", items: [expect.objectContaining({ category: "Food", amount: "10000" })] }])

    expect((await send("goals")).parts).toEqual([])
    expect((await send("/insights")).parts[0]).toMatchObject({ type: "insights", items: [{ title: "Food is up" }] })
  })

  it("gives the next page of a list, with the list's own filters", async () => {
    const { send, deps, assistant } = setup({ kind: "chat" })
    for (let i = 1; i <= 12; i++) await send(`${i * 10} chai`)
    const first = await send("/transactions")
    const part = first.parts[0]
    if (part?.type !== "transactions") throw new Error("expected a list")
    expect(part).toMatchObject({ total: 12, hasMore: true })
    expect(part.items).toHaveLength(6)

    const rest = await assistant.moreTransactions(USER, part.query!, part.items.length)
    expect(rest).toMatchObject({ total: 12, hasMore: false })
    expect(rest.items).toHaveLength(6)
    expect(deps.transactions.query).toHaveBeenLastCalledWith(expect.objectContaining({ userId: USER, offset: 6, limit: 6, sortBy: "DATE_DESC" }))
  })

  it("saves a typed add command straight away, at any amount; asks only for a missing name", async () => {
    const { send, understand, deps } = setup({ kind: "chat" })
    const saved = (reply: Awaited<ReturnType<typeof send>>) =>
      reply.parts[0]?.type === "drafts" ? vi.mocked(deps.transactions.create).mock.calls.length : 0

    // Over the quick-save limit, but typed on purpose: saved, with Undo.
    const salary = await send("/income 120000 salary")
    expect(salary.route).toBe("command")
    // (The real name cleaner makes it "Salary"; this fake keeps what was typed.)
    expect(salary.content).toMatch(/^Saved ₹1,20,000 income from salary\.$/i)
    expect(saved(salary)).toBe(1)

    // Income needs no name.
    const bare = await send("/income 1.2L")
    expect(bare.content).toBe("Saved ₹1,20,000 income.")
    expect(saved(bare)).toBe(2)

    const laptop = await send("/expense 75000 laptop")
    expect(laptop.content).toContain("Saved")
    expect(saved(laptop)).toBe(3)

    // An expense without a name: a card asks where, nothing saved yet.
    const nameless = await send("/expense 450")
    expect(nameless.content).not.toContain("Saved")
    expect(deps.transactions.create).toHaveBeenCalledTimes(3)

    // Typed in words, a big amount still waits for a tap.
    const words = await send("75000 macbook")
    expect(words.content).not.toContain("Saved")
    expect(deps.transactions.create).toHaveBeenCalledTimes(3)
    expect(understand).not.toHaveBeenCalled()
  })

  it("reads a question after a pinned command with the command as its subject", async () => {
    const { send, understand } = setup({ kind: "chat" })
    await send("/subscriptions which one costs the most?")
    expect(understand).toHaveBeenCalledWith("About my subscriptions: which one costs the most?", expect.anything())
  })

  it("answers slash commands from the data, without the AI", async () => {
    const { send, understand, deps } = setup({ kind: "chat" })
    await send("450 swiggy")
    await send("uber 230")

    const expenses = await send("/expenses food last month")
    expect(deps.transactions.query).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: "EXPENSE", categoryId: CATEGORIES.food!.id, dateFrom: expect.any(Date), dateTo: expect.any(Date) }),
    )
    expect(expenses.route).toBe("command")

    const all = await send("/transactions")
    expect(all.content).toBe("2 transactions.")
    expect(all.parts[0]).toMatchObject({ type: "transactions", total: 2 })

    await send("/expenses swiggy")
    expect(deps.transactions.query).toHaveBeenLastCalledWith(expect.objectContaining({ type: "EXPENSE", merchant: "swiggy" }))

    // The list carries its filters, dates fixed, so the app can ask for the rest of it.
    const food = await send("/expenses food")
    expect(food.parts[0]).toMatchObject({
      type: "transactions",
      query: { type: "EXPENSE", categoryId: CATEGORIES.food!.id, dateFrom: expect.stringMatching(/^2026-/), sortBy: "DATE_DESC" },
    })

    expect((await send("/subscriptions")).route).toBe("command")
    expect((await send("/help")).content).toContain("/expenses — ")
    expect((await send("/nope")).content).toBe("I don't know /nope. Type / to see what I can do.")
    // Adding still works the old way.
    expect((await send("/expense 99 chai")).parts[0]).toMatchObject({ type: "drafts" })
    expect(understand).not.toHaveBeenCalled()
  })

  it("reads a photo into confirm cards, skipping payments already saved", async () => {
    const { assistant, deps, photo, firstDraftId } = setup()
    const read = vi.fn(async () => ({
      kind: "payments" as const,
      items: [
        { type: "EXPENSE" as const, amount: "450", merchant: "Swiggy", date: "2026-12-05", reference: "634512345678", note: null },
        { type: "EXPENSE" as const, amount: "120", merchant: "Chai Point", date: null, reference: "634512345679", note: null },
      ],
    }))
    deps.photos = { read }
    deps.transactions.hasBankReference = vi.fn(async (_userId: string, reference: string) => reference === "634512345679")

    const reply = await photo("lunch")
    expect(read).toHaveBeenCalledWith(expect.anything(), { today: "2026-12-07", caption: "lunch" })
    expect(reply.content).toBe("Here's what I read from your photo. Check it and save. 1 was already saved, so I left it out.")
    const card = (await assistant.drafts.views(USER, [firstDraftId(reply)])).get(firstDraftId(reply))
    expect(card).toMatchObject({ status: "PROPOSED", english: "Paid ₹450 to Swiggy", transaction: { amount: "450", merchant: "Swiggy" } })
    expect((card!.transaction as { date: string }).date).toBe("2026-12-05T12:00:00.000Z")
  })

  it("ignores a future date it misread, and says so when there's no payment or photos aren't set up", async () => {
    const { assistant, deps, photo, firstDraftId } = setup()
    expect((await photo()).content).toMatch(/isn't set up yet/)

    deps.photos = { read: vi.fn(async () => ({ kind: "none" as const })) }
    expect((await photo()).content).toMatch(/couldn't find a payment/)

    // A failed read is thrown, so the route logs it and the app can retry the same photo.
    deps.photos = { read: vi.fn(async () => Promise.reject(new Error("timeout"))) }
    await expect(photo()).rejects.toThrow("timeout")

    deps.photos = {
      read: vi.fn(async () => ({
        kind: "payments" as const,
        items: [{ type: "EXPENSE" as const, amount: "99", merchant: null, date: "2099-01-01", reference: null, note: null }],
      })),
    }
    const reply = await photo()
    const card = (await assistant.drafts.views(USER, [firstDraftId(reply)])).get(firstDraftId(reply))
    expect((card!.transaction as { date: string }).date).toBe(SENT_AT.toISOString())
  })

  it("greets on /start", async () => {
    const { send } = setup()
    expect((await send("/start")).content).toMatch(/^Hi!/)
  })
})

describe("ChatDrafts", () => {
  describe("changing a saved transaction's category from its card", () => {
    it("moves it, shows the change in the chat, and moves it back with the old category", async () => {
      const { send, assistant, firstDraftId, transactions } = setup()
      const id = firstDraftId(await send("450 swiggy"))

      const moved = await assistant.drafts.changeCategory(USER, id, "cat-shopping")
      expect(moved.transaction).toMatchObject({ categoryId: "cat-shopping", category: "Shopping", merchant: "Swiggy" })
      expect([...transactions.values()][0]!.category?.name).toBe("Shopping")

      const back = await assistant.drafts.changeCategory(USER, id, "cat-food")
      expect(back.transaction).toMatchObject({ category: "Food" })
    })

    it("shows a saved card as the transaction is now, after an edit made elsewhere", async () => {
      const { send, assistant, firstDraftId, transactions } = setup()
      const id = firstDraftId(await send("450 swiggy"))
      const record = [...transactions.values()][0]!
      record.category = CATEGORIES.shopping!
      record.amount = "500"
      const view = (await assistant.drafts.views(USER, [id])).get(id)!
      expect(view.transaction).toMatchObject({ amount: "500", category: "Shopping", categoryId: "cat-shopping" })
    })

    it("remembers the category for the merchant as a rule that can be undone", async () => {
      const { send, assistant, firstDraftId, deps } = setup()
      const id = firstDraftId(await send("6000 only whats needed"))
      await assistant.drafts.changeCategory(USER, id, "cat-shopping")

      const rule = await assistant.drafts.rememberCategory(USER, id)
      expect(rule).toMatchObject({ kind: "SET_RULE", status: "CONFIRMED", undoable: true, rule: { merchant: "Only Whats Needed", category: "Shopping" } })
      expect(deps.rules.set).toHaveBeenCalledWith({ userId: USER, merchant: "Only Whats Needed", categoryId: "cat-shopping" })

      await assistant.drafts.undo(USER, rule.id)
      expect(deps.rules.delete).toHaveBeenCalledWith(USER, "Only Whats Needed")
    })

    it("refuses an unknown category, a card that isn't a saved transaction, and an undone one", async () => {
      const { send, assistant, firstDraftId } = setup()
      const id = firstDraftId(await send("450 swiggy"))
      await expect(assistant.drafts.changeCategory(USER, id, "cat-nope")).rejects.toBeInstanceOf(InvalidDraftError)

      const budget = firstDraftId(await send("food budget 10000"))
      await expect(assistant.drafts.changeCategory(USER, budget, "cat-food")).rejects.toBeInstanceOf(InvalidDraftError)

      await assistant.drafts.undo(USER, id)
      await expect(assistant.drafts.changeCategory(USER, id, "cat-food")).rejects.toBeInstanceOf(DraftConflictError)
      await expect(assistant.drafts.rememberCategory(USER, id)).rejects.toBeInstanceOf(DraftConflictError)
    })
  })

  async function proposed() {
    const ctx = setup()
    const reply = await ctx.send("spent 60000 on laptop")
    return { ...ctx, id: ctx.firstDraftId(reply) }
  }

  it("confirms once, however many times it's tapped", async () => {
    const { assistant, id, transactions } = await proposed()
    const [a, b] = await Promise.all([assistant.drafts.confirm(USER, id), assistant.drafts.confirm(USER, id)])
    const again = await assistant.drafts.confirm(USER, id)

    expect(transactions.size).toBe(1)
    expect([a.status, b.status, again.status]).toEqual(["CONFIRMED", "CONFIRMED", "CONFIRMED"])
    expect(again.transactionId).toBe([...transactions.keys()][0])
  })

  it("applies edits from the card and re-categorises a new merchant", async () => {
    const { assistant, id, transactions } = await proposed()
    const view = await assistant.drafts.confirm(USER, id, { changes: { amount: "6000", merchant: "Zomato" } })

    expect(view.transaction).toMatchObject({ amount: "6000", merchant: "Zomato", category: "Food" })
    expect([...transactions.values()][0]).toMatchObject({ amount: "6000", merchant: "Zomato" })
  })

  it("won't save without an amount", async () => {
    const { send, assistant, firstDraftId } = setup({
      kind: "add",
      transactions: [{ type: "EXPENSE", amount: null, merchant: "Uber", date: null, note: null }],
    })
    const id = firstDraftId(await send("uber ka paisa"))
    await expect(assistant.drafts.confirm(USER, id)).rejects.toBeInstanceOf(InvalidDraftError)
    expect((await assistant.drafts.confirm(USER, id, { changes: { amount: "180" } })).status).toBe("CONFIRMED")
  })

  it("can't confirm a discarded draft", async () => {
    const { assistant, id, transactions } = await proposed()
    expect((await assistant.drafts.discard(USER, id)).status).toBe("DISCARDED")
    await expect(assistant.drafts.confirm(USER, id)).rejects.toBeInstanceOf(DraftConflictError)
    expect(transactions.size).toBe(0)
  })

  it("undo deletes the saved transaction, once", async () => {
    const { send, assistant, firstDraftId, transactions, deps } = setup()
    const id = firstDraftId(await send("450 swiggy"))

    expect((await assistant.drafts.undo(USER, id)).status).toBe("UNDONE")
    expect((await assistant.drafts.undo(USER, id)).status).toBe("UNDONE")
    expect(transactions.size).toBe(0)
    expect(deps.transactions.delete).toHaveBeenCalledTimes(1)
  })

  it("keeps one user's drafts from another", async () => {
    const { assistant, id } = await proposed()
    await expect(assistant.drafts.confirm("someone-else", id)).rejects.toThrow("Draft not found")
  })
})

describe("quickCategory", () => {
  it.each([
    ["I want to create one category as Food and Suppliments", "Food and Suppliments"],
    ["create a new category called Gym", "Gym"],
    ["Can you make a custom category for Kids School please", "Kids School"],
    ["new category: Petrol", "Petrol"],
    ["Pets naam ki category banao", "Pets"],
    ["ek nayi category banao Plants", "Plants"],
    ["create a category", ""],
  ])("%s → %s", (text, name) => {
    expect(quickCategory(text)).toBe(name)
  })

  it.each(["add swiggy to category food", "how much on food category", "450 swiggy", "put swiggy in shopping"])("leaves %s alone", (text) => {
    expect(quickCategory(text)).toBeNull()
  })
})

describe("making categories in chat", () => {
  it("makes one from a sentence without the AI, and Undo removes it", async () => {
    const { send, understand, own, assistant, firstDraftId } = setup({ kind: "chat" })
    const reply = await send("I want to create one category as Food and Suppliments")
    expect(understand).not.toHaveBeenCalled()
    expect(reply.content).toMatch(/^Made Food and Suppliments\./)
    expect([...own.values()]).toEqual([expect.objectContaining({ name: "Food and Suppliments", userId: USER })])

    const draft = await assistant.drafts.view(USER, firstDraftId(reply))
    expect(draft).toMatchObject({ kind: "CREATE_CATEGORY", status: "CONFIRMED", undoable: true, category: { name: "Food and Suppliments", glyph: "heart" } })
    await assistant.drafts.undo(USER, draft.id)
    expect(own.size).toBe(0)
  })

  it("makes one with /category, won't repeat one that exists, and asks for a name", async () => {
    const { send, own } = setup()
    expect((await send("/category gym")).content).toMatch(/^Made Gym\./)
    expect((await send("/category Gym")).content).toBe("You already have Gym.")
    expect((await send("/category food")).content).toBe("You already have Food.")
    expect((await send("create a category")).content).toMatch(/What should it be called/)
    expect(own.size).toBe(1)
  })

  it("lists the user's own with /categories", async () => {
    const { send } = setup()
    await send("/category Gym")
    expect((await send("/categories")).content).toMatch(/Gym/)
  })

  it("answers in Hinglish", async () => {
    const { send } = setup()
    expect((await send("Pets naam ki category banao")).content).toMatch(/Pets bana di/)
  })
})

describe("the free plan's daily allowance", () => {
  const limited = (left: { ai?: boolean; photo?: boolean } = {}) => ({
    take: vi.fn(async (_userId: string, kind: "ai" | "photo") => ((left[kind] ?? true) ? { ok: true as const } : { ok: false as const, limit: kind === "ai" ? 10 : 2 })),
    giveBack: vi.fn(async () => {}),
  })

  it("never spends an AI use on what needs no AI", async () => {
    const { send, deps } = setup({ kind: "chat" })
    const allowance = limited()
    deps.allowance = allowance
    await send("450 swiggy")
    await send("/summary")
    expect(allowance.take).not.toHaveBeenCalled()
  })

  it("takes one use for a message the AI reads, and stops softly at the limit", async () => {
    const { send, deps, understand } = setup({ kind: "chat", reply: "Hi!" })
    deps.allowance = limited()
    await send("what should I cut back on")
    expect(deps.allowance.take).toHaveBeenCalledWith(USER, "ai")

    deps.allowance = limited({ ai: false })
    understand.mockClear()
    const reply = await send("what should I cut back on")
    expect(understand).not.toHaveBeenCalled()
    expect(reply).toMatchObject({ route: "limit" })
    expect(reply.content).toMatch(/today's 10 free AI messages.*“450 Swiggy”/)
    // Quick entries still work at the limit.
    expect((await send("450 swiggy")).parts[0]).toMatchObject({ type: "drafts" })
  })

  it("gives the use back when the AI fails", async () => {
    const { send, deps, understand } = setup({ kind: "chat" })
    deps.allowance = limited()
    understand.mockResolvedValueOnce(null)
    await send("something odd")
    expect(deps.allowance.giveBack).toHaveBeenCalledWith(USER, "ai")
  })

  it("counts photos separately, and gives one back when reading fails", async () => {
    const { photo, deps } = setup()
    deps.photos = { read: vi.fn(async () => Promise.reject(new Error("timeout"))) }
    deps.allowance = limited()
    await expect(photo()).rejects.toThrow("timeout")
    expect(deps.allowance.take).toHaveBeenCalledWith(USER, "photo")
    expect(deps.allowance.giveBack).toHaveBeenCalledWith(USER, "photo")

    deps.allowance = limited({ photo: false })
    expect((await photo()).content).toMatch(/today's 2 free photos/)
  })
})
