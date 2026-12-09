import { useCallback, useContext, useRef, useState, type FC } from "react"
import miloMark from "../../assets/images/milo.png"
import { AuthContext } from "../auth/auth-context"
import { useDismissOnOutside } from "../lib/useDismissOnOutside"
import type { Page } from "../lib/routes"

export type NavItem = {
  id: Page
  label: string
  icon: React.ReactNode
}

export const navItems: NavItem[] = [
  {
    id: "chat",
    label: "Chat",
    icon: (
      <svg
        width='18'
        height='18'
        viewBox='0 0 24 24'
        fill='none'
        stroke='currentColor'
        strokeWidth='2'
        strokeLinecap='round'
        strokeLinejoin='round'
      >
        <path d='M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z' />
      </svg>
    ),
  },
  {
    id: "overview",
    label: "Overview",
    icon: (
      <svg
        width='18'
        height='18'
        viewBox='0 0 24 24'
        fill='none'
        stroke='currentColor'
        strokeWidth='2'
        strokeLinecap='round'
        strokeLinejoin='round'
      >
        <rect x='3' y='3' width='7' height='7' rx='1' />
        <rect x='14' y='3' width='7' height='7' rx='1' />
        <rect x='3' y='14' width='7' height='7' rx='1' />
        <rect x='14' y='14' width='7' height='7' rx='1' />
      </svg>
    ),
  },
  {
    id: "transactions",
    label: "Transactions",
    icon: (
      <svg
        width='18'
        height='18'
        viewBox='0 0 24 24'
        fill='none'
        stroke='currentColor'
        strokeWidth='2'
        strokeLinecap='round'
        strokeLinejoin='round'
      >
        <path d='M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01' />
      </svg>
    ),
  },
  {
    id: "budgets",
    label: "Budgets",
    icon: (
      <svg
        width='18'
        height='18'
        viewBox='0 0 24 24'
        fill='none'
        stroke='currentColor'
        strokeWidth='2'
        strokeLinecap='round'
        strokeLinejoin='round'
      >
        <circle cx='12' cy='12' r='10' />
        <path d='M12 6v6l4 2' />
      </svg>
    ),
  },
  {
    id: "goals",
    label: "Goals",
    icon: (
      <svg
        width='18'
        height='18'
        viewBox='0 0 24 24'
        fill='none'
        stroke='currentColor'
        strokeWidth='2'
        strokeLinecap='round'
        strokeLinejoin='round'
      >
        <path d='M22 11.08V12a10 10 0 1 1-5.93-9.14' />
        <polyline points='22,4 12,14.01 9,11.01' />
      </svg>
    ),
  },
  {
    id: "insights",
    label: "Insights",
    icon: (
      <svg
        width='18'
        height='18'
        viewBox='0 0 24 24'
        fill='none'
        stroke='currentColor'
        strokeWidth='2'
        strokeLinecap='round'
        strokeLinejoin='round'
      >
        <polyline points='22,12 18,12 15,21 9,3 6,12 2,12' />
      </svg>
    ),
  },
  {
    id: "recurring",
    label: "Recurring",
    icon: (
      <svg
        width='18'
        height='18'
        viewBox='0 0 24 24'
        fill='none'
        stroke='currentColor'
        strokeWidth='2'
        strokeLinecap='round'
        strokeLinejoin='round'
      >
        <path d='M17 2l4 4-4 4' />
        <path d='M3 11V9a4 4 0 0 1 4-4h14' />
        <path d='M7 22l-4-4 4-4' />
        <path d='M21 13v2a4 4 0 0 1-4 4H3' />
      </svg>
    ),
  },
  {
    id: "learn",
    label: "Learn",
    icon: (
      <svg
        width='18'
        height='18'
        viewBox='0 0 24 24'
        fill='none'
        stroke='currentColor'
        strokeWidth='2'
        strokeLinecap='round'
        strokeLinejoin='round'
      >
        <path d='M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z' />
        <path d='M4 5.5A2.5 2.5 0 0 1 6.5 8H20' />
      </svg>
    ),
  },
]

