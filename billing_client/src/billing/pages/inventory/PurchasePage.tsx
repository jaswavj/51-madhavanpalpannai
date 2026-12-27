import React, { useEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import { inventoryApi, invData, invError } from '../../../api/inventory/inventory-api-service';
import { masterApi, masterPage } from '../../../api/master/master-api-service';
import MilkPayModal from '../../components/MilkPayModal';
import { localDate, localTime, toSqlTime } from '../../components/milkDateTime';
import '../BillingPage.css';
import '../MilkEntry.css';

type Supplier = { id: number; name: string; phone?: string; isGst?: number };
type Product = {
  id: number;
  name: string;
  code?: string;
  cost: number;
  mrp: number;
  gst?: number;
  unitName?: string;
  convertionUnit?: string;
  convertionCalculation?: number;
};

const n = (v: string | number) => Number(v) || 0;
const money = (v: number) => (Number.isFinite(v) ? v.toFixed(2) : '0.00');
const rupee = (v: number) => `₹${money(v)}`;
const dash = (v?: string) => (!v || v === '-' ? '' : v);

const productConvFactor = (p: Product) => {
  if (!p.convertionUnit?.trim()) return 0;
  const f = Number(p.convertionCalculation);
  return Number.isFinite(f) && f > 0 ? f : 0;
};

const storedToBaseAmount = (stored: number, factor: number) =>
  (factor ? Number((stored * factor).toFixed(4)) : stored);

const formAmountText = (value: number) => {
  if (!Number.isFinite(value)) return '';
  if (Number.isInteger(value)) return String(value);
  return value.toFixed(4).replace(/0+$/, '').replace(/\.$/, '');
};

const PurchasePage: React.FC = () => {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [supplierId, setSupplierId] = useState(0);
  const [supplierName, setSupplierName] = useState('');
  const [supplierPhone, setSupplierPhone] = useState('');
  const [hits, setHits] = useState<Supplier[]>([]);
  const [hitField, setHitField] = useState<'name' | 'phone' | null>(null);
  const [hitIndex, setHitIndex] = useState(0);
  const [invoiceNo, setInvoiceNo] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(localDate);
  const [entryTime, setEntryTime] = useState(localTime);
  const [collectTime, setCollectTime] = useState<'morning' | 'evening'>('morning');

  const [products, setProducts] = useState<Product[]>([]);
  const [product, setProduct] = useState<Product | null>(null);
  const [qty, setQty] = useState('');
  const [cost, setCost] = useState('');

  const [mode, setMode] = useState('1');
  const [bankType, setBankType] = useState('1');
  const [cashPaid, setCashPaid] = useState('0.00');
  const [bankPaid, setBankPaid] = useState('0.00');
  const [payOpen, setPayOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [savedNo, setSavedNo] = useState('');

  const nameRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const qtyRef = useRef<HTMLInputElement>(null);
  const costRef = useRef<HTMLInputElement>(null);
  const hitRef = useRef<HTMLButtonElement>(null);

  const qtyVal = n(qty);
  const costVal = n(cost);
  const total = Math.max(0, qtyVal * costVal);
  const paidNow = n(cashPaid) + n(bankPaid);
  const dueAmt = Math.max(0, total - paidNow);
  const paidOver = paidNow - total > 0.001;
  const baseMrp = product ? storedToBaseAmount(Number(product.mrp ?? 0), productConvFactor(product)) : 0;

  const loadLookups = async () => {
    try {
      const data = invData<any>(await inventoryApi.lookups());
      setSuppliers(data.suppliers || []);
      if (data.nextInvoiceNo) setInvoiceNo(String(data.nextInvoiceNo));
      if (Array.isArray(data.products) && data.products.length) {
        const list: Product[] = data.products.slice().sort((a: Product, b: Product) => a.id - b.id);
        setProducts(list);
        applyProduct(list[0]);
        return;
      }
    } catch (err) {
      toast.error(invError(err, 'Could not load lookups'));
    }
    try {
      const pg = masterPage<Product>(await masterApi.products(0, 200));
      const list = (pg.items || []).slice().sort((a, b) => a.id - b.id);
      setProducts(list);
      if (list[0]) {
        try {
          const detail = invData<Product | null>(await inventoryApi.productById(list[0].id));
          applyProduct(detail || list[0]);
        } catch {
          applyProduct(list[0]);
        }
      }
    } catch {
      /* lookups already reported */
    }
  };

  useEffect(() => {
    loadLookups();
    window.setTimeout(() => nameRef.current?.focus(), 0);
  }, []);

  useEffect(() => {
    if (mode === '1') setBankPaid('0.00');
    else if (mode === '2') setCashPaid('0.00');
  }, [mode]);

  useEffect(() => {
    hitRef.current?.scrollIntoView({ block: 'nearest' });
  }, [hitIndex, hits, hitField]);

  const applyProduct = (next: Product | null) => {
    setProduct(next);
    if (!next) {
      setCost('');
      return;
    }
    const factor = productConvFactor(next);
    setCost(formAmountText(storedToBaseAmount(Number(next.cost ?? 0), factor)));
  };

  const onProductChange = async (id: number) => {
    const listed = products.find((p) => p.id === id);
    if (!listed) return;
    try {
      const detail = invData<Product | null>(await inventoryApi.productById(id));
      applyProduct(detail || listed);
    } catch {
      applyProduct(listed);
    }
  };

  const filterHits = (field: 'name' | 'phone', value: string) => {
    const q = value.trim().toLowerCase();
    if ((field === 'name' && q.length < 1) || (field === 'phone' && q.length < 2)) {
      setHits([]);
      setHitField(null);
      return;
    }
    const next = suppliers.filter((s) => {
      const name = (s.name || '').toLowerCase();
      const phone = dash(s.phone).toLowerCase();
      return field === 'name' ? name.includes(q) : phone.includes(q);
    }).slice(0, 12);
    setHits(next);
    setHitIndex(0);
    setHitField(next.length ? field : null);
  };

  const pickSupplier = (s: Supplier) => {
    setSupplierId(s.id);
    setSupplierName(s.name);
    setSupplierPhone(dash(s.phone));
    setHits([]);
    setHitField(null);
    requestAnimationFrame(() => {
      qtyRef.current?.focus();
      qtyRef.current?.select();
    });
  };

  const onPartyKey = (field: 'name' | 'phone') => (e: React.KeyboardEvent<HTMLInputElement>) => {
    const open = hitField === field && hits.length > 0;
    if (open && e.key === 'ArrowDown') {
      e.preventDefault();
      setHitIndex((i) => Math.min(hits.length - 1, i + 1));
      return;
    }
    if (open && e.key === 'ArrowUp') {
      e.preventDefault();
      setHitIndex((i) => Math.max(0, i - 1));
      return;
    }
    if (open && e.key === 'Escape') {
      e.preventDefault();
      setHits([]);
      setHitField(null);
      return;
    }
    if (open && (e.key === 'Enter' || (e.key === 'Tab' && !e.shiftKey))) {
      e.preventDefault();
      const pick = hits[Math.min(hitIndex, hits.length - 1)] || hits[0];
      if (pick) pickSupplier(pick);
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (field === 'name') phoneRef.current?.focus();
      else {
        qtyRef.current?.focus();
        qtyRef.current?.select();
      }
    }
  };

  const partySuggest = (field: 'name' | 'phone') => (
    hitField === field && hits.length > 0 ? (
      <div className="pos-suggest" role="listbox">
        {hits.map((s, i) => (
          <button
            key={s.id}
            type="button"
            role="option"
            aria-selected={i === hitIndex}
            ref={i === hitIndex ? hitRef : undefined}
            className={i === hitIndex ? 'on' : ''}
            onMouseEnter={() => setHitIndex(i)}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => pickSupplier(s)}
          >
            <span>{s.name} {dash(s.phone) ? `· ${dash(s.phone)}` : ''}</span>
          </button>
        ))}
      </div>
    ) : null
  );

  const resetPurchase = async () => {
    setSupplierId(0);
    setSupplierName('');
    setSupplierPhone('');
    setHits([]);
    setHitField(null);
    setQty('');
    setMode('1');
    setBankType('1');
    setCashPaid('0.00');
    setBankPaid('0.00');
    setPayOpen(false);
    setBusy(false);
    setSavedNo('');
    setInvoiceDate(localDate());
    setEntryTime(localTime());
    setCollectTime('morning');
    applyProduct(products[0] || product);
    try {
      const no = invData<string>(await inventoryApi.nextInvoice());
      if (no) setInvoiceNo(String(no));
    } catch {
      /* keep current */
    }
    window.setTimeout(() => nameRef.current?.focus(), 0);
  };

  const canOpenPay = () => {
    if (!product) {
      toast.warning('Add milk in Product master first.');
      return false;
    }
    if (!supplierName.trim()) {
      toast.warning('Enter person / supplier name');
      nameRef.current?.focus();
      return false;
    }
    if (!(qtyVal > 0)) {
      toast.warning('Enter quantity');
      qtyRef.current?.focus();
      return false;
    }
    if (cost.trim() === '' || !Number.isFinite(costVal)) {
      toast.warning('Enter cost');
      costRef.current?.focus();
      return false;
    }
    if (total <= 0) {
      toast.warning('Total must be greater than zero');
      return false;
    }
    return true;
  };

  const openPay = () => {
    if (!canOpenPay()) return;
    setCashPaid('0.00');
    setBankPaid('0.00');
    setPayOpen(true);
  };

  const closePay = () => {
    setPayOpen(false);
    if (savedNo) void resetPurchase();
  };

  const ensureSupplier = async () => {
    if (supplierId > 0) return supplierId;
    const name = supplierName.trim();
    const phone = supplierPhone.trim();
    const existing = suppliers.find((s) => s.name.toLowerCase() === name.toLowerCase());
    if (existing) return existing.id;
    try {
      await inventoryApi.saveSupplier({
        name,
        phone,
        description: '',
        gstin: '',
        isGst: 0,
      });
    } catch (err) {
      const all = invData<Supplier[]>(await inventoryApi.suppliersAll()) || [];
      setSuppliers(all);
      const found = all.find((s) => s.name.toLowerCase() === name.toLowerCase());
      if (found) {
        setSupplierId(found.id);
        return found.id;
      }
      throw err;
    }
    const all = invData<Supplier[]>(await inventoryApi.suppliersAll()) || [];
    setSuppliers(all);
    const created = all.find((s) => s.name.toLowerCase() === name.toLowerCase());
    if (!created) throw new Error('Could not save supplier');
    setSupplierId(created.id);
    return created.id;
  };

  const save = async () => {
    if (savedNo) return;
    if (!product || !canOpenPay()) return;
    if (paidOver) {
      toast.warning('Paid exceeds total amount.');
      return;
    }
    setBusy(true);
    try {
      const dealId = await ensureSupplier();
      const prno = invData<string>(
        await inventoryApi.savePurchase({
          supplierId: dealId,
          invoiceNo: invoiceNo.trim(),
          invoiceDate,
          entryTime: toSqlTime(entryTime),
          collectTime,
          payType: Number(mode),
          bankId: mode === '1' ? 0 : Number(bankType),
          grandTotal: total,
          paidAmount: paidNow,
          cashPaid: mode === '2' ? 0 : n(cashPaid),
          bankPaid: mode === '1' ? 0 : n(bankPaid),
          extraDisc: 0,
          balanceAmount: dueAmt,
          products: [{
            productId: product.id,
            name: product.name,
            qty: qtyVal,
            freeQty: 0,
            cost: costVal,
            mrp: baseMrp || costVal,
            disc: 0,
            tax: 0,
            convertionCalc: product.convertionCalculation || 1,
          }],
        })
      );
      setSavedNo(String(prno || ''));
      toast.success(`Purchase saved. Bill No: ${prno}`);
    } catch (err) {
      toast.error(invError(err, 'Save failed'));
    } finally {
      setBusy(false);
    }
  };

  const onQtyKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    costRef.current?.focus();
    costRef.current?.select();
  };

  const onCostKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    openPay();
  };

  const unitName = (product?.unitName || '').trim();
  const unitLabel = unitName ? `Qty (${unitName})` : 'Qty';
  const costLabel = unitName ? `Cost (per ${unitName.toLowerCase()})` : 'Cost';
  const dueWarning = dueAmt > 0.001 ? `Due ${money(dueAmt)} will stay on supplier account.` : undefined;

  return (
    <div className="milk-shell">
      <div className="milk-card">
        <div className="milk-head">
          <div>
            <p className="milk-kicker">Purchase</p>
            <h2>Buy milk</h2>
            <p className="milk-sub">Person, quantity, cost, then payment</p>
          </div>
          <button className="pos-btn pos-btn-outline" type="button" onClick={() => void resetPurchase()}>New</button>
        </div>
        <div className="milk-body">
          {!product && (
            <div className="milk-empty">Add milk and its rate in Product master first.</div>
          )}
          <section className="milk-section">
            <p className="milk-section-title">From</p>
            <div className="milk-grid">
              <div className="milk-fg">
                <span className="milk-lbl">Name</span>
                <input
                  ref={nameRef}
                  className="milk-inp"
                  value={supplierName}
                  autoComplete="off"
                  placeholder="Person / supplier name"
                  onChange={(e) => {
                    setSupplierName(e.target.value);
                    setSupplierId(0);
                    filterHits('name', e.target.value);
                  }}
                  onKeyDown={onPartyKey('name')}
                />
                {partySuggest('name')}
              </div>
              <div className="milk-fg">
                <span className="milk-lbl">Phone</span>
                <input
                  ref={phoneRef}
                  className="milk-inp"
                  value={supplierPhone}
                  autoComplete="off"
                  placeholder="Phone number"
                  onChange={(e) => {
                    setSupplierPhone(e.target.value);
                    if (supplierId) setSupplierId(0);
                    filterHits('phone', e.target.value);
                  }}
                  onKeyDown={onPartyKey('phone')}
                />
                {partySuggest('phone')}
              </div>
            </div>
          </section>

          <section className="milk-section">
            <p className="milk-section-title">Collect time</p>
            <div className="milk-time" role="tablist">
              {(['morning', 'evening'] as const).map((slot) => (
                <button
                  key={slot}
                  type="button"
                  role="tab"
                  aria-selected={collectTime === slot}
                  className={`milk-time-btn${collectTime === slot ? ' on' : ''}`}
                  onClick={() => setCollectTime(slot)}
                >
                  {slot === 'morning' ? 'Morning' : 'Evening'}
                </button>
              ))}
            </div>
            <div className="milk-grid">
              <div className="milk-fg">
                <span className="milk-lbl">Date</span>
                <input className="milk-inp" type="date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} />
              </div>
              <div className="milk-fg">
                <span className="milk-lbl">Time</span>
                <input className="milk-inp" type="time" value={entryTime} onChange={(e) => setEntryTime(e.target.value)} />
              </div>
            </div>
          </section>

          <section className="milk-section">
            <p className="milk-section-title">Milk</p>
            {products.length > 1 ? (
              <div className="milk-fg milk-fg-full">
                <span className="milk-lbl">Product</span>
                <select
                  className="milk-sel"
                  value={product?.id || 0}
                  onChange={(e) => void onProductChange(Number(e.target.value))}
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
            ) : product ? (
              <div className="milk-product-name">{product.name}</div>
            ) : null}
            <div className="milk-grid-3">
              <div className="milk-fg">
                <span className="milk-lbl">{unitLabel}</span>
                <input
                  ref={qtyRef}
                  className="milk-inp milk-inp-lg"
                  type="number"
                  min="0.001"
                  step="0.001"
                  value={qty}
                  placeholder="0"
                  onChange={(e) => setQty(e.target.value)}
                  onKeyDown={onQtyKey}
                />
              </div>
              <div className="milk-fg">
                <span className="milk-lbl">{costLabel}</span>
                <input
                  ref={costRef}
                  className="milk-inp milk-inp-lg"
                  type="number"
                  min="0"
                  step="0.01"
                  value={cost}
                  onChange={(e) => setCost(e.target.value)}
                  onKeyDown={onCostKey}
                />
              </div>
              <div className="milk-fg">
                <span className="milk-lbl">Total</span>
                <div className="milk-total-box">{rupee(total)}</div>
              </div>
            </div>
          </section>

          <div className="milk-foot">
            <div className="milk-payable">
              <span>Payable</span>
              <strong>{rupee(total)}</strong>
            </div>
            <div className="milk-actions">
              <button className={`pos-btn ${savedNo ? 'pos-btn-saved' : ''}`} type="button" onClick={openPay}>
                {savedNo ? 'Saved' : 'Pay'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {payOpen && (
        <MilkPayModal
          title="Payment"
          payable={total}
          mode={mode}
          payType={bankType}
          cashPaid={cashPaid}
          bankPaid={bankPaid}
          dueAmt={dueAmt}
          paidOver={paidOver}
          saving={busy}
          saved={!!savedNo}
          saveLabel="Save purchase"
          savedLabel="Purchase saved"
          warning={dueWarning}
          extra={(
            <div className="pos-save-row pos-purchase-bill-row">
              <div className="pos-fg">
                <span className="pos-lbl">Invoice No.</span>
                <input className="pos-inp" value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} />
              </div>
              <div className="pos-fg">
                <span className="pos-lbl">Date</span>
                <input className="pos-inp" type="date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} />
              </div>
              <div className="pos-fg">
                <span className="pos-lbl">Time</span>
                <input className="pos-inp" type="time" value={entryTime} onChange={(e) => setEntryTime(e.target.value)} />
              </div>
              <div className="pos-fg">
                <span className="pos-lbl">Collect</span>
                <select className="pos-inp" value={collectTime} onChange={(e) => setCollectTime(e.target.value as 'morning' | 'evening')}>
                  <option value="morning">Morning</option>
                  <option value="evening">Evening</option>
                </select>
              </div>
            </div>
          )}
          onMode={(v) => { setMode(v); if (v !== '1' && bankType === '0') setBankType('1'); }}
          onPayType={setBankType}
          onCash={setCashPaid}
          onBank={setBankPaid}
          onClose={closePay}
          onSave={() => void save()}
        />
      )}
    </div>
  );
};

export default PurchasePage;
