import { act, cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ToastProvider } from "../components/Toast"
import { ApiError } from "../lib/apiClient"
import ChatPage from "./ChatPage"

const getVoiceStatus = vi.fn()
const transcribeVoice = vi.fn()
const sendWebChatMessage = vi.fn()

vi.mock("../api/voice", () => ({
  getVoiceStatus: (...args: unknown[]) => getVoiceStatus(...args),
  transcribeVoice: (...args: unknown[]) => transcribeVoice(...args),
}))

vi.mock("../api/chat", () => ({
  sendWebChatMessage: (...args: unknown[]) => sendWebChatMessage(...args),
  getWebChatHistory: async () => ({ conversation: null, messages: [] }),
  confirmDraft: vi.fn(),
  discardDraft: vi.fn(),
  undoDraft: vi.fn(),
}))

vi.mock("../api/categories", () => ({ listCategories: async () => ({ data: [] }) }))

/** Stands in for the browser's recorder: stopping hands over one chunk of audio. */
class FakeRecorder {
  static isTypeSupported = (type: string) => type.startsWith("audio/webm")
  static last: FakeRecorder | null = null
  state: "inactive" | "recording" = "inactive"
  mimeType = "audio/webm;codecs=opus"
  ondataavailable: ((event: { data: Blob }) => void) | null = null
  onstop: (() => void) | null = null
  constructor() {
    FakeRecorder.last = this
  }
  start() {
    this.state = "recording"
  }
  stop() {
    this.state = "inactive"
    this.ondataavailable?.({ data: new Blob(["voice"], { type: "audio/webm" }) })
    this.onstop?.()
  }
}

const track = { stop: vi.fn() }
const getUserMedia = vi.fn()

function renderPage() {
  render(
    <ToastProvider>
      <ChatPage />
    </ToastProvider>,
  )
}

describe("Voice notes", () => {
  beforeEach(() => {
    vi.stubGlobal("MediaRecorder", FakeRecorder)
    Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia }, configurable: true })
    getUserMedia.mockResolvedValue({ getTracks: () => [track] })
    getVoiceStatus.mockResolvedValue({ enabled: true, maxSeconds: 30 })
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
    vi.unstubAllGlobals()
  })

  it("records, turns speech into text in the box, and leaves sending to the user", async () => {
    transcribeVoice.mockResolvedValue("swiggy pe 450")
    renderPage()

    await userEvent.click(await screen.findByRole("button", { name: "Record a voice note" }))
    expect(await screen.findByText("Recording")).toBeTruthy()
    await userEvent.click(screen.getByRole("button", { name: "Done, turn it into text" }))

    const box = (await screen.findByLabelText("Message Milo")) as HTMLTextAreaElement
    expect(box.value).toBe("swiggy pe 450")
    expect(transcribeVoice).toHaveBeenCalledWith(expect.any(Blob), expect.anything(), expect.any(Number))
    expect((transcribeVoice.mock.calls[0]![0] as Blob).type).toBe("audio/webm")
    expect(track.stop).toHaveBeenCalled()
    expect(sendWebChatMessage).not.toHaveBeenCalled()
    // With text in the box, Send takes the mic's place.
    expect(screen.getByRole("button", { name: "Send" })).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Record a voice note" })).toBeNull()
  })

  it("throws a cancelled recording away", async () => {
    renderPage()
    await userEvent.click(await screen.findByRole("button", { name: "Record a voice note" }))
    await userEvent.click(await screen.findByRole("button", { name: "Cancel recording" }))

    expect(transcribeVoice).not.toHaveBeenCalled()
    expect(track.stop).toHaveBeenCalled()
    expect(await screen.findByRole("button", { name: "Record a voice note" })).toBeTruthy()
  })

  it("stops by itself at the time limit", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "performance"] })
    transcribeVoice.mockResolvedValue("chai 20")
    try {
      renderPage()
      await act(async () => {})
      screen.getByRole("button", { name: "Record a voice note" }).click()
      await act(async () => {})
      expect(FakeRecorder.last?.state).toBe("recording")
      await act(async () => {
        vi.advanceTimersByTime(30_500)
      })
      expect(FakeRecorder.last?.state).toBe("inactive")
      expect(transcribeVoice).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it("explains a blocked microphone and a failed transcription", async () => {
    getUserMedia.mockRejectedValueOnce(new DOMException("denied", "NotAllowedError"))
    renderPage()
    await userEvent.click(await screen.findByRole("button", { name: "Record a voice note" }))
    expect(await screen.findByText(/needs the microphone/)).toBeTruthy()

    transcribeVoice.mockRejectedValueOnce(new ApiError("Keep voice notes under 30 seconds.", 413))
    await userEvent.click(screen.getByRole("button", { name: "Record a voice note" }))
    await userEvent.click(await screen.findByRole("button", { name: "Done, turn it into text" }))
    expect(await screen.findByText("Keep voice notes under 30 seconds.")).toBeTruthy()
  })

  it("shows the mic before voice is set up, and says it's coming instead of recording", async () => {
    getVoiceStatus.mockResolvedValue({ enabled: false, maxSeconds: 30 })
    renderPage()
    await act(async () => {})
    await userEvent.click(await screen.findByRole("button", { name: "Record a voice note" }))
    expect(await screen.findByText("Voice notes are coming soon. For now, type or paste.")).toBeTruthy()
    expect(navigator.mediaDevices.getUserMedia).not.toHaveBeenCalled()
    expect(screen.queryByText("Recording")).toBeNull()
  })
})
