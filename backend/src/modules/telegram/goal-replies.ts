import { goalContributionService, goalService, pendingActionService, preferencesService } from "../index.js"
import { parseMoneyAmount } from "../money/parse-money-amount.js"
import type {
  CreateGoalContributionIntent,
  CreateGoalIntent,
  DeleteGoalContributionIntent,
  DeleteGoalIntent,
  GetGoalContributionsIntent,
  GetGoalIntent,
  GetGoalProgressIntent,
  GetGoalsIntent,
  UpdateGoalIntent,
} from "../ai/ai.types.js"
import type {
  GoalContributionDeletePayload,
  GoalContributionDisambiguationPayload,
  GoalCreatePayload,
  GoalDisambiguationPayload,
  GoalPendingOperation,
} from "../pending-actions/pending-action.types.js"

type ReplyLanguage = "ENGLISH" | "HINDI" | "HINGLISH"

type GoalRow = {
  id: string
  name: string
  targetAmount: { toString(): string }
  currency: string
  targetDate: Date | null
  status: "ACTIVE" | "COMPLETED" | "ARCHIVED"
  contributedAmount?: string
  remainingAmount?: string
  progressPercentage?: number
}

const GOAL_PENDING_TYPES = [
  "GOAL_DISAMBIGUATION",
  "GOAL_CONTRIBUTION_DISAMBIGUATION",
  "GOAL_CONTRIBUTION_DELETE_DISAMBIGUATION",
  "GOAL_CREATE",
] as const

export async function applyPendingGoalChoice(
  userId: string,
  chatId: string,
  text: string,
): Promise<string | null> {
  const compact = text.trim().replace(/\s+/g, " ")
  const cancel = /^(?:cancel(?:\s+that)?|never mind|nevermind)$/i.test(compact)
  const selection = parseSelection(compact)
  const pendingTypes = []

  for (const type of GOAL_PENDING_TYPES) {
    const pending = await pendingActionService.getActiveGoal(userId, chatId, type)
    if (pending) pendingTypes.push({ type, pending })
  }

  if (pendingTypes.length === 0) return null

  if (cancel) {
    for (const item of pendingTypes) await pendingActionService.clearGoal(userId, chatId, item.type)
    return "Cancelled."
  }

  const creating = pendingTypes.find((item) => item.type === "GOAL_CREATE")
  if (creating) {
    const payload = creating.pending.payload as GoalCreatePayload
    const amount = amountOnly(compact)
    const language = await savedLanguage(userId, undefined)

    if (amount && amount !== "0") {
      await pendingActionService.clearGoal(userId, chatId, "GOAL_CREATE")
      const goal = await goalService.createGoal({
        userId,
        name: payload.goalName,
        targetAmount: amount,
        currency: payload.currency || "INR",
        targetDate: payload.targetDate ? new Date(payload.targetDate) : null,
      })
      return createdReply(language, goal.name, formatInr(goal.targetAmount), goal.targetDate)
    }

    if (looksLikeAmount(compact)) {
      return ask(
        language,
        payload.goalName ? `How much do you want to save for ${payload.goalName}?` : "How much do you want to save?",
        payload.goalName ? `${payload.goalName} ke liye kitna save karna hai?` : "Kitna save karna hai?",
        payload.goalName ? `${payload.goalName} के लिए कितना बचाना है?` : "कितना बचाना है?",
      )
    }

    await pendingActionService.clearGoal(userId, chatId, "GOAL_CREATE")
    const rest = pendingTypes.filter((item) => item.type !== "GOAL_CREATE")
    if (rest.length === 0) return null
    pendingTypes.splice(0, pendingTypes.length, ...rest)
  }

  if (selection == null) {
    for (const item of pendingTypes) await pendingActionService.clearGoal(userId, chatId, item.type)
    return null
  }

  for (const { type, pending } of pendingTypes) {

    const language = await savedLanguage(userId, undefined)

    if (type === "GOAL_DISAMBIGUATION") {
      const payload = pending.payload as GoalDisambiguationPayload
      const goalId = payload.candidateIds[selection]
      if (!goalId) return `Please reply with a number from 1 to ${payload.candidateIds.length}.`
      await pendingActionService.clearGoal(userId, chatId, type)
      return finishGoalOperation(userId, language, payload.operation, goalId, payload.changes)
    }

    if (type === "GOAL_CONTRIBUTION_DISAMBIGUATION") {
      const payload = pending.payload as GoalContributionDisambiguationPayload
      const goalId = payload.candidateIds[selection]
      if (!goalId) return `Please reply with a number from 1 to ${payload.candidateIds.length}.`
      await pendingActionService.clearGoal(userId, chatId, type)
      return addContribution(userId, language, goalId, payload.amount, payload.note)
    }

    const payload = pending.payload as GoalContributionDeletePayload
    const contributionId = payload.candidateIds[selection]
    if (!contributionId) return `Please reply with a number from 1 to ${payload.candidateIds.length}.`
    await pendingActionService.clearGoal(userId, chatId, type)
    return removeContribution(userId, language, payload.goalId, contributionId)
  }

  return null
}

