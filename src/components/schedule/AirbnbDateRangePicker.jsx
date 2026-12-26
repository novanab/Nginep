import { useEffect, useMemo, useState } from 'react';
import { Icons } from '../Icons';
import { diffNights, formatRupiah, formatShortDateId, toIsoDate } from '../../lib/formatters';

export default function AirbnbDateRangePicker({
  open,
  onClose,
  checkIn,
  checkOut,
  onSave,
  bookedRanges = [],
  baseRate = 0,
  isKost = false,
}) {
  const [draftIn, setDraftIn] = useState(checkIn || '');
  const [draftOut, setDraftOut] = useState(checkOut || '');
  const [rangeError, setRangeError] = useState('');

  useEffect(() => {
    if (open) {
      setDraftIn(checkIn || '');
      setDraftOut(checkOut || '');
      setRangeError('');
    }
  }, [open, checkIn, checkOut]);

  const months = useMemo(() => {
    const start = new Date();
    start.setDate(1);
    return Array.from({ length: 12 }, (_, idx) => {
      const dt = new Date(start.getFullYear(), start.getMonth() + idx, 1);
      const year = dt.getFullYear();
      const month = dt.getMonth();
      const firstDay = dt.getDay();
      const daysInMonth = new Date(year, month + 1, 0).getDate();
      const label = new Intl.DateTimeFormat('id-ID', {
        month: 'long',
        year: 'numeric',
      }).format(dt);
      return { key: `${year}-${month}`, year, month, firstDay, daysInMonth, label };
    });
  }, []);

  if (!open) return null;

  const isDateBooked = (iso) =>
    bookedRanges.some((b) => iso >= b.check_in && iso < b.check_out);

  const hasOverlapInRange = (startIso, endIso) =>
    bookedRanges.some((b) => b.check_in < endIso && b.check_out > startIso);

  const handleDayClick = (iso) => {
    setRangeError('');
    if (!draftIn || (draftIn && draftOut)) {
      if (isDateBooked(iso)) {
        setRangeError('Tanggal tersebut sudah terisi reservasi lain.');
        return;
      }
      setDraftIn(iso);
      setDraftOut('');
      return;
    }

    if (iso <= draftIn) {
      if (isDateBooked(iso)) {
        setRangeError('Tanggal tersebut sudah terisi reservasi lain.');
        return;
      }
      setDraftIn(iso);
      setDraftOut('');
      return;
    }

    if (hasOverlapInRange(draftIn, iso)) {
      setRangeError('Rentang melewati tanggal yang sudah terisi reservasi lain.');
      return;
    }
    setDraftOut(iso);
  };

  const nights = diffNights(draftIn, draftOut);
  const estTotal = !isKost && nights > 0 && baseRate > 0 ? nights * baseRate : 0;
  const dayNames = ['M', 'S', 'S', 'R', 'K', 'J', 'S'];

  return (
    <div className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center">
      <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col max-h-[90dvh] overflow-hidden safe-bottom">
        <div className="px-5 safe-top pb-3 border-b border-slate-100">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              className="p-2 -ml-2 rounded-full hover:bg-slate-100 text-slate-700"
              aria-label="Tutup"
            >
              <Icons.X size={20} />
            </button>
            <button
              type="button"
              onClick={() => {
                setDraftIn('');
                setDraftOut('');
                setRangeError('');
              }}
              className="text-sm font-semibold text-slate-700 underline underline-offset-2"
            >
              Hapus tanggal
            </button>
          </div>

          <div className="mt-3">
            <h3 className="text-2xl font-bold text-slate-900">
              {nights > 0
                ? `${nights} ${isKost ? 'hari' : 'malam'}`
                : draftIn
                  ? isKost
                    ? 'Pilih tanggal selesai'
                    : 'Pilih tanggal check-out'
                  : isKost
                    ? 'Pilih tanggal mulai'
                    : 'Pilih tanggal check-in'}
            </h3>
            <p className="text-[13px] text-slate-500 mt-1">
              {draftIn && draftOut
                ? `${formatShortDateId(draftIn)} – ${formatShortDateId(draftOut)}`
                : draftIn
                  ? `Mulai: ${formatShortDateId(draftIn)}`
                  : 'Ketuk tanggal masuk lalu tanggal keluar'}
            </p>
            {rangeError && (
              <p className="text-[13px] font-medium text-rose-600 mt-1.5">{rangeError}</p>
            )}
          </div>

          <div className="grid grid-cols-7 text-center text-xs font-bold text-slate-400 mt-4">
            {dayNames.map((d, i) => (
              <div key={`${d}-${i}`}>{d}</div>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
          {months.map((m) => {
            const cells = [];
            for (let i = 0; i < m.firstDay; i++) {
              cells.push(<div key={`empty-${m.key}-${i}`} />);
            }
            for (let day = 1; day <= m.daysInMonth; day++) {
              const iso = toIsoDate(new Date(m.year, m.month, day));
              const isStart = draftIn === iso;
              const isEnd = draftOut === iso;
              const inRange = draftIn && draftOut && iso > draftIn && iso < draftOut;
              const booked = isDateBooked(iso);
              const disabled = booked && !(draftIn && !draftOut && iso > draftIn);

              cells.push(
                <div
                  key={iso}
                  className={`relative flex items-center justify-center h-11 ${
                    inRange
                      ? 'bg-slate-100'
                      : isStart && draftOut
                        ? 'bg-gradient-to-r from-transparent from-50% to-slate-100 to-50%'
                        : isEnd && draftIn
                          ? 'bg-gradient-to-l from-transparent from-50% to-slate-100 to-50%'
                          : ''
                  }`}
                >
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => handleDayClick(iso)}
                    className={`w-11 h-11 rounded-full text-[15px] font-semibold flex items-center justify-center transition ${
                      isStart || isEnd
                        ? 'bg-slate-900 text-white shadow-sm'
                        : disabled
                          ? 'text-slate-300 line-through cursor-not-allowed'
                          : 'text-slate-800 hover:bg-slate-200/70'
                    }`}
                  >
                    {day}
                  </button>
                </div>
              );
            }

            return (
              <div key={m.key}>
                <h4 className="text-base font-bold text-slate-900 mb-3 capitalize">{m.label}</h4>
                <div className="grid grid-cols-7 gap-y-1">{cells}</div>
              </div>
            );
          })}
        </div>

        <div className="px-5 py-4 border-t border-slate-100 bg-white flex items-center justify-between gap-3">
          <div className="min-w-0">
            {estTotal > 0 ? (
              <>
                <div className="text-base font-bold text-slate-900">{formatRupiah(estTotal)}</div>
                <div className="text-xs text-slate-500">Estimasi {nights} malam</div>
              </>
            ) : (
              <div className="text-[13px] text-slate-500">
                {nights > 0 ? `${nights} ${isKost ? 'hari' : 'malam'} dipilih` : 'Belum lengkap'}
              </div>
            )}
          </div>
          <button
            type="button"
            disabled={!draftIn || !draftOut}
            onClick={() => {
              onSave(draftIn, draftOut);
              onClose();
            }}
            className="px-6 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[15px] font-bold disabled:opacity-40 shrink-0"
          >
            Simpan
          </button>
        </div>
      </div>
    </div>
  );
}