import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { TELEGRAM_LINK_POLL_MS } from "../components/settings/ConnectedChannels"
import { ApiError } from "../lib/apiClient"

const getConnectedChannels = vi.fn()
const createTelegramLinkChallenge = vi.fn()
const disconnectTelegram = vi.fn()
const disconnectWhatsApp = vi.fn()

vi.mock("../api/channels", () => ({
  getConnectedChannels: (...args: unknown[]) => getConnectedChannels(...args),
  createTelegramLinkChallenge: (...args: unknown[]) => createTelegramLinkChallenge(...args),
  disconnectTelegram: (...args: unknown[]) => disconnectTelegram(...args),
  disconnectWhatsApp: (...args: unknown[]) => disconnectWhatsApp(...args),
}))

vi.mock("../api/preferences", () => ({
  getPreferences: vi.fn().mockResolvedValue({
    data: { language: "ENGLISH", currency: "INR", timezone: "Asia/Kolkata" },
  }),
  updatePreferences: vi.fn(),
}))

const connected = {
  telegram: { connected: true, username: "vaibhav" },
  whatsapp: { connected: false },
}

const disconnected = {
  telegram: { connected: false },
  whatsapp: { connected: false },
}

describe("Connected channels", () => {
  afterEach(() => cleanup())

  beforeEach(() => {
    vi.clearAllMocks()
    getConnectedChannels.mockResolvedValue(connected)
    disconnectTelegram.mockResolvedValue(null)
    disconnectWhatsApp.mockResolvedValue(null)
  })

  async function renderSettings() {
    const { default: SettingsPage } = await import("./SettingsPage")
    render(<SettingsPage />)
    expect(await screen.findByRole("heading", { name: "Connected channels" })).toBeTruthy()
  }

  it("shows a connected Telegram username and a disconnected WhatsApp", async () => {
    await renderSettings()
    expect(screen.getByText(/Connected · @vaibhav/)).toBeTruthy()
    expect(screen.getByText("Not connected")).toBeTruthy()
    expect(screen.getByRole("button", { name: "Disconnect Telegram" })).toBeTruthy()
    expect(screen.getByRole("button", { name: "Connect WhatsApp" })).toBeTruthy()
    expect(JSON.stringify(getConnectedChannels.mock.calls)).not.toContain("userId")
  })

  it("shows WhatsApp as connected without a username", async () => {
    getConnectedChannels.mockResolvedValue({
      telegram: { connected: false },
      whatsapp: { connected: true },
    })
    await renderSettings()
    expect(screen.getByText("Telegram").parentElement?.textContent).toContain("Not connected")
    expect(screen.getByText("WhatsApp").parentElement?.textContent).toContain("Connected")
    expect(screen.getByText("WhatsApp").parentElement?.textContent).not.toContain("@")
  })

  it("does not show disconnected while channels are loading", async () => {
    getConnectedChannels.mockReturnValue(new Promise(() => undefined))
    const { default: SettingsPage } = await import("./SettingsPage")
    render(<SettingsPage />)
    expect(await screen.findByRole("status", { name: "Loading channels" })).toBeTruthy()
    expect(screen.queryByText("Not connected")).toBeNull()
    expect(screen.queryByText("Connected")).toBeNull()
  })

  it("shows a load error instead of an empty disconnected state", async () => {
    getConnectedChannels.mockRejectedValue(new ApiError("Authentication required", 401))
    await renderSettings()
    expect(screen.getByText("Couldn’t load connected channels.")).toBeTruthy()
    expect(screen.getByText("Authentication required")).toBeTruthy()
    expect(screen.queryByText("Not connected")).toBeNull()
  })

  it("explains that Connect is coming soon and does not send an id", async () => {
    await renderSettings()
    await userEvent.click(screen.getByRole("button", { name: "Connect WhatsApp" }))
    expect(screen.getByRole("dialog", { name: "WhatsApp connection is coming soon." })).toBeTruthy()
    expect(screen.getByText(/guide you through the verification/)).toBeTruthy()
    expect(screen.queryByRole("textbox", { name: /telegram|whatsapp|phone|id/i })).toBeNull()
    expect(disconnectTelegram).not.toHaveBeenCalled()
    expect(disconnectWhatsApp).not.toHaveBeenCalled()
  })

  it("disconnects Telegram and refreshes the channel state", async () => {
    getConnectedChannels
      .mockResolvedValueOnce(connected)
      .mockResolvedValueOnce({ telegram: { connected: false }, whatsapp: { connected: false } })
    await renderSettings()
    await userEvent.click(screen.getByRole("button", { name: "Disconnect Telegram" }))
    const dialog = await screen.findByRole("dialog", { name: "Disconnect Telegram?" })
    await userEvent.click(dialog.querySelector("button.btn-primary") as HTMLButtonElement)
    expect(disconnectTelegram).toHaveBeenCalledOnce()
    expect(disconnectTelegram.mock.calls[0]).toEqual([])
    expect(await screen.findByText("Telegram disconnected.")).toBeTruthy()
    expect(screen.queryByText(/@vaibhav/)).toBeNull()
    expect(getConnectedChannels).toHaveBeenCalledTimes(2)
  })

  it("disconnects WhatsApp and keeps it connected when the request fails", async () => {
    getConnectedChannels.mockResolvedValue({
      telegram: { connected: false },
      whatsapp: { connected: true },
    })
    disconnectWhatsApp.mockRejectedValue(new ApiError("Couldn’t disconnect this channel.", 500))
    await renderSettings()
    await userEvent.click(screen.getByRole("button", { name: "Disconnect WhatsApp" }))
    await userEvent.click(screen.getByRole("dialog", { name: "Disconnect WhatsApp?" }).querySelector("button.btn-primary") as HTMLButtonElement)
    expect(disconnectWhatsApp).toHaveBeenCalledOnce()
    expect(await screen.findByText("Couldn’t disconnect this channel.")).toBeTruthy()
    expect(screen.getByText("WhatsApp").parentElement?.textContent).toContain("Connected")
  })
})

