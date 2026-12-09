import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import App from "../App"
import { AuthGate } from "../auth/AuthGate"
import { ApiError } from "../lib/apiClient"
import { ToastProvider } from "../components/Toast"
import ChatPage, { dayLabel } from "./ChatPage"
import { resetCategories } from "../hooks/useCategories"
import type { ChatPart, Draft, WebChatReply } from "../types/chat"

const sendWebChatMessage = vi.fn()
const getWebChatHistory = vi.fn()
const confirmDraft = vi.fn()
const discardDraft = vi.fn()
const undoDraft = vi.fn()
const sendWebChatPhoto = vi.fn()
const changeDraftCategory = vi.fn()
const rememberDraftCategory = vi.fn()
const getDraft = vi.fn()
const moreTransactions = vi.fn()
const getTransaction = vi.fn()
const updateTransaction = vi.fn()
const preparePhoto = vi.fn()
const announce = vi.fn()
const createCategory = vi.fn()
const listCategories = vi.fn()

// Milo's dropdown, as a plain <select>: Base UI's popup needs real pointer and
// focus handling that jsdom lacks. These tests are about what the cards send.
vi.mock("../components/Select", () => ({
  Select: ({ id, value, onChange, options, groups }: {
    id?: string
    value: string
    onChange: (value: string) => void
    options?: { value: string; label: string }[]
    groups?: { options: { value: string; label: string }[] }[]
  }) => (
    <select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
      {(groups ?? [{ options: options ?? [] }]).flatMap((group) => group.options).map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  ),
}))

vi.mock("../lib/announce", async (original) => ({
  ...(await original<typeof import("../lib/announce")>()),
  announce: (text: string) => announce(text),
}))

vi.mock("../lib/photo", () => ({
  preparePhoto: (...args: unknown[]) => preparePhoto(...args),
  PhotoError: class PhotoError extends Error {},
}))

vi.mock("../api/chat", () => ({
  sendWebChatMessage: (...args: unknown[]) => sendWebChatMessage(...args),
  getWebChatHistory: (...args: unknown[]) => getWebChatHistory(...args),
  confirmDraft: (...args: unknown[]) => confirmDraft(...args),
  discardDraft: (...args: unknown[]) => discardDraft(...args),
  undoDraft: (...args: unknown[]) => undoDraft(...args),
  sendWebChatPhoto: (...args: unknown[]) => sendWebChatPhoto(...args),
  changeDraftCategory: (...args: unknown[]) => changeDraftCategory(...args),
  rememberDraftCategory: (...args: unknown[]) => rememberDraftCategory(...args),
  getDraft: (...args: unknown[]) => getDraft(...args),
  moreTransactions: (...args: unknown[]) => moreTransactions(...args),
}))

vi.mock("../api/transactions", () => ({
  getTransaction: (...args: unknown[]) => getTransaction(...args),
  updateTransaction: (...args: unknown[]) => updateTransaction(...args),
  deleteTransaction: vi.fn(),
}))

const BUILT_IN = [
  { id: "cat-food", name: "Food", slug: "food", icon: null },
  { id: "cat-shopping", name: "Shopping", slug: "shopping", icon: null },
]

vi.mock("../api/categories", () => ({
  listCategories: (...args: unknown[]) => listCategories(...args),
  createCategory: (...args: unknown[]) => createCategory(...args),
}))

const auth = vi.hoisted(() => ({
  user: null as { id: string; email: string } | null,
  isLoading: false,
  isAuthenticated: false,
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  refreshUser: vi.fn(),
  startGoogleLogin: vi.fn(),
}))

vi.mock("../auth/useAuth", () => ({
  useAuth: () => auth,
}))

function reply(assistant: string, user = "Show my goals", parts: ChatPart[] = []): WebChatReply {
  return {
    conversation: { id: "conv-1", channel: "WEB" },
    userMessage: { id: "user-1", role: "USER", content: user, parts: [], createdAt: "2026-09-27T00:00:00.000Z" },
    assistantMessage: { id: "assistant-1", role: "ASSISTANT", content: assistant, parts, createdAt: "2026-09-27T00:00:01.000Z" },
  }
}

const swiggy = {
  type: "EXPENSE" as const,
  amount: "450",
  merchant: "Swiggy",
  categoryId: "cat-food",
  category: "Food",
  date: "2026-12-06T12:00:00.000Z",
  note: null,
}

function draft(overrides: Partial<Draft> = {}): Draft {
  return {
    id: "draft-1",
    kind: "CREATE_TRANSACTION",
    status: "CONFIRMED",
    transactionId: "tx-1",
    english: null,
    transaction: swiggy,
    // As the server says: Undo is offered on a confirmed change that can be taken back.
    undoable: (overrides.status ?? "CONFIRMED") === "CONFIRMED" && !overrides.kind,
    ...overrides,
  }
}

async function say(text: string) {
  await userEvent.type(screen.getByLabelText("Message Milo"), text)
  await userEvent.click(screen.getByRole("button", { name: "Send" }))
}

describe("Web chat", () => {
  beforeEach(() => {
    getWebChatHistory.mockResolvedValue({ conversation: null, messages: [] })
    listCategories.mockResolvedValue({ data: BUILT_IN })
    resetCategories()
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
    auth.isAuthenticated = false
    auth.user = null
    localStorage.clear()
  })

  it("opens on the chat; the account button opens Settings as its own page, and back returns", async () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <App />
      </MemoryRouter>,
    )
    expect(await screen.findByRole("heading", { name: "Hi, I'm Milo" })).toBeTruthy()
    expect(screen.queryByRole("navigation")).toBeNull()
    await userEvent.click(screen.getByRole("link", { name: /^Settings/ }))
    expect(await screen.findByRole("heading", { name: "Settings" })).toBeTruthy()
    // A page, not a panel over the chat.
    expect(screen.queryByRole("heading", { name: "Hi, I'm Milo", hidden: true })).toBeNull()
    expect(screen.queryByRole("dialog", { hidden: true })).toBeNull()
    expect(screen.getByRole("radiogroup", { name: "Appearance" })).toBeTruthy()
    await userEvent.click(screen.getByRole("button", { name: "Back to chat" }))
    expect(await screen.findByRole("heading", { name: "Hi, I'm Milo" })).toBeTruthy()
    expect(screen.queryByRole("heading", { name: "Settings" })).toBeNull()
  })

  it("closes Settings with Escape", async () => {
    render(
      <MemoryRouter initialEntries={["/chat"]}>
        <App />
      </MemoryRouter>,
    )
    await userEvent.click(await screen.findByRole("link", { name: /^Settings/ }))
    expect(await screen.findByRole("heading", { name: "Settings" })).toBeTruthy()
    await userEvent.keyboard("{Escape}")
    expect(await screen.findByRole("heading", { name: "Hi, I'm Milo" })).toBeTruthy()
  })

  it("sends old dashboard links to the chat", async () => {
    render(
      <MemoryRouter initialEntries={["/transactions?filter=expenses"]}>
        <App />
      </MemoryRouter>,
    )
    expect(await screen.findByRole("heading", { name: "Hi, I'm Milo" })).toBeTruthy()
  })

  it("shows the homepage instead of Chat when signed out", () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <AuthGate>
          <App />
        </AuthGate>
      </MemoryRouter>,
    )
    expect(screen.getAllByRole("button", { name: "Log in" }).length).toBeGreaterThan(0)
    expect(screen.queryByText("Hi, I'm Milo")).toBeNull()
    expect(screen.queryByText(/connect existing telegram/i)).toBeNull()
    expect(screen.queryByText(/pending auth claim/i)).toBeNull()
    expect(screen.queryByText(/sign in with telegram/i)).toBeNull()
  })

  it("sends a message without a userId and shows the assistant reply", async () => {
    sendWebChatMessage.mockResolvedValue(reply("You have one car goal."))
    render(<ChatPage />)
    await say("Show my goals")
    expect(sendWebChatMessage).toHaveBeenCalledTimes(1)
    expect(sendWebChatMessage).toHaveBeenCalledWith("Show my goals", expect.any(String))
    expect(JSON.stringify(sendWebChatMessage.mock.calls)).not.toMatch(/userId/)
    expect(await screen.findByText("You have one car goal.")).toBeTruthy()
    expect(screen.getByText("Show my goals")).toBeTruthy()
  })

  it("keeps the user message visible while Milo is typing", async () => {
    let finish: (value: WebChatReply) => void = () => {}
    sendWebChatMessage.mockImplementation(() => new Promise<WebChatReply>((resolve) => {
      finish = resolve
    }))
    render(<ChatPage />)
    await say("Show my goals")
    expect(screen.getByText("Show my goals")).toBeTruthy()
    expect(screen.getByRole("status").textContent).toContain("Milo is typing")
    // The box is empty while Milo replies, so the mic stands in for Send, switched off.
    expect((screen.getByRole("button", { name: "Record a voice note" }) as HTMLButtonElement).disabled).toBe(true)
    finish(reply("Here are your goals."))
    expect(await screen.findByText("Here are your goals.")).toBeTruthy()
    expect(screen.queryByText("Milo is typing…")).toBeNull()
  })

  it("shows an API error without clearing the conversation", async () => {
    sendWebChatMessage
      .mockResolvedValueOnce(reply("Saved.", "I saved 50k for my car"))
      .mockRejectedValueOnce(new ApiError("Couldn’t save that.", 500))
    render(<ChatPage />)
    await say("I saved 50k for my car")
    expect(await screen.findByText("Saved.")).toBeTruthy()

    await say("Spent 450 on Swiggy")
    expect(await screen.findByRole("alert")).toBeTruthy()
    expect(screen.getByRole("alert").textContent).toContain("Couldn’t save that.")
    expect(screen.getByText("I saved 50k for my car")).toBeTruthy()
    expect(screen.getByText("Saved.")).toBeTruthy()
    expect(screen.getByText("Spent 450 on Swiggy")).toBeTruthy()
  })

  it("treats 401 as authentication required and keeps the conversation", async () => {
    sendWebChatMessage.mockRejectedValue(new ApiError("Authentication required", 401))
    render(<ChatPage />)
    await say("Show my goals")
    expect(await screen.findByRole("alert")).toBeTruthy()
    expect(screen.getByRole("alert").textContent).toBe("Authentication required")
    expect(screen.getByText("Show my goals")).toBeTruthy()
    expect(screen.queryByText("Hi, I'm Milo")).toBeNull()
  })

  it("keeps messages typed offline, waiting, and sends them when the connection is back", async () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false)
    try {
      sendWebChatMessage.mockResolvedValue(reply("Saved.", "450 swiggy"))
      render(<ChatPage />)
      await say("450 swiggy")
      expect(await screen.findByText(/Waiting to send/)).toBeTruthy()
      expect(sendWebChatMessage).not.toHaveBeenCalled()
      // Kept across a reload until sent.
      expect(JSON.parse(localStorage.getItem("milo-outbox") ?? "[]")).toEqual([
        expect.objectContaining({ content: "450 swiggy" }),
      ])

      online.mockReturnValue(true)
      await act(async () => {
        window.dispatchEvent(new Event("online"))
      })
      expect(await screen.findByText("Saved.")).toBeTruthy()
      expect(sendWebChatMessage).toHaveBeenCalledTimes(1)
      expect(sendWebChatMessage).toHaveBeenCalledWith("450 swiggy", expect.any(String))
      expect(screen.queryByText(/Waiting to send/)).toBeNull()
      expect(localStorage.getItem("milo-outbox")).toBeNull()
    } finally {
      online.mockRestore()
    }
  })

  it("sends what was still waiting from an earlier visit", async () => {
    localStorage.setItem("milo-outbox", JSON.stringify([{ clientId: "c-1", content: "chai 20", createdAt: "2026-12-07T08:00:00.000Z" }]))
    sendWebChatMessage.mockResolvedValue(reply("Saved ₹20.", "chai 20"))
    render(<ChatPage />)
    expect(await screen.findByText("Saved ₹20.")).toBeTruthy()
    expect(sendWebChatMessage).toHaveBeenCalledWith("chai 20", "c-1")
  })

  it("opens a message's menu on right-click, to copy it or send it again", async () => {
    const writeText = vi.fn(async () => {})
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true })
    sendWebChatMessage.mockResolvedValue(reply("You have one car goal."))
    render(<ChatPage />)
    await say("Show my goals")
    await screen.findByText("You have one car goal.")

    fireEvent.contextMenu(screen.getByText("Show my goals"))
    await userEvent.click(screen.getByRole("menuitem", { name: "Copy" }))
    expect(writeText).toHaveBeenCalledWith("Show my goals")
    expect(screen.queryByRole("menu")).toBeNull()

    fireEvent.contextMenu(screen.getByText("Show my goals"))
    await userEvent.click(screen.getByRole("menuitem", { name: "Send again" }))
    expect(sendWebChatMessage).toHaveBeenCalledTimes(2)
    expect(sendWebChatMessage).toHaveBeenLastCalledWith("Show my goals", expect.any(String))

    // Milo's words can be copied too.
    fireEvent.contextMenu(screen.getAllByText("You have one car goal.")[0]!)
    expect(screen.getByRole("menuitem", { name: "Copy" })).toBeTruthy()
    expect(screen.queryByRole("menuitem", { name: "Send again" })).toBeNull()
  })

  it("shows where the month's money went, and digs into a category when tapped", async () => {
    sendWebChatMessage.mockResolvedValue(
      reply("Here's your month.", "How's my month going?", [
        {
          type: "summary",
          year: 2026,
          month: 12,
          income: "50000",
          expenses: "12000",
          transfers: "0",
          netSavings: "38000",
          categories: [
            { name: "Food", amount: "9000" },
            { name: "Shopping", amount: "3000" },
          ],
        },
      ]),
    )
    render(<ChatPage />)
    await say("How's my month going?")
    const food = await screen.findByRole("button", { name: /^Food: ₹9,000, 75% of spending/ })
    sendWebChatMessage.mockResolvedValue(reply("Food this month.", "/expenses Food month"))
    await userEvent.click(food)
    expect(sendWebChatMessage).toHaveBeenLastCalledWith("/expenses Food month", expect.any(String))
  })

  it("marks a failed message and resends it on Retry", async () => {
    sendWebChatMessage
      .mockRejectedValueOnce(new ApiError("Couldn’t save that.", 500))
      .mockResolvedValueOnce(reply("Logged ₹450 at Swiggy.", "Spent 450 on Swiggy"))
    render(<ChatPage />)
    await say("Spent 450 on Swiggy")
    await userEvent.click(await screen.findByRole("button", { name: "Not sent · Retry" }))
    expect(await screen.findByText("Logged ₹450 at Swiggy.")).toBeTruthy()
    const [first, second] = sendWebChatMessage.mock.calls
    expect(second).toEqual(["Spent 450 on Swiggy", first?.[1]])
    expect(first?.[1]).toEqual(expect.any(String))
    expect(screen.getAllByText("Spent 450 on Swiggy")).toHaveLength(1)
    expect(screen.queryByRole("button", { name: "Not sent · Retry" })).toBeNull()
  })

  it("loads the saved conversation instead of the empty prompt", async () => {
    getWebChatHistory.mockResolvedValue({
      conversation: { id: "conv-1", channel: "WEB" },
      messages: [
        { id: "h1", role: "USER", content: "Spent 450 on Swiggy", parts: [], createdAt: "2026-12-06T09:00:00.000Z" },
        { id: "h2", role: "ASSISTANT", content: "Added ₹450 at Swiggy", parts: [], createdAt: "2026-12-06T09:00:01.000Z" },
      ],
    })
    render(<ChatPage />)
    expect(screen.getByLabelText("Loading conversation")).toBeTruthy()
    expect(screen.queryByText("Hi, I'm Milo")).toBeNull()
    expect(await screen.findByText("Added ₹450 at Swiggy")).toBeTruthy()
    expect(screen.queryByLabelText("Loading conversation")).toBeNull()
    expect(screen.queryByText("Hi, I'm Milo")).toBeNull()
  })

  it("loads earlier messages near the top and marks each day", async () => {
    // jsdom has no IntersectionObserver: this one reports the top as reached straight away.
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(private readonly callback: IntersectionObserverCallback) {}
        observe() {
          this.callback([{ isIntersecting: true } as IntersectionObserverEntry], this as never)
        }
        disconnect() {}
      },
    )
    const today = new Date()
    const yesterday = new Date(today.getTime() - 86_400_000)
    getWebChatHistory
      .mockResolvedValueOnce({
        conversation: { id: "conv-1", channel: "WEB" },
        hasMore: true,
        messages: [
          { id: "m3", role: "USER", content: "chai 20", parts: [], createdAt: today.toISOString() },
          { id: "m4", role: "ASSISTANT", content: "Saved ₹20 at Chai.", parts: [], createdAt: today.toISOString() },
        ],
      })
      .mockResolvedValueOnce({
        conversation: { id: "conv-1", channel: "WEB" },
        hasMore: false,
        messages: [
          { id: "m1", role: "USER", content: "450 swiggy", parts: [], createdAt: yesterday.toISOString() },
          { id: "m2", role: "ASSISTANT", content: "Saved ₹450 at Swiggy.", parts: [], createdAt: yesterday.toISOString() },
        ],
      })
    try {
      render(<ChatPage />)
      expect(await screen.findByText("Saved ₹450 at Swiggy.")).toBeTruthy()
      expect(getWebChatHistory).toHaveBeenLastCalledWith(undefined, "m3")
      expect(screen.getByText("This is the start of your chat with Milo.")).toBeTruthy()

      const order = [...document.querySelectorAll(".assistant-text, .day-divider")].map((el) => el.textContent)
      expect(order).toEqual(["Yesterday", "Saved ₹450 at Swiggy.", "Today", "Saved ₹20 at Chai."])
      expect(getWebChatHistory).toHaveBeenCalledTimes(2)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it("names days the way people say them", () => {
    const now = new Date(2026, 11, 7, 15)
    expect(dayLabel(new Date(2026, 11, 7, 1).toISOString(), now)).toBe("Today")
    expect(dayLabel(new Date(2026, 11, 6, 23).toISOString(), now)).toBe("Yesterday")
    expect(dayLabel(new Date(2026, 11, 1, 9).toISOString(), now)).toMatch(/Tue.*1 Dec/)
    expect(dayLabel(new Date(2025, 11, 1, 9).toISOString(), now)).toMatch(/2025/)
  })

  it("still works when history can't load", async () => {
    getWebChatHistory.mockRejectedValue(new ApiError("Couldn’t reach the server."))
    render(<ChatPage />)
    expect(await screen.findByText("Hi, I'm Milo")).toBeTruthy()
  })

  it("sends with Enter and keeps Shift+Enter for a new line", async () => {
    sendWebChatMessage.mockResolvedValue(reply("Saved ₹450 at Swiggy.", "450 swiggy"))
    render(<ChatPage />)
    const box = screen.getByLabelText("Message Milo")
    await userEvent.type(box, "450{Shift>}{Enter}{/Shift}swiggy")
    expect((box as HTMLTextAreaElement).value).toBe("450\nswiggy")
    expect(sendWebChatMessage).not.toHaveBeenCalled()
    await userEvent.type(box, "{Enter}")
    expect(sendWebChatMessage).toHaveBeenCalledWith("450\nswiggy", expect.any(String))
    expect((box as HTMLTextAreaElement).value).toBe("")
  })

  it("fills the box for starters that would save something, and asks questions straight away", async () => {
    sendWebChatMessage.mockResolvedValue(reply("Here's your month so far.", "How's my month going?"))
    render(<ChatPage />)
    await userEvent.click(await screen.findByRole("button", { name: /Log an expense/ }))
    expect((screen.getByLabelText("Message Milo") as HTMLTextAreaElement).value).toBe("Spent 450 on Swiggy")
    expect(sendWebChatMessage).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole("button", { name: /How's my month/ }))
    expect(sendWebChatMessage).toHaveBeenCalledWith("How's my month going?", expect.any(String))
  })

  describe("photos and bank SMS", () => {
    it("attaches a photo, sends it with a note, and shows it in the chat", async () => {
      preparePhoto.mockResolvedValue({ image: "aW1n", mimeType: "image/jpeg", thumb: "data:image/jpeg;base64,dGh1bWI=" })
      sendWebChatPhoto.mockResolvedValue({
        conversation: { id: "conv-1", channel: "WEB" },
        userMessage: { id: "u-1", role: "USER", content: "lunch", parts: [{ type: "image", thumb: "data:image/jpeg;base64,dGh1bWI=" }], createdAt: "2026-12-07T00:00:00.000Z" },
        assistantMessage: {
          id: "a-1",
          role: "ASSISTANT",
          content: "Here's what I read from your photo. Check it and save.",
          parts: [{ type: "drafts", drafts: [draft({ status: "PROPOSED", transactionId: null, english: "Paid ₹450 to Swiggy" })] }],
          createdAt: "2026-12-07T00:00:01.000Z",
        },
      })
      const { container } = render(<ChatPage />)
      const input = container.querySelector('input[type="file"]') as HTMLInputElement
      await userEvent.upload(input, new File(["x"], "receipt.jpg", { type: "image/jpeg" }))

      expect(await screen.findByRole("img", { name: "Photo to send" })).toBeTruthy()
      // With a photo attached, Send works on an empty box; a note is optional.
      await userEvent.type(screen.getByLabelText("Message Milo"), "lunch")
      await userEvent.click(screen.getByRole("button", { name: "Send" }))

      expect(sendWebChatPhoto).toHaveBeenCalledWith(
        { image: "aW1n", mimeType: "image/jpeg", thumb: "data:image/jpeg;base64,dGh1bWI=" },
        "lunch",
        expect.any(String),
      )
      expect(await screen.findByText("“Paid ₹450 to Swiggy”")).toBeTruthy()
      expect(screen.getByRole("img", { name: "Photo you sent" })).toBeTruthy()
      expect(screen.queryByRole("img", { name: "Photo to send" })).toBeNull()
    })

    it("pastes a bank SMS from the starter into the box to check first, and says what Send will do", async () => {
      Object.defineProperty(navigator, "clipboard", {
        value: { readText: vi.fn(async () => "Sent Rs.450.00 From HDFC Bank A/C x1234 To SWIGGY") },
        configurable: true,
      })
      render(<ChatPage />)
      await userEvent.click(await screen.findByRole("button", { name: /Paste a bank SMS/ }))
      expect((screen.getByLabelText("Message Milo") as HTMLTextAreaElement).value).toBe("Sent Rs.450.00 From HDFC Bank A/C x1234 To SWIGGY")
      expect(screen.getByText("Looks like a bank SMS. Send it and Milo saves the payment.")).toBeTruthy()
      expect(sendWebChatMessage).not.toHaveBeenCalled()
    })

    it("opens the photo picker from the camera button", async () => {
      const { container } = render(<ChatPage />)
      const input = container.querySelector('input[type="file"]') as HTMLInputElement
      const picked = vi.spyOn(input, "click")
      await userEvent.click(screen.getByRole("button", { name: "Add a photo of a receipt or payment" }))
      expect(picked).toHaveBeenCalled()
    })
  })

  describe("a saved transaction's category", () => {
    const fromSms = { ...swiggy, merchant: "Only Whats Needed", amount: "6000", categoryId: "cat-other", category: "Other" }

    async function savedOther() {
      sendWebChatMessage.mockResolvedValue(reply("Saved ₹6,000 at Only Whats Needed.", "sms", [{ type: "drafts", drafts: [draft({ transaction: fromSms })] }]))
      render(<ChatPage />)
      await say("6000 only whats needed")
      return screen.findByRole("button", { name: "Set category" })
    }

    it("asks to be set when Milo couldn't place it, moves it, and offers to remember it for the merchant", async () => {
      const chip = await savedOther()
      changeDraftCategory.mockResolvedValue(draft({ transaction: { ...fromSms, categoryId: "cat-shopping", category: "Shopping" } }))
      rememberDraftCategory.mockResolvedValue(draft({ id: "rule-1", kind: "SET_RULE", transactionId: null, undoable: true }))
      undoDraft.mockResolvedValue(draft({ id: "rule-1", kind: "SET_RULE", status: "UNDONE" }))

      await userEvent.click(chip)
      await userEvent.click(screen.getByRole("option", { name: "Shopping" }))
      expect(changeDraftCategory).toHaveBeenCalledWith("draft-1", "cat-shopping")
      expect(await screen.findByRole("button", { name: "Change category: Shopping" })).toBeTruthy()

      expect(screen.getByText("Always put Only Whats Needed in Shopping?")).toBeTruthy()
      await userEvent.click(screen.getByRole("button", { name: "Always" }))
      expect(rememberDraftCategory).toHaveBeenCalledWith("draft-1")
      expect(await screen.findByText("New Only Whats Needed payments will go to Shopping.")).toBeTruthy()

      // Undo here takes back the rule, not the transaction.
      const undos = screen.getAllByRole("button", { name: "Undo" })
      await userEvent.click(undos[undos.length - 1]!)
      expect(undoDraft).toHaveBeenCalledWith("rule-1")
    })

    it("can be changed just this once, from the keyboard", async () => {
      const chip = await savedOther()
      changeDraftCategory.mockResolvedValue(draft({ transaction: { ...fromSms, categoryId: "cat-food", category: "Food" } }))
      chip.focus()
      await userEvent.keyboard("{Enter}")
      expect(screen.getByRole("listbox", { name: "Change category" })).toBeTruthy()
      await userEvent.keyboard("{Enter}")
      expect(changeDraftCategory).toHaveBeenCalledWith("draft-1", "cat-food")
      await userEvent.click(await screen.findByRole("button", { name: "Just this once" }))
      expect(screen.queryByText(/Always put/)).toBeNull()
      expect(rememberDraftCategory).not.toHaveBeenCalled()
    })

    it("makes a new category from the list and puts the transaction in it", async () => {
      const chip = await savedOther()
      const protein = { id: "cat-protein", name: "Protein", slug: "protein", icon: null, glyph: "heart", tone: "teal", custom: true }
      createCategory.mockResolvedValue({ category: protein, existed: false })
      changeDraftCategory.mockResolvedValue(draft({ transaction: { ...fromSms, categoryId: "cat-protein", category: "Protein" } }))

      await userEvent.click(chip)
      await userEvent.click(screen.getByRole("button", { name: "New category" }))
      await userEvent.type(screen.getByRole("textbox", { name: "New category" }), "protein{Enter}")

      expect(createCategory).toHaveBeenCalledWith("protein")
      expect(changeDraftCategory).toHaveBeenCalledWith("draft-1", "cat-protein")
      expect(await screen.findByRole("button", { name: "Change category: Protein" })).toBeTruthy()
      // And it's in the list from now on.
      await userEvent.click(screen.getByRole("button", { name: "Change category: Protein" }))
      expect(screen.getByRole("option", { name: "Protein" })).toBeTruthy()
    })

    it("opens the details from the rest of the row, not from the category chip", async () => {
      await savedOther()
      getTransaction.mockReturnValue(new Promise(() => {}))
      await userEvent.click(screen.getByRole("button", { name: "Open Only Whats Needed" }))
      expect(getTransaction).toHaveBeenCalledWith("tx-1", expect.anything())
      expect(changeDraftCategory).not.toHaveBeenCalled()
    })
  })

  describe("a category made in chat", () => {
    it("shows it with the icon Milo picked, fetches the list again, and can be undone", async () => {
      const made = draft({
        id: "cat-draft",
        kind: "CREATE_CATEGORY",
        transactionId: null,
        transaction: undefined,
        undoable: true,
        category: { name: "Food and Suppliments", id: "cat-new", glyph: "heart", tone: "teal" },
      })
      sendWebChatMessage.mockResolvedValue(
        reply("Made Food and Suppliments.", "I want to create one category as Food and Suppliments", [{ type: "drafts", drafts: [made] }]),
      )
      undoDraft.mockResolvedValue({ ...made, status: "UNDONE", undoable: false })
      render(<ChatPage />)
      await say("I want to create one category as Food and Suppliments")

      expect(await screen.findByText("Your own category")).toBeTruthy()
      expect(screen.getByText("Food and Suppliments")).toBeTruthy()
      const loads = listCategories.mock.calls.length
      expect(loads).toBeGreaterThanOrEqual(2)

      await userEvent.click(screen.getByRole("button", { name: "Undo" }))
      expect(undoDraft).toHaveBeenCalledWith("cat-draft")
      await vi.waitFor(() => expect(listCategories.mock.calls.length).toBeGreaterThan(loads))
    })
  })

  describe("slash commands", () => {
    it("opens a menu on /, filters it, and pins the highlighted command on Enter", async () => {
      sendWebChatMessage.mockResolvedValue(reply("1 goal · ₹0 saved so far.", "/goals"))
      render(<ChatPage />)
      const box = screen.getByLabelText("Message Milo") as HTMLTextAreaElement

      await userEvent.type(box, "/")
      expect(screen.getAllByRole("option").length).toBeGreaterThan(5)
      await userEvent.type(box, "go")
      // Names that start with it first, then ones that contain it (/category).
      expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
        expect.stringContaining("/goals"),
        expect.stringContaining("/category"),
      ])
      expect(box.getAttribute("aria-activedescendant")).toBe("command-goals")

      await userEvent.keyboard("{Enter}")
      expect(sendWebChatMessage).not.toHaveBeenCalled()
      expect(box.value).toBe("")
      expect(screen.getByRole("button", { name: "Remove Goals" })).toBeTruthy()

      // Sending with nothing typed runs the command, and takes the pin off.
      await userEvent.click(screen.getByRole("button", { name: "Send" }))
      expect(sendWebChatMessage).toHaveBeenCalledWith("/goals", expect.any(String))
      expect(screen.queryByRole("button", { name: "Remove Goals" })).toBeNull()
    })

    it("asks about the pinned command, and Backspace in an empty box unpins it", async () => {
      sendWebChatMessage.mockResolvedValue(reply("Netflix costs most.", "/subscriptions which costs most"))
      render(<ChatPage />)
      const box = screen.getByLabelText("Message Milo") as HTMLTextAreaElement

      await userEvent.type(box, "/sub")
      await userEvent.keyboard("{Tab}")
      expect(screen.queryByRole("listbox")).toBeNull()
      await userEvent.type(box, "which costs most{Enter}")
      expect(sendWebChatMessage).toHaveBeenCalledWith("/subscriptions which costs most", expect.any(String))
      expect(screen.queryByRole("button", { name: "Remove Subscriptions" })).toBeNull()

      // Backspace in an empty box unpins too.
      await userEvent.type(box, "/sub")
      await userEvent.keyboard("{Tab}")
      expect(screen.getByRole("button", { name: "Remove Subscriptions" })).toBeTruthy()
      await userEvent.keyboard("{Backspace}")
      expect(screen.queryByRole("button", { name: "Remove Subscriptions" })).toBeNull()
    })

    it("closes the menu on Escape without sending", async () => {
      render(<ChatPage />)
      const box = screen.getByLabelText("Message Milo") as HTMLTextAreaElement
      await userEvent.type(box, "/")
      await userEvent.keyboard("{ArrowDown}")
      expect(box.getAttribute("aria-activedescendant")).toBe("command-expenses")
      await userEvent.keyboard("{Escape}")
      expect(screen.queryByRole("listbox")).toBeNull()
      expect(sendWebChatMessage).not.toHaveBeenCalled()
    })

    it("pins a command when its row is clicked, and ✕ takes it off", async () => {
      render(<ChatPage />)
      await userEvent.type(screen.getByLabelText("Message Milo"), "/")
      await userEvent.click(screen.getByRole("option", { name: /\/expenses/ }))
      await userEvent.click(screen.getByRole("button", { name: "Remove Expenses" }))
      expect(screen.queryByRole("button", { name: "Remove Expenses" })).toBeNull()
      expect(sendWebChatMessage).not.toHaveBeenCalled()
    })
  })

  describe("cards", () => {
    it("shows a saved transaction with Undo, and undoes it", async () => {
      sendWebChatMessage.mockResolvedValue(reply("Saved ₹450 at Swiggy.", "450 swiggy", [{ type: "drafts", drafts: [draft()] }]))
      undoDraft.mockResolvedValue(draft({ status: "UNDONE" }))
      render(<ChatPage />)
      await say("450 swiggy")

      const card = await screen.findByRole("article", { name: "New transaction, saved" })
      expect(card.textContent).toContain("Swiggy")
      expect(card.textContent).toContain("−₹450")
      expect(card.querySelector('[data-glyph="food"]')).toBeTruthy()
      expect(card.textContent).toContain("Food")
      // Swiping the row shows what the card doesn't already offer: Edit and Delete, never a second Undo.
      const swipeActions = [...document.querySelectorAll(".swipe-actions button")].map((button) => button.textContent)
      expect(swipeActions).toEqual(["Edit", "Delete"])
      await userEvent.click(screen.getByRole("button", { name: "Undo" }))
      expect(undoDraft).toHaveBeenCalledWith("draft-1")
      expect(await screen.findByRole("article", { name: "New transaction, undone" })).toBeTruthy()
      expect(screen.queryByRole("button", { name: "Undo" })).toBeNull()
      // Screen readers hear the save, then the undo.
      expect(announce).toHaveBeenCalledWith("Saved ₹450 at Swiggy")
      expect(announce).toHaveBeenLastCalledWith("Undone: ₹450 at Swiggy")
    })

    it("says a quick save once: one row, no line above it, and next steps below", async () => {
      sendWebChatMessage.mockResolvedValue(reply("Saved ₹450 at Swiggy.", "450 swiggy", [{ type: "drafts", drafts: [draft()] }]))
      render(<ChatPage />)
      await say("450 swiggy")

      const card = await screen.findByRole("article", { name: "New transaction, saved" })
      expect(card.textContent).toContain("Saved")
      expect(screen.queryByText("Saved ₹450 at Swiggy.")).toBeNull()
      const steps = screen.getByRole("group", { name: "Suggested next steps" })
      expect(steps.textContent).toContain("Edit details")
      await userEvent.click(screen.getByRole("button", { name: "How's my month?" }))
      expect(sendWebChatMessage).toHaveBeenLastCalledWith("How's my month going?", expect.any(String))
    })

    it("drops the 'Is this right?' line once the card is answered", async () => {
      const proposed = draft({ status: "PROPOSED", transactionId: null })
      sendWebChatMessage.mockResolvedValue(reply("Is this right?", "swiggy", [{ type: "drafts", drafts: [proposed] }]))
      confirmDraft.mockResolvedValue(draft())
      render(<ChatPage />)
      await say("swiggy")

      expect(await screen.findByText("Is this right?")).toBeTruthy()
      // While a card waits, its buttons are the next step: no chips.
      expect(screen.queryByRole("group", { name: "Suggested next steps" })).toBeNull()
      await userEvent.click(screen.getByRole("button", { name: "Save" }))
      expect(await screen.findByRole("article", { name: "New transaction, saved" })).toBeTruthy()
      expect(screen.queryByText("Is this right?")).toBeNull()
    })

    it("offers to raise a budget that's over, filling the box rather than sending", async () => {
      sendWebChatMessage.mockResolvedValue(
        reply("Here they are.", "budgets", [{ type: "budgets", items: [{ id: "b-1", category: "Food", amount: "8000", spent: "9000", percentage: 112 }] }]),
      )
      render(<ChatPage />)
      await say("budgets")

      await userEvent.click(await screen.findByRole("button", { name: "Raise Food budget" }))
      expect(sendWebChatMessage).toHaveBeenCalledTimes(1)
      expect((screen.getByLabelText("Message Milo") as HTMLTextAreaElement).value).toBe("Set my Food budget to ")
    })

    it("speaks the reply's language on the card", async () => {
      const proposed = draft({ status: "PROPOSED", transactionId: null })
      sendWebChatMessage.mockResolvedValue({
        ...reply("Kya ye sahi hai?", "kal swiggy 450", [{ type: "drafts", drafts: [proposed] }]),
        assistantMessage: {
          ...reply("Kya ye sahi hai?").assistantMessage,
          language: "HINGLISH",
          parts: [{ type: "drafts", drafts: [proposed] }],
        },
      })
      confirmDraft.mockResolvedValue(draft())
      render(<ChatPage />)
      await say("kal swiggy 450")

      await userEvent.click(await screen.findByRole("button", { name: "Save karo" }))
      expect((await screen.findByRole("article", { name: "New transaction, saved" })).textContent).toContain("Save hua")
    })

    it("shows the answer's shape while Milo thinks, and drops the hint after a few saves", async () => {
      let answer: (value: WebChatReply) => void = () => {}
      sendWebChatMessage.mockImplementation(() => new Promise<WebChatReply>((resolve) => (answer = resolve)))
      render(<ChatPage />)
      expect(screen.getByText(/Milo saves clear entries/)).toBeTruthy()
      await say("450 swiggy")
      // A quick entry's row is there at once; only the category waits.
      const saving = screen.getByRole("status", { busy: true })
      expect(saving.textContent).toContain("Saving…")
      expect(saving.textContent).toContain("Swiggy")
      expect(saving.textContent).toContain("\u2212₹450")

      localStorage.setItem("milo.savesSeen", "2")
      answer(reply("Saved ₹450 at Swiggy.", "450 swiggy", [{ type: "drafts", drafts: [draft()] }]))
      expect(await screen.findByRole("article", { name: "New transaction, saved" })).toBeTruthy()
      expect(screen.queryByText(/Milo saves clear entries/)).toBeNull()
    })

    it("shows the reply's shape for anything that isn't a quick entry", async () => {
      sendWebChatMessage.mockImplementation(() => new Promise<WebChatReply>(() => {}))
      render(<ChatPage />)
      await say("kal swiggy wale ko 500 diye the")
      const waiting = screen.getByRole("status", { busy: true })
      expect(waiting.textContent).toContain("Milo is typing…")
      expect(waiting.textContent).not.toContain("Saving…")
    })

    it("waits for Save on an unclear one and shows how Milo understood it", async () => {
      const proposed = draft({ status: "PROPOSED", transactionId: null, english: "Spent 650 at Dominos last night" })
      sendWebChatMessage.mockResolvedValue(reply("Is this right?", "kal dominos 650", [{ type: "drafts", drafts: [proposed] }]))
      confirmDraft.mockResolvedValue(draft())
      render(<ChatPage />)
      await say("kal dominos 650")

      expect(await screen.findByText("“Spent 650 at Dominos last night”")).toBeTruthy()
      await userEvent.click(screen.getByRole("button", { name: "Save" }))
      expect(confirmDraft).toHaveBeenCalledWith("draft-1", undefined)
      expect(await screen.findByRole("article", { name: "New transaction, saved" })).toBeTruthy()
    })

    it("edits a card before saving, sending only what changed", async () => {
      const proposed = draft({ status: "PROPOSED", transactionId: null })
      sendWebChatMessage.mockResolvedValue(reply("Is this right?", "swiggy", [{ type: "drafts", drafts: [proposed] }]))
      confirmDraft.mockResolvedValue(draft())
      render(<ChatPage />)
      await say("swiggy")

      await userEvent.click(await screen.findByRole("button", { name: "Edit" }))
      const amount = screen.getByLabelText("Amount")
      await userEvent.clear(amount)
      await userEvent.type(amount, "500")
      await userEvent.selectOptions(screen.getByLabelText("Category"), "Shopping")
      await userEvent.click(screen.getByRole("button", { name: "Save" }))
      expect(confirmDraft).toHaveBeenCalledWith("draft-1", { changes: { amount: "500", categoryId: "cat-shopping" } })
    })

    it("opens straight into editing when the amount is missing, and won't save without one", async () => {
      const proposed = draft({ status: "PROPOSED", transactionId: null, transaction: { ...swiggy, amount: "0" } })
      sendWebChatMessage.mockResolvedValue(reply("Is this right?", "uber", [{ type: "drafts", drafts: [proposed] }]))
      render(<ChatPage />)
      await say("uber")

      const save = (await screen.findByRole("button", { name: "Save" })) as HTMLButtonElement
      expect(save.disabled).toBe(true)
      await userEvent.type(screen.getByLabelText("Amount"), "180")
      expect(save.disabled).toBe(false)
    })

    it("asks which one before a delete and sends the chosen transaction", async () => {
      const candidates = [
        { id: "tx-1", type: "EXPENSE" as const, amount: "450", merchant: "Swiggy", category: "Food", date: "2026-12-06T12:00:00.000Z" },
        { id: "tx-2", type: "EXPENSE" as const, amount: "200", merchant: "Swiggy", category: "Food", date: "2026-12-05T12:00:00.000Z" },
      ]
      const proposed = draft({ kind: "DELETE_TRANSACTION", status: "PROPOSED", transactionId: null, transaction: undefined, candidates })
      sendWebChatMessage.mockResolvedValue(reply("Which one?", "delete swiggy", [{ type: "drafts", drafts: [proposed] }]))
      confirmDraft.mockResolvedValue({ ...proposed, status: "CONFIRMED", candidates: [candidates[1]!] })
      render(<ChatPage />)
      await say("delete swiggy")

      const remove = (await screen.findByRole("button", { name: "Delete" })) as HTMLButtonElement
      expect(remove.disabled).toBe(true)
      await userEvent.click(screen.getAllByRole("radio")[1]!)
      await userEvent.click(remove)
      expect(confirmDraft).toHaveBeenCalledWith("draft-1", { choiceId: "tx-2" })
      expect(await screen.findByRole("article", { name: "Delete, deleted" })).toBeTruthy()
    })

    it("shows a card's error and keeps it usable", async () => {
      const proposed = draft({ status: "PROPOSED", transactionId: null })
      sendWebChatMessage.mockResolvedValue(reply("Is this right?", "swiggy", [{ type: "drafts", drafts: [proposed] }]))
      confirmDraft.mockRejectedValueOnce(new ApiError("This was already discarded.", 409))
      render(<ChatPage />)
      await say("swiggy")

      await userEvent.click(await screen.findByRole("button", { name: "Save" }))
      expect((await screen.findAllByRole("alert")).some((el) => el.textContent === "This was already discarded.")).toBe(true)
      expect((screen.getByRole("button", { name: "Save" }) as HTMLButtonElement).disabled).toBe(false)
    })

    it("shows the month summary and a transaction list with what was spent", async () => {
      sendWebChatMessage.mockResolvedValue(
        reply("Here's your month so far.", "how's my month", [
          { type: "summary", year: 2026, month: 12, income: "50000", expenses: "12000", transfers: "0", netSavings: "38000" },
          {
            type: "transactions",
            total: 2,
            hasMore: false,
            items: [
              { id: "tx-1", type: "EXPENSE", amount: "450", merchant: "Swiggy", category: "Food", date: "2026-12-06T12:00:00.000Z" },
              { id: "tx-2", type: "INCOME", amount: "50000", merchant: "Salary", category: null, date: "2026-12-01T12:00:00.000Z" },
            ],
          },
        ]),
      )
      render(<ChatPage />)
      await say("how's my month")

      const summary = await screen.findByRole("article", { name: "December 2026 summary" })
      expect(summary.textContent).toContain("₹12,000")
      expect(summary.textContent).toContain("₹38,000")
      const list = screen.getByRole("article", { name: "Transactions" })
      expect(list.textContent).toContain("2 transactions")
      expect(list.textContent).toContain("Spent ₹450")
      expect(screen.getByRole("button", { name: "Salary, ₹50,000. Open" })).toBeTruthy()
    })

    it("updates a listed transaction after it's edited, and says what changed", async () => {
      const swiggyRecord = {
        id: "tx-1",
        type: "EXPENSE",
        amount: "450",
        merchant: "Swiggy",
        description: null,
        transactionDate: "2026-12-06T12:00:00.000Z",
        categoryId: "cat-food",
        category: { id: "cat-food", name: "Food", slug: "food", icon: null },
        rawInput: null,
        source: "WEB",
      }
      getTransaction.mockResolvedValue({ data: swiggyRecord })
      updateTransaction.mockResolvedValue({ data: { ...swiggyRecord, amount: "500" } })
      sendWebChatMessage.mockResolvedValue(
        reply("Your latest transactions.", "/transactions", [
          {
            type: "transactions",
            total: 1,
            hasMore: false,
            items: [{ id: "tx-1", type: "EXPENSE", amount: "450", merchant: "Swiggy", category: "Food", date: "2026-12-06T12:00:00.000Z" }],
          },
        ]),
      )
      render(
        <ToastProvider>
          <ChatPage />
        </ToastProvider>,
      )
      await say("/transactions")
      await userEvent.click(await screen.findByRole("button", { name: "Swiggy, ₹450. Open" }))
      const amount = await screen.findByRole("textbox", { name: /Amount/ })
      await userEvent.clear(amount)
      await userEvent.type(amount, "500")
      await userEvent.click(screen.getByRole("button", { name: "Save changes" }))

      const row = await screen.findByRole("button", { name: "Swiggy, ₹500. Open" })
      expect(row.className).toContain("row-flash")
      expect(screen.getByRole("article", { name: "Transactions" }).textContent).toContain("Spent ₹500")
      expect(await screen.findByText("Swiggy: ₹450 → ₹500")).toBeTruthy()
    })

    it("shows the rest of a long list in place, from the list's own filters", async () => {
      const row = (id: string, merchant: string, amount: string) => ({ id, type: "EXPENSE" as const, amount, merchant, category: "Food", date: "2026-12-06T12:00:00.000Z" })
      const query = { type: "EXPENSE" as const, dateFrom: "2026-12-01T00:00:00.000Z", sortBy: "DATE_DESC" as const }
      sendWebChatMessage.mockResolvedValue(
        reply("4 expenses this month.", "/expenses", [{ type: "transactions", total: 4, hasMore: true, query, items: [row("t1", "Swiggy", "450"), row("t2", "Zomato", "300")] }]),
      )
      moreTransactions.mockResolvedValue({ items: [row("t3", "Chai", "20"), row("t4", "Dosa", "80")], total: 4, hasMore: false })
      render(<ChatPage />)
      await say("/expenses")

      const list = await screen.findByRole("article", { name: "Transactions" })
      expect(list.textContent).toContain("Showing 2 of 4")
      await userEvent.click(screen.getByRole("button", { name: "Show the other 2" }))
      expect(moreTransactions).toHaveBeenCalledWith(query, 2)
      expect(await screen.findByRole("button", { name: "Dosa, ₹80. Open" })).toBeTruthy()
      expect(list.textContent).toContain("4 transactions")
      expect(list.textContent).toContain("Spent ₹850")
      expect(list.querySelector(".show-more")).toBeNull()
    })

    it("on a phone, opens an unfinished card's form only for a new reply, not on reload", async () => {
      // A phone-sized screen that hasn't asked for reduced motion.
      vi.stubGlobal("matchMedia", (query: string) => ({
        matches: query.includes("max-width"),
        media: query,
        addEventListener() {},
        removeEventListener() {},
      }))
      try {
        const income = draft({
          status: "PROPOSED",
          transactionId: null,
          transaction: { type: "INCOME", amount: "120000", merchant: null, category: null, categoryId: null, date: "2026-12-07T08:00:00.000Z", note: null },
        })
        getWebChatHistory.mockResolvedValue({
          conversation: null,
          messages: [
            { id: "m1", role: "USER", content: "/income 120000", parts: [], createdAt: "2026-12-07T08:00:00.000Z" },
            { id: "m2", role: "ASSISTANT", content: "Is this right?", parts: [{ type: "drafts", drafts: [income] }], createdAt: "2026-12-07T08:00:01.000Z" },
          ],
        })
        render(<ChatPage />)
        await screen.findByText("/income 120000")
        // From history: the card waits, nothing pops over the chat.
        expect(document.querySelector("dialog")).toBeNull()
        await userEvent.click(screen.getByRole("button", { name: "Edit" }))
        expect(await screen.findByRole("heading", { name: "New income" })).toBeTruthy()
        expect(screen.getByPlaceholderText("e.g. Salary")).toBeTruthy()
        cleanup()

        // A reply that just came: its form opens by itself.
        getWebChatHistory.mockResolvedValue({ conversation: null, messages: [] })
        sendWebChatMessage.mockResolvedValue(reply("Is this right?", "/income 120000", [{ type: "drafts", drafts: [{ ...income, id: "draft-2" }] }]))
        render(<ChatPage />)
        await say("/income 120000")
        expect(await screen.findByRole("heading", { name: "New income" })).toBeTruthy()
      } finally {
        vi.unstubAllGlobals()
      }
    })

    it("shows a budget that was set, with Undo", async () => {
      const set = draft({
        kind: "SET_BUDGET",
        transaction: undefined,
        transactionId: null,
        undoable: true,
        budget: { categoryId: "cat-food", category: "Food", amount: "8000" },
        previous: null,
      })
      sendWebChatMessage.mockResolvedValue(reply("Set your Food budget to ₹8,000 a month.", "food budget 8000", [{ type: "drafts", drafts: [set] }]))
      render(<ChatPage />)
      await say("food budget 8000")

      const card = await screen.findByRole("article", { name: "Budget, set" })
      expect(card.textContent).toContain("Food budget")
      expect(card.textContent).toContain("₹8,000")
      expect(screen.getByRole("button", { name: "Undo" })).toBeTruthy()
    })

    it("asks for a goal's missing target, and sends only what was filled in", async () => {
      const proposed = draft({
        kind: "CREATE_GOAL",
        status: "PROPOSED",
        transaction: undefined,
        transactionId: null,
        english: "Save for a bike",
        goal: { name: "Bike", targetAmount: null, targetDate: null },
      })
      sendWebChatMessage.mockResolvedValue(reply("Is this right?", "save for a bike", [{ type: "drafts", drafts: [proposed] }]))
      confirmDraft.mockResolvedValue({ ...proposed, status: "CONFIRMED", goal: { name: "Bike", targetAmount: "200000", targetDate: null } })
      render(<ChatPage />)
      await say("save for a bike")

      const save = (await screen.findByRole("button", { name: "Save" })) as HTMLButtonElement
      expect((screen.getByLabelText("Goal") as HTMLInputElement).value).toBe("Bike")
      expect(save.disabled).toBe(true)
      await userEvent.type(screen.getByLabelText("Target"), "2,00,000")
      await userEvent.click(save)
      expect(confirmDraft).toHaveBeenCalledWith("draft-1", { changes: { amount: "200000" } })
      expect(await screen.findByRole("article", { name: "New goal, created" })).toBeTruthy()
    })

    it("asks which goal a saving goes to and how much", async () => {
      const goals = [
        { id: "goal-1", name: "Bike", targetAmount: "200000", saved: "0", percentage: 0, targetDate: null, status: "ACTIVE" as const },
        { id: "goal-2", name: "Trip", targetAmount: "50000", saved: "10000", percentage: 20, targetDate: null, status: "ACTIVE" as const },
      ]
      const proposed = draft({
        kind: "ADD_SAVING",
        status: "PROPOSED",
        transaction: undefined,
        transactionId: null,
        candidates: goals,
        saving: { amount: null, note: null },
      })
      sendWebChatMessage.mockResolvedValue(reply("Which one?", "saved some money", [{ type: "drafts", drafts: [proposed] }]))
      confirmDraft.mockResolvedValue({ ...proposed, status: "CONFIRMED", undoable: true, candidates: [{ ...goals[1]!, saved: "15000", percentage: 30 }], saving: { amount: "5000", note: null } })
      render(<ChatPage />)
      await say("saved some money")

      const add = (await screen.findByRole("button", { name: "Add" })) as HTMLButtonElement
      await userEvent.click(screen.getAllByRole("radio")[1]!)
      expect(add.disabled).toBe(true)
      await userEvent.type(screen.getByLabelText("Amount saved"), "5000")
      await userEvent.click(add)
      expect(confirmDraft).toHaveBeenCalledWith("draft-1", { choiceId: "goal-2", changes: { amount: "5000" } })
      const card = await screen.findByRole("article", { name: "Saving, added ₹5,000" })
      expect(card.textContent).toContain("₹15,000 saved")
    })

    it("shows a paused repeating payment as paused", async () => {
      const netflix = { id: "rec-1", type: "EXPENSE" as const, amount: "649", merchant: "Netflix", category: "Entertainment", frequency: "MONTHLY" as const, nextRunDate: "2027-01-07T12:00:00.000Z", isActive: false }
      const paused = draft({ kind: "UPDATE_RECURRING", transaction: undefined, transactionId: null, undoable: true, candidates: [netflix], changes: { isActive: false } })
      sendWebChatMessage.mockResolvedValue(reply("Paused Netflix.", "pause netflix", [{ type: "drafts", drafts: [paused] }]))
      render(<ChatPage />)
      await say("pause netflix")

      const card = await screen.findByRole("article", { name: "Repeating payment change, paused" })
      expect(card.textContent).toContain("Monthly · Paused")
    })

    it("lists budgets, goals, repeating payments, rules and insights", async () => {
      sendWebChatMessage.mockResolvedValue(
        reply("Here they are.", "everything", [
          { type: "budgets", items: [{ id: "b-1", category: "Food", amount: "8000", spent: "9000", percentage: 112 }] },
          { type: "goals", items: [{ id: "g-1", name: "Bike", targetAmount: "200000", saved: "20000", percentage: 10, targetDate: "2027-06-30T00:00:00.000Z", status: "ACTIVE" }] },
          { type: "recurring", items: [{ id: "r-1", type: "EXPENSE", amount: "649", merchant: "Netflix", category: null, frequency: "MONTHLY", nextRunDate: "2027-01-07T12:00:00.000Z", isActive: true }] },
          { type: "rules", items: [{ id: "amazon", merchant: "Amazon", category: "Shopping" }] },
          { type: "insights", items: [{ type: "TOP_CATEGORY", title: "Food leads", description: "Food is your biggest spend." }] },
        ]),
      )
      render(<ChatPage />)
      await say("everything")

      expect((await screen.findByRole("article", { name: "Budgets" })).textContent).toContain("over by ₹1,000")
      expect(screen.getByRole("article", { name: "Goals" }).textContent).toContain("₹20,000 saved · by Jun 2027")
      expect(screen.getByRole("article", { name: "Repeating payments" }).textContent).toContain("≈ ₹649 a month")
      expect(screen.getByRole("article", { name: "Budgets" }).textContent).toContain("₹9,000 of ₹8,000")
      expect(screen.getByRole("article", { name: "Merchant rules" }).textContent).toContain("Always Shopping")
      expect(screen.getByRole("article", { name: "Insights" }).textContent).toContain("Food is your biggest spend.")
    })
  })
})
