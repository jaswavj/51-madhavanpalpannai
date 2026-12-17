import HttpClientWrapper from '../http-client-wrapper';
import { pageQuery } from '../page-query';
import { normalizePage, PageResult } from '../../billing/components/ListPagination';

export type Employee = {
  id: number;
  name: string;
  phone: string;
  address: string;
  salary: number;
  salaryType: string;
  joiningDate: string;
  isActive?: number;
};

export type SalaryRow = Employee & {
  leaveDeduction: number;
  notes: string;
  advances: number;
  paid: number;
  recovered: number;
  outstandingAdvance: number;
  payable: number;
};

export type SalarySummary = {
  employees: number;
  salary: number;
  leaveDeduction: number;
  advances: number;
  paid: number;
  outstandingAdvance: number;
  payable: number;
};

export type SalaryListData = {
  items: SalaryRow[];
  summary: SalarySummary;
};

export type SalaryReportRow = {
  id: number;
  employeeName: string;
  phone: string;
  type: string;
  amount: number;
  advanceUsed: number;
  leaveDeduction: number;
  notes: string;
  date: string;
  periodFrom: string;
  periodTo: string;
  userName: string;
};

export type SalaryReportSummary = {
  entries: number;
  paid: number;
  advances: number;
  leaveDeduction: number;
  advanceUsed: number;
};

export type SalaryLedgerRow = {
  id: number;
  type: string;
  amount: number;
  advanceUsed: number;
  leaveDeduction: number;
  notes: string;
  date: string;
  periodFrom: string;
  periodTo: string;
  userName: string;
};

export class EmployeeApiService {
  private http = new HttpClientWrapper();

  list = (page = 0, size = 25, q?: string) =>
    this.http.get(`/v1/employees?${pageQuery(page, size, { q })}`);

  save = (payload: {
    id?: number;
    name: string;
    phone: string;
    address: string;
    salary: number;
    salaryType: string;
    joiningDate: string;
  }) => this.http.post('/v1/employees', payload);

  block = (id: number) => this.http.post(`/v1/employees/${id}/block`, {});

  salaryList = (from: string, to: string, type?: string) => {
    const params = new URLSearchParams({ from, to });
    if (type) params.set('type', type);
    return this.http.get(`/v1/employees/salary?${params}`);
  };

  ledger = (id: number) => this.http.get(`/v1/employees/${id}/ledger`);

  report = (from: string, to: string, q = '', page = 0, size = 25) =>
    this.http.get(`/v1/employees/salary/report?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&${pageQuery(page, size, { q })}`);

  advance = (payload: { employeeId: number; amount: number; date: string; notes?: string }) =>
    this.http.post('/v1/employees/advance', payload);

  pay = (payload: {
    employeeId: number;
    amount: number;
    leaveDeduction?: number;
    useAdvance: boolean;
    date: string;
    notes?: string;
    periodFrom: string;
    periodTo: string;
  }) => this.http.post('/v1/employees/pay', payload);
}

export const employeeApi = new EmployeeApiService();

export const employeeData = <T>(res: any): T => {
  if (!res?.success) throw new Error(res?.data?.error || 'Request failed');
  return res.data as T;
};

export const employeePage = <T>(res: any): PageResult<T> =>
  normalizePage(employeeData<T[] | PageResult<T>>(res));

export const salaryReportPage = (res: any) => {
  const data = employeeData<PageResult<SalaryReportRow> & { summary?: SalaryReportSummary }>(res);
  return { ...normalizePage<SalaryReportRow>(data), summary: data.summary };
};

export const employeeError = (err: any, fallback: string) =>
  err?.response?.data?.data?.error || err?.message || fallback;
