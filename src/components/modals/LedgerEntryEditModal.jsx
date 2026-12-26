// src/components/modals/LedgerEntryEditModal.jsx
import { Icons } from '../Icons';

export default function LedgerEntryEditModal({ entry, onClose, form, setForm, onSubmit, saving }) {
  if (!entry) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-3">
      <form
        onSubmit={onSubmit}
        className="w-full sm:max-w-md bg-white rounded-3xl p-5 safe-bottom shadow-2xl space-y-3"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">Edit Transaksi</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-slate-100 text-slate-600"
          >
            <Icons.X size={18} />
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <input
            type="number"
            required
            min="1"
            value={form.amount}
            onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))}
            className="border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
          />
          <input
            type="date"
            required
            value={form.date}
            onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))}
            className="border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
          />
        </div>
        <input
          value={form.category}
          onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
          placeholder="Kategori"
          className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
        />
        <input
          value={form.notes}
          onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
          placeholder="Catatan"
          className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
        />
        <button
          type="submit"
          disabled={saving}
          className="w-full bg-slate-900 text-white rounded-xl py-3 text-[15px] font-bold disabled:opacity-60"
        >
          {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
        </button>
      </form>
    </div>
  );
}