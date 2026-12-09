import { API_BASE_URL, ApiError, apiGet, readErrorMessage } from "../lib/apiClient"

export type VoiceStatus = { enabled: boolean; maxSeconds: number }

export function getVoiceStatus(signal?: AbortSignal): Promise<VoiceStatus> {
  return apiGet<VoiceStatus>("/api/voice", signal)
}

/** Sends a recording and gets its text back. Nothing is saved until the text is sent as a message. */
export async function transcribeVoice(audio: Blob, signal?: AbortSignal, seconds?: number): Promise<string> {
  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}/api/voice/transcribe`, {
      method: "POST",
      credentials: "include",
      signal,
      headers: {
        Accept: "application/json",
        "Content-Type": audio.type || "audio/webm",
        // How long it was: AI spend for voice is priced per second.
        ...(seconds && seconds > 0 ? { "X-Audio-Seconds": seconds.toFixed(1) } : {}),
      },
      body: audio,
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error
    throw new ApiError("Couldn’t reach the server.")
  }
  if (!response.ok) throw new ApiError(await readErrorMessage(response), response.status)
  return ((await response.json()) as { text: string }).text
}
