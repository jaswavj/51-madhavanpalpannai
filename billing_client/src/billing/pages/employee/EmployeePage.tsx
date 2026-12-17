import React, { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import {
  employeeApi, employeeError, employeePage, Employee,
} from '../../../api/employee/employee-api-service';
import ListPagination, { DEFAULT_PAGE_SIZE } from '../../components/ListPagination';
import '../BillingPage.css';
import '../master/Master.css';
import './Employee.css';

const SALARY_TYPES = [
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
] as const;

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const money = (v?: number) =>
  Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const typeLabel = (type?: string) => {
  const found = SALARY_TYPES.find((t) => t.id === (type || '').toLowerCase());
  return found ? found.label : type || '—';
};

const empty = {
  id: 0,
  name: '',
  phone: '',
  address: '',
  salary: '',
  salaryType: 'monthly',
  joiningDate: today(),
  blockIt: false,
};

const EmployeePage: React.FC = () => {
  const [rows, setRows] = useState<Employee[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [form, setForm] = useState(empty);
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  const refresh = async (p = page) => {
    try {
      const pg = employeePage<Employee>(await employeeApi.list(p, DEFAULT_PAGE_SIZE, search.trim() || undefined));
      setRows(pg.items);
      setTotal(pg.total);
    } catch (err) {
      toast.error(employeeError(err, 'Could not load employees'));
    }
  };

  useEffect(() => {
    setPage(0);
  }, [search]);

  useEffect(() => {
    refresh(page);
  }, [page, search]);

  const openAdd = () => {
    setForm({ ...empty, joiningDate: today() });
    setOpen(true);
  };

  const openEdit = (row: Employee) => {
    setForm({
      id: row.id,
      name: row.name || '',
      phone: row.phone || '',
      address: row.address || '',
      salary: row.salary != null ? String(row.salary) : '',
      salaryType: (row.salaryType || 'monthly').toLowerCase(),
      joiningDate: (row.joiningDate || '').slice(0, 10) || today(),
      blockIt: false,
    });
    setOpen(true);
  };

  const close = () => {
    setOpen(false);
    setForm(empty);
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.warning('Employee name is required');
      return;
    }
    const salary = parseFloat(form.salary);
    if (!Number.isFinite(salary) || salary < 0) {
      toast.warning('Enter a valid salary amount');
      return;
    }
    if (!form.joiningDate) {
      toast.warning('Joining date is required');
      return;
    }
    setBusy(true);
    try {
      if (form.id && form.blockIt) {
        await employeeApi.block(form.id);
        toast.info('Employee blocked');
      } else {
        await employeeApi.save({
          id: form.id || undefined,
          name: form.name.trim(),
          phone: form.phone.trim(),
          address: form.address.trim(),
          salary,
          salaryType: form.salaryType,
          joiningDate: form.joiningDate,
        });
        toast.success(form.id ? 'Employee updated' : 'Employee added');
      }
      close();
      await refresh();
    } catch (err) {
      toast.error(employeeError(err, 'Save failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mst-page prd-page emp-page">
      <div className="prd-head no-print">
        <div>
          <h2 className="mst-title" style={{ margin: 0 }}>
            <i className="fas fa-user-plus" /> Add Employee
          </h2>
          <div className="mst-note">{total} employee{total === 1 ? '' : 's'}</div>
        </div>
        <div className="prd-head-actions">
          <div className="mst-search prd-search">
            <i className="fas fa-search" />
            <input
              className="mst-inp"
              placeholder="Search name or phone..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <button className="mst-btn mst-btn-primary" type="button" onClick={openAdd}>
            <i className="fas fa-plus" /> Add Employee
          </button>
        </div>
      </div>

      <div className="mst-card emp-desktop">
        <div className="mst-table-wrap prd-table-wrap">
          <table className="mst-table">
            <thead>
              <tr>
                <th style={{ width: 52 }}>#</th>
                <th>Name</th>
                <th style={{ width: 140 }}>Phone</th>
                <th>Address</th>
                <th style={{ width: 110 }}>Type</th>
                <th style={{ width: 120 }}>Salary</th>
                <th style={{ width: 120 }}>Joined</th>
                <th style={{ width: 72 }}></th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="mst-empty">
                    <div className="prd-empty">
                      No employees yet.
                      <div style={{ marginTop: 12 }}>
                        <button className="mst-btn mst-btn-primary" type="button" onClick={openAdd}>
                          <i className="fas fa-plus" /> Add Employee
                        </button>
                      </div>
                    </div>
                  </td>
                </tr>
              )}
              {rows.map((row, i) => (
                <tr key={row.id} className="mst-click-row" onClick={() => openEdit(row)}>
                  <td>{page * DEFAULT_PAGE_SIZE + i + 1}</td>
                  <td><strong>{row.name}</strong></td>
                  <td>{row.phone || '—'}</td>
                  <td>{row.address || '—'}</td>
                  <td>{typeLabel(row.salaryType)}</td>
                  <td>₹ {money(row.salary)}</td>
                  <td>{(row.joiningDate || '').slice(0, 10) || '—'}</td>
                  <td>
                    <button className="mst-icon-btn" type="button" title="Edit" onClick={(e) => { e.stopPropagation(); openEdit(row); }}>
                      <i className="fas fa-pen" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ListPagination page={page} size={DEFAULT_PAGE_SIZE} total={total} onChange={setPage} />
      </div>

      <div className="emp-mobile">
        {rows.length === 0 && (
          <div className="bl-empty">
            <i className="fas fa-user-plus" />
            <strong>No employees yet</strong>
            Add staff to start tracking salary and advances.
            <div style={{ marginTop: 12 }}>
              <button className="mst-btn mst-btn-primary" type="button" onClick={openAdd}>
                <i className="fas fa-plus" /> Add Employee
              </button>
            </div>
          </div>
        )}
        {rows.map((row) => (
          <button key={row.id} type="button" className="emp-card" onClick={() => openEdit(row)}>
            <div className="emp-card-top">
              <div>
                <h3>{row.name}</h3>
                <p>{row.phone || 'No phone'} · Joined {(row.joiningDate || '').slice(0, 10) || '—'}</p>
              </div>
              <div className="emp-card-sal">
                ₹ {money(row.salary)}
                <small>{typeLabel(row.salaryType)}</small>
              </div>
            </div>
            {row.address ? <p className="emp-card-addr">{row.address}</p> : null}
          </button>
        ))}
        {rows.length > 0 && (
          <ListPagination page={page} size={DEFAULT_PAGE_SIZE} total={total} onChange={setPage} />
        )}
      </div>

      {open && (
        <div className="pos-modal-back" onClick={() => { if (!busy) close(); }}>
          <div className="pos-modal prd-modal" onClick={(e) => e.stopPropagation()}>
            <div className="pos-modal-head">
              <h4>{form.id ? 'Edit Employee' : 'Add Employee'}</h4>
              <button className="mst-btn mst-btn-outline" type="button" disabled={busy} onClick={close}>Close</button>
            </div>
            <form className="mst-form" onSubmit={onSubmit}>
              <div className="mst-fg span-2">
                <label>Name <span className="req">*</span></label>
                <input className="mst-inp" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus />
              </div>
              <div className="mst-fg">
                <label>Phone number</label>
                <input className="mst-inp" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
              <div className="mst-fg">
                <label>Joining date <span className="req">*</span></label>
                <input className="mst-inp" type="date" value={form.joiningDate} onChange={(e) => setForm({ ...form, joiningDate: e.target.value })} />
              </div>
              <div className="mst-fg">
                <label>Salary (₹) <span className="req">*</span></label>
                <input
                  className="mst-inp"
                  inputMode="decimal"
                  value={form.salary}
                  onChange={(e) => setForm({ ...form, salary: e.target.value })}
                  placeholder="0.00"
                />
              </div>
              <div className="mst-fg">
                <label>Salary type <span className="req">*</span></label>
                <select className="mst-sel" value={form.salaryType} onChange={(e) => setForm({ ...form, salaryType: e.target.value })}>
                  {SALARY_TYPES.map((t) => (
                    <option key={t.id} value={t.id}>{t.label}</option>
                  ))}
                </select>
              </div>
              <div className="mst-fg span-2">
                <label>Address</label>
                <textarea className="mst-area" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
              </div>
              {form.id > 0 && (
                <label className="mst-block mst-check span-2">
                  <input type="checkbox" checked={form.blockIt} onChange={(e) => setForm({ ...form, blockIt: e.target.checked })} />
                  Block this employee
                </label>
              )}
              <div className="mst-actions">
                <button className="mst-btn mst-btn-primary" disabled={busy} type="submit">
                  {form.id ? 'Update' : 'Add Employee'}
                </button>
                <button className="mst-btn mst-btn-outline" type="button" disabled={busy} onClick={close}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default EmployeePage;
