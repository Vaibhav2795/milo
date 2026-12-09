import { useEffect, useState, type FC } from "react"
import { CardListSkeleton } from "../Skeleton"
import Modal from "../Modal"
import { useChannels } from "../../hooks/useChannels"
import { ApiError } from "../../lib/apiClient"
import type { TelegramLinkChallenge } from "../../types/channel"

export const TELEGRAM_LINK_POLL_MS = 2500

type ChannelName = "telegram" | "whatsapp"
type LinkPhase = "waiting" | "expired" | "connected" | "auth-error"

type LinkSession = TelegramLinkChallenge & {
  phase: LinkPhase
  copied: boolean
  pollError: string | null
}

const COPY: Record<ChannelName, { title: string; disconnectBody: string; soonTitle: string }> = {
  telegram: {
    title: "Telegram",
    disconnectBody: "You will stop receiving Milo updates through Telegram.",
    soonTitle: "Telegram connection is coming soon.",
  },
  whatsapp: {
    title: "WhatsApp",
    disconnectBody: "You will stop receiving Milo updates through WhatsApp.",
    soonTitle: "WhatsApp connection is coming soon.",
  },
}

export const ConnectedChannels: FC = () => {
  const { channels, isLoading, error, actionError, disconnecting, notice, reload, refreshChannels, createTelegramLink, disconnect } = useChannels()
  const [confirming, setConfirming] = useState<ChannelName | null>(null)
  const [comingSoon, setComingSoon] = useState(false)
  const [starting, setStarting] = useState(false)
  const [linkError, setLinkError] = useState<string | null>(null)
  const [link, setLink] = useState<LinkSession | null>(null)

  useEffect(() => {
    if (!link || link.phase !== "waiting") return

    const expiresAt = new Date(link.expiresAt).getTime()
    if (Number.isNaN(expiresAt) || Date.now() >= expiresAt) {
      setLink((current) => (current ? { ...current, phase: "expired" } : current))
      return
    }

    let stopped = false

    async function check() {
      if (stopped) return
      if (Date.now() >= expiresAt) {
        setLink((current) => (current?.phase === "waiting" ? { ...current, phase: "expired" } : current))
        return
      }

      try {
        const next = await refreshChannels()
        if (stopped) return
        if (next.telegram.connected) {
          setLink((current) => (current ? { ...current, phase: "connected", pollError: null } : current))
        }
      } catch (caught: unknown) {
        if (stopped) return
        if (caught instanceof ApiError && caught.status === 401) {
          setLink((current) => (current ? { ...current, phase: "auth-error", pollError: "Authentication required" } : current))
          return
        }
        setLink((current) => (current?.phase === "waiting" ? { ...current, pollError: "Still waiting for Telegram." } : current))
      }
    }

    const timer = window.setInterval(() => void check(), TELEGRAM_LINK_POLL_MS)
    return () => {
      stopped = true
      window.clearInterval(timer)
    }
  }, [link?.challenge, link?.phase, link?.expiresAt, refreshChannels])

  useEffect(() => {
    if (link?.phase !== "connected") return
    const timer = window.setTimeout(() => setLink(null), 1600)
    return () => window.clearTimeout(timer)
  }, [link?.phase])

  async function startTelegramLink() {
    setStarting(true)
    setLinkError(null)
    try {
      const created = await createTelegramLink()
      setLink({ ...created, phase: "waiting", copied: false, pollError: null })
    } catch (caught: unknown) {
      setLink(null)
      setLinkError(challengeError(caught))
    } finally {
      setStarting(false)
    }
  }

  async function confirmDisconnect() {
    if (!confirming) return
    const channel = confirming
    const ok = await disconnect(channel)
    if (ok) setConfirming(null)
  }

  async function copyCommand() {
    if (!link) return
    try {
      await navigator.clipboard.writeText(`/link ${link.challenge}`)
      setLink((current) => (current ? { ...current, copied: true } : current))
    } catch {
      setLink((current) => (current ? { ...current, copied: false } : current))
    }
  }

  const botUrl = telegramBotUrl()

  return (
    <section className="settings-card">
      <h2
        className="font-bold text-foreground mb-1"
        style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-title-sm)", letterSpacing: "var(--tracking-display)" }}
      >
        Connected channels
      </h2>
      <p className="text-xs text-subtle mb-4">
        Connect Milo with the apps you use to manage your money.
      </p>

      {isLoading && (
        <CardListSkeleton label="Loading channels" count={2} className="flex flex-col gap-3" />
      )}

      {!isLoading && error && (
        <div>
          <p className="text-sm font-medium text-muted">
            Couldn’t load connected channels.
          </p>
          <p className="text-xs text-subtle mt-1">{error}</p>
          <button
            type="button"
            onClick={reload}
            className="btn-primary mt-4 rounded-xl px-4 py-2 text-xs font-semibold"
          >
            Retry
          </button>
        </div>
      )}

      {!isLoading && channels && (
        <div className="flex flex-col gap-3">
          <ChannelRow
            name="telegram"
            connected={channels.telegram.connected}
            username={channels.telegram.username}
            busy={starting}
            onConnect={() => void startTelegramLink()}
            onDisconnect={() => setConfirming("telegram")}
          />
          {linkError && <p className="text-xs text-danger">{linkError}</p>}
          <ChannelRow
            name="whatsapp"
            connected={channels.whatsapp.connected}
            onConnect={() => setComingSoon(true)}
            onDisconnect={() => setConfirming("whatsapp")}
          />
          {notice && (
            <p className="text-xs text-muted">{notice}</p>
          )}
        </div>
      )}

      {confirming && (
        <Modal onClose={() => setConfirming(null)} labelledBy="disconnect-title" width="sm" dismissible={disconnecting === null}>
            <h3 id="disconnect-title" className="font-bold text-foreground" style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-lg)" }}>
              Disconnect {COPY[confirming].title}?
            </h3>
            <p className="text-sm text-muted mt-2">{COPY[confirming].disconnectBody}</p>
            {actionError && <p className="text-xs text-danger mt-3">{actionError}</p>}
            <div className="sheet-buttons flex gap-2 mt-5">
              <button
                type="button"
                disabled={disconnecting !== null}
                onClick={() => setConfirming(null)}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium"
                style={{ background: "var(--color-background)", color: "var(--color-foreground)" }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={disconnecting !== null}
                onClick={() => void confirmDisconnect()}
                className="btn-primary flex-1 py-2.5 rounded-xl text-sm font-semibold disabled:opacity-60"
              >
                {disconnecting ? "Disconnecting…" : "Disconnect"}
              </button>
            </div>
        </Modal>
      )}

      {comingSoon && (
        <Modal onClose={() => setComingSoon(false)} labelledBy="connect-soon-title" width="sm">
            <h3 id="connect-soon-title" className="font-bold text-foreground" style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-lg)" }}>
              {COPY.whatsapp.soonTitle}
            </h3>
            <p className="text-sm text-muted mt-2">
              Connect WhatsApp securely from Milo. We’ll guide you through the verification when linking is available.
            </p>
            <button
              type="button"
              onClick={() => setComingSoon(false)}
              className="btn-primary w-full mt-5 py-2.5 rounded-xl text-sm font-semibold"
            >
              Close
            </button>
        </Modal>
      )}

      {link && (
        <Modal onClose={() => setLink(null)} labelledBy="telegram-link-title" width="sm">
            <h3 id="telegram-link-title" className="font-bold text-foreground" style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-lg)" }}>
              Connect your Telegram
            </h3>
            {link.phase === "connected" ? (
              <p className="text-sm text-foreground mt-3">✓ Telegram connected</p>
            ) : link.phase === "expired" ? (
              <p className="text-sm text-muted mt-3">This linking code has expired.</p>
            ) : link.phase === "auth-error" ? (
              <p className="text-sm text-danger mt-3">{link.pollError}</p>
            ) : (
              <>
                <p className="text-sm text-muted mt-2">Send this to Milo on Telegram:</p>
                <div className="mt-3 flex items-center justify-between gap-3 rounded-xl px-3 py-3" style={{ background: "var(--color-background)" }}>
                  <code className="text-sm font-semibold text-foreground break-all">/link {link.challenge}</code>
                  <button type="button" onClick={() => void copyCommand()} className="text-xs font-semibold shrink-0" style={{ color: "var(--color-accent)" }}>
                    {link.copied ? "Copied" : "Copy"}
                  </button>
                </div>
                <p className="text-xs text-subtle mt-3">{expirationLabel(link.expiresAt)}</p>
                {botUrl && (
                  <a
                    href={botUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-primary mt-4 block text-center rounded-xl py-2.5 text-sm font-semibold"
                  >
                    Open Telegram
                  </a>
                )}
                <p className="text-sm text-muted mt-4">Waiting for connection...</p>
                {link.pollError && <p className="text-xs text-subtle mt-2">{link.pollError}</p>}
              </>
            )}
            <div className="flex gap-2 mt-5">
              {link.phase === "expired" && (
                <button
                  type="button"
                  onClick={() => void startTelegramLink()}
                  className="btn-primary flex-1 py-2.5 rounded-xl text-sm font-semibold"
                >
                  Try again
                </button>
              )}
              {link.phase === "connected" ? (
                <button
                  type="button"
                  onClick={() => setLink(null)}
                  className="btn-primary flex-1 py-2.5 rounded-xl text-sm font-semibold"
                >
                  Done
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setLink(null)}
                  className="flex-1 py-2.5 rounded-xl text-sm font-medium"
                  style={{ background: "var(--color-background)", color: "var(--color-foreground)" }}
                >
                  Cancel
                </button>
              )}
            </div>
        </Modal>
      )}
    </section>
  )
}

