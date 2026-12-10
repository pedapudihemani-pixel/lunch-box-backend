import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Bike,
  Edit3,
  Phone,
  Plus,
  Power,
  RefreshCw,
  Star,
  Trash2,
} from 'lucide-react';
import { adminApi } from '../api/admin';
import { useRealtime } from '../context/RealtimeContext';
import { useAction } from '../hooks/useAction';
import { useApi, useDebouncedCallback, useDebouncedValue } from '../hooks/useApi';
import type { PartnerAvailability, PartnerInput, PartnerWithStats } from '../types';
import { formatMoney, formatNumber, pluralize } from '../utils/format';
import { Pill } from '../components/ui/Badges';
import { Button, IconButton } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState, ErrorState, TableSkeleton } from '../components/ui/Feedback';
import { Avatar, Field, SearchInput, Tabs, type TabItem } from '../components/ui/Form';
import { Modal } from '../components/ui/Overlay';

const VEHICLE_TYPES = ['Scooter', 'Bike', 'Electric Scooter', 'Cycle', 'Van'];

interface PartnerFormState {
  partnerName: string;
  phone: string;
  email: string;
  zone: string;
  vehicleType: string;
  vehicleNumber: string;
  upiId: string;
}

const EMPTY_FORM: PartnerFormState = {
  partnerName: '',
  phone: '',
  email: '',
  zone: '',
  vehicleType: 'Scooter',
  vehicleNumber: '',
  upiId: '',
};

function toForm(p: PartnerWithStats | null): PartnerFormState {
  if (!p) return { ...EMPTY_FORM };
  return {
    partnerName: p.partnerName || '',
    phone: p.phone || '',
    email: p.email || '',
    zone: p.zone || '',
    vehicleType: p.vehicleType || 'Scooter',
    vehicleNumber: p.vehicleNumber || '',
    upiId: p.upiId || '',
  };
}

function validatePartner(form: PartnerFormState): Partial<Record<keyof PartnerFormState, string>> {
  const errors: Partial<Record<keyof PartnerFormState, string>> = {};
  if (form.partnerName.trim().length < 2) errors.partnerName = 'Enter the partner full name.';
  const digits = form.phone.replace(/\D/g, '');
  if (digits.length < 10) errors.phone = 'Enter a valid 10-digit phone number.';
  if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
    errors.email = 'Enter a valid email address.';
  }
  if (!form.zone.trim()) errors.zone = 'Enter a service zone (e.g. MVP Colony).';
  if (!form.vehicleType.trim()) errors.vehicleType = 'Select a vehicle type.';
  if (form.vehicleNumber.trim().length < 4) errors.vehicleNumber = 'Enter vehicle registration number.';
  if (form.upiId.trim() && !form.upiId.includes('@')) errors.upiId = 'UPI ID should look like name@bank.';
  return errors;
}

