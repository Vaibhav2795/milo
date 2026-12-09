import { useContext, type FC } from "react"
import { Link } from "react-router-dom"
import miloMark from "../../assets/images/milo.png"
import { AuthContext } from "../auth/auth-context"
import { pagePath } from "../lib/routes"
import { MonthGlance } from "./MonthGlance"

type Props = {
  /** On the admin page the left side leads back to Settings. */
  back?: boolean
}

/** Floats over the conversation; content scrolls underneath it. */
export const TopBar: FC<Props> = ({ back }) => {
  return (
    <header className="top-bar absolute inset-x-0 top-0 z-30 flex items-center justify-between px-3 sm:px-5">
      {back ? (
        <Link
          to={pagePath.settings}
          className="flex items-center gap-1.5 rounded-xl px-2 py-1.5 font-semibold text-foreground"
          style={{ fontSize: "var(--text-ui)" }}
        >
          <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
            <path d="M12.5 4.5L7 10l5.5 5.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Settings
        </Link>
      ) : (
        <Link to={pagePath.chat} className="flex items-center gap-2 rounded-xl px-1.5 py-1" aria-label="Milo, home">
          <img src={miloMark} alt="" width={28} height={28} className="rounded-lg" />
          <span
            className="wordmark font-bold text-foreground"
            style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-title-sm)", letterSpacing: "var(--tracking-display)" }}
          >
            Milo
          </span>
        </Link>
      )}
      {!back && (
        <div className="absolute left-1/2 -translate-x-1/2">
          <MonthGlance />
        </div>
      )}
      <AccountButton />
    </header>
  )
}

/** Who's signed in, as their initial. Opens Settings, where the name, theme and Sign out live. */
const AccountButton: FC = () => {
  const auth = useContext(AuthContext)
  const user = auth?.user
  const email = user?.email ?? ""
  const initial = ((user?.name?.trim() || email)[0] ?? "?").toUpperCase()

  return (
    <Link
      to={pagePath.settings}
      state={{ fromApp: true }}
      aria-label="Settings"
      title={user?.name?.trim() || email}
      className="avatar account-button flex items-center justify-center rounded-full font-semibold"
    >
      {initial}
    </Link>
  )
}
