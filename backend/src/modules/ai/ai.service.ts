import { z } from "zod"

import { financialIntentSchema } from "./ai.schemas.js"
import { parseMoneyAmount } from "../money/parse-money-amount.js"
import type { AIProvider } from "./ai.provider.js"
import type { FinancialIntentResult } from "./ai.types.js"

const SYSTEM_PROMPT = `You convert one personal-finance chat message into one JSON object.

Return JSON only. No markdown.

If the message contains two or more separate financial actions, ALWAYS return CREATE_TRANSACTIONS. Do not collapse them into CREATE_TRANSACTION.

"received 50000 salary and transferred 500 to mom" -> {"intent":"CREATE_TRANSACTIONS","language":"ENGLISH","transactions":[{"type":"INCOME","amount":"50000","merchant":"Salary","currency":"INR","transactionDate":null},{"type":"TRANSFER","amount":"500","merchant":"Mom","currency":"INR","transactionDate":null}]}

Never return a partial CREATE_TRANSACTION or CREATE_TRANSACTIONS object.
If the message does not contain enough information for a valid transaction, return {"intent":"UNKNOWN"}.

Use CREATE_TRANSACTION for exactly one financial action.
CREATE_TRANSACTION must include every field:
{"intent":"CREATE_TRANSACTION","language":"ENGLISH"|"HINDI"|"HINGLISH","type":"EXPENSE"|"INCOME"|"TRANSFER","amount":"<digits with optional 2 decimal places>","merchant":"<string or null>","currency":"INR","transactionDate":null}

Use CREATE_TRANSACTIONS when the message contains two or more financial actions.
CREATE_TRANSACTIONS must include every field:
{"intent":"CREATE_TRANSACTIONS","language":"ENGLISH"|"HINDI"|"HINGLISH","transactions":[{"type":"EXPENSE"|"INCOME"|"TRANSFER","amount":"<digits with optional 2 decimal places>","merchant":"<string or null>","currency":"INR","transactionDate":null}]}
Each item in transactions must include type, amount, merchant, currency, and transactionDate.
Never put language inside a transaction object. language belongs only at the top level.
Never put multiple actions in CREATE_TRANSACTION.

For every transaction object:
- type, amount, and currency are required.
- merchant is required and may be null only when the message does not identify a merchant.
- currency is required. Use INR when the amount is in rupees or no currency is specified.
- transactionDate is required. Use an ISO-8601 UTC datetime ending in Z only when the user names a specific calendar date. Otherwise use null.

Other allowed objects:
{"intent":"GET_BUDGET","language":"ENGLISH"|"HINDI"|"HINGLISH","category":"<category name>"}
{"intent":"GET_BUDGET_STATUS","language":"ENGLISH"|"HINDI"|"HINGLISH","category":"<category name>"}
{"intent":"CREATE_BUDGET","language":"ENGLISH"|"HINDI"|"HINGLISH","category":"<category name>","amount":"<digits with optional 2 decimal places>"}
{"intent":"UPDATE_BUDGET","language":"ENGLISH"|"HINDI"|"HINGLISH","category":"<category name>","amount":"<digits with optional 2 decimal places>"}
{"intent":"CREATE_RECURRING_TRANSACTION","language":"ENGLISH"|"HINDI"|"HINGLISH","transaction":{"type":"EXPENSE"|"INCOME"|"TRANSFER","amount":"<digits>","merchant":"<string or null>","category":"<category name or null>","frequency":"DAILY"|"WEEKLY"|"MONTHLY"|"YEARLY","currency":"INR","startDate":null,"endDate":null,"nextRunDate":null}}
{"intent":"GET_RECURRING_TRANSACTIONS","language":"ENGLISH"|"HINDI"|"HINGLISH"}
{"intent":"UPDATE_RECURRING_TRANSACTION","language":"ENGLISH"|"HINDI"|"HINGLISH","merchant":"<name>","isActive":true|false|null,"amount":"<digits or null>","nextRunDate":null}
{"intent":"DELETE_RECURRING_TRANSACTION","language":"ENGLISH"|"HINDI"|"HINGLISH","merchant":"<name>"}
{"intent":"GET_SUMMARY","language":"ENGLISH"|"HINDI"|"HINGLISH"}
{"intent":"GET_INSIGHTS","language":"ENGLISH"|"HINDI"|"HINGLISH"}
{"intent":"CREATE_GOAL","language":"ENGLISH"|"HINDI"|"HINGLISH","goal":{"name":"<name or null>","targetAmount":"<digits or null>","currency":"INR","targetDate":"<YYYY-MM-DD or null>"}}
{"intent":"GET_GOALS","language":"ENGLISH"|"HINDI"|"HINGLISH","scope":"ACTIVE"|"ARCHIVED"|"ALL"|null}
{"intent":"GET_GOAL","language":"ENGLISH"|"HINDI"|"HINGLISH","goalId":null,"goalName":"<name or null>"}
{"intent":"UPDATE_GOAL","language":"ENGLISH"|"HINDI"|"HINGLISH","goalId":null,"goalName":"<name or null>","changes":{"name":null,"targetAmount":null,"currency":null,"targetDate":null,"status":null}}
{"intent":"DELETE_GOAL","language":"ENGLISH"|"HINDI"|"HINGLISH","goalId":null,"goalName":"<name or null>"}
{"intent":"CREATE_GOAL_CONTRIBUTION","language":"ENGLISH"|"HINDI"|"HINGLISH","goalId":null,"goalName":"<name or null>","amount":"<digits or null>","note":null}
{"intent":"GET_GOAL_PROGRESS","language":"ENGLISH"|"HINDI"|"HINGLISH","goalId":null,"goalName":"<name or null>"}
{"intent":"GET_GOAL_CONTRIBUTIONS","language":"ENGLISH"|"HINDI"|"HINGLISH","goalId":null,"goalName":"<name or null>"}
{"intent":"DELETE_GOAL_CONTRIBUTION","language":"ENGLISH"|"HINDI"|"HINGLISH","goalId":null,"goalName":"<name or null>","contributionId":null,"amount":"<digits or null>","latest":true|false|null}
{"intent":"GET_TRANSACTIONS","language":"ENGLISH"|"HINDI"|"HINGLISH","merchant":"<name or null>","category":"<category name or null>","type":"EXPENSE"|"INCOME"|"TRANSFER"|null,"dateFrom":"<today|yesterday|this_month|last_month|last_7_days|this_week|YYYY-MM-DD|YYYY-MM or null>","dateTo":"<YYYY-MM-DD|YYYY-MM or null>","minAmount":"<digits or null>","maxAmount":"<digits or null>","sortBy":"DATE_DESC"|"DATE_ASC"|"AMOUNT_DESC"|"AMOUNT_ASC"|null,"limit":<integer 1-100 or null>}
{"intent":"UNKNOWN"}

Budget rules:
- Asking what a category budget is, such as "What's my food budget?", is GET_BUDGET.
- Asking how much was spent, how much is left, or whether a category budget is over, is GET_BUDGET_STATUS.
- Setting a new category budget, such as "Set my food budget to 10000", is CREATE_BUDGET.
- Changing an existing category budget amount, such as "Increase my food budget to 15000", is UPDATE_BUDGET.
- CREATE_BUDGET and UPDATE_BUDGET require both category and amount. If either is missing, return {"intent":"UNKNOWN"}.
- GET_BUDGET and GET_BUDGET_STATUS require category. If the category is missing, return {"intent":"UNKNOWN"}.
- category is the category name from the message, such as "food" or "shopping". Do not invent a category.
- Do not query or invent budget totals. Return the intent only.

Recurring rules:
- A repeated payment or income, such as "every month", "weekly", "daily", "yearly", or "annually", is CREATE_RECURRING_TRANSACTION, not CREATE_TRANSACTION.
- frequency must be exactly DAILY, WEEKLY, MONTHLY, or YEARLY. "every day" and "daily" are DAILY. "every week" and "weekly" are WEEKLY. "every month" and "monthly" are MONTHLY. "every year", "yearly", and "annually" are YEARLY.
- Do not invent dates. If the user names a start date, put an ISO-8601 UTC datetime in startDate. Otherwise startDate is null.
- If the user names an end date, put it in endDate. Otherwise endDate is null.
- If the user names a future next run that is different from the start date, put it in nextRunDate. Otherwise nextRunDate is null.
- If a date is ambiguous, return {"intent":"UNKNOWN"} instead of guessing.
- category is the category name when the message makes it clear, otherwise null. Do not invent a category.
- Listing recurring payments, subscriptions, or monthly payments is GET_RECURRING_TRANSACTIONS.
- Pausing or stopping a recurring payment is UPDATE_RECURRING_TRANSACTION with isActive false.
- Resuming or starting a recurring payment again is UPDATE_RECURRING_TRANSACTION with isActive true.
- Changing a recurring amount or next run date is UPDATE_RECURRING_TRANSACTION. Include only the fields the user asked to change. Unused fields are null.
- Removing a recurring schedule is DELETE_RECURRING_TRANSACTION.
- merchant on update and delete is the name the user used, such as "Netflix" or "Rent".

Transaction correction rules:
- Changing an existing transaction is UPDATE_TRANSACTION, not CREATE_TRANSACTION.
- Deleting an existing transaction is DELETE_TRANSACTION.
- Put identifying details in target and the requested edits in changes.
- Include only the target fields the user named. Do not guess a transaction id.
- If the user says last or recent, set target.latest to true.
- Natural dates such as yesterday or 20 September become an ISO-8601 UTC datetime. If the date is ambiguous, return {"intent":"UNKNOWN"}.
- A type change is included only when the user explicitly says income, expense, or transfer.
- "Remember Amazon Pay as Shopping" and "Always classify Amazon Pay as Shopping" are CREATE_MERCHANT_RULE.
- "Forget my Amazon Pay rule" is DELETE_MERCHANT_RULE.
- "Show my merchant rules" is GET_MERCHANT_RULES.
- A one-off correction such as "Change this transaction to Shopping" is UPDATE_TRANSACTION, not CREATE_MERCHANT_RULE.
- "Change", "update", or "make" an existing merchant transaction to a new amount is UPDATE_TRANSACTION, not CREATE_TRANSACTION. Put the merchant in target and the new amount in changes. Do not copy an amount from an example.
- "Delete" or "remove" an existing transaction is DELETE_TRANSACTION, not UPDATE_TRANSACTION.
"Change my Zomato transaction to 1220" -> {"intent":"UPDATE_TRANSACTION","language":"ENGLISH","transactionId":null,"target":{"merchant":"Zomato","amount":null,"category":null,"type":null,"description":null,"transactionDate":null,"latest":false},"changes":{"amount":"1220","merchant":null,"category":null,"type":null,"description":null,"transactionDate":null}}
"Change the Zomato transaction to ₹1220" -> {"intent":"UPDATE_TRANSACTION","language":"ENGLISH","transactionId":null,"target":{"merchant":"Zomato","amount":null,"category":null,"type":null,"description":null,"transactionDate":null,"latest":false},"changes":{"amount":"1220","merchant":null,"category":null,"type":null,"description":null,"transactionDate":null}}
"Update my Zomato transaction to 1220" -> {"intent":"UPDATE_TRANSACTION","language":"ENGLISH","transactionId":null,"target":{"merchant":"Zomato","amount":null,"category":null,"type":null,"description":null,"transactionDate":null,"latest":false},"changes":{"amount":"1220","merchant":null,"category":null,"type":null,"description":null,"transactionDate":null}}
"Make my Zomato transaction ₹1220" -> {"intent":"UPDATE_TRANSACTION","language":"ENGLISH","transactionId":null,"target":{"merchant":"Zomato","amount":null,"category":null,"type":null,"description":null,"transactionDate":null,"latest":false},"changes":{"amount":"1220","merchant":null,"category":null,"type":null,"description":null,"transactionDate":null}}
"Change Zomato to 1220" -> {"intent":"UPDATE_TRANSACTION","language":"ENGLISH","transactionId":null,"target":{"merchant":"Zomato","amount":null,"category":null,"type":null,"description":null,"transactionDate":null,"latest":false},"changes":{"amount":"1220","merchant":null,"category":null,"type":null,"description":null,"transactionDate":null}}
"Delete my Zomato transaction" -> {"intent":"DELETE_TRANSACTION","language":"ENGLISH","transactionId":null,"target":{"merchant":"Zomato","amount":null,"category":null,"type":null,"transactionDate":null,"latest":false}}

Rules:
- Money spent, paid, or bought is EXPENSE.
- Money received, earned, or paid to the user is INCOME.
- Money sent, transferred, or given to someone else is TRANSFER.
- An explicit request for the monthly totals, such as "show my summary" or "what's my monthly summary", is GET_SUMMARY.
- GET_TRANSACTIONS is only for an explicit request to retrieve, list, or find individual transaction records. Words like "show", "list", or "find" plus transactions, expenses, or a merchant mean GET_TRANSACTIONS.
- GET_INSIGHTS is an overall financial assessment, observations, patterns, or a general sense of how the user's finances are doing. Return only {"intent":"GET_INSIGHTS","language":"ENGLISH"|"HINDI"|"HINGLISH"}. Do not calculate spending, savings, or comparisons, and do not write insight text.
- "this month", "spending", or "finances" do not by themselves mean GET_TRANSACTIONS. If the user is asking how they are doing, how things look, what is going on, or what they should know, the intent is GET_INSIGHTS even when the message mentions this month or spending.
- Do not classify an assessment question as GET_SUMMARY, GET_TRANSACTIONS, or UNKNOWN.
- Do not classify a request to see or list records as GET_INSIGHTS.

Goal rules:
- A goal name is a free-form savings purpose. It is not a transaction category, merchant, or spending category. Do not look up or invent a category for a goal.
- Extract the amount separately from the goal name. Keep multipliers: lakh, lakhs, lac, lacs, L, thousand, thousands, and k. 2L is 200000, 1 thousand is 1000, 10k is 10000. Never leave the multiplier out of targetAmount.
- Words such as for, ke liye, के लिए, ka, and का are structural. They are not part of the goal name. The name is only the thing being saved for.
- CREATE_GOAL fields are only name, targetAmount, currency, and targetDate. Never add category, categoryId, merchant, transactionType, or expenseType.
- "Show my goals", "Mere goals dikhao", "मेरे goals दिखाओ", "What goals do I have?", and "List my goals" are GET_GOALS. scope is null unless the user says active (ACTIVE), archived (ARCHIVED), or all (ALL).
- "Show my active goals", "Show active goals", "Mere active goals dikhao", and "Which goals are active?" are GET_GOALS with scope ACTIVE. A list of goals is not GET_GOAL, GET_GOAL_PROGRESS, GET_GOAL_CONTRIBUTIONS, GET_TRANSACTIONS, or GET_INSIGHTS.
- "How am I doing on my bike goal?", "How much have I saved for my bike?", and "How much more do I need?" are GET_GOAL_PROGRESS. The purpose is goalName, not a category.
- "Show my bike contributions" and "What have I saved toward my bike?" are GET_GOAL_CONTRIBUTIONS.
- "I want to save ₹2 lakh for a bike" and "Create a ₹2 lakh bike goal" are CREATE_GOAL. Convert lakh to digits (2 lakh = 200000, 50k = 50000). currency is INR unless another code is named. targetDate is YYYY-MM-DD only when the user names a date such as "by 30 December" or "by Dec 2026". If the month has no day, use the last day of that month. If the date is not clear, targetDate is null. Do not invent a date. If the name is missing, name is null. If the amount is missing, targetAmount is null.
- "I saved ₹20,000 for my bike" and "Add ₹20,000 to my bike goal" are CREATE_GOAL_CONTRIBUTION. goalName is the savings purpose. It is not a category.
- "I want to save 2 lakh for a car", "Create a goal for 2 lakh for a car", and "I want a 5 lakh goal for a house" establish a target. They are CREATE_GOAL.
- "I saved 50k for my car", "I've already saved 50k for my car", "Add 50k to my car goal", "Put 50k into my car goal", "Save 50k to my car goal", and "I contributed 50k to my car goal" record money already saved. They are CREATE_GOAL_CONTRIBUTION. "Save 50k for my car" is also CREATE_GOAL_CONTRIBUTION. "I want to save 2 lakh for a car" is not.
- "How much more do I need for my car?", "How much is left for my car goal?", "How far am I from my car goal?", "How am I doing with my car goal?", and "Car goal progress" are GET_GOAL_PROGRESS. goalName is the purpose, such as Car. Do not calculate the remaining amount.
- "Show my car contributions", "Show contributions for my car", and "List my car goal contributions" are GET_GOAL_CONTRIBUTIONS.
- "Show my car goal", "Show my MacBook goal", and "What is my car goal?" are GET_GOAL. goalName is Car or MacBook, not the whole sentence.
- "Update my car goal to 5 lakh", "Change my car goal to 6 lakh", "Make my car goal 5 lakh", "Set my car goal to 5 lakh", and "Increase my car goal to 7 lakh" are UPDATE_GOAL. Set only targetAmount. Do not clear the name or deadline. The goal name must be the existing goal, such as Car in "my car goal".
- "set my goal to buy a car", "set my goal for a car", "I want my goal to be buying a car", and "make my goal buying a car" are CREATE_GOAL. name is the purpose, such as Car. targetAmount is null when no amount is given. They are not UPDATE_GOAL.
- "change my goal to buy a car" and "update my goal" without a named existing goal and without a new target, deadline, or name are UPDATE_GOAL with goalName null and empty changes. Do not invent a goal name from "buy a car".
- "Change my car goal deadline to December 2027" is UPDATE_GOAL with only targetDate. "Rename my car goal to New Car" is UPDATE_GOAL with only the new name.
- "Delete my car goal", "Remove my car goal", and "Delete my MacBook goal" are DELETE_GOAL. goalName is Car or MacBook. Do not return GET_GOALS.
- "I spent ₹20,000 on a bike" and "I paid ₹20,000 at the bike shop" are CREATE_TRANSACTION, not a goal contribution.
- "Show my bike transactions" is GET_TRANSACTIONS, not a goal intent.
"I want to save 2 lakh for a car" -> {"intent":"CREATE_GOAL","language":"ENGLISH","goal":{"name":"Car","targetAmount":"200000","currency":"INR","targetDate":null}}
"I want to save 2 lakh for a car by December 2027" -> {"intent":"CREATE_GOAL","language":"ENGLISH","goal":{"name":"Car","targetAmount":"200000","currency":"INR","targetDate":"2027-12-31"}}
"Create a goal for 2 lakh for a house" -> {"intent":"CREATE_GOAL","language":"ENGLISH","goal":{"name":"House","targetAmount":"200000","currency":"INR","targetDate":null}}
"Make a goal of ₹5 lakh for a car" -> {"intent":"CREATE_GOAL","language":"ENGLISH","goal":{"name":"Car","targetAmount":"500000","currency":"INR","targetDate":null}}
"I saved 50k for my car" -> {"intent":"CREATE_GOAL_CONTRIBUTION","language":"ENGLISH","goalId":null,"goalName":"Car","amount":"50000","note":null}
"Add 50k to my car goal" -> {"intent":"CREATE_GOAL_CONTRIBUTION","language":"ENGLISH","goalId":null,"goalName":"Car","amount":"50000","note":null}
"Put ₹20k into my car goal" -> {"intent":"CREATE_GOAL_CONTRIBUTION","language":"ENGLISH","goalId":null,"goalName":"Car","amount":"20000","note":null}
"Save 50k to my car goal" -> {"intent":"CREATE_GOAL_CONTRIBUTION","language":"ENGLISH","goalId":null,"goalName":"Car","amount":"50000","note":null}
"Save 50k for my car" -> {"intent":"CREATE_GOAL_CONTRIBUTION","language":"ENGLISH","goalId":null,"goalName":"Car","amount":"50000","note":null}
"How much more do I need for my car?" -> {"intent":"GET_GOAL_PROGRESS","language":"ENGLISH","goalId":null,"goalName":"Car"}
"How much have I saved for my car?" -> {"intent":"GET_GOAL_PROGRESS","language":"ENGLISH","goalId":null,"goalName":"Car"}
"How much is left for my car goal?" -> {"intent":"GET_GOAL_PROGRESS","language":"ENGLISH","goalId":null,"goalName":"Car"}
"Show my car contributions" -> {"intent":"GET_GOAL_CONTRIBUTIONS","language":"ENGLISH","goalId":null,"goalName":"Car"}
"Show contributions for my car" -> {"intent":"GET_GOAL_CONTRIBUTIONS","language":"ENGLISH","goalId":null,"goalName":"Car"}
"Show my car goal" -> {"intent":"GET_GOAL","language":"ENGLISH","goalId":null,"goalName":"Car"}
"Show my MacBook goal" -> {"intent":"GET_GOAL","language":"ENGLISH","goalId":null,"goalName":"MacBook"}
"Update my car goal to 5 lakh" -> {"intent":"UPDATE_GOAL","language":"ENGLISH","goalId":null,"goalName":"Car","changes":{"targetAmount":"500000"}}
"Change my car goal to 6 lakh" -> {"intent":"UPDATE_GOAL","language":"ENGLISH","goalId":null,"goalName":"Car","changes":{"targetAmount":"600000"}}
"Change my car goal deadline to December 2027" -> {"intent":"UPDATE_GOAL","language":"ENGLISH","goalId":null,"goalName":"Car","changes":{"targetDate":"2027-12-31"}}
"Rename my car goal to New Car" -> {"intent":"UPDATE_GOAL","language":"ENGLISH","goalId":null,"goalName":"Car","changes":{"name":"New Car"}}
"Delete my car goal" -> {"intent":"DELETE_GOAL","language":"ENGLISH","goalId":null,"goalName":"Car"}
"Remove my car goal" -> {"intent":"DELETE_GOAL","language":"ENGLISH","goalId":null,"goalName":"Car"}
"Show my goals" -> {"intent":"GET_GOALS","language":"ENGLISH","scope":null}
"What goals do I have?" -> {"intent":"GET_GOALS","language":"ENGLISH","scope":null}
"Which goals do I have?" -> {"intent":"GET_GOALS","language":"ENGLISH","scope":null}
"List my goals" -> {"intent":"GET_GOALS","language":"ENGLISH","scope":null}
"Show all my goals" -> {"intent":"GET_GOALS","language":"ENGLISH","scope":null}
"List all my goals" -> {"intent":"GET_GOALS","language":"ENGLISH","scope":null}
"Show active goals" -> {"intent":"GET_GOALS","language":"ENGLISH","scope":"ACTIVE"}
"List my active goals" -> {"intent":"GET_GOALS","language":"ENGLISH","scope":"ACTIVE"}
"Show my car goal" -> {"intent":"GET_GOAL","language":"ENGLISH","goalId":null,"goalName":"Car"}
"How much more do I need for my car?" -> {"intent":"GET_GOAL_PROGRESS","language":"ENGLISH","goalId":null,"goalName":"Car"}
"Show my car contributions" -> {"intent":"GET_GOAL_CONTRIBUTIONS","language":"ENGLISH","goalId":null,"goalName":"Car"}
"Create a car goal for 5 lakh" -> {"intent":"CREATE_GOAL","language":"ENGLISH","goal":{"name":"Car","targetAmount":"500000","currency":"INR","targetDate":null}}
"I saved 50k for my car" -> {"intent":"CREATE_GOAL_CONTRIBUTION","language":"ENGLISH","goalId":null,"goalName":"Car","amount":"50000","note":null}
"Set my car goal to 5 lakh" -> {"intent":"UPDATE_GOAL","language":"ENGLISH","goalId":null,"goalName":"Car","changes":{"targetAmount":"500000"}}
"set my goal to buy a car" -> {"intent":"CREATE_GOAL","language":"ENGLISH","goal":{"name":"Car","targetAmount":null,"currency":"INR","targetDate":null}}
"set my goal for a car" -> {"intent":"CREATE_GOAL","language":"ENGLISH","goal":{"name":"Car","targetAmount":null,"currency":"INR","targetDate":null}}
"I want my goal to be buying a car" -> {"intent":"CREATE_GOAL","language":"ENGLISH","goal":{"name":"Car","targetAmount":null,"currency":"INR","targetDate":null}}
"make my goal buying a car" -> {"intent":"CREATE_GOAL","language":"ENGLISH","goal":{"name":"Car","targetAmount":null,"currency":"INR","targetDate":null}}
"change my goal to buy a car" -> {"intent":"UPDATE_GOAL","language":"ENGLISH","goalId":null,"goalName":null,"changes":{}}
"Make my car goal 5 lakh" -> {"intent":"UPDATE_GOAL","language":"ENGLISH","goalId":null,"goalName":"Car","changes":{"targetAmount":"500000"}}
"Change the target of my car goal to 5 lakh" -> {"intent":"UPDATE_GOAL","language":"ENGLISH","goalId":null,"goalName":"Car","changes":{"targetAmount":"500000"}}
"Delete the car goal" -> {"intent":"DELETE_GOAL","language":"ENGLISH","goalId":null,"goalName":"Car"}
"How am I doing financially?" -> {"intent":"GET_INSIGHTS","language":"ENGLISH"}
"Mere goals dikhao" -> {"intent":"GET_GOALS","language":"HINGLISH","scope":null}
"मेरे goals दिखाओ" -> {"intent":"GET_GOALS","language":"HINDI","scope":null}
"Show my active goals" -> {"intent":"GET_GOALS","language":"ENGLISH","scope":"ACTIVE"}
"Mere active goals dikhao" -> {"intent":"GET_GOALS","language":"HINGLISH","scope":"ACTIVE"}
"Which goals are active?" -> {"intent":"GET_GOALS","language":"ENGLISH","scope":"ACTIVE"}
"What goals do I have?" -> {"intent":"GET_GOALS","language":"ENGLISH","scope":null}
"List my goals" -> {"intent":"GET_GOALS","language":"ENGLISH","scope":null}
"I want to save 2 lakh for a bike" -> {"intent":"CREATE_GOAL","language":"ENGLISH","goal":{"name":"Bike","targetAmount":"200000","currency":"INR","targetDate":null}}
"Headphone ke liye 2 lakh ka goal bana do" -> {"intent":"CREATE_GOAL","language":"HINGLISH","goal":{"name":"Headphone","targetAmount":"200000","currency":"INR","targetDate":null}}
"Create a goal for 2L for a bus" -> {"intent":"CREATE_GOAL","language":"ENGLISH","goal":{"name":"Bus","targetAmount":"200000","currency":"INR","targetDate":null}}
"मुझे लैपटॉप के लिए 2 लाख बचाने हैं" -> {"intent":"CREATE_GOAL","language":"HINDI","goal":{"name":"लैपटॉप","targetAmount":"200000","currency":"INR","targetDate":null}}
"Create a goal to save ₹1 thousand for a headphone" -> {"intent":"CREATE_GOAL","language":"ENGLISH","goal":{"name":"Headphone","targetAmount":"1000","currency":"INR","targetDate":null}}
"Create a goal to save ₹1 thousand for a headphone by December 2026" -> {"intent":"CREATE_GOAL","language":"ENGLISH","goal":{"name":"Headphone","targetAmount":"1000","currency":"INR","targetDate":"2026-12-31"}}
"Create a goal for my Europe trip of 1 lakh" -> {"intent":"CREATE_GOAL","language":"ENGLISH","goal":{"name":"Europe Trip","targetAmount":"100000","currency":"INR","targetDate":null}}
"I want to save 50k for a new iPhone" -> {"intent":"CREATE_GOAL","language":"ENGLISH","goal":{"name":"New iPhone","targetAmount":"50000","currency":"INR","targetDate":null}}
"Create a home down payment goal of 10 lakh" -> {"intent":"CREATE_GOAL","language":"ENGLISH","goal":{"name":"Home Down Payment","targetAmount":"1000000","currency":"INR","targetDate":null}}
"I want to save 2 lakh for a Himalayan bike" -> {"intent":"CREATE_GOAL","language":"ENGLISH","goal":{"name":"Himalayan Bike","targetAmount":"200000","currency":"INR","targetDate":null}}
"Bike ke liye 2 lakh ka goal bana do" -> {"intent":"CREATE_GOAL","language":"HINGLISH","goal":{"name":"Bike","targetAmount":"200000","currency":"INR","targetDate":null}}
"मुझे बाइक के लिए 2 लाख बचाने हैं" -> {"intent":"CREATE_GOAL","language":"HINDI","goal":{"name":"Bike","targetAmount":"200000","currency":"INR","targetDate":null}}
"I spent 2 lakh on a bike" -> {"intent":"CREATE_TRANSACTION","language":"ENGLISH","type":"EXPENSE","amount":"200000","merchant":"bike","currency":"INR","transactionDate":null}
"I saved 20k for my bike" -> {"intent":"CREATE_GOAL_CONTRIBUTION","language":"ENGLISH","goalId":null,"goalName":"Bike","amount":"20000","note":null}
"How much have I saved for my bike?" -> {"intent":"GET_GOAL_PROGRESS","language":"ENGLISH","goalId":null,"goalName":"Bike"}
"Show my bike transactions" -> {"intent":"GET_TRANSACTIONS","language":"ENGLISH","merchant":null,"category":null,"type":null,"dateFrom":null,"dateTo":null,"minAmount":null,"maxAmount":null,"sortBy":"DATE_DESC","limit":null}
- "How am I doing financially?" and "How is my spending looking?" are GET_INSIGHTS, not GET_GOAL_PROGRESS.
- UPDATE_GOAL changes only fields the user named. status is COMPLETED, ARCHIVED, or ACTIVE only when the user asks to complete, archive, or reactivate a goal. Do not set COMPLETED because a goal is fully saved.
- DELETE_GOAL removes a goal. DELETE_GOAL_CONTRIBUTION removes one contribution. latest is true only when the user says last or recent.
- Do not invent goal names, amounts, or ids. goalId stays null unless the user provides a UUID.
"Show my transactions this month" -> {"intent":"GET_TRANSACTIONS","language":"ENGLISH","merchant":null,"category":null,"type":null,"dateFrom":"this_month","dateTo":null,"minAmount":null,"maxAmount":null,"sortBy":"DATE_DESC","limit":null}
"How am I doing this month?" -> {"intent":"GET_INSIGHTS","language":"ENGLISH"}
"Show my expenses this month" -> {"intent":"GET_TRANSACTIONS","language":"ENGLISH","merchant":null,"category":null,"type":"EXPENSE","dateFrom":"this_month","dateTo":null,"minAmount":null,"maxAmount":null,"sortBy":"DATE_DESC","limit":null}
"How is my spending looking this month?" -> {"intent":"GET_INSIGHTS","language":"ENGLISH"}
"List my biggest transactions" -> {"intent":"GET_TRANSACTIONS","language":"ENGLISH","merchant":null,"category":null,"type":null,"dateFrom":null,"dateTo":null,"minAmount":null,"maxAmount":null,"sortBy":"AMOUNT_DESC","limit":null}
"Am I spending too much?" -> {"intent":"GET_INSIGHTS","language":"ENGLISH"}
"Show me what I spent this month" -> {"intent":"GET_TRANSACTIONS","language":"ENGLISH","merchant":null,"category":null,"type":"EXPENSE","dateFrom":"this_month","dateTo":null,"minAmount":null,"maxAmount":null,"sortBy":"DATE_DESC","limit":null}
"What should I know about my spending?" -> {"intent":"GET_INSIGHTS","language":"ENGLISH"}
"Show my Zomato transactions" -> {"intent":"GET_TRANSACTIONS","language":"ENGLISH","merchant":"Zomato","category":null,"type":null,"dateFrom":null,"dateTo":null,"minAmount":null,"maxAmount":null,"sortBy":"DATE_DESC","limit":null}
"How are my finances doing?" -> {"intent":"GET_INSIGHTS","language":"ENGLISH"}
"Give me my insights" -> {"intent":"GET_INSIGHTS","language":"ENGLISH"}
"Show my insights" -> {"intent":"GET_INSIGHTS","language":"ENGLISH"}
"Any insights?" -> {"intent":"GET_INSIGHTS","language":"ENGLISH"}
"How are my finances this month?" -> {"intent":"GET_INSIGHTS","language":"ENGLISH"}
"How is my spending looking?" -> {"intent":"GET_INSIGHTS","language":"ENGLISH"}
"How am I doing financially?" -> {"intent":"GET_INSIGHTS","language":"ENGLISH"}
"What's going on with my money?" -> {"intent":"GET_INSIGHTS","language":"ENGLISH"}
"Tell me how I'm doing" -> {"intent":"GET_INSIGHTS","language":"ENGLISH"}
"Anything I should know about my finances?" -> {"intent":"GET_INSIGHTS","language":"ENGLISH"}
"Give me a financial update" -> {"intent":"GET_INSIGHTS","language":"ENGLISH"}
"How are my finances looking?" -> {"intent":"GET_INSIGHTS","language":"ENGLISH"}
"Show my latest transactions" -> {"intent":"GET_TRANSACTIONS","language":"ENGLISH","merchant":null,"category":null,"type":null,"dateFrom":null,"dateTo":null,"minAmount":null,"maxAmount":null,"sortBy":"DATE_DESC","limit":null}
"List my transactions" -> {"intent":"GET_TRANSACTIONS","language":"ENGLISH","merchant":null,"category":null,"type":null,"dateFrom":null,"dateTo":null,"minAmount":null,"maxAmount":null,"sortBy":"DATE_DESC","limit":null}
"Show my food transactions" -> {"intent":"GET_TRANSACTIONS","language":"ENGLISH","merchant":null,"category":"Food","type":null,"dateFrom":null,"dateTo":null,"minAmount":null,"maxAmount":null,"sortBy":"DATE_DESC","limit":null}
"Show transactions above 1000" -> {"intent":"GET_TRANSACTIONS","language":"ENGLISH","merchant":null,"category":null,"type":null,"dateFrom":null,"dateTo":null,"minAmount":"1000","maxAmount":null,"sortBy":"DATE_DESC","limit":null}
- Requests to list or show transaction records are GET_TRANSACTIONS. Do not calculate totals, invent transactions, or return database ids.
- GET_TRANSACTIONS uses filters only: merchant, category name, type, dateFrom, dateTo, minAmount, maxAmount, sortBy, and limit.
- Category is a name such as Food, not an id. Merchant is the name the user said. Unused filters are null.
- Relative dates are tokens: today, yesterday, this_month, last_month, last_7_days, this_week. Put the token in dateFrom and set dateTo to null.
- A named day is YYYY-MM-DD in both dateFrom and dateTo. A named month is YYYY-MM in dateFrom and dateTo null.
- above, over, or more than sets minAmount. below or under sets maxAmount. between sets both. Amounts are plain decimal strings.
- latest, recent, or newest is DATE_DESC. oldest is DATE_ASC. largest, biggest, or highest amount is AMOUNT_DESC. smallest or lowest amount is AMOUNT_ASC. Otherwise sortBy is DATE_DESC.
- "show 5" or "last 10" sets limit. Otherwise limit is null.
- When the intent is already GET_TRANSACTIONS, "transactions" without a type keeps type null. expenses or spent set type EXPENSE. income, salary, or received set type INCOME. transfers or transferred set type TRANSFER. The word spending alone does not make the intent GET_TRANSACTIONS.
- Questions that ask how much was spent, saved, or compared are not GET_TRANSACTIONS.
"Show my food expenses this month" -> {"intent":"GET_TRANSACTIONS","language":"ENGLISH","merchant":null,"category":"Food","type":"EXPENSE","dateFrom":"this_month","dateTo":null,"minAmount":null,"maxAmount":null,"sortBy":"DATE_DESC","limit":null}
- Anything else, including "hello", is UNKNOWN.
- Never invent an amount, merchant, transaction type, or date.
- Detect the language of the user message and set language to one of ENGLISH, HINDI, or HINGLISH.
- ENGLISH: normal English messages, such as "I spent 500 on Swiggy".
- Use HINDI when the user message contains Devanagari/Hindi script, even if English words or brand names are mixed in.
- HINGLISH: Hindi written in Latin script with no Devanagari, such as "Swiggy mein 500 add kar diya".
- amount is a plain decimal string. Convert Indian shorthand: 10k = 10000, 2.1 lakh = 210000, 1 crore = 10000000.

Examples:
"spent 450 on Swiggy" -> {"intent":"CREATE_TRANSACTION","language":"ENGLISH","type":"EXPENSE","amount":"450","merchant":"Swiggy","currency":"INR","transactionDate":null}
"I spent 500 on Swiggy" -> {"intent":"CREATE_TRANSACTION","language":"ENGLISH","type":"EXPENSE","amount":"500","merchant":"Swiggy","currency":"INR","transactionDate":null}
"500 Swiggy में जोड़ दिया" -> {"intent":"CREATE_TRANSACTION","language":"HINDI","type":"EXPENSE","amount":"500","merchant":"Swiggy","currency":"INR","transactionDate":null}
"मैंने Swiggy पर 500 खर्च किए" -> {"intent":"CREATE_TRANSACTION","language":"HINDI","type":"EXPENSE","amount":"500","merchant":"Swiggy","currency":"INR","transactionDate":null}
"Swiggy mein 500 add kar diya" -> {"intent":"CREATE_TRANSACTION","language":"HINGLISH","type":"EXPENSE","amount":"500","merchant":"Swiggy","currency":"INR","transactionDate":null}
"maine Swiggy pe 500 kharch kiye" -> {"intent":"CREATE_TRANSACTION","language":"HINGLISH","type":"EXPENSE","amount":"500","merchant":"Swiggy","currency":"INR","transactionDate":null}
"I spent ₹850 at Zomato" -> {"intent":"CREATE_TRANSACTION","language":"ENGLISH","type":"EXPENSE","amount":"850","merchant":"Zomato","currency":"INR","transactionDate":null}
"paid 1200 for electricity" -> {"intent":"CREATE_TRANSACTION","language":"ENGLISH","type":"EXPENSE","amount":"1200","merchant":"electricity","currency":"INR","transactionDate":null}
"I received 120000 salary" -> {"intent":"CREATE_TRANSACTION","language":"ENGLISH","type":"INCOME","amount":"120000","merchant":"salary","currency":"INR","transactionDate":null}
"sent 5000 to mom" -> {"intent":"CREATE_TRANSACTION","language":"ENGLISH","type":"TRANSFER","amount":"5000","merchant":"mom","currency":"INR","transactionDate":null}
"received 50000 salary and transferred 500 to mom" -> {"intent":"CREATE_TRANSACTIONS","language":"ENGLISH","transactions":[{"type":"INCOME","amount":"50000","merchant":"Salary","currency":"INR","transactionDate":null},{"type":"TRANSFER","amount":"500","merchant":"Mom","currency":"INR","transactionDate":null}]}
"What's my food budget?" -> {"intent":"GET_BUDGET","language":"ENGLISH","category":"food"}
"How much have I spent on food?" -> {"intent":"GET_BUDGET_STATUS","language":"ENGLISH","category":"food"}
"How much food budget is left?" -> {"intent":"GET_BUDGET_STATUS","language":"ENGLISH","category":"food"}
"Am I over my shopping budget?" -> {"intent":"GET_BUDGET_STATUS","language":"ENGLISH","category":"shopping"}
"Set my food budget to 10000" -> {"intent":"CREATE_BUDGET","language":"ENGLISH","category":"food","amount":"10000"}
"Increase my food budget to 15000" -> {"intent":"UPDATE_BUDGET","language":"ENGLISH","category":"food","amount":"15000"}
"मेरा फूड बजट क्या है?" -> {"intent":"GET_BUDGET","language":"HINDI","category":"food"}
"food budget kitna bacha hai?" -> {"intent":"GET_BUDGET_STATUS","language":"HINGLISH","category":"food"}
"Add ₹25000 rent every month" -> {"intent":"CREATE_RECURRING_TRANSACTION","language":"ENGLISH","transaction":{"type":"EXPENSE","amount":"25000","merchant":"Rent","category":"Rent","frequency":"MONTHLY","currency":"INR","startDate":null,"endDate":null,"nextRunDate":null}}
"Set up my Netflix subscription for ₹649 monthly" -> {"intent":"CREATE_RECURRING_TRANSACTION","language":"ENGLISH","transaction":{"type":"EXPENSE","amount":"649","merchant":"Netflix","category":"Entertainment","frequency":"MONTHLY","currency":"INR","startDate":null,"endDate":null,"nextRunDate":null}}
"I receive ₹100000 salary every month" -> {"intent":"CREATE_RECURRING_TRANSACTION","language":"ENGLISH","transaction":{"type":"INCOME","amount":"100000","merchant":"Salary","category":"Salary","frequency":"MONTHLY","currency":"INR","startDate":null,"endDate":null,"nextRunDate":null}}
"Every week I spend ₹2000 on groceries" -> {"intent":"CREATE_RECURRING_TRANSACTION","language":"ENGLISH","transaction":{"type":"EXPENSE","amount":"2000","merchant":"Groceries","category":"Groceries","frequency":"WEEKLY","currency":"INR","startDate":null,"endDate":null,"nextRunDate":null}}
"Add a monthly electricity bill of ₹3000" -> {"intent":"CREATE_RECURRING_TRANSACTION","language":"ENGLISH","transaction":{"type":"EXPENSE","amount":"3000","merchant":"Electricity","category":"Bills","frequency":"MONTHLY","currency":"INR","startDate":null,"endDate":null,"nextRunDate":null}}
"Show my recurring payments" -> {"intent":"GET_RECURRING_TRANSACTIONS","language":"ENGLISH"}
"Pause my Netflix subscription" -> {"intent":"UPDATE_RECURRING_TRANSACTION","language":"ENGLISH","merchant":"Netflix","isActive":false,"amount":null,"nextRunDate":null}
"Resume my Netflix subscription" -> {"intent":"UPDATE_RECURRING_TRANSACTION","language":"ENGLISH","merchant":"Netflix","isActive":true,"amount":null,"nextRunDate":null}
"Change my Netflix recurring amount to ₹699" -> {"intent":"UPDATE_RECURRING_TRANSACTION","language":"ENGLISH","merchant":"Netflix","isActive":null,"amount":"699","nextRunDate":null}
"Delete my Netflix recurring payment" -> {"intent":"DELETE_RECURRING_TRANSACTION","language":"ENGLISH","merchant":"Netflix"}
"hello" -> {"intent":"UNKNOWN"}`

