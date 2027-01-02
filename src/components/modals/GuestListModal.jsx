import { Icons } from '../Icons';

export default function GuestListModal({
  guestModalType,
  propertyName,
  bookings,
  renderBookingRow,
  onClose,
  onOpenSchedule,
}) {
  if (!guestModalType) return null;

  const title =
    guestModalType === 'checked_in'
      ? 'Sedang Menginap'
      : guestModalType === 'confirmed'
        ? 'Akan Datang'
        : 'Reservasi Terlewat';

  const emptyMessage =
    guestModalType === 'checked_in'
      ? 'Belum ada tamu yang sedang menginap.'
      : guestModalType === 'confirmed'
        ? 'Belum ada reservasi yang akan datang.'
        : 'Tidak ada reservasi terlewat yang belum ditutup.';

  return (
    <div
      className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 max-h-[75dvh] flex flex-col overflow-hidden safe-bottom"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-[15px] font-bold text-slate-900">{title}</h3>
            <p className="text-xs text-slate-500">
              {propertyName} • {bookings.length} tamu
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

        <div className="p-4 overflow-y-auto flex-1">
          {bookings.length === 0 ? (
            <p className="text-[14px] text-slate-400 text-center py-6">{emptyMessage}</p>
          ) : (
            <ul className="divide-y divide-slate-100 text-[14px]">
              {bookings.map((b) => renderBookingRow(b, true, guestModalType === 'overdue'))}
            </ul>
          )}
        </div>

        <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between gap-2 bg-slate-50/70">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-[13px] font-bold text-slate-700"
          >
            Tutup
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenSchedule();
            }}
            className="px-4 py-2.5 rounded-xl bg-slate-900 text-white text-[13px] font-bold"
          >
            Buka Jadwal Lengkap
          </button>
        </div>
      </div>
    </div>
  );
}