export async function createGoalReply(
  intent: CreateGoalIntent,
  userId: string,
  chatId: string,
  sourceText?: string,
) {
  if (sourceText && bareSaveTowardExisting(sourceText)) {
    const name = intent.goal.name?.trim() || null
    const amount = intent.goal.targetAmount
    if (name && amount) {
      const matches = await matchGoals(userId, null, name)
      if (matches.length > 0) {
        return createContributionReply(
          { intent: "CREATE_GOAL_CONTRIBUTION", language: intent.language, goalName: name, amount },
          userId,
          chatId,
        )
      }
    }
  }

  const language = await savedLanguage(userId, intent.language)
  const name = intent.goal.name?.trim() || null
  const amount = intent.goal.targetAmount

  if (!name && amount) {
    return ask(language, `What are you saving ${formatInr(amount)} for?`, `${formatInr(amount)} kis cheez ke liye save kar rahe ho?`, `${formatInr(amount)} किस चीज़ के लिए बचा रहे हो?`)
  }

  if (!amount) {
    if (name) {
      await pendingActionService.saveGoal({
        userId,
        chatId,
        type: "GOAL_CREATE",
        payload: {
          goalName: name,
          missingField: "targetAmount",
          currency: intent.goal.currency ?? "INR",
          targetDate: intent.goal.targetDate ?? null,
        },
      })
    }
    return ask(language, name ? `How much do you want to save for ${name}?` : "What are you saving for, and how much?", name ? `${name} ke liye kitna save karna hai?` : "Kis goal ke liye aur kitna save karna hai?", name ? `${name} के लिए कितना बचाना है?` : "किस लक्ष्य के लिए और कितना बचाना है?")
  }

  if (!name) {
    return ask(language, `What are you saving ${formatInr(amount)} for?`, `${formatInr(amount)} kis cheez ke liye save kar rahe ho?`, `${formatInr(amount)} किस चीज़ के लिए बचा रहे हो?`)
  }

  const goal = await goalService.createGoal({
    userId,
    name,
    targetAmount: amount,
    currency: intent.goal.currency ?? "INR",
    targetDate: intent.goal.targetDate ? new Date(intent.goal.targetDate) : null,
  })

  return createdReply(language, goal.name, formatInr(goal.targetAmount), goal.targetDate)
}

export async function listGoalsReply(intent: GetGoalsIntent, userId: string) {
  const language = await savedLanguage(userId, intent.language)
  const scope = intent.scope ?? "ACTIVE"
  const goals = await goalService.getGoalsWithProgress({
    userId,
    ...(scope === "ALL" ? {} : { status: scope === "ARCHIVED" ? "ARCHIVED" : "ACTIVE" }),
  })
  const visible = scope === "ACTIVE" ? goals.filter((goal) => goal.status !== "ARCHIVED") : goals

  if (visible.length === 0) {
    return ask(
      language,
      "You don't have any goals yet. You can say: 'Create a goal to save ₹2 lakh for a bike.'",
      "Abhi koi goal nahi hai. Bolo: 'Bike ke liye 2 lakh ka goal bana do.'",
      "अभी कोई लक्ष्य नहीं है। कहो: 'बाइक के लिए 2 लाख का लक्ष्य बना दो।'",
    )
  }

  const lines = [heading(language, "🎯 Your goals", "🎯 Tumhare goals", "🎯 तुम्हारे लक्ष्य"), ""]
  for (const goal of visible) {
    lines.push(goalCard(goal), "")
  }
  return lines.join("\n").trim()
}

