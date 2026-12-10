import { useMemo, useState } from 'react';
import { Bike, Check, Star, UserX } from 'lucide-react';
import { adminApi } from '../../api/admin';
import { useRealtime } from '../../context/RealtimeContext';
import { useApi, useDebouncedCallback } from '../../hooks/useApi';
import type { PartnerWithStats } from '../../types';
import { EmptyState, ErrorState, Skeleton } from '../ui/Feedback';
import { Avatar, SearchInput } from '../ui/Form';

interface PartnerPickerProps {
  selectedId: string | null;
  onSelect: (partner: PartnerWithStats) => void;
  /** Hide this partner (e.g. the one already assigned). */
  excludeId?: string | null;
}

/** Searchable list of active, on-duty partners for assignment. */
export function PartnerPicker({ selectedId, onSelect, excludeId }: PartnerPickerProps) {
  const [search, setSearch] = useState('');
  const { data, error, loading, reload } = useApi(() => adminApi.partners({ availability: 'on_duty' }), []);
  const refresh = useDebouncedCallback(() => void reload({ silent: true }), 600);
  useRealtime(['partner.updated', 'order.updated'], refresh);

  const partners = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data ?? [])
      .filter((p) => p.isActive && p.isOnDuty && p.id !== excludeId)
      .filter(
        (p) =>
          !q ||
          [p.partnerName, p.partnerCode, p.zone, p.phone, p.vehicleNumber].some((v) => (v || '').toLowerCase().includes(q)),
      )
      .sort((a, b) => a.activeOrderCount - b.activeOrderCount || a.partnerName.localeCompare(b.partnerName));
  }, [data, search, excludeId]);

  return (
    <div className="partner-picker">
      <SearchInput value={search} onChange={setSearch} placeholder="Search by name, code, zone…" />
      <div className="partner-picker__list">
        {loading ? (
          Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="partner-option partner-option--skeleton">
              <Skeleton width={40} height={40} radius={20} />
              <div style={{ flex: 1 }}>
                <Skeleton width="50%" />
                <Skeleton width="30%" height={10} />
              </div>
            </div>
          ))
        ) : error ? (
          <ErrorState compact message={error} onRetry={() => void reload()} />
        ) : partners.length === 0 ? (
          <EmptyState
            compact
            icon={<UserX size={24} />}
            title={search ? 'No matching partners' : 'No partners on duty'}
            description={search ? 'Try a different search.' : 'Partners appear here once they go on duty in the delivery app.'}
          />
        ) : (
          partners.map((p) => {
            const selected = p.id === selectedId;
            return (
              <button
                key={p.id}
                type="button"
                className={`partner-option${selected ? ' is-selected' : ''}`}
                onClick={() => onSelect(p)}
              >
                <Avatar name={p.partnerName} src={p.avatarUrl} size={42} />
                <span className="partner-option__body">
                  <span className="partner-option__name">
                    {p.partnerName} <span className="muted">· {p.partnerCode}</span>
                  </span>
                  <span className="partner-option__meta">
                    <Bike size={13} /> {p.vehicleType} · {p.zone || 'No zone'}
                    {p.ratingCount > 0 && (
                      <>
                        {' '}
                        · <Star size={12} className="star" /> {p.rating.toFixed(1)}
                      </>
                    )}
                  </span>
                </span>
                <span className={`load-chip${p.activeOrderCount === 0 ? ' load-chip--free' : ''}`}>
                  {p.activeOrderCount === 0 ? 'Free' : `${p.activeOrderCount} active`}
                </span>
                <span className="partner-option__check">{selected && <Check size={14} />}</span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
