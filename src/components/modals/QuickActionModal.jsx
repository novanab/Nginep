import { Icons } from '../Icons';
import { formatDate } from '../../lib/formatters';
import { EXPENSE_CATEGORIES, formatThousandsId, parseDigitsToNumber } from '../../lib/moneyInput';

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
  bookingForm,
  setBookingForm,
  onSubmitBooking,
  staffExpForm,
  setStaffExpForm,
  onSubmitStaffExpense,
  opExpForm,
  setOpExpForm,
  onSubmitOpExpense,
  salaryForm,
  setSalaryForm,
  onSubmitSalary,
}) {
  if (!open) return null;

  const channel = bookingForm.channel || 'direct';
  const isOtaChannel = !isKostProperty && (channel === 'airbnb' || channel === 'ota');
  const scheme = isOtaChannel ? 'airbnb_payout' : bookingForm.paymentScheme || 'cash_full';

  return (
    <div
      className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 max-h-[82dvh] flex flex-col overflow-hidden safe-bottom"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {!isStaff && quickModalMode !== 'menu' && (
              <button
                type="button"
                onClick={() => setQuickModalMode('menu')}
                className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 shrink-0"
                title="Kembali"
              >
                <Icons.ChevronLeft size={18} />
              </button>
            )}
            <div className="min-w-0">
              <h3 className="text-[15px] font-bold text-slate-900 truncate">
                {isStaff
                  ? 'Catat Pengeluaran'
                  : quickModalMode === 'menu'
                    ? 'Aksi Cepat'
                    : quickModalMode === 'booking'
                      ? isKostProperty
                        ? 'Tambah Penghuni Kost'
                        : 'Tambah Reservasi Vila'
                      : quickModalMode === 'salary'
                        ? 'Bayar Gaji Staff'
                        : 'Pengeluaran Operasional'}
              </h3>
              <p className="text-xs text-slate-500 truncate">{currentPropertyName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 shrink-0"
          >
            <Icons.X size={18} />
          </button>
        </div>

        <div className="p-4 overflow-y-auto flex-1 space-y-3">
          {isStaff ? (
            <form onSubmit={onSubmitStaffExpense} className="space-y-3">
              <input
                required
                type="text"
                inputMode="numeric"
                value={staffExpForm.amount}
                onChange={(e) =>
                  setStaffExpForm((prev) => ({
                    ...prev,
                    amount: formatThousandsId(e.target.value),
                  }))
                }
                placeholder="Nominal (Rp)"
                className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px] tabular-nums"
              />
              <select
                value={staffExpForm.category}
                onChange={(e) =>
                  setStaffExpForm((prev) => ({ ...prev, category: e.target.value }))
                }
                className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
              >
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat.value} value={cat.value}>
                    {cat.label}
                  </option>
                ))}
              </select>
              <input
                value={staffExpForm.notes}
                onChange={(e) =>
                  setStaffExpForm((prev) => ({ ...prev, notes: e.target.value }))
                }
                placeholder="Catatan (mis. token kamar 01 / sabun)"
                className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
              />
              <button className="w-full bg-amber-600 hover:bg-amber-700 text-white rounded-xl py-3 text-[15px] font-bold">
                Simpan Pengeluaran
              </button>
            </form>
          ) : quickModalMode === 'menu' ? (
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => setQuickModalMode('booking')}
                className="w-full text-left p-4 rounded-2xl border border-slate-200 hover:border-slate-300 hover:bg-slate-50 flex items-center justify-between gap-3 transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                    <Icons.Calendar size={20} />
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-[15px] text-slate-900">
                      {isKostProperty ? 'Tambah Penghuni' : 'Tambah Reservasi'}
                    </div>
                    <div className="text-xs text-slate-500 truncate">
                      {isKostProperty
                        ? 'Catat sewa kamar bulanan & deposit'
                        : 'Catat booking tamu, payout OTA & tanggal'}
                    </div>
                  </div>
                </div>
                <Icons.ChevronRight size={18} className="text-slate-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => setQuickModalMode('expense')}
                className="w-full text-left p-4 rounded-2xl border border-slate-200 hover:border-slate-300 hover:bg-slate-50 flex items-center justify-between gap-3 transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center shrink-0">
                    <Icons.Receipt size={20} />
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-[15px] text-slate-900">
                      Catat Pengeluaran
                    </div>
                    <div className="text-xs text-slate-500 truncate">
                      Listrik, air, internet, laundry, maintenance
                    </div>
                  </div>
                </div>
                <Icons.ChevronRight size={18} className="text-slate-400 shrink-0" />
              </button>

              {isOwner && (
                <button
                  type="button"
                  onClick={() => setQuickModalMode('salary')}
                  className="w-full text-left p-4 rounded-2xl border border-slate-200 hover:border-slate-300 hover:bg-slate-50 flex items-center justify-between gap-3 transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                      <Icons.Wallet size={20} />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-[15px] text-slate-900">
                        Bayar Gaji Staff
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        Catat gaji bulanan ke kas (kategori gaji)
                      </div>
                    </div>
                  </div>
                  <Icons.ChevronRight size={18} className="text-slate-400 shrink-0" />
                </button>
              )}
            </div>
          ) : quickModalMode === 'booking' ? (
            <form onSubmit={onSubmitBooking} className="space-y-3">
              {isKostProperty && (
                <select
                  required
                  value={bookingForm.unitId}
                  onChange={(e) =>
                    setBookingForm((prev) => ({ ...prev, unitId: e.target.value }))
                  }
                  className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
                >
                  <option value="">Pilih kamar</option>
                  {units.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  required
                  value={bookingForm.guestName}
                  onChange={(e) =>
                    setBookingForm((prev) => ({ ...prev, guestName: e.target.value }))
                  }
                  placeholder={isKostProperty ? 'Nama penghuni' : 'Nama tamu'}
                  className="border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
                />
                <input
                  value={bookingForm.guestPhone}
                  onChange={(e) =>
                    setBookingForm((prev) => ({ ...prev, guestPhone: e.target.value }))
                  }
                  placeholder="No. HP / WA"
                  className="border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
                />
              </div>

              <button
                type="button"
                onClick={onOpenDatePicker}
                className="w-full border border-slate-200 bg-slate-50 hover:bg-slate-100 rounded-xl px-3.5 py-3 text-[14px] text-left flex items-center justify-between gap-2"
              >
                <span className="text-slate-700 font-medium truncate">
                  {bookingForm.checkIn && bookingForm.checkOut
                    ? `${formatDate(bookingForm.checkIn)} → ${formatDate(bookingForm.checkOut)}`
                    : 'Pilih tanggal check-in & check-out'}
                </span>
                <Icons.Calendar size={17} className="text-slate-500 shrink-0" />
              </button>

              {!isKostProperty && (
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Sumber Booking
                  </label>
                  <select
                    value={channel}
                    onChange={(e) => {
                      const nextChannel = e.target.value;
                      const isOta = nextChannel === 'airbnb' || nextChannel === 'ota';
                      setBookingForm((prev) => ({
                        ...prev,
                        channel: nextChannel,
                        paymentScheme: isOta
                          ? 'airbnb_payout'
                          : prev.paymentScheme === 'airbnb_payout'
                            ? 'cash_full'
                            : prev.paymentScheme,
                        recordInitialCash: isOta ? false : prev.recordInitialCash,
                      }));
                    }}
                    className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
                  >
                    <option value="direct">Direct / WhatsApp</option>
                    <option value="airbnb">Airbnb</option>
                    <option value="ota">OTA Lain (Booking / Agoda / Tiket)</option>
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {isKostProperty && (
                  <input
                    type="number"
                    min="1"
                    value={bookingForm.billingMonths}
                    onChange={(e) =>
                      setBookingForm((prev) => ({
                        ...prev,
                        billingMonths: e.target.value,
                      }))
                    }
                    placeholder="Durasi (bulan)"
                    className="border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
                  />
                )}
                <input
                  type="text"
                  inputMode="numeric"
                  value={bookingForm.totalAmount}
                  onChange={(e) =>
                    setBookingForm((prev) => ({
                      ...prev,
                      totalAmount: formatThousandsId(e.target.value),
                    }))
                  }
                  placeholder={
                    isKostProperty ? 'Total sewa (otomatis jika kosong)' : 'Total sewa (Rp)'
                  }
                  className="border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px] tabular-nums"
                />
                {!isOtaChannel && (
                  <input
                    type="text"
                    inputMode="numeric"
                    value={bookingForm.depositAmount}
                    onChange={(e) =>
                      setBookingForm((prev) => ({
                        ...prev,
                        depositAmount: formatThousandsId(e.target.value),
                      }))
                    }
                    placeholder="Deposit (Rp)"
                    className="border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px] tabular-nums"
                  />
                )}
              </div>

              {!isOtaChannel && (
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Skema Pembayaran
                  </label>
                  <select
                    value={scheme}
                    onChange={(e) =>
                      setBookingForm((prev) => ({
                        ...prev,
                        paymentScheme: e.target.value,
                      }))
                    }
                    className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
                  >
                    <option value="cash_full">Cash / Transfer Lunas</option>
                    <option value="installment">DP / Cicilan (Termin)</option>
                  </select>
                </div>
              )}

              {isOtaChannel ? (
                <div className="p-3 rounded-xl bg-sky-50 border border-sky-200/80 text-xs text-sky-800">
                  Booking OTA / Airbnb otomatis dicatat sebagai <b>Menunggu Cair (H+1)</b> dan tidak
                  langsung masuk kas sebelum payout diterima.
                </div>
              ) : (
                <div className="space-y-2.5">
                  <label className="flex items-center gap-2 text-[14px] text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-100">
                    <input
                      type="checkbox"
                      checked={bookingForm.recordInitialCash}
                      onChange={(e) =>
                        setBookingForm((prev) => ({
                          ...prev,
                          recordInitialCash: e.target.checked,
                        }))
                      }
                    />
                    Catat uang masuk awal ke kas sekarang
                  </label>

                  {bookingForm.recordInitialCash && scheme === 'installment' && (
                    <input
                      required
                      type="text"
                      inputMode="numeric"
                      value={bookingForm.initialPaidAmount}
                      onChange={(e) =>
                        setBookingForm((prev) => ({
                          ...prev,
                          initialPaidAmount: formatThousandsId(e.target.value),
                        }))
                      }
                      placeholder="Nominal DP / pembayaran awal (Rp)"
                      className="w-full border border-amber-300 bg-amber-50/40 rounded-xl px-3.5 py-3 text-[15px] tabular-nums"
                    />
                  )}

                  {bookingForm.recordInitialCash &&
                    scheme === 'cash_full' &&
                    parseDigitsToNumber(bookingForm.totalAmount) > 0 && (
                      <div className="text-xs text-emerald-700 px-1">
                        Akan masuk kas: <b>Rp {bookingForm.totalAmount}</b>
                      </div>
                    )}
                </div>
              )}

              <button className="w-full bg-slate-900 text-white rounded-xl py-3 text-[15px] font-bold">
                {isKostProperty ? 'Simpan Penghuni' : 'Simpan Reservasi'}
              </button>
            </form>
          ) : quickModalMode === 'salary' ? (
            <form onSubmit={onSubmitSalary} className="space-y-3">
              <select
                value={salaryForm.staffId}
                onChange={(e) =>
                  setSalaryForm((prev) => ({ ...prev, staffId: e.target.value }))
                }
                className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
              >
                <option value="">Pilih staff / manager (opsional)</option>
                {payableTeamMembers.map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {getMemberLabel(m.user_id)} ({m.role})
                  </option>
                ))}
              </select>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  required
                  type="text"
                  inputMode="numeric"
                  value={salaryForm.amount}
                  onChange={(e) =>
                    setSalaryForm((prev) => ({
                      ...prev,
                      amount: formatThousandsId(e.target.value),
                    }))
                  }
                  placeholder="Nominal gaji (Rp)"
                  className="border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px] tabular-nums"
                />
                <input
                  type="date"
                  value={salaryForm.date}
                  onChange={(e) =>
                    setSalaryForm((prev) => ({ ...prev, date: e.target.value }))
                  }
                  className="border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
                />
              </div>

              <input
                value={salaryForm.notes}
                onChange={(e) =>
                  setSalaryForm((prev) => ({ ...prev, notes: e.target.value }))
                }
                placeholder="Catatan (mis. gaji bulan ini / bonus)"
                className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
              />

              <button className="w-full bg-slate-900 text-white rounded-xl py-3 text-[15px] font-bold">
                Simpan Pembayaran Gaji
              </button>
            </form>
          ) : (
            <form onSubmit={onSubmitOpExpense} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  required
                  type="text"
                  inputMode="numeric"
                  value={opExpForm.amount}
                  onChange={(e) =>
                    setOpExpForm((prev) => ({
                      ...prev,
                      amount: formatThousandsId(e.target.value),
                    }))
                  }
                  placeholder="Nominal (Rp)"
                  className="border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px] tabular-nums"
                />
                <input
                  type="date"
                  value={opExpForm.date}
                  onChange={(e) =>
                    setOpExpForm((prev) => ({ ...prev, date: e.target.value }))
                  }
                  className="border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
                />
              </div>

              <select
                value={opExpForm.category}
                onChange={(e) =>
                  setOpExpForm((prev) => ({ ...prev, category: e.target.value }))
                }
                className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
              >
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat.value} value={cat.value}>
                    {cat.label}
                  </option>
                ))}
              </select>

              {isKostProperty && units.length > 0 && (
                <select
                  value={opExpForm.unitId}
                  onChange={(e) =>
                    setOpExpForm((prev) => ({ ...prev, unitId: e.target.value }))
                  }
                  className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
                >
                  <option value="">Umum properti (semua kamar)</option>
                  {units.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              )}

              <input
                value={opExpForm.notes}
                onChange={(e) =>
                  setOpExpForm((prev) => ({ ...prev, notes: e.target.value }))
                }
                placeholder="Catatan pengeluaran"
                className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
              />

              <button className="w-full bg-slate-900 text-white rounded-xl py-3 text-[15px] font-bold">
                Simpan Pengeluaran
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}