import React from 'react';

const money = (n: number) => (Number.isFinite(n) ? n.toFixed(2) : '0.00');
const rupee = (n: number) => `₹${money(n)}`;

type MilkPayModalProps = {
  title: string;
  payable: number;
  mode: string;
  payType: string;
  cashPaid: string;
  bankPaid: string;
  dueAmt: number;
  paidOver: boolean;
  saving?: boolean;
  saved?: boolean;
  saveDisabled?: boolean;
  saveLabel: string;
  savedLabel?: string;
  warning?: string;
  error?: string;
  extra?: React.ReactNode;
  extraActions?: React.ReactNode;
  onMode: (value: string) => void;
  onPayType: (value: string) => void;
  onCash: (value: string) => void;
  onBank: (value: string) => void;
  onClose: () => void;
  onSave: () => void;
};

const MilkPayModal: React.FC<MilkPayModalProps> = ({
  title,
  payable,
  mode,
  payType,
  cashPaid,
  bankPaid,
  dueAmt,
  paidOver,
  saving,
  saved,
  saveDisabled,
  saveLabel,
  savedLabel = 'Saved',
  warning,
  error,
  extra,
  extraActions,
  onMode,
  onPayType,
  onCash,
  onBank,
  onClose,
  onSave,
}) => (
  <div className="pos-modal-back" onClick={() => !saving && onClose()}>
    <div className="pos-modal pos-save-modal milk-pay-modal" onClick={(e) => e.stopPropagation()}>
      <div className="pos-save-head">
        <h4>{title}</h4>
        <div className="pos-save-head-amt">
          <span>Payable</span>
          <strong>{rupee(payable)}</strong>
        </div>
      </div>
      <div className="pos-save-body">
        {extra}
        <p className="pos-save-section-label">Payment</p>
        <div className="pos-save-row pos-save-pay-row">
          <div className="pos-fg">
            <span className="pos-lbl pos-lbl-em">Mode</span>
            <select
              className="pos-sel pos-sel-em"
              value={mode}
              onChange={(e) => onMode(e.target.value)}
            >
              <option value="1">Cash</option>
              <option value="2">Bank</option>
              <option value="3">Mixed</option>
            </select>
          </div>
          {mode !== '1' && (
            <div className="pos-fg">
              <span className="pos-lbl pos-lbl-em">Bank type</span>
              <select className="pos-sel pos-sel-em" value={payType} onChange={(e) => onPayType(e.target.value)}>
                <option value="1">UPI</option>
                <option value="2">Debit</option>
                <option value="3">Credit</option>
                <option value="4">NEFT</option>
                <option value="5">Wallet</option>
              </select>
            </div>
          )}
          <div className="pos-fg">
            <span className="pos-lbl pos-lbl-em">Cash</span>
            <input
              className={`pos-inp pos-inp-pay ${mode === '2' ? 'pos-inp-muted' : ''}`}
              value={cashPaid}
              disabled={mode === '2'}
              onFocus={(e) => e.target.select()}
              onMouseUp={(e) => e.preventDefault()}
              onChange={(e) => onCash(e.target.value)}
            />
          </div>
          <div className="pos-fg">
            <span className="pos-lbl pos-lbl-em">Bank</span>
            <input
              className={`pos-inp pos-inp-pay ${mode === '1' ? 'pos-inp-muted' : ''}`}
              value={bankPaid}
              disabled={mode === '1'}
              onFocus={(e) => e.target.select()}
              onMouseUp={(e) => e.preventDefault()}
              onChange={(e) => onBank(e.target.value)}
            />
          </div>
          <div className={`pos-save-due-chip ${dueAmt > 0.001 ? 'has-due' : paidOver ? 'over-paid' : 'settled'}`}>
            <span>Due</span>
            <strong>{money(dueAmt)}</strong>
          </div>
        </div>
        {paidOver && (
          <p className="pos-save-inline pos-save-inline-error">{error || `Paid exceeds payable (${money(payable)}).`}</p>
        )}
        {!paidOver && warning && (
          <p className="pos-save-inline pos-save-inline-warn">{warning}</p>
        )}
      </div>
      <div className="pos-save-footer">
        <div className="pos-acts pos-acts-end">
          <button className="pos-btn pos-btn-outline" type="button" disabled={saving} onClick={onClose}>
            Close
          </button>
          {extraActions}
          <button
            className={`pos-btn pos-save-primary ${saved ? 'pos-btn-saved' : ''}`}
            type="button"
            disabled={saving || saveDisabled || paidOver || saved}
            onClick={onSave}
          >
            {saved ? savedLabel : saving ? 'Saving…' : saveLabel}
          </button>
        </div>
      </div>
    </div>
  </div>
);

export default MilkPayModal;
