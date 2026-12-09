import type { EvalCase } from "./score.js"

/**
 * Messages people actually send Milo, with the action each should become.
 * Every case checks the tool (kind + about) and the arguments that matter;
 * fields a reasonable answer could fill either way are left out.
 *
 * Today is fixed (TODAY in run.ts), so "yesterday" is always 2026-12-08.
 * Add a case whenever a real message is misread: it stays fixed after.
 */
export const TODAY = "2026-12-09"

export const CASES: EvalCase[] = [
  // ---------- Adding transactions ----------
  {
    id: "add-expense-yesterday",
    message: "spent 1200 on petrol yesterday",
    action: "add transaction",
    expect: { kind: "add", about: "transaction", "transactions.0.type": "EXPENSE", "transactions.0.amount": 1200, "transactions.0.merchant": "~petrol", "transactions.0.date": "2026-12-08" },
  },
  {
    id: "add-income-salary",
    message: "add salary as 152000",
    action: "add transaction",
    expect: { kind: "add", about: "transaction", "transactions.0.type": "INCOME", "transactions.0.amount": 152000 },
  },
  {
    id: "add-income-lakh",
    message: "got my salary of 1.5 lakh today",
    action: "add transaction",
    expect: { kind: "add", about: "transaction", "transactions.0.type": "INCOME", "transactions.0.amount": 150000, "transactions.0.date": "2026-12-09" },
  },
  {
    id: "add-transfer",
    message: "sent 5000 to mom for groceries",
    action: "add transaction",
    expect: { kind: "add", about: "transaction", "transactions.0.type": "TRANSFER", "transactions.0.amount": 5000, "transactions.0.merchant": "~mom" },
  },
  {
    id: "add-two-payments",
    message: "paid 649 for netflix and 199 for spotify",
    action: "add transaction",
    expect: { kind: "add", about: "transaction", "transactions.length": 2, "transactions.0.amount": 649, "transactions.1.amount": 199 },
  },
  {
    id: "add-hinglish",
    message: "zomato pe 380 kharch kiye",
    action: "add transaction",
    expect: { kind: "add", about: "transaction", language: "HINGLISH", "transactions.0.type": "EXPENSE", "transactions.0.amount": 380, "transactions.0.merchant": "~zomato" },
  },
  {
    id: "add-hinglish-bill",
    message: "kal 1200 bijli ka bill bhara",
    action: "add transaction",
    expect: { kind: "add", about: "transaction", "transactions.0.type": "EXPENSE", "transactions.0.amount": 1200 },
  },
  {
    id: "add-hindi",
    message: "मैंने दूध पर 60 रुपये खर्च किए",
    action: "add transaction",
    expect: { kind: "add", about: "transaction", language: "HINDI", "transactions.0.type": "EXPENSE", "transactions.0.amount": 60 },
  },
  {
    id: "add-biller-receipt",
    message: "We've received Rs 799 against your Airtel Wi-Fi bill. Thank you for your payment.",
    action: "add transaction",
    expect: { kind: "add", about: "transaction", "transactions.0.type": "EXPENSE", "transactions.0.amount": 799, "transactions.0.merchant": "~airtel" },
  },
  {
    id: "add-two-hinglish",
    message: "uber 250 aur auto 80",
    action: "add transaction",
    expect: { kind: "add", about: "transaction", "transactions.length": 2, "transactions.0.amount": 250, "transactions.1.amount": 80 },
  },

  // ---------- Editing and deleting transactions ----------
  {
    id: "edit-salary-amount",
    message: "salary 160000 kar do",
    action: "edit transaction",
    expect: { kind: "edit", about: "transaction", "target.merchant": "~salary", "changes.amount": 160000 },
  },
  {
    id: "edit-last-swiggy",
    message: "change the last swiggy order to 500",
    action: "edit transaction",
    expect: { kind: "edit", about: "transaction", "target.merchant": "~swiggy", "changes.amount": 500 },
  },
  {
    id: "edit-date",
    message: "move my rent payment to 1 Dec",
    action: "edit transaction",
    expect: { kind: "edit", about: "transaction", "target.merchant": "~rent", "changes.date": "2026-12-01" },
  },
  {
    id: "edit-no-change-yet",
    message: "salary edit karna hai",
    action: "edit transaction",
    expect: { kind: "edit", about: "transaction", "target.merchant": "~salary" },
  },
  {
    id: "edit-category",
    message: "put yesterday's amazon order under gifts",
    action: "edit transaction",
    expect: { kind: "edit", about: "transaction", "target.merchant": "~amazon", "changes.category": "~gift" },
  },
  {
    id: "delete-by-merchant-amount",
    message: "delete the swiggy 450",
    action: "delete transaction",
    expect: { kind: "delete", about: "transaction", "target.merchant": "~swiggy", "target.amount": 450 },
  },
  {
    id: "delete-latest",
    message: "remove my last transaction",
    action: "delete transaction",
    expect: { kind: "delete", about: "transaction", "target.latest": true },
  },

  // ---------- Budgets ----------
  {
    id: "budget-set",
    message: "set food budget to 8000",
    action: "budget",
    expect: { kind: "add", about: "budget", "budget.category": "~food", "budget.amount": 8000 },
  },
  {
    id: "budget-hinglish",
    message: "shopping ka budget 5k kar do",
    action: "budget",
    expect: { kind: ["add", "edit"], about: "budget", "budget.category": "~shopping", "budget.amount": 5000 },
  },
  {
    id: "budget-delete",
    message: "remove my travel budget",
    action: "budget",
    expect: { kind: "delete", about: "budget", "budget.category": "~travel" },
  },

  // ---------- Goals and savings ----------
  {
    id: "goal-create",
    message: "I want to save 2 lakh for a bike by June 2027",
    action: "goal",
    expect: { kind: "add", about: "goal", "goal.name": "~bike", "goal.amount": 200000, "goal.date": { startsWith: "2027-06" } },
  },
  {
    id: "goal-rename",
    message: "rename my bike goal to Royal Enfield",
    action: "goal",
    expect: { kind: "edit", about: "goal", "goal.name": "~bike", "goal.rename": "~royal enfield" },
  },
  {
    id: "goal-delete",
    message: "delete the vacation goal",
    action: "goal",
    expect: { kind: "delete", about: "goal", "goal.name": "~vacation" },
  },
  {
    id: "saving-add",
    message: "I saved 20k for my bike",
    action: "saving",
    expect: { kind: "add", about: "saving", "saving.goal": "~bike", "saving.amount": 20000 },
  },
  {
    id: "saving-to-goal",
    message: "add 5000 to my emergency fund goal",
    action: "saving",
    expect: { kind: "add", about: "saving", "saving.goal": "~emergency", "saving.amount": 5000 },
  },

  // ---------- Repeating payments ----------
  {
    id: "recurring-emi",
    message: "24020 per month car ka emi add krna tha",
    action: "recurring",
    expect: { kind: "add", about: "recurring", "recurring.amount": 24020, "recurring.frequency": "MONTHLY", "recurring.name": "~emi" },
  },
  {
    id: "recurring-netflix",
    message: "netflix 649 every month",
    action: "recurring",
    expect: { kind: "add", about: "recurring", "recurring.amount": 649, "recurring.frequency": "MONTHLY", "recurring.name": "~netflix" },
  },
  {
    id: "recurring-hinglish",
    message: "gym 1500 har mahine 5 tareekh ko",
    action: "recurring",
    expect: { kind: "add", about: "recurring", "recurring.amount": 1500, "recurring.frequency": "MONTHLY", "recurring.name": "~gym" },
  },
  {
    id: "recurring-pause",
    message: "pause my netflix subscription",
    action: "recurring",
    expect: { kind: "edit", about: "recurring", "recurring.name": "~netflix", "recurring.active": false },
  },

  {
    id: "recurring-emi-count",
    message: "car emi 24020 a month for 36 months",
    action: "recurring",
    expect: { kind: "add", about: "recurring", "recurring.amount": 24020, "recurring.frequency": "MONTHLY", "recurring.payments": 36 },
  },
  {
    id: "recurring-set-end",
    message: "my car emi ends in March 2028",
    action: "recurring",
    expect: { kind: "edit", about: "recurring", "recurring.name": "~car", "recurring.end": { startsWith: "2028-03" } },
  },
  {
    id: "ask-emi-end",
    message: "when will my car emi complete?",
    action: "question",
    expect: { kind: "ask", "question.topic": "recurring", "question.merchant": "~car" },
  },
  {
    id: "ask-emis-left-hinglish",
    message: "car loan ki kitni EMI baaki hain",
    action: "question",
    expect: { kind: "ask", "question.topic": "recurring", "question.merchant": "~car" },
  },

  // ---------- Merchant rules ----------
  {
    id: "rule-set",
    message: "always put amazon under shopping",
    action: "rule",
    expect: { kind: "add", about: "rule", "rule.merchant": "~amazon", "rule.category": "~shopping" },
  },
  {
    id: "rule-delete",
    message: "forget the amazon rule",
    action: "rule",
    expect: { kind: "delete", about: "rule", "rule.merchant": "~amazon" },
  },

  // ---------- Questions ----------
  {
    id: "ask-food-month",
    message: "how much did I spend on food this month?",
    action: "question",
    expect: { kind: "ask", "question.topic": ["summary", "transactions", "budgets"], "question.category": "~food" },
  },
  {
    id: "ask-merchant-last-month",
    message: "show my swiggy orders from last month",
    action: "question",
    expect: { kind: "ask", "question.topic": "transactions", "question.merchant": "~swiggy", "question.dateFrom": ["last_month", { startsWith: "2026-11" }] },
  },
  {
    id: "ask-budget-left",
    message: "food mein kitna budget bacha hai",
    action: "question",
    expect: { kind: "ask", "question.topic": "budgets", "question.category": "~food" },
  },
  {
    id: "ask-goal-progress",
    message: "how close am I to my bike goal?",
    action: "question",
    expect: { kind: "ask", "question.topic": "goals", "question.goal": "~bike" },
  },
  {
    id: "ask-insights",
    message: "am I overspending?",
    action: "question",
    expect: { kind: "ask", "question.topic": "insights" },
  },
  {
    id: "ask-subscriptions",
    message: "what subscriptions do I have",
    action: "question",
    expect: { kind: "ask", "question.topic": "recurring" },
  },
  {
    id: "ask-biggest",
    message: "biggest expenses this month",
    action: "question",
    expect: { kind: "ask", "question.topic": "transactions", "question.sortBy": "AMOUNT_DESC" },
  },

  // ---------- Not an action ----------
  {
    id: "chat-thanks",
    message: "thanks a lot!",
    action: "chat",
    expect: { kind: "chat" },
  },
  {
    id: "chat-help",
    message: "what can you do?",
    action: "chat",
    expect: { kind: ["chat", "ask"] },
  },
]
