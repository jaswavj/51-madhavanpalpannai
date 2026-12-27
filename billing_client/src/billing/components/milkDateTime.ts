const pad2 = (n: number) => String(n).padStart(2, '0');

export const localDate = (d = new Date()) =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

export const localTime = (d = new Date()) =>
  `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;

export const toTimeInput = (value?: string) => {
  const t = (value || '').trim();
  if (/^\d{2}:\d{2}/.test(t)) return t.slice(0, 5);
  return localTime();
};

export const toSqlTime = (hhmm: string) => {
  const t = (hhmm || '').trim();
  if (/^\d{2}:\d{2}:\d{2}$/.test(t)) return t;
  if (/^\d{2}:\d{2}$/.test(t)) return `${t}:00`;
  return `${localTime()}:00`;
};