const challenge = {
  challenge: "abc123xyz",
  expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
}

describe("Telegram linking", () => {
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  beforeEach(() => {
    vi.clearAllMocks()
    getConnectedChannels.mockResolvedValue(disconnected)
    createTelegramLinkChallenge.mockResolvedValue(challenge)
    disconnectTelegram.mockResolvedValue(null)
    disconnectWhatsApp.mockResolvedValue(null)
  })

  async function openLink() {
    const { default: SettingsPage } = await import("./SettingsPage")
    render(<SettingsPage />)
    expect(await screen.findByRole("heading", { name: "Connected channels" })).toBeTruthy()
    await userEvent.click(screen.getByRole("button", { name: "Connect Telegram" }))
    expect(await screen.findByRole("dialog", { name: "Connect your Telegram" })).toBeTruthy()
  }

  it("creates a challenge and shows the command and expiration", async () => {
    await openLink()
    expect(createTelegramLinkChallenge).toHaveBeenCalledOnce()
    expect(createTelegramLinkChallenge.mock.calls[0]).toEqual([])
    expect(JSON.stringify(createTelegramLinkChallenge.mock.calls)).not.toMatch(/userId|telegramUserId|externalUserId|telegramUsername/)
    expect(localStorage.getItem("telegram-link") ?? "").not.toContain("abc123xyz")
    expect(document.cookie).not.toContain("abc123xyz")
    expect(screen.getByText("/link abc123xyz")).toBeTruthy()
    expect(screen.getByText("Send this to Milo on Telegram:")).toBeTruthy()
    expect(screen.getByText("Expires in 10 minutes")).toBeTruthy()
    expect(screen.getByText("Waiting for connection...")).toBeTruthy()
  })

  it("copies the link command", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    await openLink()
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } })
    await userEvent.click(screen.getByRole("button", { name: "Copy" }))
    expect(writeText).toHaveBeenCalledWith("/link abc123xyz")
    expect(screen.getByRole("button", { name: "Copied" })).toBeTruthy()
  })

  it("polls until Telegram connects, then stops", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] })
    const { default: SettingsPage } = await import("./SettingsPage")
    render(<SettingsPage />)
    expect(await screen.findByRole("heading", { name: "Connected channels" })).toBeTruthy()
    await userEvent.click(screen.getByRole("button", { name: "Connect Telegram" }))
    expect(await screen.findByText("/link abc123xyz")).toBeTruthy()

    const before = getConnectedChannels.mock.calls.length
    getConnectedChannels.mockResolvedValue({
      telegram: { connected: true, username: "vaibhav" },
      whatsapp: { connected: false },
    })
    await vi.advanceTimersByTimeAsync(TELEGRAM_LINK_POLL_MS)
    expect(getConnectedChannels.mock.calls.length).toBe(before + 1)
    expect(await screen.findByText(/Telegram connected/)).toBeTruthy()
    expect(screen.getByText(/@vaibhav/)).toBeTruthy()

    const after = getConnectedChannels.mock.calls.length
    await vi.advanceTimersByTimeAsync(TELEGRAM_LINK_POLL_MS * 2)
    expect(getConnectedChannels.mock.calls.length).toBe(after)
    await userEvent.click(screen.getByRole("button", { name: "Done" }))
    expect(screen.queryByRole("dialog", { name: "Connect your Telegram" })).toBeNull()
    expect(screen.getByRole("button", { name: "Disconnect Telegram" })).toBeTruthy()
  })

  it("stops polling when the dialog closes", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] })
    const { default: SettingsPage } = await import("./SettingsPage")
    render(<SettingsPage />)
    expect(await screen.findByRole("heading", { name: "Connected channels" })).toBeTruthy()
    await userEvent.click(screen.getByRole("button", { name: "Connect Telegram" }))
    expect(await screen.findByText("Waiting for connection...")).toBeTruthy()
    await vi.advanceTimersByTimeAsync(TELEGRAM_LINK_POLL_MS)
    const calls = getConnectedChannels.mock.calls.length
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }))
    expect(screen.queryByText("/link abc123xyz")).toBeNull()
    await vi.advanceTimersByTimeAsync(TELEGRAM_LINK_POLL_MS * 2)
    expect(getConnectedChannels.mock.calls.length).toBe(calls)
  })

  it("stops polling after the code expires and can start a new one", async () => {
    createTelegramLinkChallenge
      .mockResolvedValueOnce({ challenge: "old-code", expiresAt: new Date(Date.now() - 1000).toISOString() })
      .mockResolvedValueOnce({ challenge: "new-code", expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString() })
    await openLink()
    expect(await screen.findByText("This linking code has expired.")).toBeTruthy()
    expect(screen.queryByText("Waiting for connection...")).toBeNull()
    const calls = getConnectedChannels.mock.calls.length
    await userEvent.click(screen.getByRole("button", { name: "Try again" }))
    expect(await screen.findByText("/link new-code")).toBeTruthy()
    expect(createTelegramLinkChallenge).toHaveBeenCalledTimes(2)
    expect(getConnectedChannels.mock.calls.length).toBe(calls)
  })

  it("stops an active poll when the linking code expires", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] })
    createTelegramLinkChallenge.mockResolvedValue({
      challenge: "abc123xyz",
      expiresAt: new Date(Date.now() + TELEGRAM_LINK_POLL_MS + 400).toISOString(),
    })
    const { default: SettingsPage } = await import("./SettingsPage")
    render(<SettingsPage />)
    expect(await screen.findByRole("heading", { name: "Connected channels" })).toBeTruthy()
    await userEvent.click(screen.getByRole("button", { name: "Connect Telegram" }))
    expect(await screen.findByText("Waiting for connection...")).toBeTruthy()
    await vi.advanceTimersByTimeAsync(TELEGRAM_LINK_POLL_MS)
    const calls = getConnectedChannels.mock.calls.length
    expect(calls).toBeGreaterThan(1)
    await vi.advanceTimersByTimeAsync(TELEGRAM_LINK_POLL_MS)
    expect(await screen.findByText("This linking code has expired.")).toBeTruthy()
    expect(screen.queryByText("Waiting for connection...")).toBeNull()
    await vi.advanceTimersByTimeAsync(TELEGRAM_LINK_POLL_MS * 2)
    expect(getConnectedChannels.mock.calls.length).toBe(calls)
  })

  it("shows challenge errors without a code", async () => {
    createTelegramLinkChallenge.mockRejectedValueOnce(new ApiError("Authentication required", 401))
    const { default: SettingsPage } = await import("./SettingsPage")
    const view = render(<SettingsPage />)
    expect(await screen.findByRole("button", { name: "Connect Telegram" })).toBeTruthy()
    await userEvent.click(screen.getByRole("button", { name: "Connect Telegram" }))
    expect(await screen.findByText("Authentication required")).toBeTruthy()
    expect(screen.queryByText(/\/link /)).toBeNull()
    expect(screen.getByText("Telegram").parentElement?.textContent).toContain("Not connected")

    createTelegramLinkChallenge.mockRejectedValueOnce(new ApiError("This account already has a Telegram account linked.", 409))
    await userEvent.click(screen.getByRole("button", { name: "Connect Telegram" }))
    expect(await screen.findByText("Telegram is already connected.")).toBeTruthy()

    createTelegramLinkChallenge.mockRejectedValueOnce(new ApiError("Request failed (500).", 500))
    await userEvent.click(screen.getByRole("button", { name: "Connect Telegram" }))
    expect(await screen.findByText("Request failed (500).")).toBeTruthy()
    view.unmount()
  })

  it("keeps the dialog open when a poll fails, and stops on an invalid session", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] })
    getConnectedChannels
      .mockResolvedValueOnce(disconnected)
      .mockRejectedValueOnce(new ApiError("Request failed (500).", 500))
      .mockRejectedValueOnce(new ApiError("Authentication required", 401))
    const { default: SettingsPage } = await import("./SettingsPage")
    render(<SettingsPage />)
    expect(await screen.findByRole("heading", { name: "Connected channels" })).toBeTruthy()
    await userEvent.click(screen.getByRole("button", { name: "Connect Telegram" }))
    expect(await screen.findByText("/link abc123xyz")).toBeTruthy()
    await vi.advanceTimersByTimeAsync(TELEGRAM_LINK_POLL_MS)
    expect(await screen.findByText("Still waiting for Telegram.")).toBeTruthy()
    expect(screen.getByText("/link abc123xyz")).toBeTruthy()
    await vi.advanceTimersByTimeAsync(TELEGRAM_LINK_POLL_MS)
    expect(await screen.findByText("Authentication required")).toBeTruthy()
    const calls = getConnectedChannels.mock.calls.length
    await vi.advanceTimersByTimeAsync(TELEGRAM_LINK_POLL_MS * 2)
    expect(getConnectedChannels.mock.calls.length).toBe(calls)
  })
})
