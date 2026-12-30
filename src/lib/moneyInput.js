export const LEDGER_CATEGORIES = [
  { value: 'sewa', label: 'Sewa' },
  { value: 'listrik', label: 'Listrik' },
  { value: 'air', label: 'Air' },
  { value: 'internet', label: 'Internet' },
  { value: 'cleaning', label: 'Cleaning' },
  { value: 'laundry', label: 'Laundry' },
  { value: 'maintenance', label: 'Maintenance' },
  { value: 'snack', label: 'Snack' },
  { value: 'gaji', label: 'Gaji' },
  { value: 'lainnya', label: 'Lainnya' },
];

export const LEDGER_CATEGORY_VALUES = new Set(LEDGER_CATEGORIES.map((c) => c.value));

export const EXPENSE_CATEGORIES = LEDGER_CATEGORIES.filter(
  (c) => c.value !== 'sewa' && c.value !== 'gaji'
);

export function formatThousandsId(rawValue) {
  const digits = String(rawValue ?? '').replace(/\D/g, '');
  if (!digits) return '';
  return Number(digits).toLocaleString('id-ID');
}

export function parseDigitsToNumber(rawValue) {
  const digits = String(rawValue ?? '').replace(/\D/g, '');
  return digits ? Number(digits) : 0;
}