export type ConnectedChannel = {
  connected: boolean
  username?: string
}

export type ConnectedChannels = {
  telegram: ConnectedChannel
  whatsapp: ConnectedChannel
}

export type TelegramLinkChallenge = {
  challenge: string
  expiresAt: string
}
