export const LEARN_ICONS = [
  "sparkles",
  "receipt",
  "chart",
  "book",
  "list",
  "clock",
  "scale",
  "flag",
  "shield",
] as const

export type LearnIcon = (typeof LEARN_ICONS)[number]

/** A guide is a short list of blocks, so each renders with the right element. */
export type LearnBlock =
  | { type: "p"; text: string }
  | { type: "h"; text: string }
  | { type: "examples"; items: string[] }
  | { type: "list"; items: string[] }

export type LearnArticle = {
  slug: string
  title: string
  description: string
  readingTime: string
  icon: LearnIcon
  body: LearnBlock[]
}

export const learnArticles: LearnArticle[] = [
  {
    slug: "logging-an-expense",
    title: "Logging money by writing it",
    description:
      "The phrasings Milo understands, the shorthand it converts, and what happens to the category.",
    readingTime: "2 min",
    icon: "sparkles",
    body: [
      {
        type: "p",
        text: "Tell Milo what happened the way you'd text a friend, in Chat here or on Telegram. Money you spent is an expense, money you received is income, and money you sent to someone is a transfer.",
      },
      {
        type: "examples",
        items: [
          "Spent 450 on Swiggy",
          "Got salary 2.1 lakh",
          "Sent 10k to Mom",
          "Paid 1,200 for petrol yesterday",
          "Swiggy mein 500 add kar diya",
        ],
      },
      { type: "h", text: "Shorthand and dates" },
      {
        type: "p",
        text: "10k becomes ₹10,000, 2.1 lakh becomes ₹2,10,000 and 1 crore becomes ₹1,00,00,000. Words like “yesterday” or “20 September” set the date; without one, Milo uses the moment you sent the message. If a date could mean two things, Milo won't guess: it says it didn't understand, so try again with the date spelled out.",
      },
      { type: "h", text: "Several at once" },
      {
        type: "p",
        text: "You can log more than one in a single message, such as “Spent 200 on chai and 350 on lunch”. Milo confirms each one it added.",
      },
      { type: "h", text: "The category" },
      {
        type: "p",
        text: "Milo picks a category from the merchant name: Swiggy goes to Food, petrol to Fuel, and anything it can't place goes to Other. To change one, open it in Transactions, or teach Milo for good (see “Teaching Milo a merchant's category”).",
      },
      { type: "h", text: "Prefer commands?" },
      {
        type: "examples",
        items: ["/expense 450 Swiggy", "/income 210000 Salary", "/transfer 10000 Mom"],
      },
    ],
  },
  {
    slug: "bank-sms",
    title: "Pasting a bank SMS",
    description:
      "Forward the text your bank sends and Milo logs it, without counting the same payment twice.",
    readingTime: "2 min",
    icon: "receipt",
    body: [
      {
        type: "p",
        text: "Copy the debit or credit SMS from your bank and paste it into Chat or send it to Milo on Telegram. Milo reads the amount, the merchant or UPI handle, the date and the reference number, and logs it in the right category.",
      },
      { type: "h", text: "Which messages work" },
      {
        type: "list",
        items: [
          "Axis Bank, ICICI Bank and SBI debit and credit alerts",
          "UPI payment alerts in the common formats",
        ],
      },
      { type: "h", text: "No double counting" },
      {
        type: "p",
        text: "If you paste an SMS whose reference number Milo has already logged, from Chat or from Telegram, it tells you so instead of adding it again.",
      },
      { type: "h", text: "Card bill payments" },
      {
        type: "p",
        text: "A credit-card bill payment isn't new spending (you already logged the purchases). Milo recognises ICICI card-payment messages and doesn't record them; for other banks, skip pasting those.",
      },
      {
        type: "p",
        text: "If Milo doesn't recognise an SMS format, it reads it like any other message. Check what it logged in Transactions, or write that one yourself.",
      },
    ],
  },
  {
    slug: "what-milo-can-answer",
    title: "The questions Milo can answer",
    description:
      "What Milo works out from your own numbers, with examples to copy, and what it can't know.",
    readingTime: "2 min",
    icon: "chart",
    body: [
      {
        type: "p",
        text: "Milo answers from what you've logged in Milo: transactions, budgets, recurring payments and goals. Ask in your own words.",
      },
      { type: "h", text: "Your month" },
      { type: "examples", items: ["Show my summary", "How am I doing this month?", "Any insights?"] },
      { type: "h", text: "Finding transactions" },
      {
        type: "examples",
        items: [
          "Show my Zomato transactions",
          "Show my food expenses this month",
          "Show transactions above 1000",
          "List my biggest transactions",
          "Last 10 transactions",
        ],
      },
      { type: "h", text: "Budgets and goals" },
      {
        type: "examples",
        items: ["How much is left in my food budget?", "How much more do I need for my car?"],
      },
      { type: "h", text: "What Milo can't know" },
      {
        type: "p",
        text: "Milo doesn't connect to your bank, so it can't see balances or anything you haven't logged. It doesn't give investment or tax advice, and it won't invent a number it doesn't have.",
      },
    ],
  },
  {
    slug: "merchant-rules",
    title: "Teaching Milo a merchant's category",
    description:
      "Ask once and every future payment to that merchant lands in the category you chose.",
    readingTime: "2 min",
    icon: "book",
    body: [
      {
        type: "p",
        text: "If Milo keeps filing a merchant in the wrong place, give it a rule. From then on, new transactions from that merchant, written or pasted from an SMS, use your category.",
      },
      {
        type: "examples",
        items: [
          "Remember Amazon Pay as Shopping",
          "Always classify Zepto as Groceries",
          "Show my merchant rules",
          "Forget my Amazon Pay rule",
        ],
      },
      {
        type: "p",
        text: "A rule changes what happens next; it doesn't rewrite past transactions. To fix one already logged, see “Fixing a transaction”.",
      },
      {
        type: "p",
        text: "Categories you can use: Food, Groceries, Transport, Fuel, Shopping, Bills, Rent, EMI, Entertainment, Travel, Healthcare, Fitness, Education, Family, Pets, Investment, Finance, Government, Salary and Other.",
      },
    ],
  },
  {
    slug: "fixing-a-transaction",
    title: "Fixing a transaction",
    description:
      "Change or delete one from Chat or from the Transactions page, and what happens when several match.",
    readingTime: "2 min",
    icon: "list",
    body: [
      { type: "h", text: "In Chat" },
      {
        type: "examples",
        items: [
          "Change my Zomato transaction to 1220",
          "Change my last transaction to Shopping",
          "Delete my Uber transaction",
        ],
      },
      {
        type: "p",
        text: "If more than one transaction matches, Milo lists up to five with their dates and asks which one. Reply with the number (“2”) or “the second one”. Say “cancel” to leave everything as it was.",
      },
      { type: "h", text: "On the Transactions page" },
      {
        type: "p",
        text: "Tap a transaction to change its amount, type, merchant, category, date or note. Deleting asks you to confirm first, because it also changes your budgets and totals.",
      },
      {
        type: "p",
        text: "Use the month picker and Filter in the toolbar to find older transactions or narrow them to one category.",
      },
    ],
  },
  {
    slug: "recurring-payments",
    title: "Rent, salary and subscriptions",
    description: "Set up what repeats once, then pause, change or stop it whenever you need to.",
    readingTime: "2 min",
    icon: "clock",
    body: [
      {
        type: "p",
        text: "Anything that repeats every day, week, month or year can be a recurring transaction: rent, salary, SIPs, Netflix. Milo adds it on schedule so you don't have to.",
      },
      {
        type: "examples",
        items: [
          "Rent 25000 every month",
          "Netflix 649 monthly",
          "Salary 2.1 lakh every month",
          "Pause Netflix",
          "Change my rent to 27000",
          "Delete my gym subscription",
        ],
      },
      {
        type: "p",
        text: "On the Recurring page you can see everything that repeats, when it runs next, and pause, edit or delete it. Pausing (“Pause Netflix” or “Stop Netflix”) keeps the schedule so you can resume later; deleting removes it.",
      },
    ],
  },
  {
    slug: "budgets",
    title: "Budgets: a monthly limit per category",
    description:
      "Set a limit for the categories that matter, and see early when one is running out.",
    readingTime: "2 min",
    icon: "scale",
    body: [
      {
        type: "p",
        text: "A budget is a monthly limit for one category. Start with the two or three where your money tends to slip (often Food and Shopping) rather than budgeting everything.",
      },
      {
        type: "examples",
        items: [
          "Set my food budget to 10000",
          "Increase my food budget to 15000",
          "How much is left in my shopping budget?",
        ],
      },
      {
        type: "p",
        text: "On the Budgets page each bar turns amber at 80% and red once you go over, and Overview shows the same bars at a glance. Spending counts toward a budget as soon as you log it.",
      },
    ],
  },
  {
    slug: "savings-goals",
    title: "Saving toward a goal",
    description: "Name what you're saving for, add to it as you go, and check how far you are.",
    readingTime: "2 min",
    icon: "flag",
    body: [
      {
        type: "p",
        text: "A goal is a target amount for something specific, with an optional date. Contributions are money you've set aside for it; they don't count as spending.",
      },
      {
        type: "examples",
        items: [
          "I want to save 2 lakh for a bike by December",
          "I saved 20k for my bike",
          "How much more do I need for my bike?",
          "Show my goals",
        ],
      },
      {
        type: "p",
        text: "“I spent 20,000 on a bike” is an expense, not a contribution. Milo tells the two apart by the wording.",
      },
      {
        type: "p",
        text: "On the Goals page, tap a goal to add a contribution, change the target or date, or mark it completed.",
      },
    ],
  },
  {
    slug: "emergency-fund",
    title: "The emergency fund, without the mystique",
    description:
      "How much you need, where to keep it, and why it isn't the same as saving.",
    readingTime: "2 min",
    icon: "shield",
    body: [
      {
        type: "p",
        text: "An emergency fund is money you don't touch except for the unplanned: a job loss, a medical bill, an urgent repair. Its job is to keep a bad month from turning into debt.",
      },
      { type: "h", text: "How much" },
      {
        type: "p",
        text: "A common rule of thumb is three to six months of essential expenses: rent, EMIs, bills, groceries, insurance. Not your full spending. Lean towards six if your income is irregular or one person earns for the household.",
      },
      { type: "h", text: "Where to keep it" },
      {
        type: "p",
        text: "Somewhere safe and quick to reach, separate from your everyday account so it doesn't get spent by accident. Many people use a savings account or a sweep-in fixed deposit. Returns matter less than being able to get the money the same day.",
      },
      { type: "h", text: "Building it with Milo" },
      {
        type: "p",
        text: "Create a goal called Emergency Fund with your target, and add to it every month. A recurring transfer on payday makes it automatic.",
      },
      {
        type: "p",
        text: "This is general information, not financial advice for your situation.",
      },
    ],
  },
]

export function learnArticleBySlug(slug: string): LearnArticle | undefined {
  return learnArticles.find((article) => article.slug === slug)
}
