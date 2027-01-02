import { Icons } from '../Icons';
import MonthGridPanel from './MonthGridPanel';

export default function ScheduleTab({
  calContainerRef,
  calTrackRef,
  onCalendarTouchStart,
  onCalendarTouchMove,
  onCalendarTouchEnd,
  isKostProperty,
  units,
  calendarUnitFilter,
  onChangeCalendarUnitFilter,
  prevCalendarMeta,
  calendarMeta,
  nextCalendarMeta,
  filteredCalendarBookings,
  selectedCalendarDate,
  onSelectCalendarDate,
  canEditBookings,
  onEditBooking,
  onCommitMonthStep,
  onClearSelectedDate,
  displayedMonthBookings,
  renderBookingRow,
}) {
  return (
    <div className="space-y-4">
      <div
        ref={calContainerRef}
        onTouchStart={onCalendarTouchStart}
        onTouchMove={onCalendarTouchMove}
        onTouchEnd={onCalendarTouchEnd}
        className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-3.5 space-y-3 touch-pan-y overscroll-x-contain select-none overflow-hidden"
      >
        {isKostProperty && units.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => onChangeCalendarUnitFilter('all')}
              className={`px-3 py-1.5 rounded-full text-[13px] font-bold whitespace-nowrap ${
                calendarUnitFilter === 'all'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              Semua kamar
            </button>
            {units.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => onChangeCalendarUnitFilter(u.id)}
                className={`px-3 py-1.5 rounded-full text-[13px] font-bold whitespace-nowrap ${
                  calendarUnitFilter === u.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {u.name}
              </button>
            ))}
          </div>
        )}

        <div className="overflow-hidden">
          <div
            ref={calTrackRef}
            style={{
              transform: 'translate3d(-33.333333%, 0, 0)',
              willChange: 'transform',
            }}
            className="flex w-[300%]"
          >
            {[prevCalendarMeta, calendarMeta, nextCalendarMeta].map((meta, idx) => (
              <MonthGridPanel
                key={`${meta.year}-${meta.month}-${idx}`}
                meta={meta}
                filteredCalendarBookings={filteredCalendarBookings}
                selectedCalendarDate={selectedCalendarDate}
                onSelectDate={onSelectCalendarDate}
                canEditBookings={canEditBookings}
                onEditBooking={onEditBooking}
                onPrevMonth={() => onCommitMonthStep(-1)}
                onNextMonth={() => onCommitMonthStep(1)}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h3 className="text-[15px] font-bold text-slate-800 capitalize truncate">
              Daftar Reservasi {calendarMeta.label}
            </h3>
            {selectedCalendarDate && (
              <button
                type="button"
                onClick={onClearSelectedDate}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-900 text-white text-[11px] font-bold shrink-0"
              >
                <span>Tgl {selectedCalendarDate.slice(-2)}</span>
                <Icons.X size={12} />
              </button>
            )}
          </div>
          <span className="text-[13px] text-slate-400 shrink-0">
            {displayedMonthBookings.length} data
          </span>
        </div>

        {displayedMonthBookings.length === 0 ? (
          <p className="text-[15px] text-slate-400 py-4 text-center">
            {selectedCalendarDate
              ? 'Tidak ada reservasi yang menyentuh tanggal ini.'
              : 'Belum ada reservasi pada bulan ini.'}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 text-[15px]">
            {displayedMonthBookings.map((b) => renderBookingRow(b, false))}
          </ul>
        )}
      </div>
    </div>
  );
}
