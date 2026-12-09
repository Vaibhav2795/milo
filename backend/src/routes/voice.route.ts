import type { FastifyPluginAsync } from "fastify"

import { currentUser, requireAuth } from "../modules/auth/require-auth.js"
import { reportAiUsage, withAiContext } from "../modules/usage/ai-usage.js"
import type { Allowance } from "../modules/usage/allowance.service.js"
import { audioType, MAX_BYTES, MAX_SECONDS, SpeechError, type Transcriber } from "../modules/speech/speech-to-text.js"

type Options = {
  /** Injected in tests (null = voice off); read from the environment otherwise. */
  transcriber?: Transcriber | null
  /** Injected in tests (null = no limits); the free plan's allowance otherwise. */
  allowance?: Allowance | null
}

async function loadDefaultAllowance(): Promise<Allowance> {
  return (await import("../modules/index.js")).allowanceService
}

/** How long the recording was, as the app says; the longest allowed when it doesn't. */
function recordedSeconds(header: string | string[] | undefined): number {
  const seconds = Number(Array.isArray(header) ? header[0] : header)
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, MAX_SECONDS) : MAX_SECONDS
}

let defaultTranscriber: Promise<Transcriber | null> | null = null

function loadDefaultTranscriber(): Promise<Transcriber | null> {
  defaultTranscriber ??= (async () => {
    const [{ env }, { createTranscriber }] = await Promise.all([
      import("../../config/env.js"),
      import("../modules/speech/speech-to-text.js"),
    ])
    return createTranscriber(env)
  })()
  return defaultTranscriber
}

/**
 * Voice notes. The browser records up to 30 seconds and posts the audio as the
 * request body; the transcript goes back to the composer, where the user can
 * fix it before sending. Nothing is saved here.
 */
export const voiceRoute: FastifyPluginAsync<Options> = async (app, options) => {
  const transcriber = () =>
    options.transcriber !== undefined ? Promise.resolve(options.transcriber) : loadDefaultTranscriber()

  // Audio arrives as the raw body, scoped to this plugin.
  app.addContentTypeParser(/^audio\//, { parseAs: "buffer", bodyLimit: MAX_BYTES }, (_request, body, done) => {
    done(null, body)
  })

  app.addHook("preHandler", requireAuth)

  app.get("/api/voice", async () => {
    const active = await transcriber()
    return { enabled: active !== null, maxSeconds: MAX_SECONDS }
  })

  app.post(
    "/api/voice/transcribe",
    { config: { rateLimit: { max: 12, timeWindow: "1 minute" } }, bodyLimit: MAX_BYTES },
    async (request, reply) => {
      const active = await transcriber()
      if (!active) {
        return reply.status(503).send({ error: { code: "VOICE_OFF", message: "Voice input isn't set up yet." } })
      }

      const type = audioType(request.headers["content-type"])
      const audio = request.body
      if (!type || !Buffer.isBuffer(audio)) {
        return reply.status(415).send({ error: { code: "UNSUPPORTED_AUDIO", message: "Send a voice note as audio." } })
      }
      if (audio.length < 1000) {
        return reply.send({ text: "", language: null })
      }

      // A voice note is one AI use on the free plan.
      const userId = currentUser(request).id
      const allowance = options.allowance !== undefined ? options.allowance : await loadDefaultAllowance()
      if (allowance) {
        const taken = await allowance.take(userId, "ai")
        if (!taken.ok) {
          return reply.status(429).send({
            error: {
              code: "AI_LIMIT",
              message: `You've used today's ${taken.limit} free AI messages; they're back at midnight. You can still type, like “450 Swiggy”.`,
            },
          })
        }
      }

      try {
        const transcript = await withAiContext({ userId, feature: "VOICE" }, async () => {
          const heard = await active.transcribe(audio, type)
          reportAiUsage({ provider: active.provider, model: active.model, audioSeconds: recordedSeconds(request.headers["x-audio-seconds"]) })
          return heard
        })
        return reply.send(transcript)
      } catch (error) {
        await allowance?.giveBack(userId, "ai")
        if (error instanceof SpeechError) {
          request.log.warn({ provider: active.provider, tooLong: error.tooLong }, "Transcription failed")
          return error.tooLong
            ? reply.status(413).send({
                error: { code: "TOO_LONG", message: `Keep voice notes under ${MAX_SECONDS} seconds.` },
              })
            : reply.status(502).send({
                error: { code: "TRANSCRIBE_FAILED", message: "Couldn't hear that. Try again, or type it." },
              })
        }
        throw error
      }
    },
  )
}
