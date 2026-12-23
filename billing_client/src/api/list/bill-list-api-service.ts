import HttpClientWrapper from '../http-client-wrapper';
import { pageQuery } from '../page-query';
import { normalizePage, PageResult } from '../../billing/components/ListPagination';

export type BillListRow = {
  id: number;
  billNo: string;
  prno?: string;
  partyName: string;
  date: string;
  time?: string;
  invoiceDate?: string;
  collectTime?: string;
  qty: number;
  amount: number;
  total: number;
};

export type BillListSummary = {
  bills: number;
  qty: number;
  amount: number;
  total: number;
};

export type BillListPage = PageResult<BillListRow> & {
  summary?: BillListSummary;
};

export class BillListApiService {
  private http = new HttpClientWrapper();

  sales = (from: string, to: string, q = '', collectTime = '', page = 0, size = 25) =>
    this.http.get(`/v1/list/sales?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&${pageQuery(page, size, { q, collectTime })}`);

  purchases = (from: string, to: string, q = '', collectTime = '', page = 0, size = 25) =>
    this.http.get(`/v1/list/purchases?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&${pageQuery(page, size, { q, collectTime })}`);
}

export const billListApi = new BillListApiService();

export const billListData = <T>(res: any): T => {
  if (!res?.success) throw new Error(res?.data?.error || 'Request failed');
  return res.data as T;
};

export const billListPage = (res: any): BillListPage => {
  const data = billListData<BillListPage>(res);
  return { ...normalizePage<BillListRow>(data), summary: data.summary };
};

export const billListError = (err: any, fallback: string) =>
  err?.response?.data?.data?.error || err?.message || fallback;