export function PartnersPage() {
  const [availability, setAvailability] = useState<PartnerAvailability>('all');
  const [searchInput, setSearchInput] = useState('');
  const debouncedSearch = useDebouncedValue(searchInput.trim(), 350);

  const { data, error, loading, reload } = useApi(
    () => adminApi.partners({ search: debouncedSearch || undefined, availability: 'all' }),
    [debouncedSearch],
  );

  const { data: zones } = useApi(() => adminApi.zones(), []);

  const refresh = useDebouncedCallback(() => void reload({ silent: true }), 600);
  useRealtime(['partner.updated', 'order.updated'], refresh);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PartnerWithStats | null>(null);
  const [statusTarget, setStatusTarget] = useState<PartnerWithStats | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PartnerWithStats | null>(null);

  const all = data ?? [];

  const counts = useMemo(() => {
    let onDuty = 0;
    let offDuty = 0;
    let inactive = 0;
    all.forEach((p) => {
      if (!p.isActive) inactive += 1;
      else if (p.isOnDuty) onDuty += 1;
      else offDuty += 1;
    });
    return { all: all.length, on_duty: onDuty, off_duty: offDuty, inactive };
  }, [all]);

  const visible = useMemo(() => {
    if (availability === 'all') return all;
    if (availability === 'inactive') return all.filter((p) => !p.isActive);
    if (availability === 'on_duty') return all.filter((p) => p.isActive && p.isOnDuty);
    return all.filter((p) => p.isActive && !p.isOnDuty);
  }, [all, availability]);

  const tabs: TabItem<PartnerAvailability>[] = [
    { key: 'all', label: 'All', count: counts.all },
    { key: 'on_duty', label: 'On Duty', count: counts.on_duty },
    { key: 'off_duty', label: 'Off Duty', count: counts.off_duty },
    { key: 'inactive', label: 'Inactive', count: counts.inactive },
  ];

  const openAdd = () => {
    setEditing(null);
    setModalOpen(true);
  };

  const openEdit = (p: PartnerWithStats) => {
    setEditing(p);
    setModalOpen(true);
  };

  return (
    <div className="page">
      <div className="card card--flush">
        <div className="toolbar">
          <Tabs items={tabs} value={availability} onChange={setAvailability} />
          <Button variant="accent" size="sm" icon={<Plus size={16} />} onClick={openAdd}>
            Add partner
          </Button>
        </div>

        <div className="toolbar toolbar--filters">
          <SearchInput
            value={searchInput}
            onChange={setSearchInput}
            placeholder="Search by name, code, phone, zone, vehicle…"
            className="toolbar__search"
          />
          <IconButton label="Refresh" onClick={() => void reload()}>
            <RefreshCw size={18} className={loading ? 'spin' : ''} />
          </IconButton>
        </div>

        {loading && !data ? (
          <TableSkeleton rows={6} cols={7} />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void reload()} />
        ) : visible.length === 0 ? (
          <EmptyState
            icon={<Bike size={26} />}
            title={
              debouncedSearch
                ? 'No partners match your search'
                : availability === 'all'
                  ? 'No delivery partners yet'
                  : `No ${availability.replace('_', ' ')} partners`
            }
            description={
              debouncedSearch
                ? 'Try clearing the search query.'
                : 'Add a delivery partner so they can sign in with their phone number.'
            }
            action={
              debouncedSearch ? (
                <Button variant="secondary" size="sm" onClick={() => setSearchInput('')}>
                  Clear search
                </Button>
              ) : availability === 'all' ? (
                <Button variant="accent" size="sm" icon={<Plus size={15} />} onClick={openAdd}>
                  Add partner
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Partner</th>
                  <th>Contact</th>
                  <th>Zone &amp; vehicle</th>
                  <th>Status</th>
                  <th className="num">Active</th>
                  <th className="num">Today</th>
                  <th className="num">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <div className="person-cell">
                        <Avatar name={p.partnerName} src={p.avatarUrl} size={38} />
                        <div>
                          <div className="cell-strong">{p.partnerName}</div>
                          <div className="cell-sub mono">
                            {p.partnerCode}
                            {p.ratingCount > 0 && (
                              <>
                                {' · '}
                                <Star size={11} className="star star--filled" /> {p.rating.toFixed(1)} ({p.ratingCount})
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <a className="cell-strong link-inline" href={`tel:${p.phone}`}>
                        <Phone size={12} /> {p.phone}
                      </a>
                      <div className="cell-sub">{p.upiId ? `UPI: ${p.upiId}` : p.email || '—'}</div>
                    </td>
                    <td>
                      <div className="cell-strong">{p.zone || '—'}</div>
                      <div className="cell-sub">
                        {p.vehicleType} · <span className="mono">{p.vehicleNumber}</span>
                      </div>
                    </td>
                    <td>
                      {!p.isActive ? (
                        <Pill tone="danger">Inactive</Pill>
                      ) : p.isOnDuty ? (
                        <Pill tone="success">On Duty</Pill>
                      ) : (
                        <Pill tone="neutral">Off Duty</Pill>
                      )}
                    </td>
                    <td className="num">
                      <span className={`load-chip${p.activeOrderCount === 0 ? ' load-chip--free' : ''}`}>
                        {p.activeOrderCount === 0 ? 'Free' : `${p.activeOrderCount} active`}
                      </span>
                    </td>
                    <td className="num">
                      <div className="cell-strong">{formatMoney(p.todayEarnings)}</div>
                      <div className="cell-sub">{pluralize(p.todayDeliveries, 'delivery', 'deliveries')}</div>
                    </td>
                    <td className="num">
                      <div className="row-actions">
                        <IconButton label="Edit partner" onClick={() => openEdit(p)}>
                          <Edit3 size={16} />
                        </IconButton>
                        <IconButton
                          label={p.isActive ? 'Deactivate partner' : 'Activate partner'}
                          onClick={() => setStatusTarget(p)}
                        >
                          <Power size={16} className={p.isActive ? 'text-warning' : 'text-success'} />
                        </IconButton>
                        <IconButton label="Delete partner" onClick={() => setDeleteTarget(p)}>
                          <Trash2 size={16} className="text-danger" />
                        </IconButton>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <PartnerFormModal
        open={modalOpen}
        partner={editing}
        zoneSuggestions={(zones ?? []).map((z) => z.name)}
        onClose={() => setModalOpen(false)}
        onSaved={() => {
          setModalOpen(false);
          void reload({ silent: true });
        }}
      />

      <ConfirmDialog
        open={Boolean(statusTarget)}
        variant={statusTarget?.isActive ? 'warning' : 'primary'}
        icon="warning"
        title={
          statusTarget?.isActive
            ? `Deactivate ${statusTarget.partnerName}?`
            : `Activate ${statusTarget?.partnerName ?? 'partner'}?`
        }
        description={
          statusTarget?.isActive
            ? 'They will not be able to sign in to the delivery app or receive new assignments until reactivated.'
            : 'They will be able to sign in to the delivery app and go on duty again.'
        }
        confirmLabel={statusTarget?.isActive ? 'Deactivate' : 'Activate'}
        onConfirm={async () => {
          if (!statusTarget) return;
          await adminApi.setPartnerStatus(statusTarget.id, !statusTarget.isActive);
          await reload({ silent: true });
        }}
        onClose={() => setStatusTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        variant="danger"
        icon="trash"
        title={`Delete ${deleteTarget?.partnerName ?? 'partner'}?`}
        description="This permanently removes the partner account. Partners with active orders cannot be deleted."
        confirmLabel="Delete partner"
        onConfirm={async () => {
          if (!deleteTarget) return;
          await adminApi.deletePartner(deleteTarget.id);
          await reload({ silent: true });
        }}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}

function PartnerFormModal({
  open,
  partner,
  zoneSuggestions,
  onClose,
  onSaved,
}: {
  open: boolean;
  partner: PartnerWithStats | null;
  zoneSuggestions: string[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<PartnerFormState>(() => toForm(partner));
  const [errors, setErrors] = useState<Partial<Record<keyof PartnerFormState, string>>>({});
  const { busy, run } = useAction();

  useEffect(() => {
    if (open) {
      setForm(toForm(partner));
      setErrors({});
    }
  }, [open, partner]);

  const set = <K extends keyof PartnerFormState>(key: K, value: PartnerFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs = validatePartner(form);
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }

    const payload: PartnerInput = {
      partnerName: form.partnerName.trim(),
      phone: form.phone.trim(),
      zone: form.zone.trim(),
      vehicleType: form.vehicleType.trim(),
      vehicleNumber: form.vehicleNumber.trim().toUpperCase(),
      ...(form.email.trim() ? { email: form.email.trim() } : {}),
      ...(form.upiId.trim() ? { upiId: form.upiId.trim() } : {}),
    };

    const result = await run(
      () => (partner ? adminApi.updatePartner(partner.id, payload) : adminApi.createPartner(payload)),
      { success: partner ? 'Partner updated' : 'Partner added' },
    );
    if (result) onSaved();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      locked={busy}
      size="md"
      title={partner ? `Edit ${partner.partnerName}` : 'Add delivery partner'}
      subtitle={
        partner
          ? `${partner.partnerCode} · ${formatNumber(partner.todayDeliveries)} deliveries today`
          : 'Partner will sign in to the delivery app using their phone number.'
      }
      footer={
        <div className="modal__footer-split">
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="partner-form" variant="accent" loading={busy}>
            {partner ? 'Save changes' : 'Create partner'}
          </Button>
        </div>
      }
    >
      <form id="partner-form" className="form-grid" onSubmit={submit} noValidate>
        <Field label="Full name" required error={errors.partnerName}>
          <input
            className="input"
            value={form.partnerName}
            onChange={(e) => set('partnerName', e.target.value)}
            placeholder="e.g. Ramesh Kumar"
            autoFocus
          />
        </Field>

        <Field label="Phone number" required error={errors.phone} hint="Used for OTP login in the delivery app">
          <input
            className="input"
            value={form.phone}
            onChange={(e) => set('phone', e.target.value)}
            placeholder="+91 98765 43210"
          />
        </Field>

        <Field label="Service zone" required error={errors.zone}>
          <input
            className="input"
            list="partner-zone-suggestions"
            value={form.zone}
            onChange={(e) => set('zone', e.target.value)}
            placeholder="e.g. MVP Colony"
          />
          {zoneSuggestions.length > 0 && (
            <datalist id="partner-zone-suggestions">
              {zoneSuggestions.map((z) => (
                <option key={z} value={z} />
              ))}
            </datalist>
          )}
        </Field>

        <Field label="Vehicle type" required error={errors.vehicleType}>
          <select className="select" value={form.vehicleType} onChange={(e) => set('vehicleType', e.target.value)}>
            {VEHICLE_TYPES.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Vehicle number" required error={errors.vehicleNumber}>
          <input
            className="input mono"
            value={form.vehicleNumber}
            onChange={(e) => set('vehicleNumber', e.target.value)}
            placeholder="AP39K4821"
          />
        </Field>

        <Field label="UPI ID" error={errors.upiId} hint="Optional · used for payouts">
          <input
            className="input"
            value={form.upiId}
            onChange={(e) => set('upiId', e.target.value)}
            placeholder="ramesh@oksbi"
          />
        </Field>

        <Field label="Email" error={errors.email} className="form-grid__full">
          <input
            className="input"
            type="email"
            value={form.email}
            onChange={(e) => set('email', e.target.value)}
            placeholder="Optional email address"
          />
        </Field>
      </form>
    </Modal>
  );
}
