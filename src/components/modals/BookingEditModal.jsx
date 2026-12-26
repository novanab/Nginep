// src/components/modals/BookingEditModal.jsx
import { Icons } from '../Icons';
import { formatDate } from '../../lib/formatters';

export default function BookingEditModal({
  booking,
  onClose,
  form,
  setForm,
  onOpenDatePicker,
  onSubmit,
  saving,
}) {
  if (!booking) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-3">
      <form
        onSubmit={onSubmit}
        className="w-full sm:max-w-md bg-white rounded-3xl p-5 safe-bottom shadow-2xl space-y-3"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">Edit Jadwal Reservasi</h3>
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
            required
            value={form.guestName}
            onChange={(e) => setForm((p) => ({ ...p, guestName: e.target.value }))}
            placeholder="Nama tamu / penghuni"
            className="border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
          />
          <input
            value={form.guestPhone}
            onChange={(e) => setForm((p) => ({ ...p, guestPhone: e.target.value }))}
            placeholder="No. HP / WA"
            className="border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
          />
        </div>
        <button
          type="button"
          onClick={onOpenDatePicker}
          className="w-full rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3.5 py-3 text-left transition flex items-center justify-between"
        >
          <div className="text-[15px] font-semibold text-slate-800">
            {form.checkIn && form.checkOut
              ? `${formatDate(form.checkIn)} – ${formatDate(form.checkOut)}`
              : 'Pilih rentang tanggal'}
          </div>
          <Icons.Calendar size={18} className="text-slate-500" />
        </button>
        <select
          value={form.status}
          onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
          className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
        >
          <option value="confirmed">confirmed</option>
          <option value="checked_in">checked_in</option>
          <option value="checked_out">checked_out</option>
          <option value="cancelled">cancelled</option>
        </select>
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