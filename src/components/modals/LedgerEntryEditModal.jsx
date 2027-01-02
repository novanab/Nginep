import { Icons } from '../Icons';
import { EXPENSE_CATEGORIES, LEDGER_CATEGORIES, formatThousandsId } from '../../lib/moneyInput';

const LOCKED_EDIT_CATEGORIES = new Set(['sewa', 'gaji']);

export default function LedgerEntryEditModal({
  entry,
  onClose,
  form,
  setForm,
  onSubmit,
  saving,
  isPropertyFrozen = false,
}) {
  if (!entry) return null;

  const originalCategory = String(entry.category || '').toLowerCase();
  const isCategoryLocked = LOCKED_EDIT_CATEGORIES.has(originalCategory);
  const isFormDisabled = saving || isPropertyFrozen;
  const options = isCategoryLocked
    ? LEDGER_CATEGORIES.filter((c) => c.value === originalCategory)
    : EXPENSE_CATEGORIES;

  const handleFormSubmit = (e) => {
    e.preventDefault();
    if (isPropertyFrozen) return;
    onSubmit(e);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-3"
      onClick={onClose}
    >
      <form
        onSubmit={handleFormSubmit}
        className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 p-4 space-y-3 safe-bottom"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-[15px] font-bold text-slate-900">Edit Transaksi</h3>
            <p className="text-xs text-slate-500">
              {isPropertyFrozen
                ? 'Unit sedang dibekukan (nonaktif). Perubahan transaksi dikunci.'
                : isCategoryLocked
                  ? `Kategori ${originalCategory} dikunci agar tidak tercampur dengan kas lain`
                  : 'Perubahan akan mencantumkan jejak waktu edit'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <Icons.X size={18} />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <input
            required
            disabled={isFormDisabled}
            type="text"
            inputMode="numeric"
            value={form.amount}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, amount: formatThousandsId(e.target.value) }))
            }
            placeholder="Nominal (Rp)"
            className="border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px] tabular-nums disabled:opacity-60 disabled:cursor-not-allowed"
          />
          <input
            required
            disabled={isFormDisabled}
            type="date"
            value={form.date}
            onChange={(e) => setForm((prev) => ({ ...prev, date: e.target.value }))}
            className="border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px] disabled:opacity-60 disabled:cursor-not-allowed"
          />
        </div>

        <select
          value={form.category}
          disabled={isCategoryLocked || isFormDisabled}
          onChange={(e) => setForm((prev) => ({ ...prev, category: e.target.value }))}
          className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px] disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {options.map((cat) => (
            <option key={cat.value} value={cat.value}>
              {cat.label}
            </option>
          ))}
        </select>

        <input
          disabled={isFormDisabled}
          value={form.notes}
          onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
          placeholder="Catatan transaksi"
          className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px] disabled:opacity-60 disabled:cursor-not-allowed"
        />

        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-3 rounded-xl border border-slate-200 text-[14px] font-bold text-slate-700"
          >
            Tutup
          </button>
          <button
            type="submit"
            disabled={isFormDisabled}
            className="flex-1 py-3 rounded-xl bg-slate-900 text-white text-[14px] font-bold disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isPropertyFrozen ? 'Terkunci' : saving ? 'Menyimpan...' : 'Simpan'}
          </button>
        </div>
      </form>
    </div>
  );
}