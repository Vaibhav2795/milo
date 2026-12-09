import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FC,
  type FormEvent,
  type KeyboardEvent,
  type RefObject,
} from "react"
import type { VoicePhase } from "../../hooks/useVoiceNote"
import { countBankSms } from "../../lib/bankSms"
import { matchCommands, SLASH_COMMANDS, type SlashCommand } from "../../lib/slashCommands"
import { suggestWords, type WordSuggestion } from "../../lib/wordSuggestions"
import { useCategoryNames } from "../../hooks/useCategories"
import { isCompactViewport } from "../../lib/spring"
import { Glyph } from "../Glyph"

export type ComposerHandle = {
  focus: () => void
  /** Opens the photo picker (camera or gallery on a phone). */
  pickPhoto: () => void
}

/** What the composer needs from useVoiceNote. */
export type ComposerVoice = {
  available: boolean
  phase: VoicePhase
  elapsed: number
  maxSeconds: number
  level: number
  start: () => void
  stop: () => void
  cancel: () => void
}

type Props = {
  value: string
  onChange: (value: string) => void
  onSend: () => void
  /** Sends this text now, without touching the box (a picked slash command). */
  onSendText?: (text: string) => void
  disabled: boolean
  voice?: ComposerVoice
  /** A photo waiting to be sent: its thumbnail sits above the text. */
  attachment?: { thumb: string } | null
  /** A photo was picked, pasted or dropped. */
  onAttach?: (file: File) => void
  onClearAttachment?: () => void
}

const MAX_HEIGHT = 200

/** Phones put a return key on the keyboard and a send button beside it, so Enter adds a line there. */
function enterSends(): boolean {
  return typeof window === "undefined" || typeof window.matchMedia !== "function"
    ? true
    : !window.matchMedia("(pointer: coarse)").matches
}