type Props = {
  activePage: Page
  onNavigate: (page: Page) => void
  collapsed?: boolean
  onToggle?: () => void
  onSignOut?: () => void
}

const Sidebar: FC<Props> = ({
  activePage,
  onNavigate,
  collapsed = false,
  onToggle,
  onSignOut,
}) => {
  const email = useContext(AuthContext)?.user?.email ?? ""
  const accountName = email.split("@")[0] || "Account"
  const accountRef = useRef<HTMLDivElement>(null)
  const [accountOpen, setAccountOpen] = useState(false)
  const closeAccount = useCallback(() => setAccountOpen(false), [])
  useDismissOnOutside(accountOpen, accountRef, closeAccount)

  function chooseAccountItem(page: Page) {
    setAccountOpen(false)
    onNavigate(page)
  }

  return (
    <aside
      className='sidebar relative h-full flex flex-col'
      data-collapsed={collapsed}
      style={{
        background: "var(--color-surface)",
        borderRight: "1px solid var(--color-border)",
        width: collapsed ? "68px" : "220px",
        transition: "width 280ms cubic-bezier(0.2, 0.9, 0.3, 1)",
        flexShrink: 0,
        overflow: "visible",
      }}
    >
      {/* Logo */}
      <div
        className='flex items-center gap-3 px-4'
        style={{
          height: "64px",
          borderBottom: "1px solid var(--color-border)",
        }}
      >
        <div className='relative flex items-center gap-3 w-full overflow-hidden'>
          <img
            src={miloMark}
            alt=''
            width={36}
            height={36}
            className='rounded-xl shrink-0 object-cover'
          />
          <div className='sidebar-label' aria-hidden={collapsed}>
              <span
                className='font-bold text-foreground'
                style={{
                  fontFamily: "var(--font-display)",
                  fontSize: "var(--text-title-sm)",
                  letterSpacing: "var(--tracking-display)",
                }}
              >
                Milo
              </span>
          </div>
        </div>
      </div>
      {onToggle && (
        <button
          type='button'
          onClick={onToggle}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className='absolute rounded-full text-subtle hover:text-muted transition-colors'
          style={{
            top: "32px",
            right: 0,
            transform: "translate(50%, -50%)",
            width: "22px",
            height: "22px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "var(--color-surface)",
            border: "1px solid var(--color-border)",
            zIndex: 2,
          }}
        >
          <svg
            width='14'
            height='14'
            viewBox='0 0 24 24'
            fill='none'
            stroke='currentColor'
            strokeWidth='2.5'
          >
            {collapsed ? (
              <path d='M9 18l6-6-6-6' />
            ) : (
              <path d='M15 18l-6-6 6-6' />
            )}
          </svg>
        </button>
      )}

      {/* Nav */}
      <nav className='flex-1 px-3 py-4 flex flex-col gap-0.5 overflow-y-auto scrollbar-hide'>
        {navItems.map((item) => {
          const isActive = activePage === item.id
          return (
            <button
              key={item.id}
              type='button'
              aria-current={isActive ? "page" : undefined}
              onClick={() => onNavigate(item.id)}
              className='flex items-center gap-3 rounded-xl text-left transition-colors overflow-hidden whitespace-nowrap'
              style={{
                // Fixed padding keeps the icon in the same spot whether collapsed or not.
                padding: "10px 13px",
                background: isActive
                  ? "var(--color-primary-soft)"
                  : "transparent",
                color: isActive ? "var(--color-primary)" : "var(--color-muted)",
                fontSize: "var(--text-ui)",
                fontWeight: isActive ? 600 : 500,
              }}
              title={collapsed ? item.label : undefined}
            >
              <span
                style={{
                  flexShrink: 0,
                  color: isActive
                    ? "var(--color-primary)"
                    : "var(--color-subtle)",
                }}
              >
                {item.icon}
              </span>
              <span className='sidebar-label'>{item.label}</span>
            </button>
          )
        })}
        {!collapsed && (
          <button
            type='button'
            onClick={() => onNavigate("learn")}
            aria-current={activePage === "learn" ? "page" : undefined}
            className='flex items-center rounded-xl text-left transition-all'
            style={{
              marginLeft: "30px",
              padding: "8px 12px",
              background: activePage === "learn" ? "var(--color-primary-soft)" : "transparent",
              color: activePage === "learn" ? "var(--color-primary)" : "var(--color-muted)",
              fontSize: "var(--text-ui)",
              fontWeight: activePage === "learn" ? 600 : 500,
            }}
          >
            Guides
          </button>
        )}
      </nav>

      <div
        ref={accountRef}
        className='relative px-3 pb-4'
        style={{
          borderTop: "1px solid var(--color-border)",
          paddingTop: "12px",
        }}
      >
        {accountOpen && (
          <div
            role='menu'
            className='popover absolute rounded-xl py-1.5'
            style={{
              bottom: "calc(100% - 4px)",
              left: "12px",
              width: collapsed ? "180px" : "calc(100% - 24px)",
              background: "var(--color-surface)",
              border: "1px solid var(--color-border)",
              boxShadow: "var(--shadow-overlay)",
              zIndex: 20,
              transformOrigin: "bottom left",
            }}
          >
            {email && (
              <p
                className='px-3 pt-1.5 pb-2 text-xs text-muted truncate'
                title={email}
              >
                {email}
              </p>
            )}
            {(
              [
                ["Settings", "settings"],
              ] as const
            ).map(([label, page]) => (
              <button
                key={label}
                type='button'
                role='menuitem'
                onClick={() => chooseAccountItem(page)}
                className='w-full text-left px-3 py-2 text-foreground hover:bg-background'
                style={{
                  fontSize: "var(--text-ui)",
                  fontWeight: 500,
                }}
              >
                {label}
              </button>
            ))}
            <div
              style={{
                height: "1px",
                background: "var(--color-border)",
                margin: "6px 0",
              }}
            />
            <button
              type='button'
              role='menuitem'
              onClick={() => {
                setAccountOpen(false)
                onSignOut?.()
              }}
              className='w-full text-left px-3 py-2 text-foreground hover:bg-background'
              style={{
                fontSize: "var(--text-ui)",
                fontWeight: 500,
              }}
            >
              Sign out
            </button>
          </div>
        )}

        <button
          type='button'
          aria-expanded={accountOpen}
          aria-haspopup='menu'
          onClick={() => setAccountOpen((open) => !open)}
          className='flex items-center gap-3 w-full rounded-xl text-left overflow-hidden whitespace-nowrap'
          style={{ padding: "8px 6px" }}
          title={collapsed ? email || accountName : undefined}
        >
          <span
            className='flex items-center justify-center text-on-accent font-semibold shrink-0'
            style={{
              width: "32px",
              height: "32px",
              borderRadius: "999px",
              background: "var(--color-income)",
              fontFamily: "var(--font-display)",
              fontSize: "var(--text-sm)",
            }}
          >
            {accountName.charAt(0).toUpperCase()}
          </span>
            <span className='sidebar-label flex-1 min-w-0 flex items-center gap-2' aria-hidden={collapsed}>
              <span
                className='flex-1 truncate text-foreground'
                style={{
                  fontFamily: "var(--font-display)",
                  fontSize: "var(--text-sm)",
                  fontWeight: 600,
                }}
              >
                {accountName}
              </span>
              <svg
                width='16'
                height='16'
                viewBox='0 0 24 24'
                fill='none'
                stroke='currentColor'
                strokeWidth='2'
                className='text-subtle shrink-0'
                style={{
                  transform: accountOpen ? "rotate(180deg)" : undefined,
                }}
              >
                <path d='M6 9l6 6 6-6' />
              </svg>
            </span>
        </button>
      </div>
    </aside>
  )
}

export default Sidebar
