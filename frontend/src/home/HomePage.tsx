import { useEffect, useRef, useState, type ReactNode } from "react"
import miloMark from "../../assets/images/milo.png"
import Modal from "../components/Modal"
import { ThemeSwitch } from "../components/ThemeSwitch"
import { AuthForm, type Mode } from "../auth/AuthForm"
import { ExampleChat } from "./ExampleChat"
import { ScrollStory } from "./ScrollStory"

/**
 * What a signed-out visitor sees: what Milo is, how it works, and two ways in.
 * Log in and Get started open the same form in a modal (a sheet on phones).
 */
export function HomePage({ initialAuth = null }: { initialAuth?: Mode | null }) {
  // Opens straight away for a link into the app, or /?auth=login and /?auth=signup.
  const [authMode, setAuthMode] = useState<Mode | null>(() => initialAuth ?? modeFromUrl())
  const scrolled = useScrolled()
  const pageRef = useReveal<HTMLDivElement>()
  const botName = import.meta.env.VITE_TELEGRAM_BOT_USERNAME?.trim().replace(/^@/, "")

  const open = (mode: Mode) => () => setAuthMode(mode)

  return (
    <div className="home" ref={pageRef}>
      <header className="home-nav" data-scrolled={scrolled || undefined}>
        <div className="home-nav-inner">
          <a href="#top" className="home-brand" aria-label="Milo, back to top">
            <img src={miloMark} alt="" width={32} height={32} />
            <span>Milo</span>
          </a>
          <nav className="home-nav-links" aria-label="Sections">
            <a href="#how">How it works</a>
            <a href="#features">Features</a>
            <a href="#faq">FAQ</a>
          </nav>
          <div className="home-nav-actions">
            <button type="button" className="home-btn home-btn-quiet" onClick={open("login")}>
              Log in
            </button>
            <button type="button" className="home-btn home-btn-primary home-btn-sm" onClick={open("signup")}>
              Get started
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        <section className="home-hero">
          <div className="home-hero-copy">
            <p className="home-eyebrow home-rise">Chat-first money tracking</p>
            <h1 className="home-display home-rise">Your money, one message at a time.</h1>
            <p className="home-lede home-rise">
              Type what you spent, like “450 Swiggy”, and Milo files it. Paste a bank SMS, snap a
              receipt, or ask how your month is going. No forms, no spreadsheets.
            </p>
            <div className="home-hero-actions home-rise">
              <button type="button" className="home-btn home-btn-primary home-btn-lg" onClick={open("signup")}>
                Get started free
              </button>
              <button type="button" className="home-btn home-btn-secondary home-btn-lg" onClick={open("login")}>
                Log in
              </button>
            </div>
            <p className="home-hero-note home-rise">Works on the web and in Telegram.</p>
          </div>

          <div className="home-hero-demo home-rise">
            <div className="home-device">
              <div className="home-device-bar">
                <img src={miloMark} alt="" width={28} height={28} />
                <span>
                  <strong>Milo</strong>
                  <small>Your money, in chat</small>
                </span>
              </div>
              <ExampleChat />
            </div>
          </div>
        </section>

        <section id="how" className="home-section" aria-labelledby="how-title">
          <SectionHeading
            id="how-title"
            eyebrow="How it works"
            title="As easy as texting a friend."
          />
          <ScrollStory />
        </section>

        <section className="home-section" aria-labelledby="gallery-title">
          <SectionHeading
            id="gallery-title"
            eyebrow="See it at work"
            title="Small messages, the whole picture."
          />
          <ul className="home-gallery">
            <Shot
              title="Paste a bank SMS"
              caption="The amount, merchant and date come straight out of the message. No AI needed."
            >
              <div className="shot-chat">
                <p className="shot-sent shot-sms">
                  Rs.2,340.00 debited from A/c XX4821 on 08-Dec to AMAZON PAY via UPI. Ref 4471…
                </p>
                <div className="shot-card">
                  <div className="shot-row">
                    <span className="shot-merchant">
                      <span className="shot-dot" data-tint="blue" aria-hidden="true">A</span>
                      Amazon
                    </span>
                    <strong>₹2,340</strong>
                  </div>
                  <div className="shot-meta">
                    <span className="auth-tag shot-tag-blue">Shopping</span>
                    <span>8 Dec · UPI</span>
                  </div>
                </div>
              </div>
            </Shot>
            <Shot
              title="Know where you stand"
              caption="Budgets fill as you spend: amber at 80%, red once you’re over."
            >
              <div className="shot-card shot-budgets">
                <p className="shot-card-title">December budgets</p>
                <Budget name="Food" spent="₹6,840" limit="₹10,000" share={68} />
                <Budget name="Transport" spent="₹1,610" limit="₹4,000" share={40} />
                <Budget name="Shopping" spent="₹4,620" limit="₹5,000" share={92} warn />
              </div>
            </Shot>
            <Shot
              title="Never miss a due date"
              caption="On the day a repeating payment is due, Milo asks. One tap records it."
            >
              <div className="shot-chat">
                <div className="shot-card">
                  <div className="shot-row">
                    <span className="shot-merchant">
                      <span className="shot-dot" data-tint="amber" aria-hidden="true">R</span>
                      Rent
                    </span>
                    <strong>₹18,000</strong>
                  </div>
                  <p className="shot-question">Rent (₹18,000) was due today. Did you pay it?</p>
                  <div className="shot-actions" aria-hidden="true">
                    <span className="shot-action shot-action-primary">Paid</span>
                    <span className="shot-action">Not paid</span>
                  </div>
                </div>
              </div>
            </Shot>
          </ul>
        </section>

        <section id="features" className="home-section" aria-labelledby="features-title">
          <SectionHeading
            id="features-title"
            eyebrow="Features"
            title="Everything about your money, in one chat."
          />
          <ul className="home-features">
            <Feature icon={<BoltIcon />} title="Quick entries">
              “450 Swiggy” or “90 chai” is saved the moment you send it.
            </Feature>
            <Feature icon={<MessageIcon />} title="Bank SMS">
              Paste a bank or UPI message and Milo picks out the amount, merchant and date.
            </Feature>
            <Feature icon={<CameraIcon />} title="Receipts and screenshots">
              Send a photo of a bill or a payment screenshot, and it becomes a transaction.
            </Feature>
            <Feature icon={<TargetIcon />} title="Budgets and goals">
              Set a budget for a category or save towards a goal, and see where you stand.
            </Feature>
            <Feature icon={<RepeatIcon />} title="Repeating payments">
              Rent, EMIs, subscriptions. On the due day, Milo asks “Did you pay it?”
            </Feature>
            <Feature icon={<ShieldIcon />} title="Catches doubles">
              Pasted the same payment twice? Milo notices and asks before adding it again.
            </Feature>
          </ul>
        </section>

        <section className="home-section home-languages" aria-labelledby="languages-title">
          <SectionHeading
            id="languages-title"
            eyebrow="Your language"
            title="Type the way you talk."
            lede="Milo reads the script you write in and replies in the same language: English, Hinglish, Hindi and nine more Indian languages."
          />
          <ul className="home-language-list" aria-label="Languages Milo replies in">
            {LANGUAGES.map(([native, english]) => (
              <li key={english} lang={langCode(english)} title={english}>
                {native}
              </li>
            ))}
          </ul>
        </section>

        <section id="faq" className="home-section" aria-labelledby="faq-title">
          <SectionHeading id="faq-title" eyebrow="FAQ" title="Questions, answered." />
          <div className="home-faq">
            <Question q="Is Milo free?">
              Yes. The free plan comes with a daily allowance of AI uses and photos. Quick entries
              like “450 Swiggy”, /commands and bank SMS never count towards it.
            </Question>
            <Question q="Do I have to connect my bank?">
              No. Milo never asks for your bank login. You type or paste what you spent, and Milo
              does the rest.
            </Question>
            <Question q="Can I use it on Telegram?">
              Yes. Once you’re signed in, connect Telegram from Settings and chat with Milo there.
              It’s the same Milo with the same data: what you add there shows up here.
            </Question>
            <Question q="What if Milo gets something wrong?">
              Every entry can be edited or deleted. Change the amount, the category or the date in
              a tap, and Milo remembers your categories.
            </Question>
          </div>
        </section>

        <section className="home-cta" aria-labelledby="cta-title">
          <h2 id="cta-title" className="home-cta-title">
            Start with your next chai.
          </h2>
          <p>It takes a minute to set up, and the first entry takes a few seconds.</p>
          <button type="button" className="home-btn home-btn-primary home-btn-lg" onClick={open("signup")}>
            Get started free
          </button>
        </section>
      </main>

      <footer className="home-footer">
        <div className="home-footer-inner">
          <span className="home-brand home-brand-sm">
            <img src={miloMark} alt="" width={24} height={24} />
            <span>Milo</span>
          </span>
          <span className="home-footer-note">© {new Date().getFullYear()} Milo</span>
          {botName && (
            <a href={`https://t.me/${botName}`} target="_blank" rel="noreferrer" className="home-footer-link">
              Milo on Telegram
            </a>
          )}
          <ThemeSwitch className="home-footer-theme" />
        </div>
      </footer>

      {authMode && (
        <Modal onClose={() => setAuthMode(null)} labelledBy="auth-title" width="sm">
          <div className="auth-modal-header">
            <span className="home-brand home-brand-sm">
              <img src={miloMark} alt="" width={24} height={24} />
              <span>Milo</span>
            </span>
            <button
              type="button"
              className="auth-modal-close"
              onClick={() => setAuthMode(null)}
              aria-label="Close"
              data-no-sheet-drag
            >
              <CloseIcon />
            </button>
          </div>
          <AuthForm key={authMode} initialMode={authMode} />
        </Modal>
      )}
    </div>
  )
}