export async function showGoalReply(intent: GetGoalIntent, userId: string, chatId: string) {
  return resolveGoal(userId, chatId, intent.language, intent.goalId, intent.goalName, "GET_GOAL")
}

export async function progressReply(intent: GetGoalProgressIntent, userId: string, chatId: string) {
  return resolveGoal(userId, chatId, intent.language, intent.goalId, intent.goalName, "GET_GOAL_PROGRESS")
}

export async function contributionsReply(
  intent: GetGoalContributionsIntent,
  userId: string,
  chatId: string,
) {
  return resolveGoal(userId, chatId, intent.language, intent.goalId, intent.goalName, "GET_GOAL_CONTRIBUTIONS")
}

export async function updateGoalReply(intent: UpdateGoalIntent, userId: string, chatId: string) {
  const changes = compactChanges(intent.changes)
  if (!changes) {
    const language = await savedLanguage(userId, intent.language)
    if (!intent.goalId && !intent.goalName?.trim()) {
      return ask(
        language,
        "Which goal do you want to update? For example: 'Update my car goal to 5 lakh'.",
        "Kaunsa goal update karna hai? Jaise: 'Update my car goal to 5 lakh'.",
        "कौन सा लक्ष्य बदलना है? उदाहरण: 'Update my car goal to 5 lakh'.",
      )
    }
    return ask(language, "What should I change?", "Kya change karna hai?", "क्या बदलना है?")
  }
  return resolveGoal(userId, chatId, intent.language, intent.goalId, intent.goalName, "UPDATE_GOAL", changes)
}

export async function deleteGoalReply(intent: DeleteGoalIntent, userId: string, chatId: string) {
  return resolveGoal(userId, chatId, intent.language, intent.goalId, intent.goalName, "DELETE_GOAL")
}

export async function createContributionReply(
  intent: CreateGoalContributionIntent,
  userId: string,
  chatId: string,
) {
  const language = await savedLanguage(userId, intent.language)
  const name = intent.goalName?.trim() || null

  if (!intent.amount && !name) {
    return ask(language, "Which goal should I add it to, and how much did you save?", "Kis goal mein aur kitna add karna hai?", "किस लक्ष्य में और कितना जोड़ना है?")
  }

  if (!intent.amount) {
    return ask(language, `How much did you save for your ${name} goal?`, `${name} goal ke liye kitna save kiya?`, `${name} लक्ष्य के लिए कितना बचाया?`)
  }

  if (!name && !intent.goalId) {
    return ask(language, "Which goal should I add it to?", "Kis goal mein add karun?", "किस लक्ष्य में जोड़ूँ?")
  }

  const matches = await matchGoals(userId, intent.goalId, name)
  if (matches.length === 0) {
    return missingGoal(language, name)
  }
  if (matches.length > 1) {
    await pendingActionService.saveGoal({
      userId,
      chatId,
      type: "GOAL_CONTRIBUTION_DISAMBIGUATION",
      payload: { candidateIds: matches.map((goal) => goal.id), amount: intent.amount, note: intent.note ?? null },
    })
    return choicePrompt(language, matches)
  }

  const only = matches[0]
  if (!only || !intent.amount) return missingGoal(language, name)
  return addContribution(userId, language, only.id, intent.amount, intent.note ?? null)
}

