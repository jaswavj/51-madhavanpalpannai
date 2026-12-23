import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import {
  billListApi, billListError, billListPage, BillListRow, BillListSummary,
} from '../../../api/list/bill-list-api-service';
import ListPagination, { DEFAULT_PAGE_SIZE } from '../../components/ListPagination';
import { useBillDetail } from '../account-reports/BillDetailModal';
import PurchaseDetailModal from '../inventory/PurchaseDetailModal';
import '../master/Master.css';
import './BillList.css';

type Tab = 'sales' | 'purchases';

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'sales', label: 'Sales', icon: 'fas fa-file-invoice' },
  { id: 'purchases', label: 'Purchase', icon: 'fas fa-truck' },
];

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const money = (v?: number) =>
  Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const qtyFmt = (v?: number) =>
  Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 3 });

const fmtDate = (d: string) => {
  const dt = new Date(`${d}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return d;
  return dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

const emptySummary: BillListSummary = { bills: 0, qty: 0, amount: 0, total: 0 };

const BillListPage: React.FC = () => {
  const [tab, setTab] = useState<Tab>('sales');
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [q, setQ] = useState('');
  const [collectTime, setCollectTime] = useState('');
  const [rows, setRows] = useState<BillListRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [summary, setSummary] = useState<BillListSummary>(emptySummary);
  const [loading, setLoading] = useState(false);
  const [openPurchase, setOpenPurchase] = useState<BillListRow | null>(null);
  const { openBill, billModal } = useBillDetail();

  const load = useCallback(async (
    nextTab: Tab, nextFrom: string, nextTo: string, nextQ: string, nextCollect: string, p: number,
  ) => {
    setLoading(true);
    try {
      const pg = nextTab === 'sales'
        ? billListPage(await billListApi.sales(nextFrom, nextTo, nextQ, nextCollect, p, DEFAULT_PAGE_SIZE))
        : billListPage(await billListApi.purchases(nextFrom, nextTo, nextQ, nextCollect, p, DEFAULT_PAGE_SIZE));
      setRows(pg.items);
      setTotal(pg.total);
      setPage(p);
      setSummary(pg.summary || emptySummary);
    } catch (err) {
      toast.error(billListError(err, 'Could not load list'));
      setRows([]);
      setTotal(0);
      setSummary(emptySummary);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => load(tab, from, to, q, collectTime, 0), 250);
    return () => window.clearTimeout(timer);
  }, [load, tab, from, to, q, collectTime]);

  const openRow = (row: BillListRow) => {
    if (tab === 'sales') openBill(row.billNo);
    else setOpenPurchase(row);
  };

  const partyLabel = tab === 'sales' ? 'Customer' : 'Supplier';
  const pageQty = rows.reduce((s, r) => s + Number(r.qty || 0), 0);
  const pageAmount = rows.reduce((s, r) => s + Number(r.amount || 0), 0);
  const pageTotal = rows.reduce((s, r) => s + Number(r.total || 0), 0);
  const purchase = tab === 'purchases';

  return (
    <div className="mst-page bl-page">
      <div className="bl-head">
        <h2 className="mst-title"><i className="fas fa-clipboard-list" /> List</h2>
        <div className="bl-tabs" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={`bl-tab${tab === t.id ? ' on' : ''}${t.id === 'purchases' ? ' purchase' : ''}`}
              onClick={() => { setTab(t.id); setQ(''); setCollectTime(''); setOpenPurchase(null); }}
            >
              <i className={t.icon} /> {t.label}
            </button>
          ))}
        </div>
      </div>

      <form
        className={`mst-card mst-card-b bl-filters${purchase ? ' purchase' : ' sales'}`}
        onSubmit={(e) => { e.preventDefault(); load(tab, from, to, q, collectTime, 0); }}
      >
        <div className="bl-dates">
          <div className="mst-fg">
            <label>From</label>
            <input className="mst-inp" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="mst-fg">
            <label>To</label>
            <input className="mst-inp" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
        </div>
        <div className="mst-fg">
          <label>{partyLabel}</label>
          <div className="bl-search">
            <i className="fas fa-search" />
            <input
              className="mst-inp"
              type="search"
              value={q}
              placeholder={`Search ${partyLabel.toLowerCase()}`}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
        </div>
        <div className="mst-fg bl-collect">
          <label>Collect time</label>
          <select className="mst-sel" value={collectTime} onChange={(e) => setCollectTime(e.target.value)}>
            <option value="">All</option>
            <option value="morning">Morning</option>
            <option value="evening">Evening</option>
          </select>
        </div>
        <button className="mst-btn mst-btn-primary bl-go" type="submit" disabled={loading}>
          {loading ? 'Loading…' : 'Search'}
        </button>
      </form>

      <div className="bl-kpis">
        <div className="bl-kpi">
          <div className="bl-kpi-l">Bills</div>
          <div className="bl-kpi-v">{summary.bills || 0}</div>
        </div>
        <div className="bl-kpi">
          <div className="bl-kpi-l">Qty</div>
          <div className="bl-kpi-v">{qtyFmt(summary.qty)}</div>
        </div>
        <div className="bl-kpi">
          <div className="bl-kpi-l">Amount</div>
          <div className="bl-kpi-v">{money(summary.amount)}</div>
        </div>
        <div className="bl-kpi total">
          <div className="bl-kpi-l">Total</div>
          <div className="bl-kpi-v">{money(summary.total)}</div>
        </div>
      </div>

      {rows.length === 0 && (
        <div className="bl-empty">
          <i className={purchase ? 'fas fa-truck' : 'fas fa-file-invoice'} />
          <strong>{loading ? 'Loading bills…' : 'No bills found'}</strong>
          {!loading && `No ${purchase ? 'purchase' : 'sales'} bills for the selected period.`}
        </div>
      )}

      {rows.length > 0 && (
        <div className="bl-cards">
          {rows.map((row) => (
            <button
              key={row.id}
              type="button"
              className={`bl-card${purchase ? ' purchase' : ''}`}
              onClick={() => openRow(row)}
            >
              <div className="bl-card-top">
                <div>
                  <h3 className="bl-party">{row.partyName || (purchase ? '-' : 'Walk-in')}</h3>
                  <p className="bl-bill">
                    {purchase ? 'Purchase' : 'Sales'} #{row.billNo}
                    {purchase && row.prno ? ` · ${row.prno}` : ''}
                  </p>
                  <p className="bl-date">
                    {fmtDate(row.date)}
                    {row.collectTime ? ` · ${row.collectTime}` : ''}
                  </p>
                </div>
                <div className="bl-amt">
                  ₹ {money(row.total)}
                  <small>Total</small>
                </div>
              </div>
              <div className="bl-metrics">
                <div className="bl-metric">
                  <span>Qty</span>
                  <strong>{qtyFmt(row.qty)}</strong>
                </div>
                <div className="bl-metric">
                  <span>Amount</span>
                  <strong>₹ {money(row.amount)}</strong>
                </div>
                <div className="bl-metric">
                  <span>Total</span>
                  <strong>₹ {money(row.total)}</strong>
                </div>
              </div>
            </button>
          ))}
          <div className="bl-page-sum">
            <span>Page total</span>
            <span>
              Qty <b>{qtyFmt(pageQty)}</b>
              {' · '}Amount <b>₹ {money(pageAmount)}</b>
              {' · '}Total <b>₹ {money(pageTotal)}</b>
            </span>
          </div>
          <ListPagination page={page} size={DEFAULT_PAGE_SIZE} total={total} onChange={(p) => load(tab, from, to, q, collectTime, p)} />
        </div>
      )}

      {billModal}
      {openPurchase && (
        <PurchaseDetailModal
          header={{
            id: openPurchase.id,
            title: openPurchase.prno ? `${openPurchase.billNo}/${openPurchase.prno}` : openPurchase.billNo,
            supplierName: openPurchase.partyName,
            invoiceDate: openPurchase.invoiceDate,
            total: openPurchase.total,
            userName: '',
            entryDate: openPurchase.date,
            collectTime: openPurchase.collectTime,
          }}
          onClose={() => setOpenPurchase(null)}
        />
      )}
    </div>
  );
};

export default BillListPage;
