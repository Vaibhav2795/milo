import type { FC, ReactNode } from "react"
import { useThemeChoice, type ThemeChoice } from "../lib/theme"

const OPTIONS: { value: ThemeChoice; label: string; icon: ReactNode }[] = [
  {
    value: "system",
    label: "Auto",
    icon: (
      <svg width="15" height="15" viewBox="0 0 20 20" aria-hidden="true">
        <circle cx="10" cy="10" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.7" />
        <path d="M10 3.5a6.5 6.5 0 0 1 0 13z" fill="currentColor" />
      </svg>
    ),
  },
  {
    value: "light",
    label: "Light",
    icon: (
      <svg width="15" height="15" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
        <circle cx="10" cy="10" r="3.5" />
        <path d="M10 2v1.6M10 16.4V18M2 10h1.6M16.4 10H18M4.3 4.3l1.2 1.2M14.5 14.5l1.2 1.2M4.3 15.7l1.2-1.2M14.5 5.5l1.2-1.2" />
      </svg>
    ),
  },
  {
    value: "dark",
    label: "Dark",
    icon: (
      <svg width="15" height="15" viewBox="0 0 20 20" aria-hidden="true">
        <path d="M16.5 12.3A6.8 6.8 0 0 1 7.7 3.5a6.8 6.8 0 1 0 8.8 8.8z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
      </svg>
    ),
  },
]

/** Auto / Light / Dark, as a segmented control. Saved on this device. */
export const ThemeSwitch: FC<{ className?: string }> = ({ className = "" }) => {
  const [choice, setChoice] = useThemeChoice()
  return (
    <div role="radiogroup" aria-label="Appearance" className={`theme-switch ${className}`}>
      {OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={choice === option.value}
          onClick={() => setChoice(option.value)}
          className="theme-option"
        >
          {option.icon}
          <span className="theme-word">{option.label}</span>
        </button>
      ))}
    </div>
  )
}
