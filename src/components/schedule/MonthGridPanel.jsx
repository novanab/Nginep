import { useMemo } from 'react';
import { Icons } from '../Icons';
import { computeWeekLayouts, formatDate, getBookingBarStyle } from '../../lib/formatters';

export default function MonthGridPanel({
  meta,
  filteredCalendarBookings,
  selectedCalendarDate,
  onSelectDate,
  canEditBookings,
  onEditBooking,
  onPrevMonth,
  onNextMonth,
}) {
  const layouts = useMemo(
    () => computeWeekLayouts(meta.weeks, filteredCalendarBookings),
    [meta.weeks, filteredCalendarBookings]
  );

  return (
    <div className="w-1/3 shrink-0 space-y-2.5">
      <div className="flex items-center justify-between gap-2 px-0.5">
        <button
          type="button"
          onClick={onPrevMonth}
          className="p-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 shrink-0"
          aria-label="Bulan sebelumnya"
        >
          <Icons.ChevronLeft size={17} />
        </button>

        <div className="min-w-0 text-center">
          <h2 className="text-base font-bold text-slate-900 capitalize truncate">
            {meta.label}
          </h2>
          <p className="text-[12px] text-slate-500">geser untuk melihat bulan lainnya</p>
        </div>

        <button
          type="button"
          onClick={onNextMonth}
          className="p-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 shrink-0"
          aria-label="Bulan berikutnya"
        >
          <Icons.ChevronRight size={17} />
        </button>
      </div>

      <div className="grid grid-cols-7 text-center text-[11px] font-bold text-slate-400">
        {['M', 'S', 'S', 'R', 'K', 'J', 'S'].map((d, i) => (
          <div key={`${d}-${i}`}>{d}</div>
        ))}
      </div>

      <div className="space-y-1">
        {layouts.map(({ week, segments, overflowCounts }, wIdx) => {
          const hasLanes = segments.length > 0;
          const hasSecondLane = segments.some((s) => s.lane >= 1);
          const barAreaHeight = hasSecondLane ? 54 : hasLanes ? 28 : 0;

          return (
            <div
              key={`week-${meta.year}-${meta.month}-${wIdx}`}
              className="relative rounded-xl border border-slate-100 bg-slate-50/40 overflow-hidden"
            >
              <div className="grid grid-cols-7">
                {week.map((cell, cIdx) => {
                  if (cell.type === 'empty') {
                    return (
                      <div
                        key={cell.key}
                        className="h-16 border-r last:border-r-0 border-slate-100/70"
                      />
                    );
                  }
                  const isSelected = selectedCalendarDate === cell.iso;
                  const extraCount = overflowCounts[cIdx] || 0;
                  const isCheckoutDay = filteredCalendarBookings.some(
                    (b) => b.check_out === cell.iso
                  );

                  return (
                    <button
                      key={cell.key}
                      type="button"
                      onClick={() => onSelectDate(cell.iso)}
                      className={`h-16 pt-1.5 px-1 flex flex-col items-center justify-between border-r last:border-r-0 border-slate-100/70 transition ${
                        isSelected
                          ? 'bg-amber-50/90 ring-1 ring-inset ring-slate-900/30'
                          : 'hover:bg-slate-100/60'
                      }`}
                    >
                      <div className="flex items-center gap-1">
                        <span
                          className={`text-[12px] font-bold leading-none px-1.5 py-0.5 rounded-full ${
                            isSelected ? 'bg-slate-900 text-white' : 'text-slate-700'
                          }`}
                        >
                          {cell.day}
                        </span>
                        {isCheckoutDay && (
                          <span
                            className="w-1.5 h-1.5 rounded-full bg-amber-500"
                            title="Ada check-out"
                          />
                        )}
                      </div>
                      {extraCount > 0 && (
                        <span className="text-[10px] font-bold text-slate-600 bg-slate-200/80 rounded-full px-1.5 leading-tight mb-0.5">
                          +{extraCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {barAreaHeight > 0 && (
                <div
                  className="pointer-events-none relative -mt-7 mb-1 mx-0.5"
                  style={{ height: barAreaHeight }}
                >
                  {segments.map((seg) => {
                    const style = getBookingBarStyle(seg.booking.status);
                    const initial = (seg.booking.guest_name || '?').trim().charAt(0).toUpperCase();
                    const leftPct = (seg.startFrac / 7) * 100;
                    const widthPct = (seg.spanFrac / 7) * 100;
                    const topPx = seg.lane * 28;

                    return (
                      <button
                        key={seg.key}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (canEditBookings) {
                            onEditBooking(seg.booking);
                          } else {
                            onSelectDate(seg.booking.check_in);
                          }
                        }}
                        style={{
                          left: `calc(${leftPct}% + 1px)`,
                          width: `calc(${widthPct}% - 2px)`,
                          top: `${topPx}px`,
                        }}
                        className={`pointer-events-auto absolute h-6 flex items-center gap-1 px-1.5 text-[11px] font-bold shadow-xs transition active:scale-[0.98] overflow-hidden ${
                          style.bar
                        } ${seg.isActualCheckIn ? 'rounded-l-full' : 'rounded-l-sm'} ${
                          seg.isActualCheckOut ? 'rounded-r-full' : 'rounded-r-sm'
                        }`}
                        title={`${seg.booking.guest_name} (${formatDate(seg.booking.check_in)} → ${formatDate(seg.booking.check_out)})`}
                      >
                        <span
                          className={`w-4 h-4 rounded-full text-[9px] font-extrabold flex items-center justify-center shrink-0 ${style.badge}`}
                        >
                          {initial}
                        </span>
                        {seg.isCheckoutOnlyPiece ? (
                          <span className="text-[10px] leading-none opacity-85 shrink-0">↗</span>
                        ) : (
                          <span className="truncate">{seg.booking.guest_name}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}