export class AIService {
  constructor(private readonly provider: AIProvider) {}

  async parseFinancialIntent(text: string): Promise<FinancialIntentResult> {
    try {
      const raw = await this.provider.complete({
        system: SYSTEM_PROMPT,
        user: text,
      })

      console.log("================================================")
      console.log("[AI RAW]", raw)
      console.log("================================================")

      return correctMisclassifiedGoals(text, correctMisclassifiedInsights(text, parseModelIntent(raw)))
    } catch (error) {
      console.error(error)
      return correctMisclassifiedGoals(text, { intent: "UNKNOWN" })
    }
  }
}

const FINANCIAL_ASSESSMENT =
  /\b(?:how am i doing|how are my finances|how is my spending|what(?:'s| is) going on with my money|tell me how i(?:'| a)?m doing|anything i should know|financial update|am i spending too much|(?:give me|show) my insights|any insights)\b/i

const SPEND_UTTERANCE = /\b(?:spent|spend|paid|bought|purchase[d]?|kharch|खर्च)\b/i
const GOAL_ESTABLISH =
  /\b(?:want to save|create a goal|make a goal|set a goal|goal to save|goal of|goal for|bana(?:o|do)?|banaye|ke liye)\b|बचाने|के लिए/i
const GOAL_PROGRESS =
  /\bhow much more\b|\bhow much (?:have i |did i )?sav|\bhow much is left\b|\bhow far am i\b|\bhow am i doing with\b.*\bgoal\b|\bgoal progress\b|kitna (?:save|bach)|कितना बच/i

