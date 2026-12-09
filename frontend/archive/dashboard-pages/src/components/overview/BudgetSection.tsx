import { type FC } from 'react';
import ProgressFill from '../ProgressFill';
import EmptyState from '../EmptyState';
import { formatInr, formatPercent } from '../../lib/formatInr';
import { budgetBarColor } from '../../lib/theme';
import type { DashboardBudget } from '../../types/dashboard';

type Props = {
  budgets: DashboardBudget[];
  onViewAll?: () => void;
};

const BudgetSection: FC<Props> = ({ budgets, onViewAll }) => {
  return (
    <div
      className="rounded-2xl p-6 bg-surface border border-border"
      style={{ boxShadow: 'var(--shadow-card)' }}
    >
      <div className="flex items-center justify-between mb-5">
        <h2
          className="font-bold text-foreground"
          style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-title-sm)", letterSpacing: "var(--tracking-display)" }}
        >
          Budgets
        </h2>
        <button
          onClick={onViewAll}
          className="text-xs font-semibold text-primary hover:text-primary-dark transition-colors"
        >
          View all →
        </button>
      </div>

      {budgets.length === 0 ? (
        <EmptyState
          title="Create your first budget"
          description="Set a monthly limit for rent, food, bills, and everything else you track."
          action="New budget"
          onAction={onViewAll}
        />
      ) : (
        <div className="flex flex-col gap-5">
          {budgets.map((budget) => {
            const spent = Number(budget.spent);
            const limit = Number(budget.budget);
            const remaining = Number.isFinite(spent) && Number.isFinite(limit) ? limit - spent : 0;
            const width = Math.min(Math.max(budget.percentage, 0), 100);
            const tone = budgetBarColor(budget.percentage, budget.isOverBudget);

            return (
              <div key={budget.category}>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="text-sm font-medium text-muted"
                    >
                      {budget.category}
                    </span>
                    {budget.isOverBudget && (
                      <span
                        className="text-xs font-semibold px-1.5 py-0.5 rounded-full"
                        style={{ background: 'var(--color-danger-soft)', color: 'var(--color-danger)' }}
                      >
                        Over
                      </span>
                    )}
                  </div>
                  <div className="text-right">
                    <span
                      className="text-sm font-semibold"
                      style={{
                        fontFamily: "var(--font-display)",
                        color: tone,
                      }}
                    >
                      {formatInr(budget.spent)}
                    </span>
                    <span className="text-xs text-subtle ml-1">
                      / {formatInr(budget.budget)}
                    </span>
                  </div>
                </div>

                <div
                  className="w-full rounded-full overflow-hidden bg-background"
                  style={{ height: '6px' }}
                >
                  <ProgressFill percent={width} color={tone} />
                </div>

                <p
                  className="text-xs mt-1.5"
                  style={{ color: budget.isOverBudget ? 'var(--color-danger)' : 'var(--color-subtle)' }}
                >
                  {formatPercent(budget.percentage)}% · {budget.isOverBudget
                    ? `${formatInr(String(Math.abs(remaining)))} over budget`
                    : `${formatInr(String(remaining))} remaining`}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default BudgetSection;
