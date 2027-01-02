import React, { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { creditApi, creditData, creditError } from '../../../api/credit/credit-api-service';

type Line = {
  date: string;
  collectTime: string;
  qty: number;
  rate: number;
  total: number;
  billNo?: string;
};

export type MonthDetail = {
  customerId: number;
  name: string;
  phone: string;
  shopName?: string;
  shopAddress?: string;
  year: number;
  month: number;
  monthLabel: string;
  rows: Line[];
  monthQty: number;
  monthTotal: number;
  oldBalance: number;
  monthBalance: number;
  totalBalance: number;
};

const money = (n?: number | null) =>
  `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const qtyFmt = (n?: number | null) =>
  Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 3 });

const fmtDate = (d: string) => {
  const dt = new Date(`${d}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return d;
  return dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

const now = new Date();
const YEARS = Array.from({ length: 8 }, (_, i) => now.getFullYear() - i);
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const NAVY = '#0F4C81';
const DEEP = '#082a47';
const GOLD = '#d4b56a';
const CREAM = '#f6f3ec';
const FONT = '"Plus Jakarta Sans", Arial, sans-serif';

const fileSlug = (value: string) =>
  value.replace(/[^\w]+/g, '-').replace(/^-|-$/g, '') || 'month';

const initials = (name?: string) => {
  const parts = (name || 'M').trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || 'M') + (parts[1]?.[0] || '')).toUpperCase();
};

const roundRect = (
  ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number,
) => {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
};

const fillRound = (
  ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, color: string,
) => {
  ctx.fillStyle = color;
  roundRect(ctx, x, y, w, h, r);
  ctx.fill();
};

