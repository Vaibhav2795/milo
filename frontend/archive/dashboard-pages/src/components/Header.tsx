import { type FC } from "react"

type Props = {
  title: string
  onMenuToggle?: () => void
  showMenuButton?: boolean
  /** Today's date under the title: only where it adds context (Overview). */
  showDate?: boolean
}

const Header: FC<Props> = ({ title, onMenuToggle, showMenuButton, showDate = false }) => {
  return (
    <header
      className='flex items-center justify-between px-6 relative'
      style={{
        height: "64px",
        background: "var(--color-surface)",
        borderBottom: "1px solid var(--color-border)",
        flexShrink: 0,
        zIndex: 10,
      }}
    >
      <div className='flex items-center gap-4'>
        {showMenuButton && (
          <button
            type='button'
            onClick={onMenuToggle}
            aria-label='Open menu'
            className='p-2 rounded-lg text-muted hover:bg-background transition-colors md:hidden'
          >
            <svg
              width='18'
              height='18'
              viewBox='0 0 24 24'
              fill='none'
              stroke='currentColor'
              strokeWidth='2'
              aria-hidden='true'
            >
              <line x1='3' y1='6' x2='21' y2='6' />
              <line x1='3' y1='12' x2='21' y2='12' />
              <line x1='3' y1='18' x2='21' y2='18' />
            </svg>
          </button>
        )}
        <div>
          <h1
            className='font-semibold text-foreground'
            style={{
              fontFamily: "var(--font-display)",
              fontSize: "var(--text-lg)",
              lineHeight: 1.2,
              letterSpacing: "var(--tracking-display)",
            }}
          >
            {title}
          </h1>
          {showDate && (
          <p className='text-xs text-muted mt-0.5'>
            {new Date().toLocaleDateString("en-IN", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </p>
          )}
        </div>
      </div>
    </header>
  )
}

export default Header
