import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, RefreshCw, Wallet, XCircle } from 'lucide-react';
import { adminApi } from '../api/admin';
import { useRealtime } from '../context/RealtimeContext';
import { useToast } from '../context/ToastContext';
import { useAction } from '../hooks/useAction';
import { useApi, useDebouncedCallback } from '../hooks/useApi';
import type { Payout, PayoutStatus } from '../types';
import { formatDateTime, formatMoney, pluralize } from '../utils/format';
import { PayoutBadge } from '../components/ui/Badges';
import { Button, IconButton } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState, ErrorState, TableSkeleton } from '../components/ui/Feedback';
import { Field, Tabs, type TabItem } from '../components/ui/Form';
import { Modal } from '../components/ui/Overlay';

type PayoutTab = 'all' | PayoutStatus;

export function PayoutsPage() {
  const toast = useToast();
  const [tab, setTab] = useState<PayoutTab>('all');
  const { data, error, loading, reload } = useApi(() => adminApi.payouts('all'), []);

  const refresh = useDebouncedCallback(() => void reload({ silent: true }), 600);
  useRealtime('payout.requested', refresh);

  const [creditTarget, setCreditTarget] = useState<Payout | null>(null);
  const [failTarget, setFailTarget] = useState<Payout | null>(null);
  const [failNote, setFailNote] = useState('');

  const all = data ?? [];

  const counts = useMemo(() => {
    const c = { all: all.length, processing: 0, credited: 0, failed: 0 };
    all.forEach((p) => {
      c[p.status] = (c[p.status] ?? 0) + 1;
    });
    return c;
  }, [all]);

  const processingTotal = useMemo(
    () => all.filter((p) => p.status === 'processing').reduce((sum, p) => sum + p.amount, 0),
    [all],
  );

  const visible = useMemo(() => (tab === 'all' ? all : all.filter((p) => p.status === tab)), [all, tab]);

  const tabs: TabItem<PayoutTab>[] = [
    { key: 'all', label: 'All', count: counts.all },
    { key: 'processing', label: 'Processing', count: counts.processing },
    { key: 'credited', label: 'Credited', count: counts.credited },
    { key: 'failed', label: 'Failed', count: counts.failed },
  ];

  return (
    <div className="page">
      <div className="card card--flush">
        <div className="toolbar">
          <Tabs items={tabs} value={tab} onChange={setTab} />
          <div className="toolbar__right">
            {counts.processing > 0 && (
              <span className="pill pill--warning">
                {pluralize(counts.processing, 'pending payout')} · {formatMoney(processingTotal)}
              </span>
            )}
            <IconButton label="Refresh" onClick={() => void reload()}>
              <RefreshCw size={18} className={loading ? 'spin' : ''} />
            </IconButton>
          </div>
        </div>

        {loading && !data ? (
          <TableSkeleton rows={6} cols={6} />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void reload()} />
        ) : visible.length === 0 ? (
          <EmptyState
            icon={<Wallet size={26} />}
            title={tab === 'all' ? 'No payout requests yet' : `No ${tab} payouts`}
            description="When delivery partners request a UPI withdrawal from their wallet, it will appear here."
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Payout</th>
                  <th>Partner</th>
                  <th>UPI ID</th>
                  <th className="num">Amount</th>
                  <th>Status</th>
                  <th>Reference / note</th>
                  <th className="num">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((p) => (
                  <tr key={p.payoutId}>
                    <td>
                      <div className="cell-strong mono">{p.payoutId}</div>
                      <div className="cell-sub">{formatDateTime(p.createdAt)}</div>
                    </td>
                    <td>
                      <div className="cell-strong">{p.partnerName}</div>
                      <div className="cell-sub mono">{p.partnerCode}</div>
                    </td>
                    <td className="mono">{p.upiId}</td>
                    <td className="num cell-strong">{formatMoney(p.amount)}</td>
                    <td>
                      <PayoutBadge status={p.status} />
                    </td>
                    <td>
                      {p.referenceId && <div className="cell-strong mono">{p.referenceId}</div>}
                      {p.note && <div className="cell-sub">{p.note}</div>}
                      {!p.referenceId && !p.note && <span className="muted">—</span>}
                    </td>
                    <td className="num">
                      {p.status === 'processing' ? (
                        <div className="row-actions">
                          <Button
                            variant="success"
                            size="sm"
                            icon={<CheckCircle2 size={14} />}
                            onClick={() => setCreditTarget(p)}
                          >
                            Mark credited
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            icon={<XCircle size={14} />}
                            onClick={() => {
                              setFailTarget(p);
                              setFailNote('');
                            }}
                          >
                            Mark failed
                          </Button>
                        </div>
                      ) : (
                        <span className="muted small">{formatDateTime(p.updatedAt)}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <CreditPayoutModal
        payout={creditTarget}
        onClose={() => setCreditTarget(null)}
        onCredited={() => {
          setCreditTarget(null);
          void reload({ silent: true });
        }}
      />

      <ConfirmDialog
        open={Boolean(failTarget)}
        variant="danger"
        icon="warning"
        title={`Mark payout ${failTarget?.payoutId ?? ''} as failed?`}
        description={
          failTarget
            ? `The ${formatMoney(failTarget.amount)} request for ${failTarget.partnerName} (${failTarget.upiId}) will be marked failed and returned to their balance.`
            : undefined
        }
        confirmLabel="Mark failed"
        onConfirm={async () => {
          if (!failTarget) return;
          await adminApi.updatePayout(failTarget.payoutId, {
            status: 'failed',
            ...(failNote.trim() ? { note: failNote.trim() } : {}),
          });
          toast.success(`Payout ${failTarget.payoutId} marked failed`);
          await reload({ silent: true });
        }}
        onClose={() => {
          setFailTarget(null);
          setFailNote('');
        }}
      >
        <Field label="Reason / note (optional)">
          <textarea
            className="textarea"
            rows={3}
            value={failNote}
            onChange={(e) => setFailNote(e.target.value)}
            placeholder="e.g. Invalid UPI ID or bank transfer rejected"
            maxLength={300}
          />
        </Field>
      </ConfirmDialog>
    </div>
  );
}

function CreditPayoutModal({
  payout,
  onClose,
  onCredited,
}: {
  payout: Payout | null;
  onClose: () => void;
  onCredited: () => void;
}) {
  const [referenceId, setReferenceId] = useState('');
  const [note, setNote] = useState('');
  const { busy, run } = useAction();

  useEffect(() => {
    if (payout) {
      setReferenceId('');
      setNote('');
    }
  }, [payout]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!payout) return;
    const result = await run(
      () =>
        adminApi.updatePayout(payout.payoutId, {
          status: 'credited',
          ...(referenceId.trim() ? { referenceId: referenceId.trim() } : {}),
          ...(note.trim() ? { note: note.trim() } : {}),
        }),
      { success: `Payout ${payout.payoutId} marked credited` },
    );
    if (result) onCredited();
  };

  return (
    <Modal
      open={Boolean(payout)}
      onClose={onClose}
      locked={busy}
      size="sm"
      title="Mark payout as credited"
      subtitle={
        payout ? `${formatMoney(payout.amount)} to ${payout.partnerName} (${payout.upiId})` : undefined
      }
      footer={
        <div className="modal__footer-split">
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="credit-payout-form" variant="success" loading={busy} icon={<CheckCircle2 size={16} />}>
            Confirm credited
          </Button>
        </div>
      }
    >
      <form id="credit-payout-form" className="stack" onSubmit={submit}>
        <Field label="UPI reference / UTR ID" hint="Optional · helps the partner verify the bank transfer">
          <input
            className="input mono"
            value={referenceId}
            onChange={(e) => setReferenceId(e.target.value)}
            placeholder="e.g. 433912849012"
            autoFocus
          />
        </Field>
        <Field label="Note" hint="Optional internal or partner note">
          <textarea
            className="textarea"
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. Transferred via SBI UPI"
            maxLength={300}
          />
        </Field>
      </form>
    </Modal>
  );
}
