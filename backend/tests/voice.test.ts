import { beforeEach, describe, expect, it, vi } from "vitest"
import type { FastifyInstance } from "fastify"

import {
  audioType,
  OpenAICompatibleTranscriber,
  SarvamTranscriber,
  SpeechError,
} from "../src/modules/speech/speech-to-text.js"
import { withSessionCookie } from "./with-session.js"

const userId = "ac76ac05-412e-423f-8c9e-362df136c86e"

// The route builds its transcriber once, from the environment: hand it this fake.
const { fake, allowance } = vi.hoisted(() => ({
  fake: { provider: "sarvam", model: "saaras:v4", transcribe: vi.fn() },
  allowance: { take: vi.fn(), giveBack: vi.fn() },
}))

vi.mock("../src/modules/speech/speech-to-text.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/modules/speech/speech-to-text.js")>()),
  createTranscriber: () => fake,
}))

const { createTranscriber: realCreate } = await vi.importActual<typeof import("../src/modules/speech/speech-to-text.js")>(
  "../src/modules/speech/speech-to-text.js",
)

vi.mock("../src/modules/index.js", () => ({
  allowanceService: allowance,
  sessionService: {
    resolveAuthenticatedUser: async (token: string) =>
      token === "test-session" ? { id: userId, email: "user@example.com" } : null,
  },
}))
vi.mock("../src/modules/telegram/telegram.webhook.js", () => ({ telegramWebhook: vi.fn(), createTelegramWebhook: vi.fn() }))
vi.mock("../src/db/prisma.js", () => ({ prisma: {} }))

const { buildApp } = await import("../src/app.js")

/** A fake fetch that records the request and answers with `body`. */
function fakeFetch(status: number, body: unknown) {
  const calls: { url: string; init: RequestInit }[] = []
  const impl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init! })
    return new Response(typeof body === "string" ? body : JSON.stringify(body), { status })
  })
  return { impl: impl as unknown as typeof fetch, calls }
}

const audio = Buffer.alloc(4000, 1)

describe("speech providers", () => {
  it("sends Sarvam the audio with auto language detection and the app's vocabulary", async () => {
    const { impl, calls } = fakeFetch(200, { transcript: " स्विगी पे 500 ", language_code: "hi-IN" })
    const result = await new SarvamTranscriber("key-1", "saaras:v4", impl).transcribe(audio, "audio/webm")

    expect(result).toEqual({ text: "स्विगी पे 500", language: "hi-IN" })
    expect(calls[0]!.url).toBe("https://api.sarvam.ai/speech-to-text")
    expect(calls[0]!.init.headers).toEqual({ "api-subscription-key": "key-1" })
    const form = calls[0]!.init.body as FormData
    expect(form.get("model")).toBe("saaras:v4")
    expect(form.get("language_code")).toBe("unknown")
    expect(JSON.parse(String(form.get("keyterms")))).toContain("Swiggy")
    expect((form.get("file") as File).name).toBe("voice.webm")
  })

  it("uses the OpenAI transcription API on Groq, naming the file so the format is known", async () => {
    const { impl, calls } = fakeFetch(200, { text: "450 Swiggy" })
    const result = await new OpenAICompatibleTranscriber("groq", "key-2", "whisper-large-v3-turbo", impl).transcribe(audio, "audio/mp4")

    expect(result.text).toBe("450 Swiggy")
    expect(calls[0]!.url).toBe("https://api.groq.com/openai/v1/audio/transcriptions")
    expect(calls[0]!.init.headers).toEqual({ authorization: "Bearer key-2" })
    expect(((calls[0]!.init.body as FormData).get("file") as File).name).toBe("voice.mp4")
  })

  it("turns provider errors into SpeechError, noting when the note was too long", async () => {
    const long = fakeFetch(400, { error: { message: "Audio duration exceeds the maximum limit of 30 seconds" } })
    await expect(new SarvamTranscriber("k", "saaras:v4", long.impl).transcribe(audio, "audio/webm")).rejects.toMatchObject({
      tooLong: true,
    })
    const down = fakeFetch(503, "unavailable")
    await expect(new SarvamTranscriber("k", "saaras:v4", down.impl).transcribe(audio, "audio/webm")).rejects.toBeInstanceOf(
      SpeechError,
    )
  })

  it("is off without a provider or its key", () => {
    expect(realCreate({})).toBeNull()
    expect(realCreate({ STT_PROVIDER: "sarvam" })).toBeNull()
    expect(realCreate({ STT_PROVIDER: "sarvam", SARVAM_API_KEY: "k" })?.provider).toBe("sarvam")
    expect(realCreate({ STT_PROVIDER: "groq", GROQ_API_KEY: "k" })?.provider).toBe("groq")
  })

  it("accepts the containers browsers record in", () => {
    expect(audioType("audio/webm;codecs=opus")).toBe("audio/webm")
    expect(audioType("audio/mp4")).toBe("audio/mp4")
    expect(audioType("video/webm")).toBeNull()
    expect(audioType(undefined)).toBeNull()
  })
})

