import { apiGet, apiSend } from "../lib/apiClient"
import type { ConnectedChannels, TelegramLinkChallenge } from "../types/channel"

export function getConnectedChannels(signal?: AbortSignal): Promise<ConnectedChannels> {
  return apiGet<ConnectedChannels>("/api/account/channels", signal)
}

export function createTelegramLinkChallenge(): Promise<TelegramLinkChallenge> {
  return apiSend<TelegramLinkChallenge>("/api/account/channels/telegram/challenge", "POST") as Promise<TelegramLinkChallenge>
}

export function disconnectTelegram(): Promise<null> {
  return apiSend<null>("/api/account/channels/telegram", "DELETE")
}

export function disconnectWhatsApp(): Promise<null> {
  return apiSend<null>("/api/account/channels/whatsapp", "DELETE")
}
