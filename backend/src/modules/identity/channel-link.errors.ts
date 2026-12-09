export class ChannelOwnedByAnotherUserError extends Error {
  readonly statusCode = 409

  constructor(channel: "Telegram" | "WhatsApp") {
    super(`${channel} account is already linked to another Milo account.`)
    this.name = "ChannelOwnedByAnotherUserError"
  }
}

export class UserChannelAlreadyLinkedError extends Error {
  readonly statusCode = 409

  constructor(channel: "Telegram" | "WhatsApp") {
    super(`This account already has a ${channel} account linked.`)
    this.name = "UserChannelAlreadyLinkedError"
  }
}
