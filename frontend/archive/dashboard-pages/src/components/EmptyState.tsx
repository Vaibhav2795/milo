import type { FC } from "react"
import miloMark from "../../assets/images/milo.png"

type Props = {
  title: string
  description: string
  action?: string
  onAction?: () => void
}

const EmptyState: FC<Props> = ({ title, description, action, onAction }) => {
  return (
    <div
      className='rounded-2xl px-6 py-10 flex flex-col items-center text-center'
      style={{
        background: "var(--color-surface)",
        border: "1px solid var(--color-border)",
        boxShadow: "var(--shadow-card)",
      }}
    >
      <img
        src={miloMark}
        alt=''
        width={72}
        height={72}
        className='object-contain grayscale-80'
      />
      <h2
        className='font-bold text-foreground mt-4'
        style={{
          fontFamily: "var(--font-display)",
          fontSize: "var(--text-lg)",
          letterSpacing: "var(--tracking-display)",
        }}
      >
        {title}
      </h2>
      <p
        className='text-sm text-muted mt-2 max-w-sm'
      >
        {description}
      </p>
      {action && onAction && (
        <button
          type='button'
          onClick={onAction}
          className='btn-primary mt-5 px-5 py-2.5 rounded-xl text-sm font-semibold'
        >
          {action}
        </button>
      )}
    </div>
  )
}

export default EmptyState
