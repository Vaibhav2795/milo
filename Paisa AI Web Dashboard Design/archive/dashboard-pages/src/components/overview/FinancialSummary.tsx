import { type FC } from 'react';
import { formatInr } from '../../lib/formatInr';
import type { DashboardMonth } from '../../types/dashboard';

type StatCard = {
  label: string;
  value: string;
  sub?: string;
  accent?: string;
};

const Card: FC<StatCard> = ({ label, value, sub, accent }) => (
  <div
    className="rounded-2xl p-5 flex flex-col gap-3 bg-surface border border-border"
    style={{ boxShadow: 'var(--shadow-card)' }}
  >
    <p
      className="text-xs font-medium uppercase tracking-wide text-subtle"
      style={{ letterSpacing: "var(--tracking-label)" }}
    >
      {label}
    </p>
    <div>
      <p
        className="font-bold text-foreground"
        style={{
          fontFamily: "var(--font-display)",
          fontSize: "var(--text-2xl)",
          letterSpacing: "var(--tracking-display)",
          lineHeight: 1.1,
          color: accent || 'var(--color-foreground)',
        }}
      >
        {value}
      </p>
      {sub && (
        <p className="text-xs text-subtle mt-1">{sub}</p>
      )}
    </div>
  </div>
);

const FinancialSummary: FC<{ month: DashboardMonth }> = ({ month }) => {
  const savingsColor = month.savings.trim().startsWith('-')
    ? 'var(--color-danger)'
    : 'var(--color-income)';

  return (
    <div
      className="grid gap-4"
      style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}
    >
      <Card label="Income" value={formatInr(month.income)} sub="This month" accent="var(--color-income)" />
      <Card label="Expenses" value={formatInr(month.expenses)} sub="This month" accent="var(--color-expense)" />
      <Card label="Net savings" value={formatInr(month.savings)} sub="This month" accent={savingsColor} />
      <Card label="Transfers" value={formatInr(month.transfers)} sub="This month" accent="var(--color-transfer)" />
    </div>
  );
};

export default FinancialSummary;