function challengeError(error: unknown): string {
  if (error instanceof ApiError && error.status === 401) return "Authentication required"
  if (error instanceof ApiError && error.status === 409) return "Telegram is already connected."
  if (error instanceof ApiError) return error.message
  return "Couldn’t start Telegram linking."
}

function expirationLabel(expiresAt: string, now = Date.now()): string {
  const remaining = new Date(expiresAt).getTime() - now
  const minutes = Math.ceil(remaining / 60000)
  if (minutes <= 1) return "Expires in less than a minute"
  return `Expires in ${minutes} minutes`
}

function telegramBotUrl(): string | null {
  const name = import.meta.env.VITE_TELEGRAM_BOT_USERNAME?.trim().replace(/^@/, "")
  if (!name) return null
  return `https://t.me/${name}`
}

const ChannelRow: FC<{
  name: ChannelName
  connected: boolean
  username?: string
  busy?: boolean
  onConnect: () => void
  onDisconnect: () => void
}> = ({ name, connected, username, busy = false, onConnect, onDisconnect }) => {
  const title = COPY[name].title
  const handle = username ? `@${username.replace(/^@/, "")}` : null

  return (
    <div
      className="flex items-center justify-between gap-3 rounded-xl px-4 py-3"
      style={{ border: "1px solid var(--color-border)" }}
    >
      <div>
        <p className="text-sm font-medium text-foreground">{title}</p>
        <p className="text-xs text-subtle mt-0.5">
          {connected ? "Connected" : "Not connected"}
          {connected && handle ? ` · ${handle}` : ""}
        </p>
      </div>
      {connected ? (
        <button
          type="button"
          aria-label={`Disconnect ${title}`}
          onClick={onDisconnect}
          className="rounded-xl px-3 py-2 text-xs font-semibold"
          style={{ border: "1px solid var(--color-border)", color: "var(--color-foreground)" }}
        >
          Disconnect
        </button>
      ) : (
        <button
          type="button"
          aria-label={`Connect ${title}`}
          disabled={busy}
          onClick={onConnect}
          // Not available yet: a quiet label-like button, not the black "do this next" fill.
          className={`${name === "whatsapp" ? "text-muted" : "btn-primary"} rounded-xl px-3 py-2 text-xs font-semibold disabled:opacity-60`}
          style={name === "whatsapp" ? { border: "1px solid var(--color-border)" } : undefined}
        >
          {busy ? "Connecting…" : name === "whatsapp" ? "Coming soon" : "Connect"}
        </button>
      )}
    </div>
  )
}