/** The message box: grows with the text, Enter to send, Shift+Enter for a new line. */
export const Composer = forwardRef<ComposerHandle, Props>(
  ({ value, onChange, onSend, onSendText, disabled, voice, attachment, onAttach, onClearAttachment }, ref) => {
  const textarea = useRef<HTMLTextAreaElement>(null)
  // Phones get the short hint: one line, and "/" commands are a keyboard thing.
  const [compact] = useState(isCompactViewport)
  const fileInput = useRef<HTMLInputElement>(null)
  // Typing "/" opens the command menu; it filters as you type and closes on a space.
  const commands = matchCommands(value)
  const [active, setActive] = useState(0)
  const [dismissed, setDismissed] = useState<string | null>(null)
  const menuOpen = commands.length > 0 && dismissed !== value
  const highlighted = commands[Math.min(active, commands.length - 1)]
  // A picked command is pinned in the box: what's typed after it is asked
  // about it, and sending with nothing typed runs it. Sending takes it off.
  const [pinned, setPinned] = useState<SlashCommand | null>(null)

  useEffect(() => setActive(0), [value])

  // Our own suggestion row: commands, their categories, everyday money words.
  const typingWord = !menuOpen && !attachment && /(?:^|\s)\p{L}{2,}$/u.test(value) && !value.startsWith("/")
  const categoryNames = useCategoryNames(typingWord)
  const words = useMemo(
    () => (typingWord ? suggestWords(value, categoryNames) : []),
    [typingWord, value, categoryNames],
  )

  function takeWord(item: WordSuggestion) {
    if (item.kind === "command") {
      const command = SLASH_COMMANDS.find((entry) => entry.command === item.command)
      if (command && onSendText) pin(command)
      else onChange(`${item.command} `)
      return
    }
    onChange(item.text)
    textarea.current?.focus()
  }

  useImperativeHandle(ref, () => ({
    focus: () => {
      const el = textarea.current
      if (!el) return
      el.focus()
      el.setSelectionRange(el.value.length, el.value.length)
    },
    pickPhoto: () => fileInput.current?.click(),
  }))

  useLayoutEffect(() => {
    const el = textarea.current
    if (!el) return
    el.style.height = "auto"
    el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT)}px`
  }, [value])

  const canSend = !disabled && (value.trim().length > 0 || Boolean(attachment) || (pinned !== null && Boolean(onSendText)))
  const listening = voice && voice.phase !== "idle"
  // Always offered on an empty box; the hook says when voice isn't ready yet.
  const smsCount = useMemo(() => countBankSms(value), [value])
  const showMic = voice !== undefined && value.trim().length === 0 && !attachment && !pinned

  /** A pasted or dropped image becomes the attachment; text pastes as usual. */
  function takeImage(files: FileList | null | undefined): boolean {
    const file = files && [...files].find((item) => item.type.startsWith("image/"))
    if (!file || !onAttach) return false
    onAttach(file)
    return true
  }

  function submit(event?: FormEvent) {
    event?.preventDefault()
    if (!canSend) return
    if (pinned && onSendText && !attachment) {
      onSendText(`${pinned.command} ${value.trim()}`.trim())
      onChange("")
      setPinned(null)
      return
    }
    onSend()
  }

  /** Pins the command in the box; what's typed next goes with it. */
  function pin(item: SlashCommand) {
    setPinned(item)
    onChange("")
    textarea.current?.focus()
  }

  /** Picking a command pins it. Without a way to send it, it's written into the box instead. */
  function pick(item: SlashCommand) {
    if (!onSendText) {
      onChange(`${item.command} `)
      textarea.current?.focus()
      return
    }
    pin(item)
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (menuOpen && highlighted) {
      const move = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0
      if (move) {
        event.preventDefault()
        setActive((commands.indexOf(highlighted) + move + commands.length) % commands.length)
        return
      }
      if (event.key === "Escape") {
        event.preventDefault()
        setDismissed(value)
        return
      }
      if (event.key === "Tab" || (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing)) {
        event.preventDefault()
        pick(highlighted)
        return
      }
    }
    // Backspace in an empty box takes the pinned command off.
    if (pinned && event.key === "Backspace" && value.length === 0) {
      event.preventDefault()
      setPinned(null)
      return
    }
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return
    if (!enterSends() && !(event.metaKey || event.ctrlKey)) return
    event.preventDefault()
    submit()
  }

  if (listening) return <Recording voice={voice} />

  return (
    <form
      onSubmit={submit}
      className="composer relative rounded-3xl flex flex-col p-2"
      onDragOver={(event) => onAttach && [...event.dataTransfer.items].some((item) => item.type.startsWith("image/")) && event.preventDefault()}
      onDrop={(event) => {
        if (takeImage(event.dataTransfer.files)) event.preventDefault()
      }}
    >
      {menuOpen && <CommandMenu commands={commands} active={highlighted} onHover={(item) => setActive(commands.indexOf(item))} onPick={pick} />}
      {words.length > 0 && <WordRow words={words} onPick={takeWord} />}
      {attachment && (
        <div className="flex px-1 pt-1 pb-2">
          <span className="relative">
            <img src={attachment.thumb} alt="Photo to send" className="attachment-thumb rounded-xl" />
            <button
              type="button"
              aria-label="Remove photo"
              onClick={onClearAttachment}
              className="attachment-remove absolute -top-1.5 -right-1.5 rounded-full flex items-center justify-center"
            >
              <svg width="10" height="10" viewBox="0 0 20 20" aria-hidden="true">
                <path d="M5 5l10 10M15 5L5 15" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
              </svg>
            </button>
          </span>
        </div>
      )}
      {pinned && (
        <div className="flex px-1 pt-0.5 pb-1">
          <PinnedCommand
            item={pinned}
            onRemove={() => {
              setPinned(null)
              textarea.current?.focus()
            }}
          />
        </div>
      )}
      {smsCount > 0 && !attachment && (
        <p className="sms-hint flex items-center gap-1.5 px-2 pt-1 pb-1.5 text-muted" style={{ fontSize: "var(--text-2xs)" }}>
          <Glyph name="clipboard" size={13} />
          {smsCount === 1
            ? "Looks like a bank SMS. Send it and Milo saves the payment."
            : `Looks like ${smsCount} bank SMS. Send them and Milo saves the payments, skipping any already saved.`}
        </p>
      )}
      <div className="flex items-end gap-2">
      {onAttach && (
        <button
          type="button"
          aria-label="Add a photo of a receipt or payment"
          title="Photo of a receipt or UPI payment"
          disabled={disabled}
          onClick={() => fileInput.current?.click()}
          className="add-button shrink-0 rounded-full flex items-center justify-center disabled:opacity-60"
        >
          <Glyph name="camera" size={19} />
        </button>
      )}
      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        hidden
        aria-hidden="true"
        tabIndex={-1}
        onChange={(event) => {
          takeImage(event.target.files)
          event.target.value = ""
        }}
      />
      <label className="sr-only" htmlFor="chat-message">
        Message Milo
      </label>
      <textarea
        id="chat-message"
        dir="auto"
        ref={textarea}
        rows={1}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={onKeyDown}
        onPaste={(event) => {
          if (takeImage(event.clipboardData.files)) event.preventDefault()
        }}
        placeholder={attachment ? "Add a note (optional)" : pinned ? pinnedHint(pinned) : compact ? "450 Swiggy, or ask anything" : "450 Swiggy, ask anything, or type / for commands"}
        role="combobox"
        aria-expanded={menuOpen}
        aria-controls={menuOpen ? "command-menu" : undefined}
        aria-activedescendant={menuOpen && highlighted ? optionId(highlighted) : undefined}
        aria-autocomplete="list"
        enterKeyHint="send"
        className={`composer-input flex-1 resize-none bg-transparent py-2 text-foreground ${onAttach ? "" : "pl-2"}`}
        style={{ maxHeight: MAX_HEIGHT }}
      />
      {showMic ? (
        <button
          type="button"
          aria-label="Record a voice note"
          title="Record a voice note"
          disabled={disabled}
          onClick={voice!.start}
          className="mic-button shrink-0 rounded-full flex items-center justify-center"
        >
          <MicIcon />
        </button>
      ) : (
      <button
        type="submit"
        aria-label="Send"
        disabled={!canSend}
        // Keep focus in the box: the keyboard stays up, so the page doesn't jump down and back.
        onMouseDown={(event) => event.preventDefault()}
        className="send-button btn-primary shrink-0 rounded-full flex items-center justify-center"
      >
        <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
          <path
            d="M10 16V4M4.5 9.5L10 4l5.5 5.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
      )}
      </div>
    </form>
  )
  },
)

Composer.displayName = "Composer"

/** The box's hint while a command is pinned: what could follow it. */
function pinnedHint(item: SlashCommand): string {
  const example = item.more?.split(" · ")[0]
  return example ? `Try “${example}”, or just send` : "Ask about it, or just send"
}

/** "/subscriptions" as a word: "Subscriptions". */
const commandName = (item: SlashCommand) => item.command.charAt(1).toUpperCase() + item.command.slice(2)

/** The pinned command, sitting in the box before the text. Tap ✕ (or Backspace) to take it off. */
const PinnedCommand: FC<{ item: SlashCommand; onRemove: () => void }> = ({ item, onRemove }) => (
  <span className="pinned-command shrink-0 inline-flex items-center gap-1 rounded-full pl-2.5 pr-1 font-semibold">
    <Glyph name={item.icon} size={14} />
    <span>{commandName(item)}</span>
    <button
      type="button"
      aria-label={`Remove ${commandName(item)}`}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onRemove}
      className="pinned-remove rounded-full flex items-center justify-center"
    >
      <svg width="9" height="9" viewBox="0 0 20 20" aria-hidden="true">
        <path d="M5 5l10 10M15 5L5 15" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      </svg>
    </button>
  </span>
)

const optionId = (item: SlashCommand) => `command-${item.command.slice(1)}`

/** Floats above the box, growing up from it; the highlighted row follows the arrow keys or the pointer. */
const CommandMenu: FC<{
  commands: SlashCommand[]
  active: SlashCommand | undefined
  onHover: (item: SlashCommand) => void
  onPick: (item: SlashCommand) => void
}> = ({ commands, active, onHover, onPick }) => {
  const list = useRef<HTMLUListElement>(null)
  useMenuFitsAbove(list)
  return (
  <ul
    ref={list}
    id="command-menu"
    role="listbox"
    aria-label="Commands"
    className="command-menu popover absolute left-0 right-0 bottom-full mb-2 rounded-2xl p-1.5 overflow-y-auto"
    style={{ transformOrigin: "bottom left", maxHeight: "min(22rem, 50vh)" }}
  >
    {commands.map((item) => (
      <li
        key={item.command}
        id={optionId(item)}
        role="option"
        aria-selected={item === active}
        // Keep focus in the box: the pick happens on click.
        onMouseDown={(event) => event.preventDefault()}
        onMouseMove={() => item !== active && onHover(item)}
        onClick={() => onPick(item)}
        className="command-option flex items-center gap-3 rounded-xl px-2.5 py-2 cursor-pointer"
      >
        <span className="command-icon flex items-center justify-center rounded-lg shrink-0" aria-hidden="true">
          <Glyph name={item.icon} size={16} />
        </span>
        <span className="flex flex-col min-w-0">
          <span className="font-semibold text-foreground" style={{ fontSize: "var(--text-ui)" }}>
            {item.command}
            {item.more && <span className="font-normal text-subtle"> {item.more}</span>}
          </span>
          <span className="text-muted truncate" style={{ fontSize: "var(--text-2xs)" }}>
            {item.what}
          </span>
        </span>
      </li>
    ))}
  </ul>
  )
}

/**
 * The menu opens upward from the box. With the keyboard up there's little room
 * there, so it takes only the space between the top bar and the box, and the
 * list scrolls; nothing hides under the top bar.
 */
function useMenuFitsAbove(list: RefObject<HTMLUListElement | null>) {
  useLayoutEffect(() => {
    const el = list.current
    if (!el) return
    const fit = () => {
      const box = el.parentElement?.getBoundingClientRect()
      const bar = document.querySelector(".top-bar")?.getBoundingClientRect()
      if (!box) return
      const room = box.top - (bar ? bar.bottom : 0) - 16
      el.style.maxHeight = `${Math.max(120, Math.min(352, room))}px`
    }
    fit()
    const viewport = window.visualViewport
    viewport?.addEventListener("resize", fit)
    window.addEventListener("resize", fit)
    return () => {
      viewport?.removeEventListener("resize", fit)
      window.removeEventListener("resize", fit)
    }
  }, [list])
}

/** Up to three suggestions on the box. Tapping keeps the keyboard up. */
const WordRow: FC<{ words: WordSuggestion[]; onPick: (item: WordSuggestion) => void }> = ({ words, onPick }) => (
  <div className="word-row flex gap-1.5 px-1 pb-1.5 overflow-x-auto" role="group" aria-label="Suggestions">
    {words.map((item) => (
      <button
        key={item.label}
        type="button"
        // Keep focus in the box, so the keyboard doesn't drop.
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => onPick(item)}
        className={`word-chip shrink-0 rounded-full px-3 py-1 ${item.kind === "command" ? "is-command" : ""}`}
        title={item.kind === "command" ? `Pin ${item.command}, then send or ask about it` : undefined}
      >
        {item.label}
      </button>
    ))}
  </div>
)

const MicIcon: FC = () => (
  <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
    <rect x="7" y="2.5" width="6" height="10" rx="3" fill="none" stroke="currentColor" strokeWidth="1.8" />
    <path d="M4.5 9.5a5.5 5.5 0 0 0 11 0M10 15v2.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
)

function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
}

/** While the mic is on: cancel, a live level and the time, and done. Escape cancels. */
const Recording: FC<{ voice: ComposerVoice }> = ({ voice }) => {
  const transcribing = voice.phase === "transcribing"
  const nearEnd = voice.maxSeconds - voice.elapsed <= 5

  return (
    <div
      className="composer recording rounded-3xl flex items-center gap-2 p-2"
      onKeyDown={(event) => event.key === "Escape" && !transcribing && voice.cancel()}
    >
      <button
        type="button"
        aria-label="Cancel recording"
        onClick={voice.cancel}
        disabled={transcribing}
        className="btn-ghost shrink-0 rounded-full flex items-center justify-center disabled:opacity-40"
        style={{ width: "2.25rem", height: "2.25rem" }}
      >
        <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true">
          <path d="M5 5l10 10M15 5L5 15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </button>
      <div className="flex-1 flex items-center gap-3 min-w-0 px-1" role="status" aria-live="polite">
        {transcribing ? (
          <span className="text-muted flex items-center gap-2" style={{ fontSize: "var(--text-ui)" }}>
            <span className="spinner" aria-hidden="true" />
            Turning that into text…
          </span>
        ) : (
          <>
            <span className="rec-dot shrink-0 rounded-full" aria-hidden="true" />
            <span className="sr-only">{voice.phase === "starting" ? "Starting the microphone" : "Recording"}</span>
            <Meter level={voice.level} />
            <span
              className="tabular-nums font-semibold shrink-0"
              style={{ fontSize: "var(--text-ui)", color: nearEnd ? "var(--color-danger)" : "var(--color-muted)" }}
              aria-label={`${voice.elapsed} of ${voice.maxSeconds} seconds`}
            >
              {clock(voice.elapsed)}
              <span className="text-subtle font-normal"> / {clock(voice.maxSeconds)}</span>
            </span>
          </>
        )}
      </div>
      <button
        type="button"
        aria-label="Done, turn it into text"
        onClick={voice.stop}
        disabled={voice.phase !== "recording"}
        autoFocus
        className="send-button btn-primary shrink-0 rounded-full flex items-center justify-center"
      >
        <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
          <path d="M4.5 10.5l3.5 3.5 7.5-8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </div>
  )
}

/** Bars that follow the voice, so it's clear the mic is hearing something. */
const BARS = Array.from({ length: 28 }, (_, i) => 0.45 + 0.55 * Math.abs(Math.sin(i * 1.7 + 0.6)))

const Meter: FC<{ level: number }> = ({ level }) => (
  <span className="meter flex-1 flex items-center gap-[3px] h-6 min-w-0 overflow-hidden" aria-hidden="true">
    {BARS.map((weight, index) => (
      <span
        key={index}
        className="meter-bar rounded-full"
        style={{ transform: `scaleY(${0.18 + Math.min(1, level * 1.6) * weight * 0.82})` }}
      />
    ))}
  </span>
)
