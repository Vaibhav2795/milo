export function telegramAccountConnectionMessage(webUrl: string) {
  return [
    "🔐 Connect your Milo account",
    "",
    "To use Milo on Telegram, sign in to the Milo web app and connect your Telegram account.",
    "",
    webUrl,
  ].join("\n")
}