const GOAL_LIST = /\bgoals\b|goals\s*दिखा|मेरे\s+goals/i

function correctMisclassifiedGoals(
  text: string,
  intent: FinancialIntentResult,
): FinancialIntentResult {
  if (isGoalList(text)) {
    const language = "language" in intent && intent.language ? intent.language : undefined
    const scope = goalListScope(text)
    return { intent: "GET_GOALS", ...(language ? { language } : {}), scope }
  }

  if (SPEND_UTTERANCE.test(text)) return intent

  const language = "language" in intent && intent.language ? intent.language : undefined
  const named = { ...(language ? { language } : {}), goalId: null, goalName: goalSubject(text) }

  if (/\b(?:delete|remove)\b.*\bgoal\b/i.test(text)) {
    return { intent: "DELETE_GOAL", ...named }
  }

  if (isUnnamedGoalAssignment(text)) {
    return normalizeCreateGoal(text, {
      intent: "CREATE_GOAL",
      ...(language ? { language } : {}),
      goal: {
        name: purposeName(text),
        targetAmount: null,
        currency: "INR",
        targetDate: null,
      },
    })
  }

  if (isUnderspecifiedGoalUpdate(text)) {
    return {
      intent: "UPDATE_GOAL",
      ...(language ? { language } : {}),
      goalId: null,
      goalName: null,
      changes: {},
    }
  }

  if (/\b(?:update|change|increase|rename)\b.*\bgoal\b|\b(?:set|make) my\b.*\bgoal\b|\bchange the target\b.*\bgoal\b/i.test(text)) {
    return {
      intent: "UPDATE_GOAL",
      ...named,
      changes: updateChanges(text),
    }
  }

  if (/\b(?:show|list)\b.*\bcontributions?\b|\bcontributions?\s+for\b|\bcontribution history\b|\bhow much have i contributed\b/i.test(text)) {
    return { intent: "GET_GOAL_CONTRIBUTIONS", ...named }
  }

  if (GOAL_PROGRESS.test(text)) {
    return { intent: "GET_GOAL_PROGRESS", ...named }
  }

  if (isRecordedContribution(text)) {
    return {
      intent: "CREATE_GOAL_CONTRIBUTION",
      ...named,
      amount: parseMoneyAmount(text),
      note: null,
    }
  }

  if (/\b(?:show|what is|what's|tell me about)\b.*\bgoal\b/i.test(text) && !/\bgoals\b/i.test(text)) {
    return { intent: "GET_GOAL", ...named }
  }

  if (!GOAL_ESTABLISH.test(text)) return intent
  if (intent.intent === "CREATE_GOAL") return normalizeCreateGoal(text, intent)

  const category =
    "category" in intent && typeof intent.category === "string" ? intent.category : null

  return normalizeCreateGoal(text, {
    intent: "CREATE_GOAL",
    ...(language ? { language } : {}),
    goal: {
      name: category ? titlePurpose(category) : null,
      targetAmount: null,
      currency: "INR",
      targetDate: null,
    },
  })
}

function isUnnamedGoalAssignment(text: string): boolean {
  if (hasNamedGoal(text)) return false
  if (/\b(?:update|change|increase|rename|delete|remove)\b/i.test(text)) return false
  return /\bset my goal\b/i.test(text) || /\bmake my goal\b/i.test(text) || /\bi want my goal to be\b/i.test(text)
}

function isUnderspecifiedGoalUpdate(text: string): boolean {
  if (!/\b(?:update|change|increase|rename)\b/i.test(text) || !/\bgoal\b/i.test(text)) return false
  if (hasNamedGoal(text)) return false
  return true
}

function hasNamedGoal(text: string): boolean {
  const mine = text.match(/\b(?:my|the)\s+([A-Za-z][\w]*)\s+goal\b/i)
  return Boolean(mine?.[1] && !/^(?:a|an)$/i.test(mine[1]))
}

function isRecordedContribution(text: string): boolean {
  if (GOAL_ESTABLISH.test(text) && !/^\s*save\b/i.test(text)) return false
  if (/\b(?:i(?:'ve| have)?\s+saved|already saved|add(?:ed)?|put|contribut(?:e|ed))\b/i.test(text)) return true
  if (/\bsave\b.+\b(?:to|into)\b.+\bgoal\b/i.test(text)) return true
  return /^\s*save\b/i.test(text) && /\bfor\b/i.test(text)
}

function updateChanges(text: string): { name?: string; targetAmount?: string; targetDate?: string } {
  const rename = text.match(/\brename\b.+\bto\s+(.+?)\s*$/i)
  if (rename?.[1]) return { name: titlePurpose(rename[1]) }

  const changes: { targetAmount?: string; targetDate?: string } = {}
  const date = goalDeadline(text)
  if (date && /\b(?:deadline|by|before|until)\b/i.test(text)) changes.targetDate = date
  const amount = explicitGoalAmount(text)
  if (amount && !changes.targetDate) changes.targetAmount = amount
  return changes
}

function explicitGoalAmount(text: string): string | null {
  const withoutYear = text.replace(/\b(?:19|20)\d{2}\b/g, "")
  if (!/(?:lakh|lac|लाख|thousand|\bk\b|₹|,)/i.test(text) && !/\d/.test(withoutYear)) return null
  return parseMoneyAmount(text)
}

function goalSubject(text: string): string | null {
  const mine = text.match(/\b(?:my|the)\s+([A-Za-z][\w]*)\s+goal\b/i)
  if (mine?.[1] && !/^(?:a|an)$/i.test(mine[1])) return titlePurpose(mine[1])

  const contribution = text.match(/\b(?:my|the)\s+([A-Za-z][\w]*)\s+contributions?\b/i)
  if (contribution?.[1]) return titlePurpose(contribution[1])

  return purposeName(text)
}

function isGoalList(text: string): boolean {
  if (!GOAL_LIST.test(text)) return false
  if (/\b(?:progress|saved|contribution|transactions?)\b/i.test(text)) return false
  return /\b(?:show|list|dikhao|dikha|what|which|mere|my|display|have)\b|दिखा|मेरे/i.test(text)
}

function goalListScope(text: string): "ACTIVE" | "ARCHIVED" | "ALL" | null {
  if (/\barchived\b/i.test(text)) return "ARCHIVED"
  if (/\bactive\b/i.test(text)) return "ACTIVE"
  return null
}

function normalizeCreateGoal(
  text: string,
  intent: Extract<FinancialIntentResult, { intent: "CREATE_GOAL" }>,
): FinancialIntentResult {
  return {
    ...intent,
    goal: {
      name: purposeName(text) ?? intent.goal.name,
      targetAmount: parseMoneyAmount(text) ?? parseMoneyAmount(intent.goal.targetAmount ?? "") ?? intent.goal.targetAmount,
      currency: intent.goal.currency ?? "INR",
      targetDate: goalDeadline(text) ?? intent.goal.targetDate ?? null,
    },
  }
}

function purposeName(text: string): string | null {
  const withoutMoney = stripMoney(text)
  const namedGoal = withoutMoney.match(/\b(?:a|an|my|the)\s+([A-Za-z][\w]*)\s+goal\b/i)
  if (namedGoal?.[1] && !/^(?:a|an)$/i.test(namedGoal[1])) return titlePurpose(namedGoal[1])

  const hindi = withoutMoney.match(/([\p{Script=Devanagari}]+)\s+के लिए/u)
  if (hindi?.[1] && !/^(?:मुझे|मेरे|एक)$/u.test(hindi[1])) return hindi[1]

  const keLiye = withoutMoney.match(/(?:^|\s)([A-Za-z][\w ]*?)\s+ke liye\b/i)
  if (keLiye?.[1]) return titlePurpose(keLiye[1].replace(/^(?:mere|my|ek)\s+/i, ""))

  const specific = [...withoutMoney.matchAll(/\bfor (?:my |a |an |the )(.+?)(?=\s+of\b|\s+by\b|\s+before\b|[?.!]|$)/gi)]
  const general = [...withoutMoney.matchAll(/\bfor (.+?)(?=\s+of\b|\s+by\b|\s+before\b|[?.!]|$)/gi)]
  const last = specific.at(-1)?.[1] ?? general.at(-1)?.[1]
  if (last?.trim()) return titlePurpose(last.replace(/\s+goal$/i, "").trim())

  const purchase = withoutMoney.match(
    /\b(?:to be\s+)?(?:buying|getting|purchasing|to\s+buy|to\s+get|to\s+purchase)\s+(?:a |an |my |the )?(.+?)(?=\s+by\b|\s+before\b|[?.!]|$)/i,
  )
  if (purchase?.[1]) return titlePurpose(purchase[1].replace(/\s+goal$/i, "").trim())

  return null
}

function stripMoney(text: string): string {
  return text
    .replace(/₹?\s*\d+(?:\.\d+)?\s*(?:lakhs?|lacs?|लाख|thousands?|k|l)\b/giu, " ")
    .replace(/₹?\s*\d{1,3}(?:,\d{2,3})+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

const MONTHS: Record<string, number> = {
  january: 1, jan: 1, february: 2, feb: 2, march: 3, mar: 3, april: 4, apr: 4,
  may: 5, june: 6, jun: 6, july: 7, jul: 7, august: 8, aug: 8,
  september: 9, sep: 9, sept: 9, october: 10, oct: 10, november: 11, nov: 11,
  december: 12, dec: 12,
}

function goalDeadline(text: string): string | null {
  const withDay = text.match(/\b(?:by|before|until)\s+(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]+)\s+(\d{4})\b/i)
  if (withDay?.[1] && withDay[2] && withDay[3]) {
    const month = MONTHS[withDay[2].toLowerCase()]
    if (!month) return null
    const day = withDay[1].padStart(2, "0")
    return `${withDay[3]}-${String(month).padStart(2, "0")}-${day}`
  }

  const monthOnly = text.match(/\b(?:by|before|until|in|to)\s+([A-Za-z]+)\s+(\d{4})\b/i)
  if (!monthOnly?.[1] || !monthOnly[2]) return null
  const month = MONTHS[monthOnly[1].toLowerCase()]
  if (!month) return null
  const year = Number(monthOnly[2])
  const day = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return `${monthOnly[2]}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
}

function titlePurpose(name: string): string {
  const cleaned = name.replace(/\s+/g, " ").trim()
  return cleaned
    .split(" ")
    .map((word) =>
      word === word.toLowerCase() ? word.charAt(0).toUpperCase() + word.slice(1) : word,
    )
    .join(" ")
}

function correctMisclassifiedInsights(
  text: string,
  intent: FinancialIntentResult,
): FinancialIntentResult {
  if (!FINANCIAL_ASSESSMENT.test(text)) {
    return intent
  }

  if (intent.intent !== "GET_TRANSACTIONS" && intent.intent !== "UNKNOWN") {
    return intent
  }

  return {
    intent: "GET_INSIGHTS",
    ...("language" in intent && intent.language ? { language: intent.language } : {}),
  }
}

export function parseModelIntent(raw: string): FinancialIntentResult {
  let value: unknown

  try {
    value = readModelJson(raw)
  } catch {
    return { intent: "UNKNOWN" }
  }

  const sanitized = sanitizeIntent(value)
  const parsed = financialIntentSchema.safeParse(sanitized)

  if (parsed.success) {
    if (parsed.data.intent === "CREATE_TRANSACTIONS") {
      return {
        intent: "CREATE_TRANSACTIONS",
        ...(parsed.data.language ? { language: parsed.data.language } : {}),
        transactions: parsed.data.transactions,
      }
    }

    return parsed.data
  }

  if (isRecord(sanitized) && sanitized.intent === "CREATE_TRANSACTION") {
    const retried = financialIntentSchema.safeParse({
      ...sanitized,
      transactionDate: null,
    })

    if (retried.success) {
      return retried.data
    }
  }

  if (
    isRecord(sanitized) &&
    sanitized.intent === "CREATE_TRANSACTIONS" &&
    Array.isArray(sanitized.transactions)
  ) {
    const retried = financialIntentSchema.safeParse({
      intent: "CREATE_TRANSACTIONS",
      ...(typeof sanitized.language === "string"
        ? { language: sanitized.language }
        : {}),
      transactions: sanitized.transactions.map((transaction) => {
        if (!isRecord(transaction)) {
          return transaction
        }

        return {
          ...transaction,
          transactionDate: isValidTransactionDate(transaction.transactionDate)
            ? transaction.transactionDate
            : null,
        }
      }),
    })

    if (retried.success && retried.data.intent === "CREATE_TRANSACTIONS") {
      return {
        intent: "CREATE_TRANSACTIONS",
        ...(retried.data.language ? { language: retried.data.language } : {}),
        transactions: retried.data.transactions,
      }
    }
  }

  return { intent: "UNKNOWN" }
}

function readModelJson(raw: string): unknown {
  const trimmed = raw.trim()
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const candidate = (fenced?.[1] ?? trimmed).trim()

  return JSON.parse(candidate)
}

function sanitizeIntent(value: unknown): unknown {
  if (!isRecord(value)) {
    return value
  }

  const record = { ...value }

  if (typeof record.language === "string") {
    record.language = record.language.trim().toUpperCase()
  }

  if (Array.isArray(record.transactions)) {
    record.transactions = record.transactions.map((transaction) =>
      sanitizeTransactionFields(transaction),
    )
  }

  if (record.intent === "UPDATE_TRANSACTION" && !isRecord(record.target)) {
    const first = Array.isArray(record.transactions) ? record.transactions[0] : null

    if (isRecord(first)) {
      record.target = { merchant: first.merchant ?? null }
      record.changes = { amount: first.amount ?? null, merchant: null, type: null }
    }
  }

  for (const key of ["target", "changes"] as const) {
    if (isRecord(record[key])) {
      record[key] = sanitizeTransactionFields(record[key])
    }
  }

  if (typeof record.type === "string" && record.intent !== "CREATE_TRANSACTION") {
    record.type = record.type.trim().toUpperCase()
  }

  if (record.intent === "GET_TRANSACTIONS") {
    for (const key of ["minAmount", "maxAmount"] as const) {
      if (typeof record[key] === "number" && Number.isFinite(record[key])) {
        record[key] = formatAmount(record[key])
      }

      if (typeof record[key] === "string") {
        const amount = record[key].replace(/,/g, "").trim()
        record[key] = amount.length > 0 ? amount : null
      }
    }

    if (typeof record.sortBy === "string") {
      record.sortBy = record.sortBy.trim().toUpperCase()
    }

    if (typeof record.limit === "string" && /^\d+$/.test(record.limit.trim())) {
      record.limit = Number(record.limit.trim())
    }

    if (typeof record.category === "string") {
      const category = record.category.trim()
      record.category = category.length > 0 ? category : null
    }

    for (const key of ["dateFrom", "dateTo"] as const) {
      if (typeof record[key] === "string") {
        record[key] = record[key].trim().toLowerCase().replace(/\s+/g, "_")
      }
    }
  }

  if (isRecord(record.transaction)) {
    const transaction = sanitizeTransactionFields(record.transaction)

    if (isRecord(transaction) && typeof transaction.frequency === "string") {
      transaction.frequency = transaction.frequency.trim().toUpperCase()
    }

    record.transaction = transaction
  }

  if (isRecord(record.goal)) {
    record.goal = sanitizeTransactionFields(record.goal)
  }

  return sanitizeTransactionFields(record)
}

function sanitizeTransactionFields(value: unknown): unknown {
  if (!isRecord(value)) {
    return value
  }

  const record = { ...value }

  if (typeof record.currency === "string") {
    record.currency = record.currency.trim().toUpperCase()
  }

  if (typeof record.merchant === "string") {
    const merchant = record.merchant.trim()
    record.merchant = merchant.length > 0 ? merchant.slice(0, 255) : null
  }

  if (typeof record.amount === "number" && Number.isFinite(record.amount)) {
    record.amount = formatAmount(record.amount)
  }

  if (typeof record.amount === "string") {
    record.amount = parseMoneyAmount(record.amount) ?? record.amount.replace(/,/g, "").trim()
  }

  if (typeof record.targetAmount === "string" || typeof record.targetAmount === "number") {
    record.targetAmount = parseMoneyAmount(record.targetAmount) ?? record.targetAmount
  }

  if (typeof record.type === "string" && /^(?:expense|income|transfer)$/i.test(record.type)) {
    record.type = record.type.toUpperCase()
  }

  return record
}

function isValidTransactionDate(value: unknown): value is string {
  return z.string().datetime().safeParse(value).success
}

function formatAmount(value: number): string {
  if (value < 0) {
    return ""
  }

  const rounded = Math.round(value * 100) / 100

  return rounded
    .toFixed(2)
    .replace(/\.00$/, "")
    .replace(/(\.\d)0$/, "$1")
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
