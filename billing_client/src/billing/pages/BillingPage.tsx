import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { adminApi } from '../../api/admin/admin-api-service';
import { BillingApiService } from '../../api/billing/billing-api-service';
import { handleThermalDispatch } from '../../api/billing/local-print-agent';
import { routerPathNames } from '../../routes/routerPathNames';
import MilkPayModal from '../components/MilkPayModal';
import { localDate, localTime, toSqlTime, toTimeInput } from '../components/milkDateTime';
import { openBillWhatsApp } from '../components/whatsAppBill';
import { A4Invoice } from './A4Invoice';
import './BillingPage.css';
import './MilkEntry.css';

type Product = {
  id: number;
  code: string;
  name: string;
  mrp: number;
  batchId: number;
  unitName: string;
};

type Customer = {
  id: number;
  name: string;
  phone: string;
  dueBalance?: number;
};

const api = new BillingApiService();
const money = (n: number) => (Number.isFinite(n) ? n.toFixed(2) : '0.00');
const rupee = (n: number) => `₹${money(n)}`;
const num = (v: string) => Number(v) || 0;
const emptyToDash = (v?: string) => (!v || v === '-' ? '' : v);

const BillingPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [taxEnabled, setTaxEnabled] = useState(true);
  const [products, setProducts] = useState<Product[]>([]);
  const [productId, setProductId] = useState(0);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerId, setCustomerId] = useState(0);
  const [customerHits, setCustomerHits] = useState<Customer[]>([]);
  const [customerDue, setCustomerDue] = useState(0);
  const [custField, setCustField] = useState<'name' | 'phone' | null>(null);
  const [custIndex, setCustIndex] = useState(0);

  const [qty, setQty] = useState('');
  const [price, setPrice] = useState('');
  const [collectTime, setCollectTime] = useState<'morning' | 'evening'>('morning');
  const [billDate, setBillDate] = useState(localDate);
  const [billTime, setBillTime] = useState(localTime);

  const [mode, setMode] = useState('1');
  const [payType, setPayType] = useState('1');
  const [cashPaid, setCashPaid] = useState('0');
  const [bankPaid, setBankPaid] = useState('0');
  const [payOpen, setPayOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNo, setSavedNo] = useState('');
  const [editBillId, setEditBillId] = useState(0);
  const [editBillNo, setEditBillNo] = useState('');
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [a4Bill, setA4Bill] = useState<any>(null);

  const nameRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const qtyRef = useRef<HTMLInputElement>(null);
  const priceRef = useRef<HTMLInputElement>(null);
  const custHitRef = useRef<HTMLButtonElement>(null);
  const custSearchSeq = useRef(0);

  const product = products.find((p) => p.id === productId) || products[0] || null;
  const qtyVal = num(qty);
  const priceVal = num(price);
  const total = Math.max(0, qtyVal * priceVal);
  const cashAmt = num(cashPaid);
  const bankAmt = num(bankPaid);
  const paidAmt = cashAmt + bankAmt;
  const dueAmt = Math.max(0, total - paidAmt);
  const paidOver = paidAmt - total > 0.001;
  const needsCustomerForDue = dueAmt > 0.001 && !customerName.trim();

  useEffect(() => {
    api.options().then((res: any) => {
      if (res?.success && res.data) {
        setTaxEnabled(res.data.isTax !== 0);
      }
    }).catch(() => undefined);
    api.menu().then((res: any) => {
      const list: Product[] = (res?.data?.products || [])
        .slice()
        .sort((a: Product, b: Product) => a.id - b.id);
      setProducts(list);
      if (list[0] && !searchParams.get('edit')) {
        setProductId(list[0].id);
        setPrice(String(list[0].mrp ?? 0));
      }
    }).catch(() => toast.error('Could not load products'));
  }, []);

  useEffect(() => {
    const billNo = (searchParams.get('edit') || '').trim();
    if (!billNo) return;
    let live = true;
    (async () => {
      try {
        const res: any = await api.editBill(billNo);
        if (!live) return;
        if (!res?.success || !res.data) {
          toast.error(res?.data?.error || 'Bill not found');
          return;
        }
        const data = res.data;
        const items: any[] = data.products || [];
        const first = items[0];
        setEditBillId(data.billId);
        setEditBillNo(data.billDisplay);
        setCustomerName(emptyToDash(data.customerName));
        setCustomerPhone(emptyToDash(data.customerPhone));
        setCustomerId(data.customerId || 0);
        setMode(String(data.paymentMode || 1));
        setPayType(String(data.paymentType || 1));
        setCashPaid(money(data.cashPaid || 0));
        setBankPaid(money(data.bankPaid || 0));
        setCollectTime(String(data.collectTime || '').toLowerCase() === 'evening' ? 'evening' : 'morning');
        if (data.billDate) setBillDate(String(data.billDate).slice(0, 10));
        if (data.billTime) setBillTime(toTimeInput(String(data.billTime)));
        if (first) {
          setProductId(first.productId);
          setQty(String(first.qty || ''));
          setPrice(String(first.price ?? 0));
          setProducts((prev) => {
            if (prev.some((p) => p.id === first.productId)) return prev;
            return [{
              id: first.productId,
              code: first.code || '',
              name: first.name || 'Milk',
              mrp: first.price || 0,
              batchId: first.batchId || 0,
              unitName: first.unitName || '',
            }, ...prev];
          });
        }
        toast.info(`Editing bill ${data.billDisplay}`);
      } catch (err: any) {
        if (!live) return;
        toast.error(err?.response?.data?.data?.error || 'Could not load bill for edit');
      }
    })();
    return () => { live = false; };
  }, [searchParams]);

  useEffect(() => {
    if (mode === '1') setBankPaid('0.00');
    else if (mode === '2') setCashPaid('0.00');
  }, [mode]);

  useEffect(() => {
    custHitRef.current?.scrollIntoView({ block: 'nearest' });
  }, [custIndex, customerHits, custField]);

  useEffect(() => {
    nameRef.current?.focus();
  }, []);

  const clearCustSuggest = () => {
    custSearchSeq.current += 1;
    setCustomerHits([]);
    setCustField(null);
    setCustIndex(0);
  };

  const searchCustomers = async (query: string | undefined, phone: string | undefined, field: 'name' | 'phone') => {
    const seq = ++custSearchSeq.current;
    setCustField(field);
    setCustIndex(0);
    const tooShort = field === 'name'
      ? !query || query.trim().length < 1
      : !phone || phone.trim().length < 2;
    if (tooShort) {
      setCustomerHits([]);
      setCustField(null);
      return;
    }
    try {
      const res: any = await api.searchCustomers(query, phone);
      if (seq !== custSearchSeq.current) return;
      const hits: Customer[] = res?.data || [];
      setCustomerHits(hits);
      setCustIndex(0);
      setCustField(hits.length ? field : null);
    } catch {
      if (seq !== custSearchSeq.current) return;
      setCustomerHits([]);
      setCustField(null);
    }
  };

  const focusQty = () => {
    requestAnimationFrame(() => {
      qtyRef.current?.focus();
      qtyRef.current?.select();
    });
  };

  const pickCustomer = (c: Customer) => {
    setCustomerId(c.id);
    setCustomerName(c.name);
    setCustomerPhone(c.phone === '-' ? '' : c.phone);
    const due = Number(c.dueBalance || 0);
    setCustomerDue(due);
    if (due > 0.001) toast.info(`Due ${rupee(due)}`);
    clearCustSuggest();
    focusQty();
  };

  const onCustomerKey = (field: 'name' | 'phone') => (e: React.KeyboardEvent<HTMLInputElement>) => {
    const open = custField === field && customerHits.length > 0;
    if (open && e.key === 'ArrowDown') {
      e.preventDefault();
      setCustIndex((i) => Math.min(customerHits.length - 1, i + 1));
      return;
    }
    if (open && e.key === 'ArrowUp') {
      e.preventDefault();
      setCustIndex((i) => Math.max(0, i - 1));
      return;
    }
    if (open && e.key === 'Escape') {
      e.preventDefault();
      clearCustSuggest();
      return;
    }
    if (e.key !== 'Enter' && !(e.key === 'Tab' && !e.shiftKey && open)) return;
    if (open) {
      e.preventDefault();
      const pick = customerHits[Math.min(custIndex, customerHits.length - 1)] || customerHits[0];
      if (pick) pickCustomer(pick);
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (field === 'name') phoneRef.current?.focus();
      else focusQty();
    }
  };

  const customerSuggest = (field: 'name' | 'phone') => (
    custField === field && customerHits.length > 0 ? (
      <div className="pos-suggest" role="listbox">
        {customerHits.map((c, i) => (
          <button
            key={c.id}
            type="button"
            role="option"
            aria-selected={i === custIndex}
            ref={i === custIndex ? custHitRef : undefined}
            className={i === custIndex ? 'on' : ''}
            onMouseEnter={() => setCustIndex(i)}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => pickCustomer(c)}
          >
            <span>{c.name} {c.phone && c.phone !== '-' ? `· ${c.phone}` : ''}</span>
            {Number(c.dueBalance) > 0.001 && <em className="pos-due-tag">Due {rupee(Number(c.dueBalance))}</em>}
          </button>
        ))}
      </div>
    ) : null
  );

  const applyMrp = (id: number, value: number) => {
    setProducts((prev) => prev.map((p) => (p.id === id ? { ...p, mrp: value } : p)));
  };

  const persistMrp = async (id: number, batchId: number, value: number) => {
    if (!(id > 0) || !Number.isFinite(value) || value < 0) return;
    try {
      await api.updateProductMrp(id, value, batchId);
      applyMrp(id, value);
    } catch (e: any) {
      toast.error(e?.response?.data?.data?.error || e?.message || 'Could not update MRP');
    }
  };

  const onProductChange = (id: number) => {
    if (product && Number.isFinite(priceVal) && priceVal >= 0) {
      applyMrp(product.id, priceVal);
      void persistMrp(product.id, product.batchId, priceVal);
    }
    const next = products.find((p) => p.id === id);
    setProductId(id);
    if (next) setPrice(String(next.mrp ?? 0));
  };

  const resetSale = () => {
    setCustomerName('');
    setCustomerPhone('');
    setCustomerId(0);
    setCustomerDue(0);
    clearCustSuggest();
    setQty('');
    setCollectTime('morning');
    setBillDate(localDate());
    setBillTime(localTime());
    setMode('1');
    setPayType('1');
    setCashPaid('0');
    setBankPaid('0');
    setPayOpen(false);
    setSaving(false);
    setSavedNo('');
    setEditBillId(0);
    setEditBillNo('');
    setCancelOpen(false);
    setCancelReason('');
    const first = products[0];
    if (first) {
      setProductId(first.id);
      setPrice(String(first.mrp ?? 0));
    } else {
      setProductId(0);
      setPrice('');
    }
    if (searchParams.get('edit')) navigate(routerPathNames.billing, { replace: true });
    window.setTimeout(() => nameRef.current?.focus(), 0);
  };

  const canOpenPay = () => {
    if (!product) {
      toast.warning('Add milk in Product master first.');
      return false;
    }
    if (!(qtyVal > 0)) {
      toast.warning('Enter quantity');
      qtyRef.current?.focus();
      return false;
    }
    if (!Number.isFinite(priceVal) || priceVal < 0) {
      toast.warning('Enter rate');
      priceRef.current?.focus();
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
    if (!editBillId) {
      setCashPaid('0.00');
      setBankPaid('0.00');
    }
    setPayOpen(true);
  };

  const closePay = () => {
    setPayOpen(false);
    if (savedNo) resetSale();
  };

  const saveBill = async () => {
    if (savedNo) return;
    if (!product || !canOpenPay()) return;
    if (cashAmt < 0 || bankAmt < 0) {
      toast.error('Paid amount cannot be negative.');
      return;
    }
    if (paidOver) {
      toast.error('Paid amount cannot be more than payable amount.');
      return;
    }
    if (needsCustomerForDue) {
      toast.error('Enter customer name for due / balance payment.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        customerName: customerName.trim() || '-',
        customerPhn: customerPhone.trim() || '-',
        customerId,
        isEligibleForCommission: 0,
        priceCategory: 3,
        isTaxBill: taxEnabled ? 1 : 0,
        finalDiscount: 0,
        payableAmount: total,
        grandTotal: total,
        priceTotal: total,
        discountTotal: 0,
        quotationId: 0,
        products: [{
          id: product.id,
          qty: qtyVal,
          price: priceVal,
          discount: 0,
          total,
          batchId: product.batchId,
          commission: 0,
        }],
        cashPaid: cashAmt,
        bankPaid: bankAmt,
        mode: Number(mode),
        type: mode === '1' ? 0 : Number(payType),
        balance: dueAmt,
        exchangePointUsed: 0,
        loyaltyPointUsed: 0,
        collectTime,
        billDate,
        billTime: toSqlTime(billTime),
      };
      const res: any = editBillId
        ? await api.updateBill(editBillId, payload)
        : await api.saveBill(payload);
      if (res?.success) {
        applyMrp(product.id, priceVal);
        setSavedNo(res.data.billDisplay);
        toast.success(editBillId ? `Bill updated: ${res.data.billDisplay}` : `Bill saved: ${res.data.billDisplay}`);
      } else {
        toast.error(res?.data?.error || (editBillId ? 'Update failed' : 'Save failed'));
      }
    } catch (e: any) {
      toast.error(e?.response?.data?.data?.error || (editBillId ? 'Update failed' : 'Save failed'));
    } finally {
      setSaving(false);
    }
  };

  const printA4SameTab = async (billNo: string) => {
    try {
      const res: any = await api.printBill(billNo);
      if (!res?.success || !res.data) {
        toast.error('Could not load A4 invoice');
        return;
      }
      setA4Bill(res.data);
    } catch {
      toast.error('Could not load A4 invoice');
    }
  };

  const printBill = async (billNo = savedNo || editBillNo) => {
    if (!billNo) {
      toast.error('Save the bill first');
      return;
    }
    try {
      const res: any = await api.dispatchPrint(billNo);
      const result = await handleThermalDispatch(res, (no) => printA4SameTab(no || billNo));
      if (result === 'printed' || result === 'local') {
        toast.success('Receipt printed and cut');
      }
    } catch (e: any) {
      toast.error(e?.response?.data?.data?.error || e?.message || 'Thermal print failed');
    }
  };

  const shareWhatsApp = async () => {
    const no = (savedNo || editBillNo || '').trim();
    if (!no) {
      toast.warning('Save the bill first');
      return;
    }
    try {
      await openBillWhatsApp({
        billDisplay: no,
        customerName,
        customerPhone,
        payable: total,
      });
    } catch {
      toast.error('Could not share on WhatsApp');
    }
  };

  const cancelEditedBill = async () => {
    if (!editBillId) return;
    if (!cancelReason.trim()) {
      toast.warning('Enter a cancellation reason');
      return;
    }
    setCancelling(true);
    try {
      await adminApi.cancelBill(editBillId, cancelReason.trim());
      toast.success(`Bill ${editBillNo} cancelled`);
      navigate(routerPathNames.admin.monthlyBills);
    } catch (err: any) {
      toast.error(err?.response?.data?.data?.error || err?.message || 'Cancel failed');
    } finally {
      setCancelling(false);
    }
  };

  const onQtyKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    priceRef.current?.focus();
    priceRef.current?.select();
  };

  const onPriceKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    openPay();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      const k = e.key.toLowerCase();
      if (k === 'r') { e.preventDefault(); resetSale(); }
      else if (k === 's') { e.preventDefault(); openPay(); }
      else if (k === 'b') { e.preventDefault(); void saveBill(); }
      else if (k === 'p') { e.preventDefault(); void printBill(); }
      else if (k === 'c') { e.preventDefault(); closePay(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useEffect(() => {
    if (!a4Bill) return;
    document.body.classList.add('a4-print-open');
    const close = () => setA4Bill(null);
    window.addEventListener('afterprint', close);
    const t = window.setTimeout(() => window.print(), 300);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('afterprint', close);
      document.body.classList.remove('a4-print-open');
    };
  }, [a4Bill]);

  const unitName = (product?.unitName || '').trim();
  const unitLabel = unitName ? `Qty (${unitName})` : 'Qty';
  const rateLabel = unitName ? `Rate (per ${unitName.toLowerCase()})` : 'Rate';
  const dueWarning = needsCustomerForDue
    ? `Enter customer name for due ${money(dueAmt)}.`
    : dueAmt > 0.001
      ? `Due ${money(dueAmt)} → ${customerName.trim()}.`
      : undefined;

  const productOptions = useMemo(() => products, [products]);

  return (
    <div className="milk-shell">
      {editBillNo && (
        <div className="pos-banner pos-banner-edit milk-banner">
          Editing Sales Invoice #{editBillNo}
          <button className="pos-btn pos-btn-outline" type="button" onClick={() => navigate(routerPathNames.admin.monthlyBills)}>Back to bills</button>
        </div>
      )}
      <div className="milk-card">
        <div className="milk-head">
          <div>
            <p className="milk-kicker">Sale</p>
            <h2>Milk billing</h2>
            <p className="milk-sub">Customer, quantity, rate, then payment</p>
          </div>
          <button className="pos-btn pos-btn-outline" type="button" onClick={resetSale}>New</button>
        </div>
        <div className="milk-body">
          {!product && (
            <div className="milk-empty">Add milk and its rate in Product master first.</div>
          )}
          <section className="milk-section">
            <p className="milk-section-title">Customer</p>
            <div className="milk-grid">
              <div className="milk-fg">
                <span className="milk-lbl">Name</span>
                <input
                  ref={nameRef}
                  className="milk-inp"
                  value={customerName}
                  autoComplete="off"
                  placeholder="Shop / customer name"
                  onChange={(e) => {
                    setCustomerName(e.target.value);
                    setCustomerId(0);
                    setCustomerDue(0);
                    searchCustomers(e.target.value, undefined, 'name');
                  }}
                  onKeyDown={onCustomerKey('name')}
                />
                {customerSuggest('name')}
              </div>
              <div className="milk-fg">
                <span className="milk-lbl">Phone</span>
                <input
                  ref={phoneRef}
                  className="milk-inp"
                  value={customerPhone}
                  autoComplete="off"
                  placeholder="Phone number"
                  onChange={(e) => {
                    setCustomerPhone(e.target.value);
                    setCustomerId(0);
                    setCustomerDue(0);
                    searchCustomers(undefined, e.target.value, 'phone');
                  }}
                  onKeyDown={onCustomerKey('phone')}
                />
                {customerSuggest('phone')}
              </div>
            </div>
            {customerDue > 0.001 && (
              <p className="milk-note">Old due {rupee(customerDue)}</p>
            )}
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
                <input className="milk-inp" type="date" value={billDate} onChange={(e) => setBillDate(e.target.value)} />
              </div>
              <div className="milk-fg">
                <span className="milk-lbl">Time</span>
                <input className="milk-inp" type="time" value={billTime} onChange={(e) => setBillTime(e.target.value)} />
              </div>
            </div>
          </section>

          <section className="milk-section">
            <p className="milk-section-title">Milk</p>
            {productOptions.length > 1 ? (
              <div className="milk-fg milk-fg-full">
                <span className="milk-lbl">Product</span>
                <select className="milk-sel" value={productId} onChange={(e) => onProductChange(Number(e.target.value))}>
                  {productOptions.map((p) => (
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
                <span className="milk-lbl">{rateLabel}</span>
                <input
                  ref={priceRef}
                  className="milk-inp milk-inp-lg"
                  type="number"
                  min="0"
                  step="0.01"
                  value={price}
                  onChange={(e) => {
                    setPrice(e.target.value);
                    const next = Number(e.target.value);
                    if (product && Number.isFinite(next) && next >= 0) applyMrp(product.id, next);
                  }}
                  onBlur={() => {
                    if (product && price.trim() !== '') void persistMrp(product.id, product.batchId, priceVal);
                  }}
                  onKeyDown={onPriceKey}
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
              {(savedNo || editBillNo) && (
                <>
                  <button className="pos-btn pos-btn-outline" type="button" onClick={() => void printBill()}>Print</button>
                  {savedNo && (
                    <button className="pos-btn pos-btn-wa" type="button" onClick={() => void shareWhatsApp()}>
                      <i className="fab fa-whatsapp" /> WhatsApp
                    </button>
                  )}
                </>
              )}
              <button className={`pos-btn ${savedNo ? 'pos-btn-saved' : ''}`} type="button" onClick={openPay}>
                {savedNo ? 'Bill saved' : editBillId ? 'Update' : 'Pay'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {payOpen && (
        <MilkPayModal
          title={editBillId ? `Update Bill #${editBillNo}` : 'Payment'}
          payable={total}
          mode={mode}
          payType={payType}
          cashPaid={cashPaid}
          bankPaid={bankPaid}
          dueAmt={dueAmt}
          paidOver={paidOver}
          saving={saving}
          saved={!!savedNo}
          saveDisabled={needsCustomerForDue}
          saveLabel={editBillId ? 'Update bill' : 'Save bill'}
          savedLabel="Bill saved"
          warning={dueWarning}
          extra={(
            <>
              <div className="pos-save-row pos-bill-dt-row">
                <div className="pos-fg">
                  <span className="pos-lbl">Date</span>
                  <input className="pos-inp" type="date" value={billDate} onChange={(e) => setBillDate(e.target.value)} />
                </div>
                <div className="pos-fg">
                  <span className="pos-lbl">Time</span>
                  <input className="pos-inp" type="time" value={billTime} onChange={(e) => setBillTime(e.target.value)} />
                </div>
                <div className="pos-fg">
                  <span className="pos-lbl">Collect</span>
                  <select className="pos-inp" value={collectTime} onChange={(e) => setCollectTime(e.target.value as 'morning' | 'evening')}>
                    <option value="morning">Morning</option>
                    <option value="evening">Evening</option>
                  </select>
                </div>
              </div>
              {customerDue > 0.001 && (
                <p className="pos-save-inline pos-save-inline-warn pos-old-due">
                  Old due {rupee(customerDue)}
                  {dueAmt > 0.001 ? ` · After this bill ${rupee(customerDue + dueAmt)}` : ''}
                </p>
              )}
            </>
          )}
          extraActions={(
            <>
              {editBillId > 0 && (
                <button className="pos-btn pos-btn-danger" type="button" onClick={() => { setCancelReason(''); setCancelOpen(true); }}>
                  Cancel bill
                </button>
              )}
              <button className="pos-btn pos-btn-outline" type="button" onClick={() => void printBill()}>Print</button>
              {savedNo && (
                <button className="pos-btn pos-btn-wa" type="button" onClick={() => void shareWhatsApp()}>
                  <i className="fab fa-whatsapp" /> WhatsApp
                </button>
              )}
            </>
          )}
          onMode={(v) => { setMode(v); if (v === '1') setPayType('0'); else if (payType === '0') setPayType('1'); }}
          onPayType={setPayType}
          onCash={setCashPaid}
          onBank={setBankPaid}
          onClose={closePay}
          onSave={() => void saveBill()}
        />
      )}

      {cancelOpen && (
        <div className="pos-modal-back" onClick={() => !cancelling && setCancelOpen(false)}>
          <div className="pos-modal" style={{ width: 'min(460px, 100%)' }} onClick={(e) => e.stopPropagation()}>
            <div className="pos-modal-head">
              <h4>Cancel Bill #{editBillNo}</h4>
              <button className="pos-btn pos-btn-outline" type="button" disabled={cancelling} onClick={() => setCancelOpen(false)}>Close</button>
            </div>
            <div className="pos-fg">
              <span className="pos-lbl">Reason</span>
              <input
                className="pos-inp"
                value={cancelReason}
                placeholder="Reason for cancellation"
                onChange={(e) => setCancelReason(e.target.value)}
              />
            </div>
            <div className="pos-acts pos-acts-end" style={{ marginTop: 14 }}>
              <button className="pos-btn pos-btn-outline" type="button" disabled={cancelling} onClick={() => setCancelOpen(false)}>Back</button>
              <button className="pos-btn pos-btn-danger" type="button" disabled={cancelling} onClick={cancelEditedBill}>
                {cancelling ? 'Cancelling...' : 'Confirm Cancel'}
              </button>
            </div>
          </div>
        </div>
      )}

      {a4Bill && createPortal(
        <div className="a4-print-host">
          <div className="a4-print-bar no-print">
            <button className="go" type="button" onClick={() => window.print()}>Print</button>
            <button className="stop" type="button" onClick={() => setA4Bill(null)}>Close</button>
          </div>
          <A4Invoice bill={a4Bill} />
        </div>,
        document.body
      )}
    </div>
  );
};

export default BillingPage;
