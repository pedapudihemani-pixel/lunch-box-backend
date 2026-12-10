import type { ReactNode } from 'react';
import { AlertOctagon, Inbox, RefreshCw } from 'lucide-react';
import { Button } from './Button';

export function Skeleton({ width, height = 14, radius, className = '' }: { width?: number | string; height?: number | string; radius?: number; className?: string }) {
  return <span className={`skeleton ${className}`} style={{ width, height, borderRadius: radius }} />;
}

export function TableSkeleton({ rows = 6, cols = 6 }: { rows?: number; cols?: number }) {
  return (
    <div className="table-skeleton">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="table-skeleton__row">
          {Array.from({ length: cols }).map((__, c) => (
            <Skeleton key={c} height={12} width={c === 0 ? '60%' : `${50 + ((r * 7 + c * 13) % 40)}%`} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  compact = false,
}: {
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={`empty-state${compact ? ' empty-state--compact' : ''}`}>
      <div className="empty-state__icon">{icon ?? <Inbox size={26} />}</div>
      <div className="empty-state__title">{title}</div>
      {description && <div className="empty-state__description">{description}</div>}
      {action && <div className="empty-state__action">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry, compact = false }: { message: string; onRetry?: () => void; compact?: boolean }) {
  return (
    <div className={`empty-state empty-state--error${compact ? ' empty-state--compact' : ''}`}>
      <div className="empty-state__icon">
        <AlertOctagon size={26} />
      </div>
      <div className="empty-state__title">Couldn't load data</div>
      <div className="empty-state__description">{message}</div>
      {onRetry && (
        <div className="empty-state__action">
          <Button variant="secondary" size="sm" icon={<RefreshCw size={14} />} onClick={onRetry}>
            Retry
          </Button>
        </div>
      )}
    </div>
  );
}
