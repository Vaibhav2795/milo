import { useEffect } from "react"
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom"
import { ToastProvider } from "./components/Toast"
import { TopBar } from "./components/TopBar"
import { pagePath } from "./lib/routes"
import ChatPage from "./pages/ChatPage"
import SettingsPage from "./pages/SettingsPage"
import AdminPage from "./pages/AdminPage"

/**
 * Milo is one conversation. Settings slides over it from the right (it has its
 * own address, so Back closes it); the admin page is the only other screen.
 */
export default function App() {
  const location = useLocation()
  const navigate = useNavigate()
  const path = location.pathname
  const onAdmin = path === pagePath.admin
  const settingsOpen = path === pagePath.settings

  function closeSettings() {
    // Opened from the account button: step back. Opened from a link: go to the chat.
    if ((location.state as { fromApp?: boolean } | null)?.fromApp) navigate(-1)
    else navigate(pagePath.chat, { replace: true })
  }

  return (
    <ToastProvider>
      <div className="app-shell relative flex flex-col overflow-hidden" style={{ background: "var(--color-background)" }}>
        {!settingsOpen && <TopBar back={onAdmin} />}
        <Routes>
          <Route path={pagePath.chat} element={<ChatPage />} />
          <Route
            path={pagePath.settings}
            element={<SettingsScreen onBack={closeSettings} />}
          />
          <Route
            path={pagePath.admin}
            element={
              <main className="below-top-bar flex-1 overflow-y-auto">
                <div className="mx-auto w-full" style={{ maxWidth: "1040px" }}>
                  <h1
                    className="px-6 pt-4 font-bold text-foreground"
                    style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-title)" }}
                  >
                    AI spend
                  </h1>
                  <AdminPage />
                </div>
              </main>
            }
          />
          {/* Old dashboard links (/transactions, /budgets, …) land in the chat. */}
          <Route path="*" element={<Navigate to={pagePath.chat} replace />} />
        </Routes>
      </div>
    </ToastProvider>
  )
}

/** Settings, a page of its own: a back button, a title, and the settings. */
function SettingsScreen({ onBack }: { onBack: () => void }) {
  // Escape goes back to the chat, unless a dialog inside Settings is open (it closes first).
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return
      if (document.querySelector("dialog[open]")) return
      onBack()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [onBack])

  return (
    <main className="settings-screen flex-1 overflow-y-auto" aria-labelledby="settings-title">
      <header className="settings-screen-header">
        <button type="button" onClick={onBack} className="settings-screen-back" aria-label="Back to chat">
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
            <path d="M12.5 4.5L7 10l5.5 5.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Chat
        </button>
        <h1 id="settings-title" className="settings-screen-title">
          Settings
        </h1>
      </header>
      <div className="settings-screen-body">
        <SettingsPage />
      </div>
    </main>
  )
}
