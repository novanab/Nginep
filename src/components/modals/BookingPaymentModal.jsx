import { useEffect, useState } from 'react';
import { Icons } from '../Icons';
import { formatDate, formatRupiah } from '../../lib/formatters';
import { formatThousandsId, parseDigitsToNumber } from '../../lib/moneyInput';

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
  const [confirmOverpay, setConfirmOverpay] = useState(false);

  useEffect(() => {
    setConfirmOverpay(false);
  }, [booking?.id, form?.kind, form?.amount]);

  if (!booking) return null;

  const isAirbnbPending =
    booking.payment_scheme === 'airbnb_payout' && booking.payment_status === 'pending_payout';
  const amountNum = parseDigitsToNumber(form.amount);
  const isRentOrPayout = form.kind === 'rent' || form.kind === 'payout';
  const isOverpaying = isRentOrPayout && amountNum > remaining;
  const overpayAmount = Math.max(0, amountNum - remaining);
  const hasValidPaidAt = Boolean(String(form?.paidAt || '').trim());
  const canSubmit = !saving && amountNum > 0 && hasValidPaidAt && (!isOverpaying || confirmOverpay);

  const handleFormSubmit = (e) => {
    e.preventDefault();
    if (!canSubmit) return;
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
              {booking.guest_name} • Total {formatRupiah(booking.total_amount)}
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
                {formatRupiah(Math.max(0, remaining))}
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Jenis</label>
              <select
                value={form.kind}
                onChange={(e) => setForm((prev) => ({ ...prev, kind: e.target.value }))}
                className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-2.5 text-[14px]"
              >
                <option value="rent">Sewa / Termin</option>
                <option value="payout">Payout Airbnb / OTA</option>
                <option value="deposit">Deposit (Jaminan)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Nominal (Rp)</label>
              <input
                type="text"
                inputMode="numeric"
                required
                value={form.amount}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, amount: formatThousandsId(e.target.value) }))
                }
                placeholder={remaining > 0 ? `Sisa ${formatThousandsId(remaining)}` : 'Contoh: 500.000'}
                className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-2.5 text-[15px] font-semibold tabular-nums"
              />
            </div>

            {isOverpaying && (
              <div className="rounded-2xl bg-amber-50 border border-amber-300 p-3 space-y-2 text-[12px] text-amber-900">
                <div className="font-bold">
                  Nominal melebihi sisa tagihan sebesar {formatRupiah(overpayAmount)}.
                </div>
                <p className="text-amber-800">
                  Jika ini tagihan yang sudah lunas, hindari input ganda agar Saldo Bersih tidak
                  membengkak.
                </p>
                <label className="flex items-start gap-2 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmOverpay}
                    onChange={(e) => setConfirmOverpay(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>Saya yakin ingin mencatat kelebihan bayar / penyesuaian ini</span>
                </label>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Tanggal Terima</label>
              <input
                type="date"
                required
                value={form.paidAt || ''}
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
              disabled={!canSubmit}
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