const downloadJpg = (data: MonthDetail) => {
  const lines = data.rows || [];
  const width = 1080;
  const pad = 48;
  const headerH = 168;
  const rowH = 46;
  const headH = 48;
  const tableTop = 318;
  const tableH = headH + Math.max(1, lines.length) * rowH + (lines.length ? rowH : 0);
  const height = tableTop + tableH + 220;
  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    toast.error('Could not create image');
    return;
  }
  ctx.scale(scale, scale);
  ctx.textBaseline = 'alphabetic';

  const g = ctx.createLinearGradient(0, 0, 0, height);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(1, CREAM);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);

  const hg = ctx.createLinearGradient(0, 0, width, headerH);
  hg.addColorStop(0, DEEP);
  hg.addColorStop(0.55, NAVY);
  hg.addColorStop(1, '#13515a');
  ctx.fillStyle = hg;
  ctx.fillRect(0, 0, width, headerH);
  ctx.fillStyle = GOLD;
  ctx.fillRect(0, headerH - 6, width, 6);

  ctx.beginPath();
  ctx.arc(width - 90, 38, 90, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(70, headerH + 20, 70, 0, Math.PI * 2);
  ctx.fill();

  fillRound(ctx, pad, 36, 72, 72, 18, 'rgba(255,255,255,0.14)');
  ctx.fillStyle = GOLD;
  ctx.font = `bold 26px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(initials(data.shopName), pad + 36, 80);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#ffffff';
  ctx.font = `800 30px ${FONT}`;
  ctx.fillText(data.shopName || 'Madhavan Paalagam', pad + 88, 64);
  ctx.font = `500 14px ${FONT}`;
  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  ctx.fillText(data.shopAddress || 'Milk statement', pad + 88, 88);
  ctx.fillStyle = GOLD;
  ctx.font = `700 12px ${FONT}`;
  ctx.fillText('MONTH STATEMENT', pad + 88, 114);

  fillRound(ctx, width - pad - 210, 52, 210, 44, 22, 'rgba(255,255,255,0.12)');
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 15px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(data.monthLabel, width - pad - 105, 80);
  ctx.textAlign = 'left';

  fillRound(ctx, pad, 192, width - pad * 2, 92, 18, '#ffffff');
  ctx.beginPath();
  ctx.arc(pad + 46, 238, 28, 0, Math.PI * 2);
  ctx.fillStyle = NAVY;
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 16px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(initials(data.name), pad + 46, 244);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#1b2a3a';
  ctx.font = `800 20px ${FONT}`;
  ctx.fillText(data.name, pad + 92, 230);
  ctx.fillStyle = '#5e6d7b';
  ctx.font = `500 14px ${FONT}`;
  ctx.fillText(data.phone && data.phone !== '-' ? data.phone : 'No phone', pad + 92, 254);
  ctx.fillStyle = NAVY;
  ctx.font = `700 12px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(`${lines.length} ${lines.length === 1 ? 'entry' : 'entries'}`, width - pad - 24, 244);
  ctx.textAlign = 'left';

  const tableX = pad;
  const tableW = width - pad * 2;
  const cols = [
    { x: tableX, w: 70, label: '#', align: 'center' as const },
    { x: tableX + 70, w: 180, label: 'Date', align: 'left' as const },
    { x: tableX + 250, w: 170, label: 'Time', align: 'left' as const },
    { x: tableX + 420, w: 160, label: 'Qty (L)', align: 'right' as const },
    { x: tableX + 580, w: 180, label: 'Rate', align: 'right' as const },
    { x: tableX + 760, w: tableW - 760, label: 'Total', align: 'right' as const },
  ];

  ctx.save();
  roundRect(ctx, tableX, tableTop, tableW, tableH, 16);
  ctx.clip();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(tableX, tableTop, tableW, tableH);
  ctx.fillStyle = NAVY;
  ctx.fillRect(tableX, tableTop, tableW, headH);
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 13px ${FONT}`;
  cols.forEach((col) => {
    ctx.textAlign = col.align === 'right' ? 'right' : col.align === 'center' ? 'center' : 'left';
    const tx = col.align === 'right' ? col.x + col.w - 16 : col.align === 'center' ? col.x + col.w / 2 : col.x + 16;
    ctx.fillText(col.label, tx, tableTop + 30);
  });

  if (!lines.length) {
    ctx.fillStyle = '#7a8794';
    ctx.font = `500 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('No milk bills in this month.', tableX + tableW / 2, tableTop + headH + rowH / 2 + 5);
  } else {
    lines.forEach((row, i) => {
      const top = tableTop + headH + i * rowH;
      ctx.fillStyle = i % 2 ? '#f4f8fc' : '#ffffff';
      ctx.fillRect(tableX, top, tableW, rowH);
      ctx.fillStyle = '#1b2a3a';
      ctx.font = `600 14px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(String(i + 1), cols[0].x + cols[0].w / 2, top + 29);
      ctx.textAlign = 'left';
      ctx.fillText(fmtDate(row.date), cols[1].x + 16, top + 29);
      const evening = /evening/i.test(row.collectTime);
      const pillW = 92;
      const pillX = cols[2].x + 12;
      const pillY = top + 11;
      fillRound(ctx, pillX, pillY, pillW, 24, 12, evening ? '#eef2ff' : '#fff7ed');
      ctx.fillStyle = evening ? '#4338ca' : '#b45309';
      ctx.font = `700 12px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(row.collectTime, pillX + pillW / 2, top + 28);
      ctx.fillStyle = '#1b2a3a';
      ctx.font = `600 14px ${FONT}`;
      ctx.textAlign = 'right';
      ctx.fillText(qtyFmt(row.qty), cols[3].x + cols[3].w - 16, top + 29);
      ctx.fillText(money(row.rate), cols[4].x + cols[4].w - 16, top + 29);
      ctx.font = `800 14px ${FONT}`;
      ctx.fillText(money(row.total), cols[5].x + cols[5].w - 16, top + 29);
    });
    const footTop = tableTop + headH + lines.length * rowH;
    ctx.fillStyle = NAVY;
    ctx.fillRect(tableX, footTop, tableW, rowH);
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 14px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('Total', cols[1].x + 16, footTop + 29);
    ctx.textAlign = 'right';
    ctx.fillText(qtyFmt(data.monthQty), cols[3].x + cols[3].w - 16, footTop + 29);
    ctx.fillText(money(data.monthTotal), cols[5].x + cols[5].w - 16, footTop + 29);
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(15,76,129,0.12)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, tableX, tableTop, tableW, tableH, 16);
  ctx.stroke();

  const cards = [
    { label: 'Total', value: money(data.monthTotal), sub: `${qtyFmt(data.monthQty)} litre`, bg: '#ecfdf5', fg: '#047857' },
    { label: 'Old balance', value: money(data.oldBalance), sub: 'Before this month', bg: '#fff7ed', fg: '#c2410c' },
    { label: 'Total balance', value: money(data.totalBalance), sub: 'Old + this month', bg: '#fef2f2', fg: '#dc2626' },
  ];
  const gap = 16;
  const cardW = (tableW - gap * 2) / 3;
  const cardY = tableTop + tableH + 24;
  cards.forEach((card, i) => {
    const x = tableX + i * (cardW + gap);
    fillRound(ctx, x, cardY, cardW, 92, 16, card.bg);
    ctx.fillStyle = card.fg;
    ctx.font = `700 12px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(card.label.toUpperCase(), x + 18, cardY + 28);
    ctx.font = `800 24px ${FONT}`;
    ctx.fillText(card.value, x + 18, cardY + 58);
    ctx.font = `500 12px ${FONT}`;
    ctx.fillStyle = '#5e6d7b';
    ctx.fillText(card.sub, x + 18, cardY + 78);
  });

  ctx.fillStyle = '#8a97a5';
  ctx.font = `500 12px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(`Generated ${now.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}  ·  Thank you`, width / 2, height - 28);

  const safeName = fileSlug(`${data.name}-${data.monthLabel}`);
  canvas.toBlob((blob) => {
    if (!blob) {
      toast.error('Could not create JPG');
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${safeName}.jpg`;
    a.click();
    URL.revokeObjectURL(a.href);
  }, 'image/jpeg', 0.94);
};

type Props = {
  customerId: number;
  onClose: () => void;
};

const CustomerMonthDetail: React.FC<Props> = ({ customerId, onClose }) => {
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [data, setData] = useState<MonthDetail | null>(null);
  const [loading, setLoading] = useState(false);

  const load = async (y: number, m: number) => {
    setLoading(true);
    try {
      setData(creditData<MonthDetail>(await creditApi.customerMonth(customerId, y, m)));
    } catch (err) {
      toast.error(creditError(err, 'Could not load month detail'));
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(year, month);
  }, [customerId, year, month]);

  return (
    <div className="crd-modal" onClick={onClose}>
      <div className="crd-modal-box crd-month-box" onClick={(e) => e.stopPropagation()}>
        <div className="crd-month-hero">
          <div>
            <p>Month statement</p>
            <h3>{data?.name || 'Customer'}</h3>
            <span>{data?.phone && data.phone !== '-' ? data.phone : 'Select year and month'}</span>
          </div>
          <button className="mst-icon-btn crd-month-close" type="button" onClick={onClose}>&times;</button>
        </div>
        <div className="crd-month-bar">
          <div className="mst-fg">
            <label>Year</label>
            <select className="mst-sel" value={year} onChange={(e) => setYear(Number(e.target.value))}>
              {YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
          <div className="mst-fg">
            <label>Month</label>
            <select className="mst-sel" value={month} onChange={(e) => setMonth(Number(e.target.value))}>
              {MONTHS.map((name, i) => <option key={name} value={i + 1}>{name}</option>)}
            </select>
          </div>
          <button
            className="mst-btn mst-btn-primary"
            type="button"
            disabled={!data || loading}
            onClick={() => data && downloadJpg(data)}
          >
            <i className="fas fa-image" /> JPG
          </button>
        </div>
        <div className="crd-modal-body crd-month-body">
          {loading && !data ? (
            <div className="mst-empty">Loading…</div>
          ) : (
            <>
              <div className="mst-table-wrap crd-month-table">
                <table className="mst-table mst-keep-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Date</th>
                      <th>Time</th>
                      <th className="num">Qty (L)</th>
                      <th className="num">Rate</th>
                      <th className="num">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {!data || data.rows.length === 0 ? (
                      <tr><td colSpan={6} className="mst-empty">No milk bills in this month.</td></tr>
                    ) : (
                      data.rows.map((row, i) => (
                        <tr key={`${row.billNo}-${i}`}>
                          <td>{i + 1}</td>
                          <td>{fmtDate(row.date)}</td>
                          <td>
                            <span className={`crd-slot ${/evening/i.test(row.collectTime) ? 'eve' : 'morn'}`}>
                              {row.collectTime}
                            </span>
                          </td>
                          <td className="num">{qtyFmt(row.qty)}</td>
                          <td className="num">{money(row.rate)}</td>
                          <td className="num crd-month-amt">{money(row.total)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {data && data.rows.length > 0 && (
                    <tfoot>
                      <tr className="crd-month-foot">
                        <td />
                        <td colSpan={2}>Total</td>
                        <td className="num">{qtyFmt(data.monthQty)}</td>
                        <td />
                        <td className="num">{money(data.monthTotal)}</td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
              {data && (
                <div className="crd-month-sums">
                  <div className="crd-month-sum ok">
                    <span>Total</span>
                    <strong>{money(data.monthTotal)}</strong>
                    <small>{qtyFmt(data.monthQty)} litre</small>
                  </div>
                  <div className="crd-month-sum old">
                    <span>Old balance</span>
                    <strong>{money(data.oldBalance)}</strong>
                    <small>Before this month</small>
                  </div>
                  <div className="crd-month-sum due">
                    <span>Total balance</span>
                    <strong>{money(data.totalBalance)}</strong>
                    <small>Old + this month</small>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default CustomerMonthDetail;