function SectionHeading({
  id,
  eyebrow,
  title,
  lede,
}: {
  id: string
  eyebrow: string
  title: string
  lede?: string
}) {
  return (
    <div className="home-section-heading reveal">
      <p className="home-eyebrow">{eyebrow}</p>
      <h2 id={id} className="home-title">
        {title}
      </h2>
      {lede && <p className="home-lede">{lede}</p>}
    </div>
  )
}

/** An example screen: a small piece of Milo's interface, with what it shows. */
function Shot({ title, caption, children }: { title: string; caption: string; children: ReactNode }) {
  return (
    <li className="home-shot reveal">
      <div className="home-shot-screen" aria-hidden="true">
        {children}
      </div>
      <h3>{title}</h3>
      <p>{caption}</p>
    </li>
  )
}

function Budget({
  name,
  spent,
  limit,
  share,
  warn,
}: {
  name: string
  spent: string
  limit: string
  share: number
  warn?: boolean
}) {
  return (
    <div className="shot-budget">
      <div className="shot-row">
        <span>{name}</span>
        <span className="shot-budget-amount">
          <strong>{spent}</strong> of {limit}
        </span>
      </div>
      <span className="shot-meter" data-warn={warn || undefined}>
        <span style={{ width: `${share}%` }} />
      </span>
    </div>
  )
}

