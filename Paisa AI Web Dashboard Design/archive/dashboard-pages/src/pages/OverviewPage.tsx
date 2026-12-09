import { type FC } from 'react';
import { OverviewSkeleton } from '../components/Skeleton';
import FinancialSummary from '../components/overview/FinancialSummary';
import BudgetSection from '../components/overview/BudgetSection';
import RecentTransactions from '../components/overview/RecentTransactions';
import InsightsSection from '../components/overview/InsightsSection';
import { useDashboardOverview } from '../hooks/useDashboardOverview';

type Props = {
  onViewTransactions?: () => void;
  onViewBudgets?: () => void;
};

const cardStyle = {
  background: 'var(--color-surface)',
  border: '1px solid var(--color-border)',
  boxShadow: 'var(--shadow-card)',
};

const OverviewPage: FC<Props> = ({ onViewTransactions, onViewBudgets }) => {
  const { data, isLoading, error } = useDashboardOverview();

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6 p-6" style={{ maxWidth: '1200px' }}>
        <OverviewSkeleton />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex flex-col gap-6 p-6" style={{ maxWidth: '1200px' }}>
        <div className="rounded-2xl p-6" style={cardStyle}>
          <p className="text-sm font-medium text-foreground">
            Couldn’t load your overview.
          </p>
          <p className="text-xs text-subtle mt-1">
            {error ?? 'Something went wrong.'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 p-6" style={{ maxWidth: '1200px' }}>
      <FinancialSummary month={data.month} />

      <div className="grid gap-6 grid-cols-1 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <RecentTransactions transactions={data.recentTransactions} onViewAll={onViewTransactions} />
        <BudgetSection budgets={data.budgets} onViewAll={onViewBudgets} />
      </div>

      <InsightsSection overview={data} />
    </div>
  );
};

export default OverviewPage;