describe("voice routes", () => {
  beforeEach(() => {
    fake.transcribe.mockReset().mockResolvedValue({ text: "450 Swiggy", language: "en-IN" })
    allowance.take.mockReset().mockResolvedValue({ ok: true })
    allowance.giveBack.mockReset().mockResolvedValue(undefined)
  })

  it("counts a voice note as one AI use, and stops at the free limit", async () => {
    const app = withSessionCookie(buildApp())
    expect((await post(app, audio)).statusCode).toBe(200)
    expect(allowance.take).toHaveBeenCalledWith(userId, "ai")

    allowance.take.mockResolvedValue({ ok: false, limit: 10 })
    fake.transcribe.mockClear()
    const limited = await post(app, audio)
    expect(limited.statusCode).toBe(429)
    expect(limited.json().error).toMatchObject({ code: "AI_LIMIT" })
    expect(fake.transcribe).not.toHaveBeenCalled()
  })

  it("gives the use back when the provider fails", async () => {
    fake.transcribe.mockRejectedValue(new SpeechError("down"))
    await post(withSessionCookie(buildApp()), audio)
    expect(allowance.giveBack).toHaveBeenCalledWith(userId, "ai")
  })

  const post = (app: { inject: FastifyInstance["inject"] }, body: Buffer, type = "audio/webm;codecs=opus") =>
    app.inject({ method: "POST", url: "/api/voice/transcribe", headers: { "content-type": type }, payload: body })

  it("requires a session", async () => {
    const response = await post(buildApp(), audio)
    expect(response.statusCode).toBe(401)
    expect(fake.transcribe).not.toHaveBeenCalled()
  })

  it("says whether voice is on", async () => {
    const app = withSessionCookie(buildApp())
    expect((await app.inject({ method: "GET", url: "/api/voice" })).json()).toEqual({ enabled: true, maxSeconds: 30 })
  })

  it("returns the transcript without saving anything", async () => {
    const app = withSessionCookie(buildApp())
    const response = await post(app, audio)
    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ text: "450 Swiggy", language: "en-IN" })
    expect(fake.transcribe).toHaveBeenCalledWith(audio, "audio/webm")
  })

  it("rejects what isn't audio and audio that's too big", async () => {
    const app = withSessionCookie(buildApp())
    expect((await post(app, audio, "audio/flac-ish")).statusCode).toBe(415)
    expect((await post(app, Buffer.alloc(3 * 1024 * 1024), "audio/webm")).statusCode).toBe(413)
    expect(fake.transcribe).not.toHaveBeenCalled()
  })

  it("treats a near-empty recording as silence", async () => {
    const app = withSessionCookie(buildApp())
    expect((await post(app, Buffer.alloc(200))).json()).toEqual({ text: "", language: null })
  })

  it("explains provider failures", async () => {
    const app = withSessionCookie(buildApp())
    fake.transcribe.mockRejectedValueOnce(new SpeechError("x", true))
    expect((await post(app, audio)).json().error.code).toBe("TOO_LONG")
    fake.transcribe.mockRejectedValueOnce(new SpeechError("x"))
    expect((await post(app, audio)).statusCode).toBe(502)
  })
})
