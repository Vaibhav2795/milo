/**
 * Voice notes to text. One provider, picked by STT_PROVIDER, behind one small
 * interface. The transcript goes back to the composer for the user to check,
 * then through the normal chat pipeline like anything typed.
 */

export type Transcript = { text: string; language: string | null }

export interface Transcriber {
  readonly provider: SpeechProvider
  readonly model: string
  transcribe(audio: Buffer, mimeType: string): Promise<Transcript>
}

export type SpeechProvider = "sarvam" | "groq" | "openai"

/** The provider answered with an error, or couldn't be reached. */
export class SpeechError extends Error {
  constructor(
    message: string,
    /** The recording was too long for the provider. */
    readonly tooLong = false,
  ) {
    super(message)
    this.name = "SpeechError"
  }
}

/** Longest voice note we accept; Sarvam's synchronous API stops at 30 seconds. */
export const MAX_SECONDS = 30
/** Generous for 30 s of Opus, AAC or 16 kHz WAV. */
export const MAX_BYTES = 2 * 1024 * 1024

/** Container types browsers record in, with the file extension providers use to read them. */
const EXTENSIONS: Record<string, string> = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "mp4",
  "audio/x-m4a": "m4a",
  "audio/m4a": "m4a",
  "audio/aac": "aac",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
}

/** `audio/webm;codecs=opus` → `audio/webm`, or null when we don't accept it. */
export function audioType(contentType: string | undefined): string | null {
  const base = contentType?.split(";")[0]?.trim().toLowerCase() ?? ""
  return base in EXTENSIONS ? base : null
}

/** Words people say to Milo that general models often mishear. */
export const VOCABULARY = [
  "Milo",
  "Swiggy",
  "Zomato",
  "Blinkit",
  "Zepto",
  "Instamart",
  "BigBasket",
  "Uber",
  "Ola",
  "Rapido",
  "Amazon",
  "Flipkart",
  "Myntra",
  "Netflix",
  "Hotstar",
  "Spotify",
  "Paytm",
  "PhonePe",
  "Google Pay",
  "UPI",
  "EMI",
  "SIP",
  "rupees",
  "lakh",
  "kharch",
  "budget",
]

type Fetch = typeof fetch

function audioFile(audio: Buffer, mimeType: string): Blob {
  return new Blob([new Uint8Array(audio)], { type: mimeType })
}

function fileName(mimeType: string): string {
  return `voice.${EXTENSIONS[mimeType] ?? "webm"}`
}

async function failure(response: Response, provider: string): Promise<SpeechError> {
  const body = await response.text().catch(() => "")
  const tooLong = /duration|too long|exceeds/i.test(body)
  // Keep the provider's words out of user-facing errors, but log enough to debug.
  console.error(`[speech] ${provider} answered ${response.status}: ${body.slice(0, 300)}`)
  return new SpeechError(`${provider} transcription failed (${response.status})`, tooLong)
}

async function send(fetchImpl: Fetch, provider: string, url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetchImpl(url, { ...init, signal: AbortSignal.timeout(20_000) })
  } catch (error) {
    console.error(`[speech] ${provider} unreachable:`, error instanceof Error ? error.message : error)
    throw new SpeechError(`${provider} unreachable`)
  }
}

/** Sarvam (Indian languages, Hinglish). Keeps Hindi words in Devanagari and English ones in English. */
export class SarvamTranscriber implements Transcriber {
  readonly provider = "sarvam" as const

  constructor(
    private readonly apiKey: string,
    readonly model = "saaras:v4",
    private readonly fetchImpl: Fetch = fetch,
  ) {}

  async transcribe(audio: Buffer, mimeType: string): Promise<Transcript> {
    const form = new FormData()
    form.append("file", audioFile(audio, mimeType), fileName(mimeType))
    form.append("model", this.model)
    form.append("mode", "codemix")
    form.append("language_code", "unknown")
    form.append("keyterms", JSON.stringify(VOCABULARY))

    const response = await send(this.fetchImpl, "sarvam", "https://api.sarvam.ai/speech-to-text", {
      method: "POST",
      headers: { "api-subscription-key": this.apiKey },
      body: form,
    })
    if (!response.ok) throw await failure(response, "sarvam")
    const json = (await response.json()) as { transcript?: string; language_code?: string | null }
    return { text: (json.transcript ?? "").trim(), language: json.language_code ?? null }
  }
}

/** Groq or OpenAI: both speak the OpenAI transcription API. */
export class OpenAICompatibleTranscriber implements Transcriber {
  constructor(
    readonly provider: "groq" | "openai",
    private readonly apiKey: string,
    readonly model: string,
    private readonly fetchImpl: Fetch = fetch,
  ) {}

  async transcribe(audio: Buffer, mimeType: string): Promise<Transcript> {
    const form = new FormData()
    form.append("file", audioFile(audio, mimeType), fileName(mimeType))
    form.append("model", this.model)
    form.append("response_format", "json")
    // A prompt nudges spelling of names; it is not an instruction.
    form.append("prompt", `Expenses in India. ${VOCABULARY.join(", ")}.`)

    const base = this.provider === "groq" ? "https://api.groq.com/openai/v1" : "https://api.openai.com/v1"
    const response = await send(this.fetchImpl, this.provider, `${base}/audio/transcriptions`, {
      method: "POST",
      headers: { authorization: `Bearer ${this.apiKey}` },
      body: form,
    })
    if (!response.ok) throw await failure(response, this.provider)
    const json = (await response.json()) as { text?: string; language?: string }
    return { text: (json.text ?? "").trim(), language: json.language ?? null }
  }
}

export type SpeechConfig = {
  STT_PROVIDER?: SpeechProvider
  STT_MODEL?: string
  SARVAM_API_KEY?: string
  GROQ_API_KEY?: string
  OPENAI_API_KEY?: string
}

/** Null when voice isn't set up: the app then hides the microphone. */
export function createTranscriber(config: SpeechConfig, fetchImpl: Fetch = fetch): Transcriber | null {
  switch (config.STT_PROVIDER) {
    case "sarvam":
      return config.SARVAM_API_KEY ? new SarvamTranscriber(config.SARVAM_API_KEY, config.STT_MODEL ?? "saaras:v4", fetchImpl) : missing("SARVAM_API_KEY")
    case "groq":
      return config.GROQ_API_KEY
        ? new OpenAICompatibleTranscriber("groq", config.GROQ_API_KEY, config.STT_MODEL ?? "whisper-large-v3-turbo", fetchImpl)
        : missing("GROQ_API_KEY")
    case "openai":
      return config.OPENAI_API_KEY
        ? new OpenAICompatibleTranscriber("openai", config.OPENAI_API_KEY, config.STT_MODEL ?? "gpt-4o-mini-transcribe", fetchImpl)
        : missing("OPENAI_API_KEY")
    default:
      return null
  }
}

function missing(key: string): null {
  console.warn(`[speech] STT_PROVIDER is set but ${key} is missing: voice input is off.`)
  return null
}
