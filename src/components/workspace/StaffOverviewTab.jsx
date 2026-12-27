import { useMemo, useState } from 'react';
import { Icons } from '../Icons';
import { formatDate, getYearMonthKey } from '../../lib/formatters';

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function getLocalTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatCompactRp(n) {
  const num = Number(n || 0);
  if (num >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')}jt`;
  if (num >= 1_000) return `${Math.round(num / 1_000)}rb`;
  return String(num);
}

export default function StaffOverviewTab({
  propertyName,
  displayMoney,
  hideAmounts,
  staffBudgetSummary,
  ownStaffBudgets,
  ownStaffLedger,
  bookings,
  getMemberLabel,
  onSelectTab,
  onOpenStaffExpense,
}) {
  const [chartOffset, setChartOffset] = useState(0);
  const todayIso = getLocalTodayIso();

  const checkInToday = useMemo(
    () =>
      bookings.filter(
        (b) => b.status !== 'cancelled' && b.status !== 'checked_out' && b.check_in === todayIso
      ),
    [bookings, todayIso]
  );

  const checkOutToday = useMemo(
    () =>
      bookings.filter(
        (b) => b.status !== 'cancelled' && b.status !== 'checked_out' && b.check_out === todayIso
      ),
    [bookings, todayIso]
  );

  const upcomingGuests = useMemo(
    () =>
      bookings
        .filter((b) => b.status === 'confirmed' && b.check_in > todayIso)
        .sort((a, b) => String(a.check_in).localeCompare(String(b.check_in))),
    [bookings, todayIso]
  );

  const latestTopUp = ownStaffBudgets[0] || null;
  const usagePct =
    staffBudgetSummary.totalAllocated > 0
      ? Math.min(
          100,
          Math.round((staffBudgetSummary.totalSpent / staffBudgetSummary.totalAllocated) * 100)
        )
      : 0;

  const monthlyExpenseChart = useMemo(() => {
    const now = new Date();
    const baseYear = now.getFullYear();
    const baseMonth = now.getMonth() + chartOffset;
    const months = [];
    const byKey = {};

    for (let i = -2; i <= 2; i += 1) {
      const d = new Date(baseYear, baseMonth + i, 1);
      const y = d.getFullYear();
      const m = d.getMonth();
      const key = `${y}-${String(m + 1).padStart(2, '0')}`;
      const row = {
        key,
        label: SHORT_MONTHS[m],
        yearShort: String(y).slice(-2),
        isCurrent: d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth(),
        spent: 0,
      };
      months.push(row);
      byKey[key] = row;
    }

    ownStaffLedger.forEach((e) => {
      const km = getYearMonthKey(e.entry_date || e.created_at);
      if (km?.monthKey && byKey[km.monthKey]) {
        byKey[km.monthKey].spent += Number(e.amount || 0);
      }
    });

    const maxSpent = Math.max(1, ...months.map((m) => m.spent));
    return { months, maxSpent };
  }, [ownStaffLedger, chartOffset]);

  return (
    <div className="space-y-4">
      <div className="bg-slate-900 text-white rounded-3xl p-5 shadow-lg space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[13px] text-slate-400 truncate">
              Saldo Petty Cash ({propertyName})
            </div>
            <div
              className={`text-3xl font-extrabold tracking-tight mt-1 ${
                staffBudgetSummary.cumulativeCash < 0 ? 'text-rose-400' : 'text-white'
              }`}
            >
              {displayMoney(staffBudgetSummary.cumulativeCash)}
            </div>
            <div className="text-[12px] text-slate-400 mt-1.5">
              <span className="text-amber-400 font-medium">
                Bulan ini: {displayMoney(staffBudgetSummary.monthlySpent)}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenStaffExpense}
            className="shrink-0 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-[13px] font-bold"
          >
            + Catat
          </button>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Terpakai</span>
            <span className="font-bold text-slate-200">{usagePct}%</span>
          </div>
          <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
            <div
              style={{ width: `${usagePct}%` }}
              className={`h-full rounded-full transition-all ${
                staffBudgetSummary.cumulativeCash < 0
                  ? 'bg-rose-500'
                  : usagePct >= 80
                    ? 'bg-amber-400'
                    : 'bg-emerald-400'
              }`}
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-3.5 space-y-1">
          <div className="text-[11px] text-slate-500">Check-In Hari Ini</div>
          <div className="text-xl font-extrabold text-emerald-600">
            {checkInToday.length} <span className="text-[11px] font-normal text-slate-500">tamu</span>
          </div>
          {checkInToday.length > 0 && (
            <div className="text-[11px] text-slate-500 truncate">
              {checkInToday.map((b) => b.guest_name).join(', ')}
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-3.5 space-y-1">
          <div className="text-[11px] text-slate-500">Check-Out Hari Ini</div>
          <div className="text-xl font-extrabold text-amber-600">
            {checkOutToday.length} <span className="text-[11px] font-normal text-slate-500">tamu</span>
          </div>
          {checkOutToday.length > 0 ? (
            <div className="text-[11px] text-slate-500 truncate">
              {checkOutToday.map((b) => b.guest_name).join(', ')}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onSelectTab('schedule')}
              className="text-[11px] font-semibold text-slate-400 hover:text-slate-700"
            >
              Jadwal →
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => onSelectTab('schedule')}
          className="text-left bg-white rounded-2xl border border-slate-200/80 shadow-sm p-3.5 space-y-1 hover:border-amber-300 transition"
        >
          <div className="text-[11px] text-slate-500">Akan Datang</div>
          <div className="text-xl font-extrabold text-sky-600">
            {upcomingGuests.length} <span className="text-[11px] font-normal text-slate-500">tamu</span>
          </div>
          <div className="text-[11px] text-slate-500 truncate">
            {upcomingGuests[0]
              ? `${upcomingGuests[0].guest_name} (${formatDate(upcomingGuests[0].check_in).slice(0, 6)})`
              : 'Kosong'}
          </div>
        </button>
      </div>

      {latestTopUp && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs text-slate-500">Top-Up Terakhir</div>
            <div className="text-[15px] font-bold text-slate-900 mt-0.5">
              +{displayMoney(latestTopUp.allocated_amount)}
            </div>
            <div className="text-[12px] text-slate-400 truncate">
              {formatDate(latestTopUp.period_start)} • {latestTopUp.notes || 'Petty cash'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onSelectTab('budget')}
            className="text-[12px] font-semibold text-amber-700 hover:underline shrink-0"
          >
            Riwayat →
          </button>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-bold text-slate-800">Grafik Pengeluaran</h2>
            <p className="text-[11px] text-slate-400 mt-0.5">Geser kiri/kanan untuk melihat bulan lain</p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setChartOffset((prev) => prev - 1)}
              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
              title="Geser bulan sebelumnya"
            >
              <Icons.ChevronLeft size={16} />
            </button>
            <button
              type="button"
              onClick={() => setChartOffset((prev) => prev + 1)}
              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
              title="Geser bulan berikutnya"
            >
              <Icons.ChevronRight size={16} />
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" />
            Pengeluaran
          </span>
          {chartOffset !== 0 && (
            <button
              type="button"
              onClick={() => setChartOffset(0)}
              className="text-[11px] font-semibold text-amber-700 hover:underline"
            >
              Bulan ini
            </button>
          )}
        </div>

        <div className="pt-2 grid grid-cols-5 gap-2 items-end h-32 border-b border-slate-100 pb-2">
          {monthlyExpenseChart.months.map((m) => {
            const spentPct =
              m.spent > 0 ? Math.max(10, Math.round((m.spent / monthlyExpenseChart.maxSpent) * 100)) : 0;

            return (
              <div key={m.key} className="flex flex-col items-center justify-end h-full gap-1 min-w-0">
                <div className="text-[10px] font-bold text-slate-500 tabular-nums truncate w-full text-center">
                  {m.spent > 0 ? (hideAmounts ? '•••' : formatCompactRp(m.spent)) : '-'}
                </div>
                <div className="w-full flex-1 flex items-end justify-center">
                  <div
                    style={{ height: spentPct > 0 ? `${spentPct}%` : '4px' }}
                    className={`w-7 sm:w-8 rounded-t-lg transition-all duration-300 ${
                      spentPct > 0 ? 'bg-rose-500' : 'bg-slate-100'
                    }`}
                  />
                </div>
                <div
                  className={`text-[10px] font-bold truncate ${
                    m.isCurrent ? 'text-slate-900' : 'text-slate-400'
                  }`}
                >
                  {m.label} {m.yearShort}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-1">
          <div className="text-xs text-slate-500">Pengeluaran Tahun {staffBudgetSummary.currentYear}</div>
          <div className="text-lg font-extrabold text-slate-900">
            {displayMoney(staffBudgetSummary.yearlySpent)}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-1">
          <div className="text-xs text-slate-500">Seluruh Pengeluaran</div>
          <div className="text-lg font-extrabold text-slate-900">
            {displayMoney(staffBudgetSummary.totalSpent)}
          </div>
          <div className="text-[11px] text-slate-400">{staffBudgetSummary.expenseCount} transaksi</div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-bold text-slate-800">Transaksi Terakhir</h2>
          <button
            type="button"
            onClick={() => onSelectTab('history')}
            className="text-[13px] font-semibold text-amber-700 hover:underline"
          >
            Lihat semua →
          </button>
        </div>
        {ownStaffLedger.length === 0 ? (
          <p className="text-[14px] text-slate-400 py-4 text-center">Belum ada transaksi kas.</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-[14px]">
            {ownStaffLedger.slice(0, 5).map((e) => (
              <li key={e.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border bg-rose-50 text-rose-700 border-rose-200/70 shrink-0">
                      {e.category || 'pengeluaran'}
                    </span>
                    <span className="text-[12px] text-slate-500 truncate">
                      {formatDate(e.entry_date)} • {getMemberLabel(e.created_by)}
                    </span>
                  </div>
                  {e.notes && <div className="text-[13px] text-slate-600 truncate mt-0.5">{e.notes}</div>}
                </div>
                <div className="font-bold tabular-nums shrink-0 text-rose-600">
                  -{displayMoney(e.amount)}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}