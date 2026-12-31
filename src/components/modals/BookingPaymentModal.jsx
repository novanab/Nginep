import { useEffect, useState } from 'react';
import { Icons } from '../Icons';
import { formatDate, formatRupiah } from '../../lib/formatters';

export default function BookingPaymentModal({
  booking,
  onClose,
  payments = [],
  totalPaid = 0,
  remaining = 0,
  form,
  setForm,
  onSubmit,
  saving = false,
}) {
  const [manualKind, setManualKind] = useState(false);

  const isAirbnbScheme = booking?.payment_scheme === 'airbnb_payout';
  const expectedKind = isAirbnbScheme ? 'payout' : 'rent';

  useEffect(() => {
    setManualKind(false);
    if (!booking) return;
    if (form?.kind !== expectedKind && form?.kind !== 'deposit') {
      setForm((prev) => ({ ...prev, kind: expectedKind }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [booking?.id, expectedKind]);

  if (!booking) return null;

  const isAirbnbPending =
    isAirbnbScheme && booking.payment_status === 'pending_payout';
  const totalAmount = Number(booking.total_amount || 0);
  const safeRemaining = Math.max(0, Number(remaining || 0));
  const isSettled = totalAmount > 0 && safeRemaining === 0 && !isAirbnbPending;
  const numericAmount = Number(form?.amount || 0);
  const activeKind = manualKind ? form?.kind || expectedKind : form?.kind === 'deposit' ? 'deposit' : expectedKind;
  const isRentOrPayout = activeKind === 'rent' || activeKind === 'payout';
  const isOverpaying = isRentOrPayout && numericAmount > 0 && numericAmount > safeRemaining;
  const isBlockedSettled = isRentOrPayout && isSettled && numericAmount > 0;

  const kindLabel =
    activeKind === 'payout'
      ? 'Payout Airbnb / OTA'
      : activeKind === 'deposit'
        ? 'Deposit (Jaminan)'
        : 'Sewa / Termin';

  const handleFormSubmit = (e) => {
    e.preventDefault();
    if (isOverpaying || isBlockedSettled) return;
    onSubmit(e);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 max-h-[85dvh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-[15px] font-bold text-slate-900 truncate">
              {isAirbnbPending ? 'Konfirmasi Payout Airbnb' : 'Catat Pembayaran'}
            </h3>
            <p className="text-xs text-slate-500 truncate">
              {booking.guest_name} • Total {formatRupiah(totalAmount)}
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

        <form onSubmit={handleFormSubmit} className="p-4 space-y-3.5 overflow-y-auto flex-1">
          <div className="grid grid-cols-2 gap-2.5 text-center">
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200/70 p-3">
              <div className="text-[11px] font-semibold text-emerald-700">Sudah Masuk</div>
              <div className="text-sm font-extrabold text-emerald-800 mt-0.5 tabular-nums">
                {formatRupiah(totalPaid)}
              </div>
            </div>
            <div className="rounded-2xl bg-amber-50 border border-amber-200/70 p-3">
              <div className="text-[11px] font-semibold text-amber-700">Sisa Tagihan</div>
              <div className="text-sm font-extrabold text-amber-800 mt-0.5 tabular-nums">
                {formatRupiah(safeRemaining)}
              </div>
            </div>
          </div>

          {isSettled && (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-800">
              Tagihan sewa reservasi ini sudah <b>Lunas</b>. Jika ingin mencatat jaminan terpisah,
              pilih jenis <b>Deposit (Jaminan)</b> lewat tombol <b>Ubah jenis manual</b>.
            </div>
          )}

          <div className="space-y-2.5">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-xs font-bold text-slate-600">Jenis</label>
                <button
                  type="button"
                  onClick={() => setManualKind((prev) => !prev)}
                  className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700"
                >
                  {manualKind ? 'Kunci otomatis' : 'Ubah jenis manual'}
                </button>
              </div>

              {!manualKind ? (
                <div className="w-full border border-slate-200 bg-slate-100 rounded-xl px-3.5 py-2.5 text-[14px] font-semibold text-slate-700 flex items-center justify-between gap-2">
                  <span>{kindLabel}</span>
                  <span className="text-[11px] font-medium text-slate-500">
                    Otomatis dari reservasi
                  </span>
                </div>
              ) : (
                <select
                  value={form.kind}
                  onChange={(e) => setForm((prev) => ({ ...prev, kind: e.target.value }))}
                  className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-2.5 text-[14px]"
                >
                  <option value="rent">Sewa / Termin</option>
                  <option value="payout">Payout Airbnb / OTA</option>
                  <option value="deposit">Deposit (Jaminan)</option>
                </select>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Nominal (Rp)</label>
              <input
                type="number"
                required
                min="1"
                value={form.amount}
                onChange={(e) => setForm((prev) => ({ ...prev, amount: e.target.value }))}
                placeholder={
                  isRentOrPayout && safeRemaining > 0
                    ? `Maksimal sisa: ${safeRemaining}`
                    : 'Contoh: 500000'
                }
                className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-2.5 text-[15px] font-semibold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Tanggal Terima</label>
              <input
                type="date"
                required
                value={form.paidAt}
                onChange={(e) => setForm((prev) => ({ ...prev, paidAt: e.target.value }))}
                className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-2.5 text-[14px]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Catatan</label>
              <input
                type="text"
                value={form.label}
                onChange={(e) => setForm((prev) => ({ ...prev, label: e.target.value }))}
                placeholder={
                  isAirbnbPending ? 'Payout Airbnb H+1' : 'Mis. Termin 2 transfer BCA / Pelunasan'
                }
                className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-2.5 text-[14px]"
              />
            </div>
          </div>

          {isOverpaying && (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3 space-y-1 text-xs text-rose-900">
              <div className="font-bold">
                Nominal melebihi sisa tagihan ({formatRupiah(numericAmount - safeRemaining)}).
              </div>
              <p className="text-rose-800">
                Mohon periksa kembali input Anda. Jika tagihan sebenarnya memang lebih besar,
                <b> perbarui rate / total tagihan reservasi</b> terlebih dahulu sebelum mencatat
                pembayaran ini.
              </p>
            </div>
          )}

          {payments.length > 0 && (
            <div className="pt-2 border-t border-slate-100 space-y-2">
              <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Riwayat Pembayaran Tamu
              </div>
              <ul className="divide-y divide-slate-100 text-[13px]">
                {payments.map((p) => (
                  <li key={p.id} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-800 truncate">
                        {p.label || (p.kind === 'deposit' ? 'Deposit' : 'Pembayaran Sewa')}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {p.status === 'paid'
                          ? `Diterima ${formatDate(p.paid_at)}`
                          : `Menunggu ${p.due_date ? formatDate(p.due_date) : ''}`}
                      </div>
                    </div>
                    <span
                      className={`font-bold tabular-nums shrink-0 ${
                        p.status === 'paid' ? 'text-emerald-600' : 'text-amber-600'
                      }`}
                    >
                      {formatRupiah(p.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="pt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-xl border border-slate-200 text-[14px] font-bold text-slate-700"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || isOverpaying || isBlockedSettled}
              className="flex-1 py-2.5 rounded-xl bg-slate-900 text-white text-[14px] font-bold disabled:opacity-50"
            >
              {saving ? 'Menyimpan...' : isAirbnbPending ? 'Konfirmasi Cair' : 'Simpan Bayar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}