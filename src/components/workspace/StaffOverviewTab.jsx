import { useMemo } from 'react';
import { Icons } from '../Icons';
import { formatDate, formatRupiah, getYearMonthKey } from '../../lib/formatters';

function getTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getCategoryBadgeStyle(category) {
  if (category === 'gaji') return 'bg-amber-50 text-amber-800 border-amber-200/70';
  return 'bg-rose-50 text-rose-700 border-rose-200/70';
}

export default function StaffOverviewTab({
  propertyName,
  displayMoney,
  hideAmounts,
  staffBudgetSummary,
  ownStaffBudgets,
  ownStaffLedger,
  bookings = [],
  getMemberLabel,
  onSelectTab,
  onOpenStaffExpense,
}) {
  const todayIso = useMemo(() => getTodayIso(), []);

  const todayOps = useMemo(() => {
    const activeBookings = bookings.filter((b) => b.status !== 'cancelled');
    const checkInsToday = activeBookings.filter((b) => b.check_in === todayIso);
    const checkOutsToday = activeBookings.filter((b) => b.check_out === todayIso);
    return { checkInsToday, checkOutsToday };
  }, [bookings, todayIso]);

  const latestTopUp = useMemo(() => {
    if (!ownStaffBudgets || ownStaffBudgets.length === 0) return null;
    return [...ownStaffBudgets].sort((a, b) =>
      String(b.period_start || b.created_at || '').localeCompare(
        String(a.period_start || a.created_at || '')
      )
    )[0];
  }, [ownStaffBudgets]);

  const monthlyCategoryBreakdown = useMemo(() => {
    const now = new Date();
    const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const totals = new Map();
    let monthTotal = 0;

    ownStaffLedger.forEach((entry) => {
      const key = getYearMonthKey(entry.entry_date || entry.created_at);
      if (key?.monthKey !== currentMonthKey) return;
      const amt = Number(entry.amount || 0);
      const cat = entry.category || 'lainnya';
      monthTotal += amt;
      totals.set(cat, (totals.get(cat) || 0) + amt);
    });

    const items = Array.from(totals.entries())
      .map(([category, amount]) => ({
        category,
        amount,
        pct: monthTotal > 0 ? Math.round((amount / monthTotal) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 3);

    return { items, monthTotal };
  }, [ownStaffLedger]);

  const usagePct = useMemo(() => {
    const alloc = Number(staffBudgetSummary.totalAllocated || 0);
    if (alloc <= 0) return 0;
    const spent = Math.max(0, Number(staffBudgetSummary.totalSpent || 0));
    return Math.min(100, Math.round((spent / alloc) * 100));
  }, [staffBudgetSummary.totalAllocated, staffBudgetSummary.totalSpent]);

  return (
    <div className="space-y-4">
      <div className="bg-slate-900 text-white rounded-3xl p-5 shadow-lg space-y-3.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-[13px] text-slate-400">
              Sisa Kas Petty Cash ({propertyName})
            </div>
            <div className="text-3xl font-extrabold tracking-tight mt-1">
              {displayMoney(staffBudgetSummary.cumulativeCash)}
            </div>
            <div className="text-[13px] text-slate-400 mt-1.5">
              Total top-up: {displayMoney(staffBudgetSummary.totalAllocated)} •{' '}
              <span className="text-amber-400">
                Bulan ini: {displayMoney(staffBudgetSummary.monthlySpent)}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenStaffExpense}
            className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-[12px] font-bold transition"
          >
            <Icons.Plus size={14} />
            <span>Catat</span>
          </button>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Terpakai dari total top-up</span>
            <span className="font-bold text-slate-200 tabular-nums">
              {hideAmounts ? '••%' : `${usagePct}%`}
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              style={{ width: `${usagePct}%` }}
              className={`h-full rounded-full transition-all ${
                staffBudgetSummary.level === 'over' ? 'bg-rose-400' : 'bg-emerald-400'
              }`}
            />
          </div>
        </div>
      </div>

      {staffBudgetSummary.level === 'over' && (
        <div className="text-[13px] bg-rose-50 text-rose-700 border border-rose-200 p-3.5 rounded-2xl">
          Peringatan: kas total minus ({formatRupiah(Math.abs(staffBudgetSummary.cumulativeCash))}).
          Anda tetap bisa mencatat pengeluaran.
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => onSelectTab('schedule')}
          className="text-left bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 hover:border-emerald-300 transition"
        >
          <div className="text-[12px] text-slate-500">Check-In Hari Ini</div>
          <div className="text-2xl font-extrabold text-emerald-600 mt-1">
            {todayOps.checkInsToday.length}{' '}
            <span className="text-xs font-normal text-slate-500">tamu</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5 truncate">
            {todayOps.checkInsToday[0]?.guest_name || 'Lihat jadwal →'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('schedule')}
          className="text-left bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 hover:border-amber-300 transition"
        >
          <div className="text-[12px] text-slate-500">Check-Out Hari Ini</div>
          <div className="text-2xl font-extrabold text-amber-600 mt-1">
            {todayOps.checkOutsToday.length}{' '}
            <span className="text-xs font-normal text-slate-500">tamu</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5 truncate">
            {todayOps.checkOutsToday[0]?.guest_name || 'Lihat jadwal →'}
          </div>
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[12px] text-slate-500">Top-Up Terakhir</div>
          {latestTopUp ? (
            <>
              <div className="text-[15px] font-bold text-slate-900 mt-0.5">
                +{displayMoney(latestTopUp.allocated_amount)}
              </div>
              <div className="text-[12px] text-slate-500 truncate">
                {formatDate(latestTopUp.period_start || latestTopUp.created_at)}
                {latestTopUp.notes ? ` • ${latestTopUp.notes}` : ''}
              </div>
            </>
          ) : (
            <div className="text-[13px] text-slate-400 mt-0.5">Belum ada top-up</div>
          )}
        </div>
        <button
          type="button"
          onClick={() => onSelectTab('budget')}
          className="text-[12px] font-semibold text-amber-700 hover:underline shrink-0"
        >
          Riwayat →
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4">
          <div className="text-[13px] text-slate-500">
            Pengeluaran Tahun {staffBudgetSummary.currentYear}
          </div>
          <div className="text-lg font-extrabold text-slate-900 mt-1">
            {displayMoney(staffBudgetSummary.yearlySpent)}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4">
          <div className="text-[13px] text-slate-500">Seluruh Pengeluaran Dikelola</div>
          <div className="text-lg font-extrabold text-slate-900 mt-1">
            {displayMoney(staffBudgetSummary.totalSpent)}
          </div>
          <div className="text-xs text-slate-400 mt-0.5">
            {staffBudgetSummary.expenseCount} transaksi
          </div>
        </div>
      </div>

      {monthlyCategoryBreakdown.items.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-bold text-slate-800">Kategori Bulan Ini</h2>
            <span className="text-[12px] text-slate-400 tabular-nums">
              {displayMoney(monthlyCategoryBreakdown.monthTotal)}
            </span>
          </div>
          <ul className="space-y-2 text-[13px]">
            {monthlyCategoryBreakdown.items.map((item) => (
              <li key={item.category} className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700 capitalize">{item.category}</span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {displayMoney(item.amount)}{' '}
                    {!hideAmounts && (
                      <span className="text-[11px] font-normal text-slate-400">({item.pct}%)</span>
                    )}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    style={{ width: `${item.pct}%` }}
                    className="h-full rounded-full bg-slate-700"
                  />
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-bold text-slate-800">Riwayat Kas Terakhir</h2>
          <button
            type="button"
            onClick={() => onSelectTab('history')}
            className="text-[13px] font-semibold text-amber-700 hover:underline"
          >
            Lihat semua →
          </button>
        </div>
        {ownStaffLedger.length === 0 ? (
          <p className="text-[15px] text-slate-400 py-4 text-center">Belum ada transaksi kas.</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-[15px]">
            {ownStaffLedger.slice(0, 5).map((e) => {
              const categoryLabel = e.category || e.entry_type;
              return (
                <li key={e.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[11px] font-bold uppercase px-2 py-0.5 rounded-full border shrink-0 ${getCategoryBadgeStyle(
                          categoryLabel
                        )}`}
                      >
                        {categoryLabel}
                      </span>
                      <span className="text-[13px] text-slate-500 truncate">
                        {formatDate(e.entry_date)} • {getMemberLabel(e.created_by)}
                      </span>
                    </div>
                    {e.notes && (
                      <div className="text-[13px] text-slate-600 truncate mt-0.5">{e.notes}</div>
                    )}
                  </div>
                  <div className="font-bold tabular-nums shrink-0 text-rose-600">
                    -{displayMoney(e.amount)}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}