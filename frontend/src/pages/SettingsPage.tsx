import { type FC, type ReactNode, useContext, useEffect, useState } from "react"
import { FieldsSkeleton } from "../components/Skeleton"
import { ClearChat } from "../components/settings/ClearChat"
import { ConnectedChannels } from "../components/settings/ConnectedChannels"
import { MyCategories } from "../components/settings/MyCategories"
import { YourPlan } from "../components/settings/YourPlan"
import { usePreferences } from "../hooks/usePreferences"
import { ThemeSwitch } from "../components/ThemeSwitch"
import { AuthContext } from "../auth/auth-context"
import {
  CURRENCY_OPTIONS,
  LANGUAGE_OPTIONS,
  TIMEZONE_OPTIONS,
  type UpdatePreferencesBody,
} from "../types/preferences"

const SettingsPage: FC = () => {
  const { preferences, isLoading, loadError, saveError, savingField, reload, save } = usePreferences()

  function change(patch: UpdatePreferencesBody) {
    if (!preferences || savingField) return
    const field = Object.keys(patch)[0] as keyof UpdatePreferencesBody
    if (preferences[field] === patch[field]) return
    void save(patch)
  }

  return (
    <div className="flex flex-col gap-3">
      <Profile />
      <YourPlan />
      <section className="settings-card">
        <h2
          className="font-bold text-foreground mb-1"
          style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-title-sm)", letterSpacing: "var(--tracking-display)" }}
        >
          Preferences
        </h2>
        <p className="text-xs text-subtle mb-4">
          Language, currency and timezone
        </p>

        {isLoading && <FieldsSkeleton label="Loading preferences" rows={3} />}

        {!isLoading && loadError && (
          <div>
            <p className="text-sm font-medium text-muted">
              Couldn’t load preferences.
            </p>
            <p className="text-xs text-subtle mt-1">{loadError}</p>
            <button
              type="button"
              onClick={reload}
              className="btn-primary mt-4 rounded-xl px-4 py-2 text-xs font-semibold"
            >
              Retry
            </button>
          </div>
        )}

        {!isLoading && preferences && (
          <div className="flex flex-col gap-5">
            <PreferenceGroup label="Language">
              <div className="flex gap-2 flex-wrap">
                {LANGUAGE_OPTIONS.map((option) => {
                  const selected = preferences.language === option.value
                  const disabled = savingField === "language"
                  return (
                    <button
                      key={option.value}
                      type="button"
                      disabled={disabled}
                      onClick={() => change({ language: option.value })}
                      className="rounded-full text-xs font-medium transition-all disabled:opacity-60"
                      style={{
                        padding: "5px 14px",
                        background: selected ? "var(--color-primary)" : "var(--color-surface)",
                        color: selected ? "var(--color-surface)" : "var(--color-muted)",
                        border: `1px solid ${selected ? "var(--color-primary)" : "var(--color-border)"}`,
                      }}
                    >
                      {option.label}
                    </button>
                  )
                })}
              </div>
            </PreferenceGroup>

            <PreferenceGroup label="Currency">
              <div className="flex flex-col gap-2">
                {CURRENCY_OPTIONS.map((option) => {
                  const selected = preferences.currency === option.value
                  return (
                    <OptionRow
                      key={option.value}
                      label={option.label}
                      selected={selected}
                      disabled={savingField === "currency"}
                      onSelect={() => change({ currency: option.value })}
                    />
                  )
                })}
                {preferences.currency !== "INR" && (
                  <p className="text-xs text-subtle">
                    Saved currency: {preferences.currency}
                  </p>
                )}
              </div>
            </PreferenceGroup>

            <PreferenceGroup label="Timezone">
              <div className="flex flex-col gap-2">
                {TIMEZONE_OPTIONS.map((option) => {
                  const selected = preferences.timezone === option.value
                  return (
                    <OptionRow
                      key={option.value}
                      label={option.label}
                      detail={option.detail}
                      selected={selected}
                      disabled={savingField === "timezone"}
                      onSelect={() => change({ timezone: option.value })}
                    />
                  )
                })}
                {!TIMEZONE_OPTIONS.some((option) => option.value === preferences.timezone) && (
                  <p className="text-xs text-muted">
                    Saved timezone: {preferences.timezone}
                  </p>
                )}
              </div>
            </PreferenceGroup>

            {saveError && (
              <p className="text-xs text-danger">{saveError}</p>
            )}
          </div>
        )}
      </section>
      <MyCategories />
      <ConnectedChannels />
      <ClearChat />
      <SignOut />
    </div>
  )
}

