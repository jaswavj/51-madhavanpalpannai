import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import {
  employeeApi, employeeData, employeeError,
  SalaryLedgerRow, SalaryListData, SalaryRow, SalarySummary,
} from '../../../api/employee/employee-api-service';
import '../BillingPage.css';
import '../master/Master.css';
import '../list/BillList.css';
import './Employee.css';

const emptySummary: SalarySummary = {
  employees: 0, salary: 0, leaveDeduction: 0, advances: 0, paid: 0, outstandingAdvance: 0, payable: 0,
};

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const today = () => ymd(new Date());

const monthRange = (offset = 0) => {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const to = new Date(now.getFullYear(), now.getMonth() + offset + 1, 0);
  return { from: ymd(from), to: ymd(to) };
};

const weekRange = () => {
  const now = new Date();
  const day = now.getDay() || 7;
  const from = new Date(now);
  from.setDate(now.getDate() - day + 1);
  const to = new Date(from);
  to.setDate(from.getDate() + 6);
  return { from: ymd(from), to: ymd(to) };
};

type PayCycle = 'monthly' | 'weekly' | 'daily';
type PeriodTab = 'month' | 'week' | 'day';

const TABS: { id: PeriodTab; label: string; type: PayCycle; range: () => { from: string; to: string } }[] = [
  { id: 'month', label: 'This month', type: 'monthly', range: () => monthRange(0) },
  { id: 'week', label: 'This week', type: 'weekly', range: weekRange },
  { id: 'day', label: 'Today', type: 'daily', range: () => ({ from: today(), to: today() }) },
];

const money = (v?: number) =>
  Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const typeLabel = (type?: string) => {
  const t = (type || '').toLowerCase();
  if (t === 'daily') return 'Daily';
  if (t === 'weekly') return 'Weekly';
  return 'Monthly';
};

