import { useCallback, useEffect, useState } from "react"
import { disconnectTelegram, disconnectWhatsApp, getConnectedChannels, createTelegramLinkChallenge } from "../api/channels"
import { ApiError } from "../lib/apiClient"
import type { ConnectedChannels, TelegramLinkChallenge } from "../types/channel"

type ChannelName = "telegram" | "whatsapp"

type ChannelsState = {
  channels: ConnectedChannels | null
  isLoading: boolean
  error: string | null
  actionError: string | null
  disconnecting: ChannelName | null
  notice: string | null
  reload: () => void
  refreshChannels: () => Promise<ConnectedChannels>
  createTelegramLink: () => Promise<TelegramLinkChallenge>
  disconnect: (channel: ChannelName) => Promise<boolean>
}

export function useChannels(): ChannelsState {
  const [channels, setChannels] = useState<ConnectedChannels | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [disconnecting, setDisconnecting] = useState<ChannelName | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [refreshToken, setRefreshToken] = useState(0)

  const reload = useCallback(() => setRefreshToken((value) => value + 1), [])

  const refreshChannels = useCallback(async () => {
    const response = await getConnectedChannels()
    setChannels(response)
    return response
  }, [])

  const createTelegramLink = useCallback(() => createTelegramLinkChallenge(), [])

  useEffect(() => {
    const controller = new AbortController()
    setIsLoading(true)
    setError(null)

    getConnectedChannels(controller.signal)
      .then((response) => {
        setChannels(response)
        setIsLoading(false)
      })
      .catch((caught: unknown) => {
        if (caught instanceof DOMException && caught.name === "AbortError") return
        setChannels(null)
        setError(caught instanceof ApiError ? caught.message : "Couldn’t load connected channels.")
        setIsLoading(false)
      })

    return () => controller.abort()
  }, [refreshToken])

  const disconnect = useCallback(async (channel: ChannelName) => {
    setDisconnecting(channel)
    setActionError(null)
    setNotice(null)

    try {
      if (channel === "telegram") await disconnectTelegram()
      else await disconnectWhatsApp()
      setRefreshToken((value) => value + 1)
      setNotice(channel === "telegram" ? "Telegram disconnected." : "WhatsApp disconnected.")
      return true
    } catch (caught: unknown) {
      setActionError(caught instanceof ApiError ? caught.message : "Couldn’t disconnect this channel.")
      return false
    } finally {
      setDisconnecting(null)
    }
  }, [])

  return { channels, isLoading, error, actionError, disconnecting, notice, reload, refreshChannels, createTelegramLink, disconnect }
}