export async function deleteContributionReply(
  intent: DeleteGoalContributionIntent,
  userId: string,
  chatId: string,
) {
  const language = await savedLanguage(userId, intent.language)
  const matches = await matchGoals(userId, intent.goalId, intent.goalName)
  if (matches.length === 0) return missingGoal(language, intent.goalName ?? null)
  if (matches.length > 1) {
    return resolveGoal(userId, chatId, intent.language, intent.goalId, intent.goalName, "GET_GOAL")
  }

  const goal = matches[0]
  if (!goal) return missingGoal(language, intent.goalName ?? null)
  const contributions = await goalContributionService.listContributions(userId, goal.id)
  if (!contributions?.length) {
    return ask(language, `No contributions recorded for your ${goal.name} goal yet.`, `${goal.name} goal par abhi koi contribution nahi hai.`, `${goal.name} लक्ष्य पर अभी कोई योगदान नहीं है।`)
  }

  const picked = pickContributions(contributions, intent)
  if (picked.length !== 1) {
    await pendingActionService.saveGoal({
      userId,
      chatId,
      type: "GOAL_CONTRIBUTION_DELETE_DISAMBIGUATION",
      payload: { goalId: goal.id, candidateIds: (picked.length ? picked : contributions).map((item) => item.id) },
    })
    const rows = picked.length ? picked : contributions
    return ["Which contribution?", ...rows.map((item, index) => `${index + 1}. ${formatInr(item.amount)}`)].join("\n")
  }

  const contribution = picked[0]
  if (!contribution) return missingGoal(language, goal.name)
  return removeContribution(userId, language, goal.id, contribution.id)
}

async function resolveGoal(
  userId: string,
  chatId: string,
  language: ReplyLanguage | undefined,
  goalId: string | null | undefined,
  goalName: string | null | undefined,
  operation: GoalPendingOperation,
  changes?: GoalDisambiguationPayload["changes"],
) {
  const saved = await savedLanguage(userId, language)
  if (!goalId && !goalName?.trim()) {
    return ask(saved, "Which goal?", "Kaunsa goal?", "कौन सा लक्ष्य?")
  }

  const matches = await matchGoals(userId, goalId, goalName)
  if (matches.length === 0) return missingGoal(saved, goalName ?? null)
  if (matches.length > 1) {
    await pendingActionService.saveGoal({
      userId,
      chatId,
      type: "GOAL_DISAMBIGUATION",
      payload: { operation, candidateIds: matches.map((goal) => goal.id), ...(changes ? { changes } : {}) },
    })
    return choicePrompt(saved, matches)
  }

  const only = matches[0]
  if (!only) return missingGoal(saved, goalName ?? null)
  return finishGoalOperation(userId, saved, operation, only.id, changes)
}

async function finishGoalOperation(
  userId: string,
  language: ReplyLanguage,
  operation: GoalPendingOperation,
  goalId: string,
  changes?: GoalDisambiguationPayload["changes"],
) {
  if (operation === "DELETE_GOAL") {
    const existing = await goalService.getGoalById(userId, goalId)
    const deleted = await goalService.deleteGoal(userId, goalId)
    if (!deleted || !existing) return missingGoal(language, null)
    return ask(language, `Deleted your ${existing.name} goal.`, `${existing.name} goal delete kar diya.`, `${existing.name} लक्ष्य हटा दिया।`)
  }

  if (operation === "UPDATE_GOAL" && changes) {
    const updated = await goalService.updateGoal(userId, goalId, {
      ...changes,
      targetDate: changes.targetDate === undefined ? undefined : changes.targetDate ? new Date(changes.targetDate) : null,
    })
    if (!updated) return missingGoal(language, null)
    const withProgress = await goalService.getGoalWithProgress(userId, goalId)
    return withProgress ? goalCard(withProgress) : missingGoal(language, null)
  }

  if (operation === "GET_GOAL_CONTRIBUTIONS") {
    const goal = await goalService.getGoalById(userId, goalId)
    const contributions = await goalContributionService.listContributions(userId, goalId)
    if (!goal) return missingGoal(language, null)
    if (!contributions?.length) {
      return ask(language, `No contributions recorded for your ${goal.name} goal yet.`, `${goal.name} goal par abhi koi contribution nahi hai.`, `${goal.name} लक्ष्य पर अभी कोई योगदान नहीं है।`)
    }
    const progress = await goalContributionService.getGoalProgress(userId, goalId)
    const lines = [`💰 ${goal.name} contributions`, ""]
    for (const item of contributions) {
      lines.push(`${formatContributionDate(item.contributionDate)} — ${formatInr(item.amount)}`)
      if (item.note) lines.push(String(item.note))
    }
    if (progress) lines.push("", `Total contributed: ${formatInr(progress.contributedAmount)}`)
    return lines.join("\n").trim()
  }

  const goal = await goalService.getGoalWithProgress(userId, goalId)
  if (!goal) return missingGoal(language, null)
  if (operation === "GET_GOAL_PROGRESS") return progressCard(goal)
  return goalCard(goal)
}