function Feature({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <li className="home-feature reveal">
      <span className="home-feature-icon" aria-hidden="true">
        {icon}
      </span>
      <h3>{title}</h3>
      <p>{children}</p>
    </li>
  )
}

function Question({ q, children }: { q: string; children: ReactNode }) {
  return (
    <details className="home-question reveal">
      <summary>
        {q}
        <ChevronIcon />
      </summary>
      <p>{children}</p>
    </details>
  )
}

const LANGUAGES: [native: string, english: string][] = [
  ["English", "English"],
  ["Hinglish", "Hinglish"],
  ["हिन्दी", "Hindi"],
  ["বাংলা", "Bengali"],
  ["मराठी", "Marathi"],
  ["తెలుగు", "Telugu"],
  ["தமிழ்", "Tamil"],
  ["ગુજરાતી", "Gujarati"],
  ["اردو", "Urdu"],
  ["ಕನ್ನಡ", "Kannada"],
  ["ଓଡ଼ିଆ", "Odia"],
  ["മലയാളം", "Malayalam"],
]

function langCode(english: string): string | undefined {
  const codes: Record<string, string> = {
    English: "en",
    Hinglish: "hi-Latn",
    Hindi: "hi",
    Bengali: "bn",
    Marathi: "mr",
    Telugu: "te",
    Tamil: "ta",
    Gujarati: "gu",
    Urdu: "ur",
    Kannada: "kn",
    Odia: "or",
    Malayalam: "ml",
  }
  return codes[english]
}

