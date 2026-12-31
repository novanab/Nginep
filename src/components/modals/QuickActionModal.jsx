import { Icons } from '../Icons';
import { diffNights, formatDate, formatRupiah } from '../../lib/formatters';
import { formatThousandsId, parseDigitsToNumber } from '../../lib/moneyInput';

export default function QuickActionModal({
  open,
  onClose,
  isStaff,
  isOwner,
  isKostProperty,
  currentPropertyName,
  units,
  payableTeamMembers,
  getMemberLabel,
  quickModalMode,
  setQuickModalMode,
  onOpenDatePicker,
  // Booking form
  bookingForm,
  setBookingForm,
  onSubmitBooking,
  savingBooking = false,
  isOffline = false,
  // Staff expense
  staffExpForm,
  setStaffExpForm,
  onSubmitStaffExpense,
  // Operational expense
  opExpForm,
  setOpExpForm,
  onSubmitOpExpense,
  // Salary
  salaryForm,
  setSalaryForm,
  onSubmitSalary,
}) {
  if (!open) return null;

  const channel = bookingForm.channel || 'direct';
  const isOtaChannel = !isKostProperty && (channel === 'airbnb' || channel === 'ota');

  const selectedUnit =
    units.find((u) => u.id === (isKostProperty ? bookingForm.unitId : units[0]?.id)) || null;
  const unitBaseRate = Number(selectedUnit?.base_rate || 0);
  const billingMonths = Math.max(1, Number(bookingForm.billingMonths) || 1);

  const referenceTotal = isKostProperty
    ? parseDigitsToNumber(bookingForm.totalAmount) > 0
      ? parseDigitsToNumber(bookingForm.totalAmount)
      : unitBaseRate * billingMonths
    : parseDigitsToNumber(bookingForm.totalAmount);

  const depositAmt = isOtaChannel ? 0 : parseDigitsToNumber(bookingForm.depositAmount);
  const paidInputAmt = isOtaChannel ? 0 : parseDigitsToNumber(bookingForm.initialPaidAmount);

  const diffRent = paidInputAmt - referenceTotal;
  const isOverpaidRent = !isOtaChannel && referenceTotal > 0 && diffRent > 0;
  const isUnderpaidRent = !isOtaChannel && referenceTotal > 0 && paidInputAmt > 0 && diffRent < 0;
  const isUnpaidRent = !isOtaChannel && referenceTotal > 0 && paidInputAmt === 0;
  const isPaidRent = !isOtaChannel && referenceTotal > 0 && diffRent === 0;

  const previewCashIn = isOtaChannel ? 0 : paidInputAmt + depositAmt;

  const handleChannelChange = (nextChannel) => {
    const nextIsOta = !isKostProperty && (nextChannel === 'airbnb' || nextChannel === 'ota');
    setBookingForm((prev) => ({
      ...prev,
      channel: nextChannel,
      paymentScheme: nextIsOta ? 'airbnb_payout' : 'cash_full',
      depositAmount: nextIsOta ? '' : prev.depositAmount,
      initialPaidAmount: nextIsOta ? '' : prev.initialPaidAmount,
      recordInitialCash: false,
    }));
  };

  const title = isStaff
    ? 'Catat Pengeluaran Operasional'
    : quickModalMode === 'expense'
      ? 'Catat Pengeluaran Operasional'
      : quickModalMode === 'salary'
        ? 'Catat Gaji Staff'
        : quickModalMode === 'booking'
          ? isKostProperty
            ? 'Tambah Penghuni Kost'
            : 'Tambah Reservasi Vila'
          : 'Aksi Cepat';

  return (
    <div className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-3">
      <div className="w-full sm:max-w-md bg-white rounded-3xl p-5 safe-bottom shadow-2xl space-y-3.5 max-h-[90dvh] overflow-y-auto">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {!isStaff && quickModalMode !== 'menu' && (
              <button
                type="button"
                onClick={() => setQuickModalMode('menu')}
                className="p-2 rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200"
                title="Kembali ke menu"
              >
                <Icons.ChevronLeft size={18} />
              </button>
            )}
            <h3 className="text-base font-bold text-slate-900 truncate">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-slate-100 text-slate-600 shrink-0"
          >
            <Icons.X size={18} />
          </button>
        </div>

        {isStaff ? (
          <form onSubmit={onSubmitStaffExpense} className="space-y-3">
            <div className="flex gap-2">
              <input
                type="text"
                inputMode="numeric"
                required
                value={staffExpForm.amount}
                onChange={(e) =>
                  setStaffExpForm((p) => ({ ...p, amount: formatThousandsId(e.target.value) }))
                }
                placeholder="Nominal (Rp)"
                className="flex-1 border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px] tabular-nums"
              />
              <select
                value={staffExpForm.category}
                onChange={(e) => setStaffExpForm((p) => ({ ...p, category: e.target.value }))}
                className="border border-slate-200 bg-slate-50 rounded-xl px-3 py-3 text-[15px]"
              >
                <option value="laundry">Laundry</option>
                <option value="listrik">Listrik</option>
                <option value="snack">Snack</option>
                <option value="air">Air</option>
                <option value="cleaning">Cleaning</option>
                <option value="maintenance">Maintenance</option>
                <option value="lainnya">Lainnya</option>
              </select>
            </div>
            <input
              value={staffExpForm.notes}
              onChange={(e) => setStaffExpForm((p) => ({ ...p, notes: e.target.value }))}
              placeholder="Catatan belanja"
              className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
            />
            <button className="w-full bg-amber-600 text-white rounded-xl py-3 text-[15px] font-bold">
              Simpan Pengeluaran
            </button>
          </form>
        ) : quickModalMode === 'menu' ? (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => setQuickModalMode('expense')}
              className="w-full flex items-center gap-3.5 p-3.5 rounded-2xl border border-slate-200 bg-slate-50 hover:bg-amber-50 hover:border-amber-200 text-left transition"
            >
              <div className="w-11 h-11 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <Icons.Receipt size={20} />
              </div>
              <div className="min-w-0">
                <div className="text-[15px] font-bold text-slate-900">
                  Catat Pengeluaran Operasional
                </div>
                <div className="text-[13px] text-slate-500">
                  Laundry, listrik, snack, air, cleaning, dll.
                </div>
              </div>
            </button>

            {isOwner && (
              <button
                type="button"
                onClick={() => setQuickModalMode('salary')}
                className="w-full flex items-center gap-3.5 p-3.5 rounded-2xl border border-slate-200 bg-slate-50 hover:bg-rose-50 hover:border-rose-200 text-left transition"
              >
                <div className="w-11 h-11 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                  <Icons.Users size={20} />
                </div>
                <div className="min-w-0">
                  <div className="text-[15px] font-bold text-slate-900">Catat Gaji Staff</div>
                  <div className="text-[13px] text-slate-500">
                    Khusus owner • masuk ke kas pengeluaran
                  </div>
                </div>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setBookingForm((prev) => ({ ...prev, recordInitialCash: false }));
                setQuickModalMode('booking');
              }}
              className="w-full flex items-center gap-3.5 p-3.5 rounded-2xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-left transition"
            >
              <div className="w-11 h-11 rounded-xl bg-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                <Icons.Calendar size={20} />
              </div>
              <div className="min-w-0">
                <div className="text-[15px] font-bold text-slate-900">
                  {isKostProperty ? 'Tambah Penghuni Kost' : 'Tambah Reservasi Vila'}
                </div>
                <div className="text-[13px] text-slate-500">
                  {currentPropertyName} • pintasan pemesanan unit
                </div>
              </div>
            </button>
          </div>
        ) : quickModalMode === 'expense' ? (
          <form onSubmit={onSubmitOpExpense} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <select
                value={opExpForm.category}
                onChange={(e) => setOpExpForm((p) => ({ ...p, category: e.target.value }))}
                className="border border-slate-200 bg-slate-50 rounded-xl px-3 py-3 text-[15px]"
              >
                <option value="laundry">Laundry</option>
                <option value="listrik">Listrik</option>
                <option value="snack">Snack</option>
                <option value="air">Air</option>
                <option value="cleaning">Cleaning</option>
                <option value="maintenance">Maintenance</option>
                <option value="internet">Internet</option>
                <option value="lainnya">Lainnya</option>
              </select>
              <input
                type="date"
                required
                value={opExpForm.date}
                onChange={(e) => setOpExpForm((p) => ({ ...p, date: e.target.value }))}
                className="border border-slate-200 bg-slate-50 rounded-xl px-3 py-3 text-[15px]"
              />
            </div>
            <input
              type="text"
              inputMode="numeric"
              required
              value={opExpForm.amount}
              onChange={(e) =>
                setOpExpForm((p) => ({ ...p, amount: formatThousandsId(e.target.value) }))
              }
              placeholder="Nominal pengeluaran (Rp)"
              className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px] tabular-nums"
            />
            {isKostProperty && units.length > 0 && (
              <select
                value={opExpForm.unitId}
                onChange={(e) => setOpExpForm((p) => ({ ...p, unitId: e.target.value }))}
                className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
              >
                <option value="">Biaya bersama properti</option>
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    Kamar: {u.name}
                  </option>
                ))}
              </select>
            )}
            <input
              value={opExpForm.notes}
              onChange={(e) => setOpExpForm((p) => ({ ...p, notes: e.target.value }))}
              placeholder="Catatan (mis. Token listrik / Laundry sprei)"
              className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
            />
            <button className="w-full bg-amber-600 hover:bg-amber-700 text-white rounded-xl py-3 text-[15px] font-bold">
              Simpan Pengeluaran Operasional
            </button>
          </form>
        ) : quickModalMode === 'salary' && isOwner ? (
          <form onSubmit={onSubmitSalary} className="space-y-3">
            {payableTeamMembers.length > 0 ? (
              <select
                value={salaryForm.staffId}
                onChange={(e) => setSalaryForm((p) => ({ ...p, staffId: e.target.value }))}
                className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
              >
                {payableTeamMembers.map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {getMemberLabel(m.user_id)} ({m.role})
                  </option>
                ))}
              </select>
            ) : (
              <p className="text-[13px] text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
                Belum ada anggota tim (staff/manager) terdaftar. Tulis nama penerima di catatan.
              </p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                inputMode="numeric"
                required
                value={salaryForm.amount}
                onChange={(e) =>
                  setSalaryForm((p) => ({ ...p, amount: formatThousandsId(e.target.value) }))
                }
                placeholder="Nominal gaji (Rp)"
                className="border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px] tabular-nums"
              />
              <input
                type="date"
                required
                value={salaryForm.date}
                onChange={(e) => setSalaryForm((p) => ({ ...p, date: e.target.value }))}
                className="border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
              />
            </div>
            <input
              value={salaryForm.notes}
              onChange={(e) => setSalaryForm((p) => ({ ...p, notes: e.target.value }))}
              placeholder="Catatan (mis. Gaji Des 2026 / Bonus)"
              className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
            />
            <button className="w-full bg-rose-600 hover:bg-rose-700 text-white rounded-xl py-3 text-[15px] font-bold">
              Simpan Pembayaran Gaji
            </button>
          </form>
        ) : (
          <form onSubmit={onSubmitBooking} className="space-y-3">
            {isKostProperty && (
              <select
                value={bookingForm.unitId}
                onChange={(e) => setBookingForm((p) => ({ ...p, unitId: e.target.value }))}
                disabled={units.length === 0}
                className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px] disabled:opacity-60"
              >
                {units.length === 0 ? (
                  <option value="">Belum ada kamar Kost terdaftar</option>
                ) : (
                  units.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({formatRupiah(u.base_rate)}/bln)
                    </option>
                  ))
                )}
              </select>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                required
                value={bookingForm.guestName}
                onChange={(e) => setBookingForm((p) => ({ ...p, guestName: e.target.value }))}
                placeholder={isKostProperty ? 'Nama penghuni' : 'Nama tamu'}
                className="border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
              />
              <input
                value={bookingForm.guestPhone}
                onChange={(e) => setBookingForm((p) => ({ ...p, guestPhone: e.target.value }))}
                placeholder="No. HP / WA"
                className="border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
              />
            </div>

            {!isKostProperty && (
              <div className="flex items-center gap-2.5">
                <select
                  value={channel}
                  onChange={(e) => handleChannelChange(e.target.value)}
                  className="flex-1 border border-slate-200 bg-slate-50 rounded-xl px-3 py-3 text-[14px]"
                >
                  <option value="direct">Sumber: Direct / WA</option>
                  <option value="airbnb">Sumber: Airbnb</option>
                  <option value="ota">Sumber: OTA Lain</option>
                </select>
                {isOtaChannel && (
                  <span className="border border-sky-200 bg-sky-50 text-sky-800 rounded-xl px-3 py-3 text-[12px] font-bold shrink-0">
                    Payout OTA
                  </span>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={onOpenDatePicker}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3.5 py-3 text-left transition flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  {isKostProperty ? 'Periode Sewa' : 'Tgl Reservasi'}
                </div>
                <div
                  className={`text-[15px] font-medium mt-0.5 truncate ${
                    bookingForm.checkIn && bookingForm.checkOut ? 'text-slate-900' : 'text-slate-500'
                  }`}
                >
                  {bookingForm.checkIn && bookingForm.checkOut
                    ? `${formatDate(bookingForm.checkIn)} – ${formatDate(bookingForm.checkOut)}`
                    : bookingForm.checkIn
                      ? `${formatDate(bookingForm.checkIn)} – Pilih tgl selesai`
                      : 'Pilih rentang tanggal'}
                </div>
              </div>
              {bookingForm.checkIn && bookingForm.checkOut && !isKostProperty ? (
                <span className="px-2.5 py-1 rounded-full bg-slate-900 text-white text-xs font-bold shrink-0">
                  {diffNights(bookingForm.checkIn, bookingForm.checkOut)} mlm
                </span>
              ) : (
                <Icons.Calendar size={18} className="text-slate-400 shrink-0" />
              )}
            </button>

            {isKostProperty ? (
              <div className="space-y-2.5">
                <div className="rounded-2xl bg-slate-100 border border-slate-200/80 px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <div className="text-[12px] text-slate-600">
                    Tarif acuan ({billingMonths} bln)
                  </div>
                  <div className="text-[14px] font-extrabold text-slate-900 tabular-nums">
                    {formatRupiah(referenceTotal)}
                  </div>
                </div>

                {unitBaseRate === 0 && (
                  <input
                    type="text"
                    inputMode="numeric"
                    value={bookingForm.totalAmount}
                    onChange={(e) =>
                      setBookingForm((p) => ({
                        ...p,
                        totalAmount: formatThousandsId(e.target.value),
                      }))
                    }
                    placeholder="Set tarif total sewa (Rp)"
                    className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px] tabular-nums"
                  />
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="number"
                    min="1"
                    value={bookingForm.billingMonths}
                    onChange={(e) =>
                      setBookingForm((p) => ({ ...p, billingMonths: e.target.value }))
                    }
                    placeholder="Durasi (bln)"
                    className="border border-slate-200 bg-slate-50 rounded-xl px-3 py-3 text-[15px]"
                  />
                  <input
                    type="text"
                    inputMode="numeric"
                    value={bookingForm.initialPaidAmount || ''}
                    onChange={(e) =>
                      setBookingForm((p) => ({
                        ...p,
                        initialPaidAmount: formatThousandsId(e.target.value),
                        paymentScheme:
                          parseDigitsToNumber(e.target.value) > 0 &&
                          parseDigitsToNumber(e.target.value) < referenceTotal
                            ? 'installment'
                            : 'cash_full',
                      }))
                    }
                    placeholder="Dibayar (Rp)"
                    className="border border-slate-200 bg-slate-50 rounded-xl px-3 py-3 text-[15px] tabular-nums"
                  />
                  <input
                    type="text"
                    inputMode="numeric"
                    value={bookingForm.depositAmount}
                    onChange={(e) =>
                      setBookingForm((p) => ({
                        ...p,
                        depositAmount: formatThousandsId(e.target.value),
                      }))
                    }
                    placeholder="Deposit (Rp)"
                    className="border border-slate-200 bg-slate-50 rounded-xl px-3 py-3 text-[15px] tabular-nums"
                  />
                </div>
              </div>
            ) : isOtaChannel ? (
              <input
                type="text"
                inputMode="numeric"
                value={bookingForm.totalAmount}
                onChange={(e) =>
                  setBookingForm((p) => ({
                    ...p,
                    totalAmount: formatThousandsId(e.target.value),
                  }))
                }
                placeholder="Nett payout OTA (Rp)"
                className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px] tabular-nums"
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  inputMode="numeric"
                  value={bookingForm.totalAmount}
                  onChange={(e) =>
                    setBookingForm((p) => ({
                      ...p,
                      totalAmount: formatThousandsId(e.target.value),
                    }))
                  }
                  placeholder="Total sewa (Rp)"
                  className="border border-slate-200 bg-slate-50 rounded-xl px-3 py-3 text-[14px] tabular-nums"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  value={bookingForm.initialPaidAmount || ''}
                  onChange={(e) =>
                    setBookingForm((p) => ({
                      ...p,
                      initialPaidAmount: formatThousandsId(e.target.value),
                      paymentScheme:
                        parseDigitsToNumber(e.target.value) > 0 &&
                        parseDigitsToNumber(e.target.value) < referenceTotal
                          ? 'installment'
                          : 'cash_full',
                    }))
                  }
                  placeholder="Dibayar (Rp)"
                  className="border border-slate-200 bg-slate-50 rounded-xl px-3 py-3 text-[14px] tabular-nums"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  value={bookingForm.depositAmount}
                  onChange={(e) =>
                    setBookingForm((p) => ({
                      ...p,
                      depositAmount: formatThousandsId(e.target.value),
                    }))
                  }
                  placeholder="Deposit (Rp)"
                  className="border border-slate-200 bg-slate-50 rounded-xl px-3 py-3 text-[14px] tabular-nums"
                />
              </div>
            )}

            {isOtaChannel ? (
              <p className="text-[12px] text-sky-700 bg-sky-50 border border-sky-200 rounded-xl px-3.5 py-2.5">
                Payout OTA: dana masuk ke <b>Menunggu Cair</b> dulu, lalu konfirmasi lewat tombol{' '}
                <b>Cair</b> saat dana masuk rekening.
              </p>
            ) : (
              <div className="space-y-2">
                {isUnpaidRent && (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[12px] text-amber-900">
                    Belum ada pembayaran awal (status otomatis <b>unpaid</b>).
                  </div>
                )}

                {isUnderpaidRent && (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[12px] text-amber-900">
                    Kurang bayar <b>{formatRupiah(Math.abs(diffRent))}</b> (status otomatis{' '}
                    <b>partial</b>).
                  </div>
                )}

                {isPaidRent && (
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-[12px] text-emerald-800">
                    Status otomatis: <b>Lunas</b>.
                  </div>
                )}

                {isOverpaidRent && (
                  <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-[12px] text-rose-900">
                    Nominal bayar melebihi tagihan (<b>+{formatRupiah(diffRent)}</b>). Perbarui
                    total tagihan terlebih dahulu jika memang lebih besar.
                  </div>
                )}

                {previewCashIn > 0 && !isOverpaidRent && (
                  <div className="text-[12px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
                    Otomatis masuk kas: <b>{formatRupiah(previewCashIn)}</b>
                    {depositAmt > 0 && paidInputAmt > 0
                      ? ` (Sewa ${formatRupiah(paidInputAmt)} + Deposit ${formatRupiah(depositAmt)})`
                      : ''}
                  </div>
                )}
              </div>
            )}

            <button
              disabled={
                savingBooking ||
                isOffline ||
                isOverpaidRent ||
                (isKostProperty && units.length === 0)
              }
              className="w-full bg-slate-900 text-white rounded-xl py-3 text-[15px] font-bold disabled:opacity-50"
            >
              {savingBooking
                ? 'Menyimpan...'
                : `Simpan ${isKostProperty ? 'Penghuni' : 'Reservasi'}`}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}