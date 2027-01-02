import { Icons } from '../Icons';
import { formatDate, formatRupiah } from '../../lib/formatters';

function formatCompactRp(n) {
  const num = Number(n || 0);
  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')}jt`;
  if (abs >= 1_000) return `${sign}${Math.round(abs / 1_000)}rb`;
  return `${sign}${abs}`;
}

export default function OverviewTab({
  cashCardPeriod,
  setCashCardPeriod,
  activeCashCardData,
  heldDepositSummary,
  receivablesSummary,
  overdueBookings,
  onOpenGuestModal,
  isKostProperty,
  unitsCount,
  checkedInCount,
  upcomingCount,
  earningContainerRef,
  earningTrackRef,
  earningSwipeRef,
  onEarningTouchStart,
  onEarningTouchMove,
  onEarningTouchEnd,
  onCommitEarningStep,
  activeEarningSummary,
  onClearSelectedRevenueMonth,
  revenueChartOffset,
  selectedRevenueMonthKey,
  onResetRevenueChart,
  revenueChartData,
  activeChartMonthKey,
  onToggleRevenueMonthKey,
  activeChartMonthLabel,
  groupedRecentByCategory,
  onSelectTab,
  getMemberLabel,
  hideAmounts,
  displayMoney,
}) {
  return (
    <>
      <div className="bg-slate-900 text-white rounded-3xl p-5 shadow-lg space-y-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[12px] text-slate-300 truncate">{activeCashCardData.label}</div>
            <div className="text-3xl font-extrabold tracking-tight mt-1 tabular-nums">
              {cashCardPeriod !== 'all' && activeCashCardData.net > 0 ? '+' : ''}
              {displayMoney(activeCashCardData.net)}
            </div>
          </div>
          <div className="flex items-center bg-slate-800 p-0.5 rounded-xl shrink-0">
            {[
              { id: 'month', label: 'Bln' },
              { id: 'ytd', label: 'YTD' },
              { id: 'all', label: 'All' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setCashCardPeriod(opt.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                  cashCardPeriod === opt.id
                    ? 'bg-amber-400 text-slate-950 shadow-sm'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="pt-3 border-t border-slate-800 grid grid-cols-2 gap-3 text-[13px]">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-slate-300">
              Pemasukan Kas
            </div>
            <div className="text-[15px] font-bold text-emerald-400 mt-0.5 tabular-nums">
              ↗ {displayMoney(activeCashCardData.income)}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] uppercase tracking-wider text-slate-300">
              Pengeluaran
            </div>
            <div className="text-[15px] font-bold text-rose-400 mt-0.5 tabular-nums">
              ↘ {displayMoney(activeCashCardData.expense)}
            </div>
          </div>
        </div>

        <div className="text-[11px] text-slate-300/90 truncate">
          {activeCashCardData.compareText}
        </div>

        {heldDepositSummary.totalHeld > 0 && (
          <div className="text-[11px] text-amber-200/90 truncate">
            Deposit ditahan ({heldDepositSummary.count}):{' '}
            <strong className="tabular-nums">{displayMoney(heldDepositSummary.totalHeld)}</strong>
          </div>
        )}

        {receivablesSummary.totalPending > 0 && (
          <div className="pt-3 border-t border-slate-800 grid grid-cols-2 gap-2 text-[12px]">
            <div className="bg-slate-800/70 rounded-xl px-3 py-2">
              <div className="text-slate-300">
                Belum Lunas ({receivablesSummary.unpaidCount})
              </div>
              <div className="font-bold text-amber-300 mt-0.5 tabular-nums">
                {displayMoney(receivablesSummary.unpaidAmount)}
              </div>
            </div>
            <div className="bg-slate-800/70 rounded-xl px-3 py-2">
              <div className="text-slate-300">
                Menunggu Cair ({receivablesSummary.pendingPayoutCount})
              </div>
              <div className="font-bold text-sky-300 mt-0.5 tabular-nums">
                {displayMoney(receivablesSummary.pendingPayoutAmount)}
              </div>
            </div>
          </div>
        )}
      </div>

      {overdueBookings.length > 0 && (
        <button
          type="button"
          onClick={() => onOpenGuestModal('overdue')}
          className="w-full text-left bg-amber-50 hover:bg-amber-100/80 border border-amber-200 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 transition"
        >
          <div className="min-w-0">
            <div className="text-[13px] font-bold text-amber-900">
              {overdueBookings.length} reservasi terlewat belum ditutup
            </div>
            <div className="text-[12px] text-amber-700 truncate">
              Tap untuk selesaikan / tinjau
            </div>
          </div>
          <span className="text-[12px] font-bold text-amber-900 shrink-0">Tinjau →</span>
        </button>
      )}

      <div className="grid grid-cols-3 gap-2.5">
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-3.5">
          <div className="text-xs text-slate-500">
            {isKostProperty ? 'Total Kamar' : 'Tipe Unit'}
          </div>
          <div className="text-base font-extrabold text-slate-900 mt-1 truncate">
            {isKostProperty ? `${unitsCount} kamar` : 'Full Unit'}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onOpenGuestModal('checked_in')}
          className="text-left bg-white rounded-2xl border border-slate-200/80 shadow-sm p-3.5 hover:border-emerald-300 active:scale-[0.99] transition"
        >
          <div className="flex items-start justify-between gap-1 text-xs text-slate-500">
            <span>Sedang Menginap</span>
            <Icons.ChevronRight size={13} className="text-slate-400 shrink-0 mt-0.5" />
          </div>
          <div className="text-xl font-extrabold text-emerald-600 mt-1">
            {checkedInCount}{' '}
            <span className="text-xs font-normal text-slate-500">tamu</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onOpenGuestModal('confirmed')}
          className="text-left bg-white rounded-2xl border border-slate-200/80 shadow-sm p-3.5 hover:border-amber-300 active:scale-[0.99] transition"
        >
          <div className="flex items-start justify-between gap-1 text-xs text-slate-500">
            <span>Akan Datang</span>
            <Icons.ChevronRight size={13} className="text-slate-400 shrink-0 mt-0.5" />
          </div>
          <div className="text-xl font-extrabold text-amber-600 mt-1">
            {upcomingCount}{' '}
            <span className="text-xs font-normal text-slate-500">tamu</span>
          </div>
        </button>
      </div>

      <div
        onTouchStart={onEarningTouchStart}
        onTouchMove={onEarningTouchMove}
        onTouchEnd={onEarningTouchEnd}
        className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-3 touch-pan-y overscroll-x-contain select-none"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-[15px] font-bold text-slate-800">Earning vs Expense</h2>
            {activeEarningSummary.label && (
              <button
                type="button"
                onClick={onClearSelectedRevenueMonth}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold"
                title="Kembali ke bulan ini"
              >
                <span>{activeEarningSummary.label}</span>
                <Icons.X size={11} />
              </button>
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onCommitEarningStep(-1)}
              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
              title="Geser bulan sebelumnya"
            >
              <Icons.ChevronLeft size={16} />
            </button>
            <button
              type="button"
              onClick={() => onCommitEarningStep(1)}
              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
              title="Geser bulan berikutnya"
            >
              <Icons.ChevronRight size={16} />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
            <span>Paid:</span>
            <strong className="text-slate-900 tabular-nums">
              {displayMoney(activeEarningSummary.paid)}
            </strong>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-200" />
            <span>Upcoming:</span>
            <strong className="text-slate-900 tabular-nums">
              {displayMoney(activeEarningSummary.upcoming)}
            </strong>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" />
            <span>Expense:</span>
            <strong className="text-rose-700 tabular-nums">
              {displayMoney(activeEarningSummary.expense)}
            </strong>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span>Balance:</span>
            <strong
              className={`tabular-nums ${
                activeEarningSummary.balance >= 0 ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              {activeEarningSummary.balance > 0 ? '+' : ''}
              {displayMoney(activeEarningSummary.balance)}
            </strong>
          </span>
          {(revenueChartOffset !== 0 || selectedRevenueMonthKey) && (
            <button
              type="button"
              onClick={onResetRevenueChart}
              className="ml-auto text-[11px] font-semibold text-amber-700 hover:underline"
            >
              Bulan ini
            </button>
          )}
        </div>

        <div ref={earningContainerRef} className="pt-3 overflow-hidden border-b border-slate-100">
          <div
            ref={earningTrackRef}
            style={{
              width: '140%',
              willChange: 'transform',
            }}
            className="flex items-end h-48 pb-2"
          >
            {revenueChartData.months.map((m) => {
              const earningTotal = m.paid + m.upcoming;
              const earningPct = Math.round((earningTotal / revenueChartData.maxTotal) * 100);
              const expensePct = Math.round((m.expense / revenueChartData.maxTotal) * 100);
              const paidPct = earningTotal > 0 ? (m.paid / earningTotal) * 100 : 0;
              const upcomingPct = earningTotal > 0 ? (m.upcoming / earningTotal) * 100 : 0;
              const isSelected = activeChartMonthKey === m.key;

              return (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => {
                    if (earningSwipeRef.current.swiped) {
                      earningSwipeRef.current.swiped = false;
                      return;
                    }
                    onToggleRevenueMonthKey(m.key);
                  }}
                  style={{ width: '14.285714%' }}
                  className={`shrink-0 flex flex-col items-center justify-end h-full gap-1 min-w-0 rounded-xl px-0.5 py-1.5 transition ${
                    isSelected
                      ? 'bg-emerald-50/70 ring-1 ring-inset ring-emerald-400/50'
                      : 'hover:bg-slate-50'
                  }`}
                  title={`Lihat balance ${m.label} ${m.yearShort}`}
                >
                  <div className="flex flex-col items-center leading-tight w-full">
                    <span className="text-[9px] font-bold text-emerald-700 tabular-nums truncate w-full text-center">
                      {earningTotal > 0 ? (hideAmounts ? '•••' : formatCompactRp(earningTotal)) : '-'}
                    </span>
                    <span className="text-[9px] font-bold text-rose-600 tabular-nums truncate w-full text-center">
                      {m.expense > 0
                        ? hideAmounts
                          ? '-•••'
                          : `-${formatCompactRp(m.expense)}`
                        : '-'}
                    </span>
                  </div>

                  <div className="w-full flex-1 flex items-end justify-center gap-1 min-h-[76px] px-0.5">
                    <div
                      style={{ height: earningTotal > 0 ? `${Math.max(8, earningPct)}%` : '3px' }}
                      className="w-3 sm:w-3.5 rounded-t-md overflow-hidden flex flex-col-reverse bg-slate-100"
                    >
                      {m.paid > 0 && (
                        <div style={{ height: `${paidPct}%` }} className="w-full bg-emerald-500" />
                      )}
                      {m.upcoming > 0 && (
                        <div style={{ height: `${upcomingPct}%` }} className="w-full bg-emerald-200" />
                      )}
                    </div>
                    <div
                      style={{ height: m.expense > 0 ? `${Math.max(8, expensePct)}%` : '3px' }}
                      className="w-3 sm:w-3.5 rounded-t-md overflow-hidden flex flex-col-reverse bg-slate-100"
                    >
                      {m.expense > 0 && <div className="w-full h-full bg-rose-500" />}
                    </div>
                  </div>

                  <div
                    className={`text-[11px] leading-none font-bold truncate ${
                      isSelected
                        ? 'text-emerald-700 underline underline-offset-2'
                        : m.isCurrent
                          ? 'text-slate-900'
                          : 'text-slate-400'
                    }`}
                  >
                    {m.label} {m.yearShort}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-bold text-slate-800">Transaksi Terakhir</h2>
            <p className="text-[11px] text-slate-400">
              Bulan {activeChartMonthLabel} • {groupedRecentByCategory.totalCount} transaksi
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSelectTab('history')}
            className="text-[13px] font-semibold text-amber-700 hover:underline shrink-0"
          >
            Lihat semua →
          </button>
        </div>

        {groupedRecentByCategory.groups.length === 0 ? (
          <div className="py-5 text-center space-y-1.5">
            <p className="text-[14px] text-slate-400">
              Belum ada transaksi pada bulan {activeChartMonthLabel}.
            </p>
            <button
              type="button"
              onClick={() => onSelectTab('history')}
              className="text-[12px] font-semibold text-amber-700 hover:underline"
            >
              Buka Riwayat bulan lainnya →
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {groupedRecentByCategory.groups.map((group) => {
              const pct = Math.max(
                6,
                Math.round((group.total / groupedRecentByCategory.maxTotal) * 100)
              );
              return (
                <div
                  key={group.key}
                  className={`rounded-2xl border p-3 space-y-2 ${group.theme.cardBg}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${group.theme.dot}`} />
                      <span
                        className={`text-[11px] font-bold uppercase px-2 py-0.5 rounded-full border shrink-0 ${group.theme.badge}`}
                      >
                        {group.theme.label}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-500 shrink-0">
                        {group.items.length}x
                      </span>
                    </div>
                    <div
                      className={`text-[14px] font-extrabold tabular-nums shrink-0 ${group.theme.amount}`}
                    >
                      {group.isIncome ? '+' : '-'}
                      {displayMoney(group.total)}
                    </div>
                  </div>

                  <div className="h-1.5 w-full rounded-full bg-white/80 overflow-hidden">
                    <div
                      style={{ width: `${pct}%` }}
                      className={`h-full rounded-full transition-all duration-300 ${group.theme.bar}`}
                    />
                  </div>

                  <ul className="divide-y divide-slate-200/60">
                    {group.items.map((e) => (
                      <li
                        key={e.id}
                        className="py-1.5 first:pt-0.5 last:pb-0 flex items-center justify-between gap-2 text-[12px]"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-800 truncate flex items-center gap-1.5">
                            <span className="truncate">{e.notes || group.theme.label}</span>
                            {e._sync_status === 'pending' && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-bold shrink-0">
                                Pending Sync
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {formatDate(e.entry_date)} • {getMemberLabel(e.created_by)}
                          </div>
                        </div>
                        <span
                          className={`font-bold tabular-nums shrink-0 ${
                            group.isIncome ? 'text-emerald-700' : 'text-slate-700'
                          }`}
                        >
                          {displayMoney(e.amount)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