function modeFromUrl(): Mode | null {
  const mode = new URLSearchParams(window.location.search).get("auth")
  return mode === "login" || mode === "signup" ? mode : null
}

/** True once the page has scrolled: the nav turns into a frosted bar. */
function useScrolled(): boolean {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 8)
    update()
    window.addEventListener("scroll", update, { passive: true })
    return () => window.removeEventListener("scroll", update)
  }, [])
  return scrolled
}

/** Sections rise into place the first time they scroll into view. */
function useReveal<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  useEffect(() => {
    const root = ref.current
    if (!root) return
    const items = Array.from(root.querySelectorAll<HTMLElement>(".reveal"))
    if (typeof IntersectionObserver !== "function") {
      items.forEach((item) => item.setAttribute("data-visible", ""))
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          entry.target.setAttribute("data-visible", "")
          observer.unobserve(entry.target)
        }
      },
      { rootMargin: "0px 0px -10% 0px", threshold: 0.1 },
    )
    items.forEach((item) => observer.observe(item))
    return () => observer.disconnect()
  }, [])
  return ref
}

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  )
}

function BoltIcon() {
  return (
    <Icon>
      <path d="M13 3L5 13.5h6L10 21l8-10.5h-6L13 3z" />
    </Icon>
  )
}

function MessageIcon() {
  return (
    <Icon>
      <path d="M5 5h14a1.5 1.5 0 011.5 1.5v9A1.5 1.5 0 0119 17h-8l-4.5 3.5V17H5a1.5 1.5 0 01-1.5-1.5v-9A1.5 1.5 0 015 5z" />
      <path d="M8 10h8M8 13h5" />
    </Icon>
  )
}

function CameraIcon() {
  return (
    <Icon>
      <path d="M4 8.5A1.5 1.5 0 015.5 7h2.3l1.4-2h5.6l1.4 2h2.3A1.5 1.5 0 0120 8.5v9a1.5 1.5 0 01-1.5 1.5h-13A1.5 1.5 0 014 17.5v-9z" />
      <circle cx="12" cy="12.8" r="3.3" />
    </Icon>
  )
}

function TargetIcon() {
  return (
    <Icon>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4.5" />
      <circle cx="12" cy="12" r="0.8" fill="currentColor" />
    </Icon>
  )
}

function RepeatIcon() {
  return (
    <Icon>
      <path d="M17 3.5l2.5 2.5L17 8.5" />
      <path d="M4.5 11V9.5A3.5 3.5 0 018 6h11.5" />
      <path d="M7 20.5L4.5 18 7 15.5" />
      <path d="M19.5 13v1.5A3.5 3.5 0 0116 18H4.5" />
    </Icon>
  )
}

function ShieldIcon() {
  return (
    <Icon>
      <path d="M12 3l7 3v5.5c0 4.3-3 8-7 9.5-4-1.5-7-5.2-7-9.5V6l7-3z" />
      <path d="M9 12l2 2 4-4" />
    </Icon>
  )
}

function ChevronIcon() {
  return (
    <svg className="home-question-chevron" width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path d="M5.5 8l4.5 4.5L14.5 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function CloseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}
