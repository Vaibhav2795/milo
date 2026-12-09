import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom"
import { Drawer } from "./components/Drawer"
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
    if ((location.state as { drawer?: boolean } | null)?.drawer) navigate(-1)
    else navigate(pagePath.chat, { replace: true })
  }

  return (
    <ToastProvider>
      <div className="app-shell relative flex flex-col overflow-hidden" style={{ background: "var(--color-background)" }}>
        <TopBar back={onAdmin} />
        <Routes>
          <Route path={pagePath.chat} element={<ChatPage />} />
          <Route path={pagePath.settings} element={<ChatPage />} />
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
        <Drawer open={settingsOpen} onRequestClose={closeSettings} label="Settings">
          <header className="drawer-header">
            <h1
              className="font-bold text-foreground"
              style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-title)", letterSpacing: "var(--tracking-display)" }}
            >
              Settings
            </h1>
            <button type="button" onClick={closeSettings} className="drawer-done rounded-full px-3 py-1.5 font-semibold">
              <span className="done-word">Done</span>
              <svg className="done-icon" width="16" height="16" viewBox="0 0 20 20" aria-hidden="true">
                <path d="M5 5l10 10M15 5L5 15" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
              </svg>
            </button>
          </header>
          <div className="drawer-body">
            <SettingsPage />
          </div>
        </Drawer>
      </div>
    </ToastProvider>
  )
}
