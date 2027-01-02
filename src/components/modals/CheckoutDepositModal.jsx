import { useEffect, useMemo, useState } from 'react';
import { formatDate, formatRupiah } from '../../lib/formatters';
import { formatThousandsId, parseDigitsToNumber } from '../../lib/moneyInput';
import { Icons } from '../Icons';

const DEDUCTION_CATEGORIES = [
  { value: 'maintenance', label: 'Kerusakan / Perbaikan' },
  { value: 'cleaning', label: 'Pembersihan Tambahan' },
  { value: 'laundry', label: 'Laundry / Linen' },
  { value: 'listrik', label: 'Tagihan Listrik' },
  { value: 'air', label: 'Tagihan Air' },
  { value: 'lainnya', label: 'Lainnya' },
];

export default function CheckoutDepositModal({
  booking,
  onClose,
  onSubmit,
  saving = false,
}) {
  const depositAmount = useMemo(
    () => Math.max(0, Number(booking?.deposit_amount || 0)),
    [booking]
  );

  const [actionType, setActionType] = useState('refund');
  const [deductionInput, setDeductionInput] = useState('');
  const [deductionCategory, setDeductionCategory] = useState('maintenance');
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!booking) return;
    setActionType('refund');
    setDeductionInput('');
    setDeductionCategory('maintenance');
    setNotes('');
    setErrorMsg('');
  }, [booking]);

  const deductionAmount = useMemo(() => {
    if (actionType === 'forfeit') return depositAmount;
    if (actionType === 'refund') return 0;
    return Math.max(0, parseDigitsToNumber(deductionInput));
  }, [actionType, depositAmount, deductionInput]);

  const refundAmount = useMemo(() => {
    if (actionType === 'refund') return depositAmount;
    if (actionType === 'forfeit') return 0;
    return Math.max(0, depositAmount - deductionAmount);
  }, [actionType, depositAmount, deductionAmount]);

  if (!booking) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (saving) return;

    if (actionType === 'partial' && deductionAmount > depositAmount) {
      setErrorMsg(`Potongan tidak boleh melebihi deposit (${formatRupiah(depositAmount)}).`);
      return;
    }

    const depositStatus =
      actionType === 'refund'
        ? 'refunded'
        : actionType === 'forfeit'
          ? 'forfeited'
          : refundAmount > 0
            ? 'partially_refunded'
            : 'forfeited';

    setErrorMsg('');
    onSubmit?.({
      booking,
      actionType,
      depositAmount,
      refundAmount,
      deductionAmount,
      deductionCategory,
      depositStatus,
      notes: notes.trim(),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-3"
      onClick={() => !saving && onClose?.()}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden safe-bottom"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-[15px] font-bold text-slate-900 truncate">
              Check-Out & Penyelesaian Deposit
            </h3>
            <p className="text-xs text-slate-500 truncate">
              {booking.guest_name} • {formatDate(booking.check_in)} → {formatDate(booking.check_out)}
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() => onClose?.()}
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 disabled:opacity-50"
          >
            <Icons.X size={18} />
          </button>
        </div>

        <div className="p-4 space-y-3.5 text-[14px]">
          <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3 flex items-center justify-between">
            <span className="text-slate-600 font-medium">Deposit ditahan</span>
            <span className="text-base font-extrabold text-slate-900 tabular-nums">
              {formatRupiah(depositAmount)}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'refund', label: 'Refund Penuh' },
              { id: 'partial', label: 'Potong Sebagian' },
              { id: 'forfeit', label: 'Hangus' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={saving}
                onClick={() => {
                  setActionType(opt.id);
                  setErrorMsg('');
                }}
                className={`py-2.5 px-2 rounded-xl text-xs font-bold border transition ${
                  actionType === opt.id
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {actionType === 'partial' && (
            <div className="space-y-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Nominal potongan deposit
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  disabled={saving}
                  value={deductionInput}
                  onChange={(e) => setDeductionInput(formatThousandsId(e.target.value))}
                  placeholder="0"
                  className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-2.5 text-[15px] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Kategori potongan
                </label>
                <select
                  disabled={saving}
                  value={deductionCategory}
                  onChange={(e) => setDeductionCategory(e.target.value)}
                  className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-2.5 text-[14px]"
                >
                  {DEDUCTION_CATEGORIES.map((cat) => (
                    <option key={cat.value} value={cat.value}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-slate-100 bg-slate-50/60 p-3 space-y-1 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-600">Dikembalikan ke tamu</span>
              <strong className="text-emerald-700 tabular-nums">{formatRupiah(refundAmount)}</strong>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600">Potongan / hangus</span>
              <strong className="text-rose-700 tabular-nums">{formatRupiah(deductionAmount)}</strong>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Catatan (opsional)
            </label>
            <input
              type="text"
              disabled={saving}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: cek kondisi kamar OK"
              className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-2.5 text-[14px]"
            />
          </div>

          {errorMsg && (
            <div className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
              {errorMsg}
            </div>
          )}
        </div>

        <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/70 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => onClose?.()}
            className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-[13px] font-bold text-slate-700 disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2.5 rounded-xl bg-slate-900 text-white text-[13px] font-bold disabled:opacity-50"
          >
            {saving ? 'Menyimpan...' : 'Simpan & Check-out'}
          </button>
        </div>
      </form>
    </div>
  );
}