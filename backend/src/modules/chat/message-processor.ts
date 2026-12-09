import type { AIParser } from "../ai/ai.parser.js"
import { preferencesService, userService } from "../index.js"
import { handleIntent } from "../telegram/intent.handler.js"
import { applyPendingGoalChoice } from "../telegram/goal-replies.js"
import { applyPendingTransactionChoice } from "../telegram/transaction-correction.js"
import { resolveIntent } from "../telegram/message.router.js"
import { recordBankSmsTransaction } from "../transaction-input/bank-sms.service.js"
import { isNonTransactionalIciciSms } from "../transaction-input/icici-bank.parser.js"
import { parseBankSms } from "../transaction-input/bank-sms.registry.js"
import type { InboundMessage } from "./inbound-message.js"
import { detectLanguage } from "../assistant/language.js"
import { replies } from "../assistant/replies.js"
import { withAiContext } from "../usage/ai-usage.js"
import type { Allowance } from "../usage/allowance.service.js"

/**
 * Turns one user message into Milo's reply, the same way on every channel:
 * bank SMS first, then answers to a pending "which one?" question, then
 * commands and natural language.
 */
export async function processMessage(input: {
  userId: string
  message: InboundMessage
  aiParser: AIParser
  /** The free plan's daily allowance; absent means no limit. */
  allowance?: Allowance | null
}): Promise<string> {
  const { userId, message, aiParser, allowance } = input

  if (isNonTransactionalIciciSms(message.text)) {
    const preferences = await preferencesService.find(userId)
    return creditCardPaymentReply(preferences?.language ?? "HINGLISH")
  }

  const parsedBankSms = parseBankSms(message.text)

  if (parsedBankSms) {
    return recordBankSmsTransaction({ userId, message, parsed: parsedBankSms })
  }

  const choice = await applyPendingTransactionChoice(userId, message.chatKey, message.text)

  if (choice) {
    return choice
  }

  const goalChoice = await applyPendingGoalChoice(userId, message.chatKey, message.text)

  if (goalChoice) {
    return goalChoice
  }

  let limitReached: number | null = null
  const intent = await resolveIntent(message.text, async (text) => {
    if (!aiParser.enabled) return aiParser.parse(text)

    if (allowance) {
      const taken = await allowance.take(userId, "ai")
      if (!taken.ok) {
        limitReached = taken.limit
        return { intent: "UNKNOWN" }
      }
    }
    const parsed = await withAiContext({ userId, feature: "TELEGRAM" }, () => aiParser.parse(text))
    if (parsed.intent === "UNKNOWN") await allowance?.giveBack(userId, "ai")
    return parsed
  })

  if (limitReached !== null) {
    return replies.aiLimit(detectLanguage(message.text), limitReached)
  }

  if ("language" in intent && intent.language) {
    await userService.updatePreferredLanguage(userId, intent.language)
  }

  return handleIntent(intent, {
    userId,
    message,
    aiEnabled: aiParser.enabled,
  })
}

function creditCardPaymentReply(language: "ENGLISH" | "HINDI" | "HINGLISH") {
  if (language === "HINDI") {
    return "यह क्रेडिट कार्ड बिल भुगतान लग रहा है, इसलिए मैंने इसे आय के रूप में दर्ज नहीं किया।"
  }

  if (language === "ENGLISH") {
    return "This looks like a credit-card bill payment, so I didn't record it as income."
  }

  return "Ye credit card bill payment lag raha hai, isliye maine ise transaction ke roop mein record nahi kiya."
}
