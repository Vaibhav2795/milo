import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom"
import { AuthGate } from "./AuthGate"
import { startGoogleLogin } from "../api/auth"

vi.mock("./useAuth", () => ({
  useAuth: () => mockAuth,
}))

const mockAuth = {
  user: null as { id: string; email: string } | null,
  isLoading: true,
  isAuthenticated: false,
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  refreshUser: vi.fn(),
  startGoogleLogin,
}

describe("Auth gate", () => {
  afterEach(() => cleanup())

  // The gate at a path, with a probe that shows where it ended up.
  function renderAt(path: string) {
    return render(
      <MemoryRouter initialEntries={[path]}>
        <AuthGate>
          <Routes>
            <Route path="*" element={<Where />} />
          </Routes>
        </AuthGate>
      </MemoryRouter>,
    )
  }

  function Where() {
    return <p>Milo app at {useLocation().pathname}</p>
  }

  function signedIn(yes: boolean) {
    mockAuth.isLoading = false
    mockAuth.isAuthenticated = yes
    mockAuth.user = yes ? { id: "1", email: "vaibhav@example.com" } : null
  }

  it("shows a loading state before the session is known", () => {
    mockAuth.isLoading = true
    mockAuth.isAuthenticated = false
    mockAuth.user = null
    renderAt("/chat")
    expect(screen.getByRole("status", { name: "Loading Milo" })).toBeTruthy()
    expect(screen.queryByText(/Milo app/)).toBeNull()
    expect(screen.queryByLabelText("Email")).toBeNull()
  })

  it("shows the homepage at / when signed out", () => {
    signedIn(false)
    renderAt("/")
    expect(screen.getByRole("heading", { level: 1, name: "Your money, one message at a time." })).toBeTruthy()
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(screen.queryByText(/Milo app/)).toBeNull()
  })

  it("sends a signed-in visitor from / to the chat", () => {
    signedIn(true)
    renderAt("/")
    expect(screen.getByText("Milo app at /chat")).toBeTruthy()
    expect(Object.keys(mockAuth).join(",")).not.toMatch(/token|milo_session/)
  })

  it("opens the login form for a link into the app, and returns there after login", () => {
    signedIn(false)
    const view = renderAt("/settings")
    expect(screen.getByRole("dialog", { name: "Welcome back" })).toBeTruthy()

    signedIn(true)
    view.rerender(
      <MemoryRouter initialEntries={["/settings"]}>
        <AuthGate>
          <Routes>
            <Route path="*" element={<Where />} />
          </Routes>
        </AuthGate>
      </MemoryRouter>,
    )
    // Signed in at / with the link remembered: the app goes back to it.
    expect(screen.getByText("Milo app at /settings")).toBeTruthy()
  })

  it("goes home without the login form after signing out", async () => {
    signedIn(true)
    const tree = () => (
      <MemoryRouter initialEntries={["/chat"]}>
        <AuthGate>
          <Routes>
            <Route path="*" element={<Where />} />
          </Routes>
        </AuthGate>
      </MemoryRouter>
    )
    const view = render(tree())
    expect(screen.getByText("Milo app at /chat")).toBeTruthy()
    signedIn(false)
    view.rerender(tree())
    expect(await screen.findByRole("heading", { level: 1, name: "Your money, one message at a time." })).toBeTruthy()
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("sends Google sign-in to the backend route", () => {
    const assign = vi.fn()
    vi.stubGlobal("location", { assign })
    startGoogleLogin()
    expect(assign).toHaveBeenCalledWith("/api/auth/google")
    expect(String(assign.mock.calls[0]?.[0])).not.toContain("googleapis")
    vi.unstubAllGlobals()
  })
})