const fmtDate = (d?: string) => {
  if (!d) return '—';
  const dt = new Date(`${d.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return d;
  return dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

const txnLabel = (type?: string) => ((type || '').toUpperCase() === 'ADVANCE' ? 'Advance' : 'Salary paid');

type Modal =
  | { kind: 'advance'; row: SalaryRow }
  | { kind: 'pay'; row: SalaryRow }
  | { kind: 'history'; row: SalaryRow };

const SalaryListPage: React.FC = () => {
  const initial = monthRange(0);
  const [tab, setTab] = useState<PeriodTab>('month');
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<SalaryRow[]>([]);
  const [summary, setSummary] = useState<SalarySummary>(emptySummary);
  const [loading, setLoading] = useState(false);
  const [modal, setModal] = useState<Modal | null>(null);
  const [ledger, setLedger] = useState<SalaryLedgerRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [advAmount, setAdvAmount] = useState('');
  const [advNotes, setAdvNotes] = useState('');
  const [advDate, setAdvDate] = useState(today);
  const [payAmount, setPayAmount] = useState('');
  const [payLeave, setPayLeave] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [payDate, setPayDate] = useState(today);
  const [useAdvance, setUseAdvance] = useState(true);

  const payCycle = TABS.find((t) => t.id === tab)?.type || 'monthly';

  const load = useCallback(async (nextFrom: string, nextTo: string, nextType: PayCycle) => {
    if (!nextFrom || !nextTo) return;
    setLoading(true);
    try {
      const data = employeeData<SalaryListData>(await employeeApi.salaryList(nextFrom, nextTo, nextType));
      setRows(data.items || []);
      setSummary(data.summary || emptySummary);
    } catch (err) {
      toast.error(employeeError(err, 'Could not load salary list'));
      setRows([]);
      setSummary(emptySummary);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(from, to, payCycle);
  }, [load, from, to, payCycle]);

  const visible = useMemo(() => {
    const term = q.trim().toLowerCase();
    return rows.filter((r) => {
      if ((r.salaryType || '').toLowerCase() !== payCycle) return false;
      if (!term) return true;
      return (r.name || '').toLowerCase().includes(term) || (r.phone || '').toLowerCase().includes(term);
    });
  }, [rows, q, payCycle]);

  const applyTab = (next: PeriodTab) => {
    const found = TABS.find((t) => t.id === next);
    if (!found) return;
    const range = found.range();
    setTab(next);
    setFrom(range.from);
    setTo(range.to);
  };

  const openAdvance = (row: SalaryRow) => {
    setAdvAmount('');
    setAdvNotes('');
    setAdvDate(today());
    setModal({ kind: 'advance', row });
  };

  const suggestedCash = (row: SalaryRow, leave: number, deductAdvance: boolean) => {
    const remaining = Math.max(0, Number(row.payable || 0) - Math.max(0, leave));
    const outstanding = Number(row.outstandingAdvance || 0);
    const cash = deductAdvance ? Math.max(0, remaining - outstanding) : remaining;
    return cash > 0 ? cash.toFixed(2) : '0';
  };

  const openPay = (row: SalaryRow) => {
    const outstanding = Number(row.outstandingAdvance || 0);
    const deduct = outstanding > 0;
    setPayLeave('');
    setPayAmount(suggestedCash(row, 0, deduct));
    setPayNotes(row.notes || '');
    setPayDate(today());
    setUseAdvance(deduct);
    setModal({ kind: 'pay', row });
  };

  const openHistory = async (row: SalaryRow) => {
    setModal({ kind: 'history', row });
    setLedger([]);
    try {
      setLedger(employeeData<SalaryLedgerRow[]>(await employeeApi.ledger(row.id)) || []);
    } catch (err) {
      toast.error(employeeError(err, 'Could not load history'));
    }
  };

  const closeModal = () => {
    if (busy) return;
    setModal(null);
  };

  const submitAdvance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modal || modal.kind !== 'advance') return;
    const amount = parseFloat(advAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.warning('Enter a valid advance amount');
      return;
    }
    if (!advDate) {
      toast.warning('Date is required');
      return;
    }
    setBusy(true);
    try {
      await employeeApi.advance({
        employeeId: modal.row.id,
        amount,
        date: advDate,
        notes: advNotes.trim(),
      });
      toast.success('Advance given');
      setModal(null);
      await load(from, to, payCycle);
    } catch (err) {
      toast.error(employeeError(err, 'Could not save advance'));
    } finally {
      setBusy(false);
    }
  };

  const submitPay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modal || modal.kind !== 'pay') return;
    const cash = parseFloat(payAmount);
    const leave = parseFloat(payLeave) || 0;
    if (!Number.isFinite(cash) || cash < 0) {
      toast.warning('Enter a valid paid amount');
      return;
    }
    if (leave < 0) {
      toast.warning('Leave deduction cannot be negative');
      return;
    }
    if (!payDate) {
      toast.warning('Date is required');
      return;
    }
    setBusy(true);
    try {
      await employeeApi.pay({
        employeeId: modal.row.id,
        amount: cash,
        leaveDeduction: leave,
        useAdvance,
        date: payDate,
        notes: payNotes.trim(),
        periodFrom: from,
        periodTo: to,
      });
      toast.success('Salary paid');
      setModal(null);
      await load(from, to, payCycle);
    } catch (err) {
      toast.error(employeeError(err, 'Could not pay salary'));
    } finally {
      setBusy(false);
    }
  };

  const payPreview = () => {
    if (!modal || modal.kind !== 'pay') return { salary: 0, leave: 0, cash: 0, used: 0, total: 0 };
    const remaining = Number(modal.row.payable || 0);
    const outstanding = Number(modal.row.outstandingAdvance || 0);
    const leave = Math.max(0, parseFloat(payLeave) || 0);
    const due = Math.max(0, remaining - leave);
    const cash = Math.max(0, parseFloat(payAmount) || 0);
    const used = useAdvance ? Math.min(outstanding, Math.max(0, due - cash)) : 0;
    return { salary: Number(modal.row.salary || 0), leave, cash, used, total: cash + used + leave };
  };

  const preview = payPreview();

  return (
    <div className="mst-page bl-page emp-page">
      <div className="bl-head">
        <div>
          <h2 className="mst-title" style={{ margin: 0 }}>
            <i className="fas fa-wallet" /> Salary List
          </h2>
          <div className="mst-note">This month = monthly staff · This week = weekly · Today = daily.</div>
        </div>
        <div className="emp-chips" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={`mst-btn ${tab === t.id ? 'mst-btn-primary' : 'mst-btn-outline'}`}
              onClick={() => applyTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <form
        className="mst-card mst-card-b bl-filters emp-filters"
        onSubmit={(e) => { e.preventDefault(); load(from, to, payCycle); }}
      >
        <div className="mst-fg">
          <label>From</label>
          <input className="mst-inp" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div className="mst-fg">
          <label>To</label>
          <input className="mst-inp" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <div className="mst-fg">
          <label>Employee</label>
          <div className="bl-search">
            <i className="fas fa-search" />
            <input
              className="mst-inp"
              type="search"
              value={q}
              placeholder="Search name or phone"
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
        </div>
        <button className="mst-btn mst-btn-primary bl-go" type="submit" disabled={loading}>
          {loading ? 'Loading…' : 'Search'}
        </button>
      </form>

      <div className="bl-kpis emp-kpis">
        <div className="bl-kpi">
          <div className="bl-kpi-l">Staff</div>
          <div className="bl-kpi-v">{summary.employees || 0}</div>
        </div>
        <div className="bl-kpi">
          <div className="bl-kpi-l">Salary</div>
          <div className="bl-kpi-v">₹ {money(summary.salary)}</div>
        </div>
        <div className="bl-kpi">
          <div className="bl-kpi-l">Leave</div>
          <div className="bl-kpi-v">₹ {money(summary.leaveDeduction)}</div>
        </div>
        <div className="bl-kpi">
          <div className="bl-kpi-l">Paid</div>
          <div className="bl-kpi-v">₹ {money(summary.paid)}</div>
        </div>
        <div className="bl-kpi">
          <div className="bl-kpi-l">Advance due</div>
          <div className="bl-kpi-v">₹ {money(summary.outstandingAdvance)}</div>
        </div>
        <div className="bl-kpi total">
          <div className="bl-kpi-l">To pay</div>
          <div className="bl-kpi-v">₹ {money(summary.payable)}</div>
        </div>
      </div>

      {visible.length === 0 && (
        <div className="bl-empty">
          <i className="fas fa-wallet" />
          <strong>{loading ? 'Loading salary…' : `No ${payCycle} employees`}</strong>
          {!loading && `Only ${payCycle} staff show on this tab. Add an employee with ${payCycle} salary, or switch tab.`}
        </div>
      )}

      {visible.length > 0 && (
        <div className="bl-cards">
          {visible.map((row) => (
            <div key={row.id} className="emp-sal-card">
              <div className="bl-card-top">
                <div>
                  <h3 className="bl-party">{row.name}</h3>
                  <p className="bl-bill">{row.phone || 'No phone'} · {typeLabel(row.salaryType)} ₹ {money(row.salary)}</p>
                  <p className="bl-date">Joined {fmtDate(row.joiningDate)}</p>
                </div>
                <div className="bl-amt">
                  ₹ {money(row.payable)}
                  <small>{row.payable > 0.009 ? 'To pay' : 'Settled'}</small>
                </div>
              </div>
              <div className="bl-metrics emp-metrics">
                <div className="bl-metric">
                  <span>Salary</span>
                  <strong>₹ {money(row.salary)}</strong>
                </div>
                <div className="bl-metric">
                  <span>Leave deduction</span>
                  <strong>₹ {money(row.leaveDeduction)}</strong>
                </div>
                <div className="bl-metric">
                  <span>Paid</span>
                  <strong>₹ {money(row.paid)}</strong>
                </div>
                <div className="bl-metric">
                  <span>Advance</span>
                  <strong>₹ {money(row.outstandingAdvance)}</strong>
                </div>
              </div>
              {row.notes ? <p className="emp-notes">Notes: {row.notes}</p> : null}
              <div className="emp-actions">
                <button className="mst-btn mst-btn-primary" type="button" disabled={row.payable <= 0.009} onClick={() => openPay(row)}>
                  Pay
                </button>
                <button className="mst-btn mst-btn-outline" type="button" onClick={() => openAdvance(row)}>
                  Advance
                </button>
                <button className="mst-btn mst-btn-outline" type="button" onClick={() => openHistory(row)}>
                  History
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {modal?.kind === 'advance' && (
        <div className="pos-modal-back" onClick={closeModal}>
          <div className="pos-modal prd-named" onClick={(e) => e.stopPropagation()}>
            <div className="pos-modal-head">
              <h4>Give advance · {modal.row.name}</h4>
              <button className="mst-btn mst-btn-outline" type="button" disabled={busy} onClick={closeModal}>Close</button>
            </div>
            <form className="mst-form one-col" onSubmit={submitAdvance}>
              <div className="mst-fg">
                <label>Amount (₹) <span className="req">*</span></label>
                <input className="mst-inp" inputMode="decimal" autoFocus value={advAmount} onChange={(e) => setAdvAmount(e.target.value)} />
              </div>
              <div className="mst-fg">
                <label>Date <span className="req">*</span></label>
                <input className="mst-inp" type="date" value={advDate} onChange={(e) => setAdvDate(e.target.value)} />
              </div>
              <div className="mst-fg">
                <label>Notes</label>
                <input className="mst-inp" value={advNotes} onChange={(e) => setAdvNotes(e.target.value)} placeholder="Optional" />
              </div>
              <p className="mst-note">Current advance due: ₹ {money(modal.row.outstandingAdvance)}</p>
              <div className="mst-actions">
                <button className="mst-btn mst-btn-primary" disabled={busy} type="submit">Save advance</button>
                <button className="mst-btn mst-btn-outline" type="button" disabled={busy} onClick={closeModal}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modal?.kind === 'pay' && (
        <div className="pos-modal-back" onClick={closeModal}>
          <div className="pos-modal prd-named" onClick={(e) => e.stopPropagation()}>
            <div className="pos-modal-head">
              <h4>Pay salary · {modal.row.name}</h4>
              <button className="mst-btn mst-btn-outline" type="button" disabled={busy} onClick={closeModal}>Close</button>
            </div>
            <form className="mst-form one-col" onSubmit={submitPay}>
              <p className="mst-note">
                Period {fmtDate(from)} – {fmtDate(to)} · Full salary ₹ {money(modal.row.salary)} · To pay ₹ {money(modal.row.payable)}
              </p>
              <div className="mst-fg">
                <label>Leave deduction (₹)</label>
                <input
                  className="mst-inp"
                  inputMode="decimal"
                  value={payLeave}
                  onChange={(e) => {
                    const value = e.target.value;
                    setPayLeave(value);
                    setPayAmount(suggestedCash(modal.row, parseFloat(value) || 0, useAdvance));
                  }}
                  placeholder="0.00"
                />
              </div>
              <div className="mst-fg">
                <label>Notes</label>
                <textarea className="mst-area" value={payNotes} onChange={(e) => setPayNotes(e.target.value)} placeholder="Leave / payment note" />
              </div>
              <div className="mst-fg">
                <label>Cash paid (₹)</label>
                <input className="mst-inp" inputMode="decimal" autoFocus value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
              </div>
              <label className="mst-check">
                <input
                  type="checkbox"
                  checked={useAdvance}
                  onChange={(e) => {
                    setUseAdvance(e.target.checked);
                    setPayAmount(suggestedCash(modal.row, parseFloat(payLeave) || 0, e.target.checked));
                  }}
                />
                Deduct outstanding advance (₹ {money(modal.row.outstandingAdvance)})
              </label>
              <div className="mst-fg">
                <label>Date <span className="req">*</span></label>
                <input className="mst-inp" type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} />
              </div>
              <div className="emp-pay-preview">
                <span>Salary ₹ {money(preview.salary)}</span>
                <span>Leave ₹ {money(preview.leave)}</span>
                <span>Cash ₹ {money(preview.cash)}</span>
                <span>Advance used ₹ {money(preview.used)}</span>
                <strong>Settles ₹ {money(preview.total)}</strong>
              </div>
              <div className="mst-actions">
                <button className="mst-btn mst-btn-primary" disabled={busy} type="submit">Pay salary</button>
                <button className="mst-btn mst-btn-outline" type="button" disabled={busy} onClick={closeModal}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modal?.kind === 'history' && (
        <div className="pos-modal-back" onClick={closeModal}>
          <div className="pos-modal prd-modal" onClick={(e) => e.stopPropagation()}>
            <div className="pos-modal-head">
              <h4>Salary history · {modal.row.name}</h4>
              <button className="mst-btn mst-btn-outline" type="button" onClick={closeModal}>Close</button>
            </div>
            {ledger.length === 0 && (
              <div className="bl-empty" style={{ marginTop: 8 }}>
                <i className="fas fa-receipt" />
                <strong>No salary entries yet</strong>
                Advances and payments for this employee will show here.
              </div>
            )}
            {ledger.length > 0 && (
              <div className="emp-ledger">
                {ledger.map((txn) => (
                  <div key={txn.id} className={`emp-ledger-row ${txn.type === 'ADVANCE' ? 'adv' : 'pay'}`}>
                    <div>
                      <strong>{txnLabel(txn.type)}</strong>
                      <p>
                        {fmtDate(txn.date)}
                        {txn.periodFrom ? ` · ${fmtDate(txn.periodFrom)} – ${fmtDate(txn.periodTo)}` : ''}
                        {txn.userName ? ` · ${txn.userName}` : ''}
                      </p>
                      {txn.notes ? <p className="emp-ledger-note">{txn.notes}</p> : null}
                    </div>
                    <div className="emp-ledger-amt">
                      ₹ {money(txn.amount)}
                      {txn.leaveDeduction > 0.009 ? <small>Leave ₹ {money(txn.leaveDeduction)}</small> : null}
                      {txn.advanceUsed > 0.009 ? <small>Adv. used ₹ {money(txn.advanceUsed)}</small> : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default SalaryListPage;
