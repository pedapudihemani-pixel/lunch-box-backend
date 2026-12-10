import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Boxes, Check, ClipboardList, School } from 'lucide-react';
import { adminApi } from '../../api/admin';
import { useAction } from '../../hooks/useAction';
import type { AssignSelection, Order, PartnerWithStats } from '../../types';
import { pluralize } from '../../utils/format';
import { Button } from '../ui/Button';
import { Avatar } from '../ui/Form';
import { Modal } from '../ui/Overlay';
import { PartnerPicker } from './PartnerPicker';

interface AssignModalProps {
  open: boolean;
  selection: AssignSelection | null;
  onClose: () => void;
  onAssigned: (orders: Order[]) => void;
}

const STEPS = ['Review orders', 'Choose partner', 'Confirm'];

export function AssignModal({ open, selection, onClose, onAssigned }: AssignModalProps) {
  const [step, setStep] = useState(0);
  const [partner, setPartner] = useState<PartnerWithStats | null>(null);
  const { busy, run } = useAction();

  useEffect(() => {
    if (open) {
      setStep(0);
      setPartner(null);
    }
  }, [open]);

  if (!selection) return null;
  const orderCount = selection.orderIds.length;

  const confirm = async () => {
    if (!partner) return;
    const result = await run(() => adminApi.assignOrders(selection.orderIds, partner.id), {
      success: (r) => `${pluralize(r.assigned.length, 'order')} assigned to ${partner.partnerName}`,
    });
    if (result) {
      onAssigned(result.assigned);
      setStep(3);
    }
  };

  const footer =
    step === 3 ? (
      <Button variant="primary" onClick={onClose}>
        Done
      </Button>
    ) : (
      <>
        {step > 0 ? (
          <Button variant="ghost" icon={<ArrowLeft size={16} />} onClick={() => setStep(step - 1)} disabled={busy}>
            Back
          </Button>
        ) : (
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        )}
        {step === 0 && (
          <Button variant="primary" onClick={() => setStep(1)}>
            Choose partner <ArrowRight size={16} />
          </Button>
        )}
        {step === 1 && (
          <Button variant="primary" onClick={() => setStep(2)} disabled={!partner}>
            Continue <ArrowRight size={16} />
          </Button>
        )}
        {step === 2 && (
          <Button variant="accent" onClick={confirm} loading={busy} icon={<Check size={16} />}>
            Assign {pluralize(orderCount, 'order')}
          </Button>
        )}
      </>
    );

  return (
    <Modal
      open={open}
      onClose={onClose}
      locked={busy}
      size="lg"
      title="Assign delivery partner"
      subtitle="Batch orders going to the same school to one partner."
      footer={<div className="modal__footer-split">{footer}</div>}
    >
      {step < 3 && (
        <ol className="stepper">
          {STEPS.map((label, i) => (
            <li key={label} className={`stepper__step${i === step ? ' is-current' : ''}${i < step ? ' is-done' : ''}`}>
              <span className="stepper__dot">{i < step ? <Check size={14} /> : i + 1}</span>
              <span className="stepper__label">{label}</span>
            </li>
          ))}
        </ol>
      )}

      <div className="assign__panel" key={step}>
        {step === 0 && (
          <div className="assign__summary">
            <div className="summary-tiles">
              <div className="summary-tile">
                <ClipboardList size={20} />
                <div>
                  <strong>{orderCount}</strong>
                  <span>{orderCount === 1 ? 'Order' : 'Orders'}</span>
                </div>
              </div>
              <div className="summary-tile summary-tile--accent">
                <Boxes size={20} />
                <div>
                  <strong>{selection.boxCount}</strong>
                  <span>{selection.boxCount === 1 ? 'Box' : 'Boxes'}</span>
                </div>
              </div>
              <div className="summary-tile">
                <School size={20} />
                <div>
                  <strong>{selection.schools.length}</strong>
                  <span>{selection.schools.length === 1 ? 'Drop location' : 'Drop locations'}</span>
                </div>
              </div>
            </div>
            <div className="assign__section-title">Drop locations</div>
            <div className="chip-list">
              {selection.schools.map((s) => (
                <span key={s} className="chip">
                  <School size={13} /> {s}
                </span>
              ))}
            </div>
            <div className="assign__section-title">Order IDs</div>
            <div className="chip-list">
              {selection.orderIds.map((id) => (
                <span key={id} className="chip chip--mono">
                  {id}
                </span>
              ))}
            </div>
          </div>
        )}

        {step === 1 && <PartnerPicker selectedId={partner?.id ?? null} onSelect={setPartner} />}

        {step === 2 && partner && (
          <div className="assign__confirm">
            <Avatar name={partner.partnerName} src={partner.avatarUrl} size={64} />
            <h3>{partner.partnerName}</h3>
            <p className="muted">
              {partner.partnerCode} · {partner.vehicleType} {partner.vehicleNumber} · {partner.zone}
            </p>
            <div className="assign__confirm-box">
              <span>
                <strong>{pluralize(orderCount, 'order')}</strong> · {pluralize(selection.boxCount, 'box', 'boxes')}
              </span>
              <span className="muted">{selection.schools.join(', ')}</span>
            </div>
            <p className="assign__note">
              The partner receives the assignment instantly in the delivery app and must tap <strong>Accept</strong>.
              {partner.activeOrderCount > 0 && ` They currently have ${partner.activeOrderCount} active order(s).`}
            </p>
          </div>
        )}

        {step === 3 && partner && (
          <div className="assign__success">
            <svg className="success-check" viewBox="0 0 52 52" aria-hidden="true">
              <circle className="success-check__circle" cx="26" cy="26" r="24" fill="none" />
              <path className="success-check__mark" fill="none" d="M14 27l8 8 16-16" />
            </svg>
            <h3>Assigned successfully</h3>
            <p className="muted">
              {pluralize(orderCount, 'order')} sent to <strong>{partner.partnerName}</strong>. You'll see live progress
              once they accept.
            </p>
          </div>
        )}
      </div>
    </Modal>
  );
}