/** Who's signed in: a name they can set, their email, and how the app looks. */
const Profile: FC = () => {
  const auth = useContext(AuthContext)
  const user = auth?.user
  const saved = user?.name ?? ""
  const [name, setName] = useState(saved)
  const [state, setState] = useState<"idle" | "saving" | "error">("idle")
  useEffect(() => setName(saved), [saved])

  async function commit() {
    if (!auth || name.trim() === saved) return
    setState("saving")
    try {
      await auth.setName(name)
      setState("idle")
    } catch {
      setState("error")
    }
  }

  const initial = (saved || user?.email || "?").trim()[0]?.toUpperCase() ?? "?"
  return (
    <section className="settings-card" aria-label="Profile">
      <div className="flex items-center gap-3">
        <span className="avatar avatar-lg flex items-center justify-center rounded-full font-semibold shrink-0" aria-hidden="true">
          {initial}
        </span>
        <div className="min-w-0 flex-1">
          <label htmlFor="profile-name" className="sr-only">
            Your name
          </label>
          <input
            id="profile-name"
            className="profile-name w-full bg-transparent font-semibold text-foreground"
            value={name}
            placeholder="Add your name"
            autoComplete="name"
            maxLength={60}
            onChange={(event) => setName(event.target.value)}
            onBlur={() => void commit()}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur()
            }}
          />
          <p className="truncate text-muted" style={{ fontSize: "var(--text-ui)" }} title={user?.email}>
            {state === "saving" ? "Saving…" : state === "error" ? "Couldn’t save your name" : user?.email}
          </p>
        </div>
      </div>
      <div className="mt-4">
        <PreferenceGroup label="Appearance">
          <ThemeSwitch />
        </PreferenceGroup>
      </div>
    </section>
  )
}

const SignOut: FC = () => {
  const auth = useContext(AuthContext)
  if (!auth) return null
  return (
    <button type="button" onClick={() => void auth.logout()} className="sign-out settings-card w-full text-center font-semibold">
      Sign out
    </button>
  )
}

const PreferenceGroup: FC<{ label: string; children: ReactNode }> = ({ label, children }) => (
  <div>
    <p
      className="text-xs font-medium uppercase tracking-wide text-muted mb-2"
      style={{ letterSpacing: "var(--tracking-label)" }}
    >
      {label}
    </p>
    {children}
  </div>
)

const OptionRow: FC<{
  label: string
  detail?: string
  selected: boolean
  disabled: boolean
  onSelect: () => void
}> = ({ label, detail, selected, disabled, onSelect }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onSelect}
    className="w-full flex items-center justify-between rounded-xl px-4 py-3 text-left transition-colors disabled:opacity-60"
    style={{
      background: selected ? "color-mix(in srgb, var(--color-accent) 6%, var(--color-surface))" : "var(--color-surface)",
      border: `1px solid ${selected ? "var(--color-accent)" : "var(--color-border)"}`,
    }}
  >
    <span>
      <span className="block text-sm font-medium text-foreground">{label}</span>
      {detail && <span className="block text-xs text-subtle mt-0.5">{detail}</span>}
    </span>
    <span
      className="option-state text-xs font-semibold"
      style={{ color: selected ? "var(--color-accent)" : "var(--color-subtle)" }}
    >
      <span className="state-word">{selected ? "Selected" : "Select"}</span>
      {selected && (
        <svg className="selected-icon" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
          <circle cx="10" cy="10" r="9" fill="currentColor" />
          <path d="M6 10.2l2.6 2.6L14 7.5" fill="none" stroke="var(--color-surface)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </span>
  </button>
)

export default SettingsPage