async function addContribution(
  userId: string,
  language: ReplyLanguage,
  goalId: string,
  amount: string,
  note: string | null,
) {
  const created = await goalContributionService.createContribution({
    userId,
    goalId,
    amount,
    note,
    currency: "INR",
  })
  if (!created) return missingGoal(language, null)
  const progress = await goalContributionService.getGoalProgress(userId, goalId)
  const goal = await goalService.getGoalById(userId, goalId)
  if (!progress || !goal) return missingGoal(language, null)
  return [
    ask(language, `Added ${formatInr(amount)} to your ${goal.name} goal.`, `${goal.name} goal mein ${formatInr(amount)} add kar diya.`, `${goal.name} लक्ष्य में ${formatInr(amount)} जोड़ दिया।`),
    "",
    progressCard({ ...goal, ...progress }),
  ].join("\n")
}

async function removeContribution(
  userId: string,
  language: ReplyLanguage,
  goalId: string,
  contributionId: string,
) {
  const existing = await goalContributionService.getContribution(userId, goalId, contributionId)
  const deleted = await goalContributionService.deleteContribution(userId, goalId, contributionId)
  if (!deleted || !existing) return missingGoal(language, null)
  const progress = await goalContributionService.getGoalProgress(userId, goalId)
  const goal = await goalService.getGoalById(userId, goalId)
  if (!progress || !goal) return missingGoal(language, null)
  return [
    ask(language, `Removed the ${formatInr(existing.amount)} contribution.`, `${formatInr(existing.amount)} contribution hata diya.`, `${formatInr(existing.amount)} योगदान हटा दिया।`),
    "",
    `${goal.name} goal:`,
    progressCard({ ...goal, ...progress }),
  ].join("\n")
}

async function matchGoals(userId: string, goalId?: string | null, goalName?: string | null) {
  const goals = await goalService.getGoalsWithProgress({ userId })
  if (goalId) {
    const owned = goals.find((goal) => goal.id === goalId)
    return owned ? [owned] : []
  }
  const query = goalName?.trim().toLowerCase()
  if (!query) return []
  const matched = goals.filter((goal) => goal.name.toLowerCase().includes(query))
  const active = matched.filter((goal) => goal.status !== "ARCHIVED")
  return active.length > 0 ? active : matched
}

function pickContributions(
  contributions: Array<{ id: string; amount: { toString(): string }; contributionDate: Date }>,
  intent: DeleteGoalContributionIntent,
) {
  if (intent.contributionId) {
    return contributions.filter((item) => item.id === intent.contributionId)
  }
  if (intent.latest) return contributions.slice(0, 1)
  if (intent.amount) {
    return contributions.filter((item) => item.amount.toString().startsWith(intent.amount ?? ""))
  }
  return contributions
}

function compactChanges(changes: UpdateGoalIntent["changes"]): GoalDisambiguationPayload["changes"] | null {
  const next: GoalDisambiguationPayload["changes"] = {}
  if (changes.name) next.name = changes.name
  if (changes.targetAmount) next.targetAmount = changes.targetAmount
  if (changes.currency) next.currency = changes.currency.toUpperCase()
  if (changes.targetDate !== undefined) next.targetDate = changes.targetDate
  if (changes.status) next.status = changes.status
  return Object.keys(next).length > 0 ? next : null
}

function goalCard(goal: GoalRow) {
  const saved = formatInr(goal.contributedAmount ?? "0")
  const target = formatInr(goal.targetAmount)
  const remaining = formatInr(goal.remainingAmount ?? "0")
  const percent = displayPercent(goal.progressPercentage ?? 0)
  const lines = [goal.name, `${saved} / ${target}`, `${percent} · ${remaining} remaining`]
  if (goal.targetDate) lines.splice(1, 0, `Deadline: ${formatDeadline(goal.targetDate)}`)
  return lines.join("\n")
}

function progressCard(goal: GoalRow) {
  return [
    `${goal.name} goal`,
    "",
    `${formatInr(goal.contributedAmount ?? "0")} / ${formatInr(goal.targetAmount)}`,
    `${displayPercent(goal.progressPercentage ?? 0)} complete`,
    `${formatInr(goal.remainingAmount ?? "0")} remaining`,
  ].join("\n")
}

