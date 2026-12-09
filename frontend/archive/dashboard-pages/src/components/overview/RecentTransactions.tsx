import { type FC } from 'react';
import EmptyState from '../EmptyState';
import { formatSignedAmount, formatTransactionDate } from '../../lib/formatInr';
import { transactionIcon, transactionTypeStyle } from '../../lib/transactionDisplay';
import type { DashboardTransaction } from '../../types/dashboard';

type Props = {
  transactions: DashboardTransaction[];
  onViewAll?: () => void;
};

const RecentTransactions: FC<Props> = ({ transactions, onViewAll }) => {
  const recent = transactions.slice(0, 5);

  return (
    <div
      className="rounded-2xl min-w-0 bg-surface border border-border"
      style={{ boxShadow: 'var(--shadow-card)' }}
    >
      <div
        className="flex items-center justify-between gap-3 px-4 sm:px-6 py-5"
        style={{ borderBottom: '1px solid var(--color-border)' }}
      >
        <h2
          className="font-bold text-foreground"
          style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-title-sm)", letterSpacing: "var(--tracking-display)" }}
        >
          Recent Transactions
        </h2>
        <button
          type="button"
          onClick={onViewAll}
          className="text-xs font-semibold text-primary hover:text-primary-dark transition-colors flex-shrink-0"
        >
          View all →
        </button>
      </div>

      {recent.length === 0 ? (
        <div className="px-4 sm:px-6 pb-6">
          <EmptyState
            title="Create your first transaction"
            description="Record expenses, income, and transfers as they happen."
            action="New transaction"
            onAction={onViewAll}
          />
        </div>
      ) : (
        <div className="divide-y divide-border">
          {recent.map((transaction) => {
            const style = transactionTypeStyle[transaction.type] ?? transactionTypeStyle.EXPENSE;
            const dateLabel = formatTransactionDate(transaction.transactionDate);
            const detail = [transaction.category, dateLabel].filter(Boolean).join(' · ');

            return (
              <div
                key={transaction.id}
                className="flex items-center gap-3 sm:gap-4 px-4 sm:px-6 py-3.5 hover:bg-background transition-colors"
              >
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-base flex-shrink-0"
                  style={{ background: style.background }}
                >
                  {transactionIcon({ type: transaction.type, categoryName: transaction.category })}
                </div>

                <div className="flex-1 min-w-0">
                  <p
                    className="text-sm font-semibold text-foreground truncate"
                  >
                    {transaction.merchant?.trim() || 'Transaction'}
                  </p>
                  {detail && (
                    <p className="text-xs text-subtle mt-0.5 truncate">
                      {detail}
                    </p>
                  )}
                </div>

                <span
                  className="text-sm font-bold flex-shrink-0"
                  style={{ fontFamily: "var(--font-display)", color: style.color }}
                >
                  {formatSignedAmount(transaction.type, transaction.amount)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default RecentTransactions;
