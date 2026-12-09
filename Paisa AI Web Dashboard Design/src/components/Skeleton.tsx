import type { CSSProperties, FC, ReactNode } from "react"

/**
 * Loading placeholders shaped like the content they stand in for, so nothing
 * jumps when data arrives. The group reserves its space at once but only fades
 * in after a short delay, so fast responses never flash a skeleton.
 */

type BarProps = {
  width?: CSSProperties["width"]
  height?: CSSProperties["height"]
  radius?: CSSProperties["borderRadius"]
  className?: string
}

export const Bar: FC<BarProps> = ({ width = "100%", height = 12, radius = 6, className = "" }) => (
  <span
    className={`skeleton block ${className}`}
    style={{ width, height, borderRadius: radius }}
  />
)

const Group: FC<{ label: string; className?: string; children: ReactNode }> = ({
  label,
  className = "",
  children,
}) => (
  <div role='status' aria-busy='true' aria-label={label} className={`skeleton-group ${className}`}>
    <span className='sr-only'>{label}</span>
    {children}
  </div>
)

const card: CSSProperties = {
  background: "var(--color-surface)",
  border: "1px solid var(--color-border)",
  boxShadow: "var(--shadow-card)",
}

const Card: FC<{ className?: string; children: ReactNode }> = ({ className = "", children }) => (
  <div className={`rounded-2xl ${className}`} style={card}>
    {children}
  </div>
)

/** Icon, two lines of text, amount: the shape of a transaction or recurring row. */
export const RowSkeleton: FC<{ index?: number }> = ({ index = 0 }) => (
  <div className='flex items-center gap-4 px-6 py-3.5' style={{ borderBottom: "1px solid var(--color-border)" }}>
    <Bar width={36} height={36} radius={12} />
    <div className='flex-1 flex flex-col gap-2'>
      <Bar width={`${55 - (index % 3) * 10}%`} height={12} />
      <Bar width='30%' height={10} />
    </div>
    <div className='flex flex-col items-end gap-2'>
      <Bar width={64} height={12} />
      <Bar width={40} height={10} />
    </div>
  </div>
)

export const TransactionListSkeleton: FC<{ rows?: number }> = ({ rows = 6 }) => (
  <Group label='Loading transactions'>
    <div className='px-6 py-2.5 bg-background' style={{ borderBottom: "1px solid var(--color-border)" }}>
      <Bar width={72} height={10} />
    </div>
    {Array.from({ length: rows }, (_, index) => (
      <RowSkeleton key={index} index={index} />
    ))}
  </Group>
)

const StatCardSkeleton: FC = () => (
  <Card className='p-5 flex flex-col gap-3'>
    <Bar width='40%' height={10} />
    <Bar width='65%' height={24} radius={8} />
    <Bar width='30%' height={10} />
  </Card>
)

const BudgetLineSkeleton: FC<{ index: number }> = ({ index }) => (
  <div className='flex flex-col gap-2'>
    <div className='flex items-center justify-between'>
      <Bar width={`${30 + (index % 2) * 10}%`} height={12} />
      <Bar width='25%' height={12} />
    </div>
    <Bar height={6} radius={999} />
    <Bar width='35%' height={10} />
  </div>
)

export const OverviewSkeleton: FC = () => (
  <Group label='Loading overview' className='flex flex-col gap-6'>
    <div className='grid gap-4' style={{ gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
      {[0, 1, 2, 3].map((item) => (
        <StatCardSkeleton key={item} />
      ))}
    </div>
    <div className='grid gap-6 grid-cols-1 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]'>
      <Card className='overflow-hidden'>
        <div className='p-6 pb-4'>
          <Bar width={140} height={14} />
        </div>
        {[0, 1, 2, 3, 4].map((item) => (
          <RowSkeleton key={item} index={item} />
        ))}
      </Card>
      <Card className='p-6 flex flex-col gap-5'>
        <Bar width={90} height={14} />
        {[0, 1, 2, 3].map((item) => (
          <BudgetLineSkeleton key={item} index={item} />
        ))}
      </Card>
    </div>
  </Group>
)

export const BudgetsSkeleton: FC = () => (
  <Group label='Loading budgets' className='flex flex-col gap-4'>
    <Card className='p-6 flex flex-col gap-3'>
      <Bar width='30%' height={10} />
      <Bar width='45%' height={24} radius={8} />
      <Bar height={8} radius={999} />
    </Card>
    <div className='grid gap-4 sm:grid-cols-2'>
      {[0, 1, 2, 3].map((item) => (
        <Card key={item} className='p-5'>
          <BudgetLineSkeleton index={item} />
        </Card>
      ))}
    </div>
  </Group>
)

/** Generic stack of cards with a title and two lines, for goals, insights, recurring. */
export const CardListSkeleton: FC<{
  label: string
  count?: number
  className?: string
  height?: number
}> = ({ label, count = 3, className = "flex flex-col gap-4", height }) => (
  <Group label={label} className={className}>
    {Array.from({ length: count }, (_, index) => (
      <Card key={index} className='p-5 flex flex-col gap-3'>
        <div className='flex items-center gap-3'>
          <Bar width={36} height={36} radius={12} />
          <Bar width={`${45 - (index % 3) * 8}%`} height={14} />
        </div>
        <Bar width='85%' height={10} />
        <Bar width='60%' height={10} />
        {height ? <span style={{ height: Math.max(height - 110, 0) }} /> : null}
      </Card>
    ))}
  </Group>
)

/** Label + control rows, for settings and detail forms. */
export const FieldsSkeleton: FC<{ label: string; rows?: number }> = ({ label, rows = 3 }) => (
  <Group label={label} className='flex flex-col gap-4'>
    {Array.from({ length: rows }, (_, index) => (
      <div key={index} className='flex flex-col gap-2'>
        <Bar width={80} height={10} />
        <Bar height={44} radius={12} />
      </div>
    ))}
  </Group>
)

export const ChatSkeleton: FC = () => (
  <Group label='Loading conversation' className='flex flex-col gap-3'>
    {[
      { mine: true, width: "45%" },
      { mine: false, width: "70%" },
      { mine: true, width: "35%" },
      { mine: false, width: "60%" },
    ].map((bubble, index) => (
      <div key={index} className={`flex ${bubble.mine ? "justify-end" : "justify-start"}`}>
        <Bar width={bubble.width} height={44} radius={16} />
      </div>
    ))}
  </Group>
)