function createdReply(language: ReplyLanguage, name: string, target: string, date: Date | null) {
  const title = heading(language, "🎯 Goal created", "🎯 Goal ban gaya", "🎯 लक्ष्य बन गया")
  const lines = [title, "", name, `Target: ${target}`]
  if (date) lines.push(`Deadline: ${formatDeadline(date)}`)
  return lines.join("\n")
}

function choicePrompt(language: ReplyLanguage, goals: GoalRow[]) {
  const title = ask(language, "Which goal did you mean?", "Kaunsa goal?", "कौन सा लक्ष्य?")
  const lines = [title, "", ...goals.map((goal, index) => `${index + 1}. ${goal.name}`), "", "Reply with 1 or 2."]
  return lines.join("\n")
}

function missingGoal(language: ReplyLanguage, name: string | null) {
  return ask(
    language,
    name ? `I couldn't find a goal called ${name}. You can create one first.` : "I couldn't find that goal.",
    name ? `${name} naam ka goal nahi mila.` : "Woh goal nahi mila.",
    name ? `${name} नाम का लक्ष्य नहीं मिला।` : "वह लक्ष्य नहीं मिला।",
  )
}

function bareSaveTowardExisting(text: string): boolean {
  return /^\s*save\b/i.test(text) && /\bfor\b/i.test(text) && !/\b(?:want to save|create a goal|make a goal|set a goal)\b/i.test(text)
}

function amountOnly(text: string): string | null {
  const amount = parseMoneyAmount(text)
  if (!amount) return null
  const remainder = text
    .replace(/₹/g, "")
    .replace(/\d+(?:[.,]\d+)*/g, "")
    .replace(/\b(?:lakhs?|lacs?|thousands?|rupees|ka|k|l)\b/gi, "")
    .replace(/लाख|रुपये|का/g, "")
    .replace(/[\s,.]/g, "")
  return remainder.length === 0 ? amount : null
}

function looksLikeAmount(text: string): boolean {
  return /^[₹\s0-9,.]*(?:lakhs?|lacs?|thousands?|k|l|लाख|रुपये|का)?$/i.test(text.trim())
}

function parseSelection(text: string): number | null {
  const numbered = text.match(/^(\d+)\b/)
  const ordinal = text.match(/^(?:the\s+)?(first|second|third|fourth|fifth)(?:\s+one)?\b/i)
  const words = ["first", "second", "third", "fourth", "fifth"]
  if (numbered?.[1]) return Number(numbered[1]) - 1
  if (ordinal?.[1]) return words.indexOf(ordinal[1].toLowerCase())
  return null
}

async function savedLanguage(userId: string, language: ReplyLanguage | undefined): Promise<ReplyLanguage> {
  const saved = await preferencesService.find(userId)
  return saved?.language ?? language ?? "HINGLISH"
}

function ask(language: ReplyLanguage, english: string, hinglish: string, hindi: string) {
  if (language === "HINDI") return hindi
  if (language === "HINGLISH") return hinglish
  return english
}

function heading(language: ReplyLanguage, english: string, hinglish: string, hindi: string) {
  return ask(language, english, hinglish, hindi)
}

function formatInr(value: { toString(): string } | string) {
  const [whole = "", fraction = ""] = String(value).split(".")
  const digits = whole.replace(/^-/, "")
  const grouped = digits.length > 3 ? `${digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${digits.slice(-3)}` : digits
  const trimmed = fraction.replace(/0+$/, "")
  return `₹${grouped}${trimmed ? `.${trimmed}` : ""}`
}

function displayPercent(value: number) {
  const rounded = Math.round(value * 10) / 10
  return Number.isInteger(rounded) ? `${rounded}%` : `${rounded.toFixed(1)}%`
}

function formatDeadline(date: Date) {
  return new Intl.DateTimeFormat("en-IN", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(date)
}

function formatContributionDate(date: Date) {
  return new Intl.DateTimeFormat("en-IN", { month: "short", day: "numeric", timeZone: "UTC" }).format(date)
}
