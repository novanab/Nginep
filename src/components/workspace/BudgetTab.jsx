// src/components/workspace/BudgetTab.jsx
import { Icons } from '../Icons';
import { formatDate } from '../../lib/formatters';

export default function BudgetTab({
  canManageBudget,
  displayMoney,
  staffTopUpSummary,
  showTopUpForm,
  setShowTopUpForm,
  payableTeamMembers,
  getMemberLabel,
  topUpForm,
  setTopUpForm,
  onSubmitTopUp,
  pettyCashRecipientCards,
  onOpenTopUpForMember,
  topUpHistoryFilter,
  setTopUpHistoryFilter,
  filteredTopUpHistory,
}) {
  if (!canManageBudget) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 text-[15px] text-slate-500">
        Akun Anda tidak memiliki izin mengelola budget staff.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="bg-slate-900 text-white rounded-3xl p-5 shadow-lg space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[12px] uppercase tracking-wider text-slate-400">
              Saldo Kas di Anggota
            </div>
            <div className="text-3xl font-extrabold tracking-tight mt-1">
              {displayMoney(staffTopUpSummary.grandCashOnHand)}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowTopUpForm((prev) => !prev)}
            className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[13px] font-extrabold shrink-0 transition"
          >
            {showTopUpForm ? 'Tutup' : '+ Top-Up'}
          </button>
        </div>
        <div className="pt-3 border-t border-slate-800 flex items-center justify-between text-[13px] text-slate-300">
          <span>Total Top-Up: {displayMoney(staffTopUpSummary.grandTotal)}</span>
          <span>Terpakai: {displayMoney(staffTopUpSummary.grandSpent)}</span>
        </div>
      </div>

      {showTopUpForm && (
        <form
          onSubmit={onSubmitTopUp}
          className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-[15px] font-bold text-slate-900">Top-Up Petty Cash</h3>
            <button
              type="button"
              onClick={() => setShowTopUpForm(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
            >
              <Icons.X size={16} />
            </button>
          </div>
          {payableTeamMembers.length > 0 ? (
            <select
              value={topUpForm.staffId}
              onChange={(e) => setTopUpForm((p) => ({ ...p, staffId: e.target.value }))}
              className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
            >
              {payableTeamMembers.map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {getMemberLabel(m.user_id)} ({m.role})
                </option>
              ))}
            </select>
          ) : (
            <input
              value={topUpForm.staffId}
              onChange={(e) => setTopUpForm((p) => ({ ...p, staffId: e.target.value }))}
              placeholder="UUID user_id penerima"
              className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[13px]"
            />
          )}
          <input
            type="number"
            min="1"
            required
            value={topUpForm.amount}
            onChange={(e) => setTopUpForm((p) => ({ ...p, amount: e.target.value }))}
            placeholder="Nominal top-up (Rp)"
            className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
          />
          <input
            value={topUpForm.notes}
            onChange={(e) => setTopUpForm((p) => ({ ...p, notes: e.target.value }))}
            placeholder="Catatan (opsional)"
            className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
          />
          <label className="flex items-center gap-2 text-[13px] text-slate-600">
            <input
              type="checkbox"
              checked={topUpForm.ignoreCarryover}
              onChange={(e) =>
                setTopUpForm((p) => ({ ...p, ignoreCarryover: e.target.checked }))
              }
              className="w-4 h-4 rounded"
            />
            Abaikan potongan minus sebelumnya
          </label>
          <button className="w-full bg-slate-900 hover:bg-slate-800 text-white rounded-xl py-3 text-[15px] font-bold">
            Kirim Top-Up
          </button>
        </form>
      )}

      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-[13px] font-bold uppercase tracking-wider text-slate-500">
            Posisi Kas Anggota
          </h2>
          <span className="text-xs text-slate-400">{pettyCashRecipientCards.length} orang</span>
        </div>

        {pettyCashRecipientCards.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 text-[14px] text-slate-400 text-center">
            Belum ada anggota dengan petty cash.
          </div>
        ) : (
          pettyCashRecipientCards.map((row) => {
            const label = getMemberLabel(row.userId);
            const initial = label.trim().charAt(0).toUpperCase() || '?';
            const ratio =
              row.totalAllocated > 0
                ? Math.min(100, Math.round((row.totalSpent / row.totalAllocated) * 100))
                : 0;
            const isMinus = row.cumulativeCashOnHand < 0;

            return (
              <div
                key={row.userId}
                className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-2xl bg-slate-100 text-slate-800 font-extrabold text-sm flex items-center justify-center shrink-0">
                      {initial}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-slate-900 truncate">{label}</span>
                        <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 shrink-0">
                          {row.role}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        Terpakai {displayMoney(row.totalSpent)} dari{' '}
                        {displayMoney(row.totalAllocated)}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={`text-sm font-extrabold tabular-nums ${
                        isMinus ? 'text-rose-600' : 'text-emerald-600'
                      }`}
                    >
                      {displayMoney(row.cumulativeCashOnHand)}
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenTopUpForMember(row.userId)}
                      className="mt-1 px-3 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold"
                    >
                      Top-Up
                    </button>
                  </div>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    style={{ width: `${ratio}%` }}
                    className={`h-full rounded-full transition-all ${
                      isMinus ? 'bg-rose-500' : 'bg-amber-500'
                    }`}
                  />
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[15px] font-bold text-slate-900">Riwayat Top-Up</h2>
          <span className="text-xs text-slate-400">{filteredTopUpHistory.length} transaksi</span>
        </div>

        {pettyCashRecipientCards.length > 1 && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => setTopUpHistoryFilter('all')}
              className={`px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap ${
                topUpHistoryFilter === 'all'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              Semua
            </button>
            {pettyCashRecipientCards.map((r) => (
              <button
                key={r.userId}
                type="button"
                onClick={() => setTopUpHistoryFilter(r.userId)}
                className={`px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap ${
                  topUpHistoryFilter === r.userId
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {getMemberLabel(r.userId)}
              </button>
            ))}
          </div>
        )}

        {filteredTopUpHistory.length === 0 ? (
          <p className="text-[14px] text-slate-400 py-4 text-center">Belum ada riwayat top-up.</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-[14px] max-h-72 overflow-y-auto">
            {filteredTopUpHistory.map((b) => (
              <li key={b.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 truncate">
                    {getMemberLabel(b.user_id)}
                  </div>
                  <div className="text-xs text-slate-500 truncate mt-0.5">
                    {formatDate(b.period_start)}
                    {b.notes ? ` • ${b.notes}` : ''}
                  </div>
                </div>
                <div className="font-bold text-emerald-600 tabular-nums shrink-0">
                  +{displayMoney(b.allocated_amount)}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}