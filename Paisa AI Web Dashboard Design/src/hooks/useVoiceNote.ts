import { useCallback, useEffect, useRef, useState } from "react"
import { getVoiceStatus, transcribeVoice } from "../api/voice"
import { ApiError } from "../lib/apiClient"

export type VoicePhase = "idle" | "starting" | "recording" | "transcribing"

/** Formats browsers record in, best first. Every provider we use reads all of them. */
const TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"]

function recorderType(): string | undefined {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") return undefined
  return TYPES.find((type) => MediaRecorder.isTypeSupported(type))
}

function canRecord(): boolean {
  return typeof window !== "undefined" && typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia
}

type Options = {
  /** The words heard, to put in the message box. */
  onText: (text: string) => void
  onError: (message: string) => void
}

/**
 * Record a short voice note and turn it into text. The microphone is only on
 * while recording; the level drives a small meter so people can see it's listening.
 */
export function useVoiceNote({ onText, onError }: Options) {
  const [available, setAvailable] = useState(false)
  const [maxSeconds, setMaxSeconds] = useState(30)
  const [phase, setPhase] = useState<VoicePhase>("idle")
  const [elapsed, setElapsed] = useState(0)
  const [level, setLevel] = useState(0)

  const recorder = useRef<MediaRecorder | null>(null)
  const stream = useRef<MediaStream | null>(null)
  const chunks = useRef<Blob[]>([])
  /** When recording began, so the server can price the note by its length. */
  const startedAt = useRef(0)
  const cancelled = useRef(false)
  const timers = useRef<{ tick?: number; frame?: number; audio?: AudioContext }>({})
  const request = useRef<AbortController | null>(null)
  const callbacks = useRef({ onText, onError })
  callbacks.current = { onText, onError }

  useEffect(() => {
    if (!canRecord()) return
    const controller = new AbortController()
    getVoiceStatus(controller.signal)
      .then((status) => {
        setAvailable(status.enabled)
        setMaxSeconds(status.maxSeconds)
      })
      .catch(() => setAvailable(false))
    return () => controller.abort()
  }, [])

  const release = useCallback(() => {
    window.clearInterval(timers.current.tick)
    if (timers.current.frame) cancelAnimationFrame(timers.current.frame)
    void timers.current.audio?.close().catch(() => {})
    timers.current = {}
    stream.current?.getTracks().forEach((track) => track.stop())
    stream.current = null
    setLevel(0)
  }, [])

  useEffect(
    () => () => {
      cancelled.current = true
      recorder.current?.state === "recording" && recorder.current.stop()
      request.current?.abort()
      release()
    },
    [release],
  )

  const finish = useCallback(
    async (type: string) => {
      release()
      if (cancelled.current) {
        setPhase("idle")
        return
      }
      const audio = new Blob(chunks.current, { type: type.split(";")[0] })
      chunks.current = []
      setPhase("transcribing")
      request.current = new AbortController()
      try {
        const seconds = (performance.now() - startedAt.current) / 1000
        const text = (await transcribeVoice(audio, request.current.signal, seconds)).trim()
        if (text) callbacks.current.onText(text)
        else callbacks.current.onError("I didn't catch that. Try again a little closer to the mic.")
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return
        callbacks.current.onError(error instanceof ApiError ? error.message : "Couldn't hear that. Try again, or type it.")
      } finally {
        request.current = null
        setPhase("idle")
      }
    },
    [release],
  )

  const start = useCallback(async () => {
    if (phase !== "idle") return
    // The button is always there; until speech-to-text is set up it says so rather than record.
    if (!available) {
      callbacks.current.onError(canRecord() ? "Voice notes are coming soon. For now, type or paste." : "This browser can't record audio.")
      return
    }
    setPhase("starting")
    cancelled.current = false
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
      })
      stream.current = media
      const type = recorderType()
      const rec = new MediaRecorder(media, type ? { mimeType: type, audioBitsPerSecond: 32_000 } : undefined)
      recorder.current = rec
      chunks.current = []
      rec.ondataavailable = (event) => event.data.size > 0 && chunks.current.push(event.data)
      rec.onstop = () => void finish(rec.mimeType || type || "audio/webm")
      startedAt.current = performance.now()
      rec.start()

      const began = performance.now()
      setElapsed(0)
      setPhase("recording")
      timers.current.tick = window.setInterval(() => {
        const seconds = (performance.now() - began) / 1000
        setElapsed(Math.floor(seconds))
        if (seconds >= maxSeconds && rec.state === "recording") rec.stop()
      }, 250)

      // A live level for the meter. Optional: recording works without it.
      try {
        const audio = new AudioContext()
        const analyser = audio.createAnalyser()
        analyser.fftSize = 256
        audio.createMediaStreamSource(media).connect(analyser)
        const samples = new Uint8Array(analyser.fftSize)
        timers.current.audio = audio
        const read = () => {
          analyser.getByteTimeDomainData(samples)
          let peak = 0
          for (const sample of samples) peak = Math.max(peak, Math.abs(sample - 128))
          setLevel(Math.min(1, peak / 64))
          timers.current.frame = requestAnimationFrame(read)
        }
        read()
      } catch {
        // No meter; still recording.
      }
    } catch (error) {
      release()
      setPhase("idle")
      const name = error instanceof DOMException ? error.name : ""
      callbacks.current.onError(
        name === "NotAllowedError" || name === "SecurityError"
          ? "Milo needs the microphone for voice. Allow it in your browser's site settings."
          : name === "NotFoundError"
            ? "No microphone found."
            : "Couldn't start the microphone.",
      )
    }
  }, [available, phase, maxSeconds, finish, release])

  /** Stop and turn it into text. */
  const stop = useCallback(() => {
    if (recorder.current?.state === "recording") recorder.current.stop()
  }, [])

  /** Stop and throw the recording away. */
  const cancel = useCallback(() => {
    cancelled.current = true
    if (recorder.current?.state === "recording") recorder.current.stop()
    else release()
    setPhase("idle")
  }, [release])

  return { available, phase, elapsed, maxSeconds, level, start, stop, cancel }
}
