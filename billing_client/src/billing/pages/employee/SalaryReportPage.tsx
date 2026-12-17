import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import {
  employeeApi, employeeError, salaryReportPage,
  SalaryReportRow, SalaryReportSummary,
} from '../../../api/employee/employee-api-service';
import ListPagination, { DEFAULT_PAGE_SIZE } from '../../components/ListPagination';
import ReportActions from '../account-reports/ReportActions';
import '../master/Master.css';
import '../credit/Credit.css';
import '../list/BillList.css';
import './Employee.css';

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => ymd(new Date());
const monthRange = () => {
  const now = new Date();
  return {
    from: ymd(new Date(now.getFullYear(), now.getMonth(), 1)),
    to: ymd(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
  };
};

const money = (v?: number) =>
  Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const fmtDate = (d?: string) => {
  if (!d) return '—';
  const dt = new Date(`${d.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return d;
  return dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

const txnLabel = (type?: string) => ((type || '').toUpperCase() === 'ADVANCE' ? 'Advance' : 'Salary paid');

const emptySummary: SalaryReportSummary = {
  entries: 0, paid: 0, advances: 0, leaveDeduction: 0, advanceUsed: 0,
};

const SalaryReportPage: React.FC = () => {
  const initial = monthRange();
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<SalaryReportRow[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [summary, setSummary] = useState<SalaryReportSummary>(emptySummary);
  const [loading, setLoading] = useState(false);

  const search = useCallback(async (nextFrom: string, nextTo: string, nextQ: string, p: number) => {
    if (!nextFrom || !nextTo) return;
    setLoading(true);
    try {
      const pg = salaryReportPage(await employeeApi.report(nextFrom, nextTo, nextQ, p, DEFAULT_PAGE_SIZE));
      setRows(pg.items);
      setTotal(pg.total);
      setPage(p);
      setSummary(pg.summary || emptySummary);
    } catch (err) {
      toast.error(employeeError(err, 'Could not load salary report'));
      setRows([]);
      setTotal(0);
      setSummary(emptySummary);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => search(from, to, q, 0), 250);
    return () => window.clearTimeout(timer);
  }, [search, from, to, q]);

  return (
    <div className="mst-page emp-page">
      <h2 className="mst-title no-print"><i className="fas fa-chart-line" /> Salary Report</h2>
      <form
        className="mst-card mst-card-b bl-filters emp-filters no-print"
        onSubmit={(e) => { e.preventDefault(); search(from, to, q, 0); }}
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
        <div className="emp-report-acts">
          <button className="mst-btn mst-btn-primary bl-go" type="submit" disabled={loading}>
            {loading ? 'Loading…' : 'Search'}
          </button>
          <ReportActions
            disabled={!rows}
            filename={`Salary_Report_${from}_${to}`}
            sheets={[{
              name: 'Salary',
              columns: [
                { key: 'date', label: 'Date' },
                { key: 'employeeName', label: 'Employee' },
                { key: 'phone', label: 'Phone' },
                { key: 'type', label: 'Type' },
                { key: 'amount', label: 'Amount', num: true },
                { key: 'leaveDeduction', label: 'Leave', num: true },
                { key: 'advanceUsed', label: 'Advance used', num: true },
                { key: 'notes', label: 'Notes' },
                { key: 'userName', label: 'Entry by' },
              ],
              rows: (rows || []).map((r) => ({ ...r, type: txnLabel(r.type) })),
            }]}
          />
        </div>
      </form>

      {rows && (
        <>
          <div className="bl-kpis emp-kpis">
            <div className="bl-kpi">
              <div className="bl-kpi-l">Entries</div>
              <div className="bl-kpi-v">{summary.entries || 0}</div>
            </div>
            <div className="bl-kpi">
              <div className="bl-kpi-l">Salary paid</div>
              <div className="bl-kpi-v">₹ {money(summary.paid)}</div>
            </div>
            <div className="bl-kpi">
              <div className="bl-kpi-l">Advance given</div>
              <div className="bl-kpi-v">₹ {money(summary.advances)}</div>
            </div>
            <div className="bl-kpi">
              <div className="bl-kpi-l">Leave deduction</div>
              <div className="bl-kpi-v">₹ {money(summary.leaveDeduction)}</div>
            </div>
          </div>

          {rows.length === 0 && (
            <div className="bl-empty">
              <i className="fas fa-receipt" />
              <strong>{loading ? 'Loading history…' : 'No salary history'}</strong>
              {!loading && 'No pay or advance entries for this date range and name.'}
            </div>
          )}

          {rows.length > 0 && (
            <>
              <div className="mst-card emp-desktop">
                <div className="mst-table-wrap">
                  <table className="mst-table">
                    <thead>
                      <tr>
                        <th style={{ width: 44 }}>#</th>
                        <th>Date</th>
                        <th>Employee</th>
                        <th>Type</th>
                        <th className="num">Amount</th>
                        <th className="num">Leave</th>
                        <th>Notes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row, i) => (
                        <tr key={row.id}>
                          <td>{page * DEFAULT_PAGE_SIZE + i + 1}</td>
                          <td>{fmtDate(row.date)}</td>
                          <td>
                            <strong>{row.employeeName}</strong>
                            {row.phone ? <div className="mst-note">{row.phone}</div> : null}
                          </td>
                          <td>{txnLabel(row.type)}</td>
                          <td className="num">₹ {money(row.amount)}</td>
                          <td className="num">{row.leaveDeduction > 0.009 ? `₹ ${money(row.leaveDeduction)}` : '—'}</td>
                          <td>{row.notes || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <ListPagination page={page} size={DEFAULT_PAGE_SIZE} total={total} onChange={(p) => search(from, to, q, p)} />
              </div>

              <div className="emp-mobile">
                {rows.map((row) => (
                  <div key={row.id} className={`emp-ledger-row ${row.type === 'ADVANCE' ? 'adv' : 'pay'}`}>
                    <div>
                      <strong>{row.employeeName}</strong>
                      <p>
                        {txnLabel(row.type)} · {fmtDate(row.date)}
                        {row.phone ? ` · ${row.phone}` : ''}
                      </p>
                      {row.notes ? <p className="emp-ledger-note">{row.notes}</p> : null}
                    </div>
                    <div className="emp-ledger-amt">
                      ₹ {money(row.amount)}
                      {row.leaveDeduction > 0.009 ? <small>Leave ₹ {money(row.leaveDeduction)}</small> : null}
                    </div>
                  </div>
                ))}
                <ListPagination page={page} size={DEFAULT_PAGE_SIZE} total={total} onChange={(p) => search(from, to, q, p)} />
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
};

export default SalaryReportPage;
