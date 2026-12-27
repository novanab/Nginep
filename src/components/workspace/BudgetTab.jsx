import { useState } from 'react';
import { formatDate } from '../../lib/formatters';
import { Icons } from '../Icons';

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
  onEditTopUp,
  onDeleteTopUp,
}) {
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({
    allocated_amount: '',
    period_start: '',
    notes: '',
  });
  const [savingId, setSavingId] = useState(null);

  const startEdit = (row) => {
    setEditingId(row.id);
    setEditForm({
      allocated_amount: String(row.allocated_amount ?? ''),
      period_start: row.period_start || new Date().toISOString().slice(0, 10),
      notes: row.notes || '',
    });
  };

  const submitEdit = async (e, row) => {
    e.preventDefault();
    if (!onEditTopUp) return;
    setSavingId(row.id);
    try {
      await onEditTopUp(row, editForm);
      setEditingId(null);
    } finally {
      setSavingId(null);
    }
  };

  const getInitial = (label) => {
    const clean = String(label || '').trim();
    return clean ? clean[0].toUpperCase() : 'S';
  };

  return (
    <div className="space-y-4">
      {/* Kartu Ringkasan Dark Navy */}
      <div className="bg-slate-900 text-white rounded-3xl p-5 shadow-lg space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Petty Cash Staff
            </div>
            <div className="text-3xl font-extrabold tracking-tight mt-1">
              {displayMoney(staffTopUpSummary.grandCashOnHand)}
            </div>
            <div className="text-[12px] text-slate-400 mt-1">Sisa kas seluruh anggota</div>
          </div>
          {canManageBudget && (
            <button
              type="button"
              onClick={() => setShowTopUpForm((v) => !v)}
              className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-[13px] font-bold shrink-0 transition"
            >
              {showTopUpForm ? 'Tutup' : '+ Top-Up'}
            </button>
          )}
        </div>

        <div className="pt-3 border-t border-slate-800 flex items-center justify-between text-[13px]">
          <div>
            <span className="text-slate-400">Total Top-Up: </span>
            <span className="font-bold text-white">
              {displayMoney(staffTopUpSummary.grandTotal)}
            </span>
          </div>
          <div className="text-right">
            <span className="text-slate-400">Terpakai: </span>
            <span className="font-bold text-amber-400">
              {displayMoney(staffTopUpSummary.grandSpent)}
            </span>
          </div>
        </div>

        {canManageBudget && showTopUpForm && (
          <form
            onSubmit={onSubmitTopUp}
            className="pt-3.5 border-t border-slate-800 space-y-2.5 text-slate-900"
          >
            {payableTeamMembers.length > 0 ? (
              <select
                value={topUpForm.staffId}
                onChange={(e) => setTopUpForm((p) => ({ ...p, staffId: e.target.value }))}
                className="w-full border border-slate-700 bg-slate-800 text-white rounded-xl px-3.5 py-3 text-[14px]"
              >
                {payableTeamMembers.map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {getMemberLabel(m.user_id)} ({m.role})
                  </option>
                ))}
              </select>
            ) : (
              <p className="text-[13px] text-amber-200 bg-amber-950/70 border border-amber-700/60 rounded-xl px-3.5 py-2.5">
                Belum ada anggota tim (staff/manager) aktif. Tambahkan di <b>Kelola → Kelola Tim</b>.
              </p>
            )}
            <input
              type="number"
              required
              min="1"
              value={topUpForm.amount}
              onChange={(e) => setTopUpForm((p) => ({ ...p, amount: e.target.value }))}
              placeholder="Nominal top-up (Rp)"
              className="w-full border border-slate-700 bg-slate-800 text-white placeholder:text-slate-400 rounded-xl px-3.5 py-3 text-[14px]"
            />
            <input
              value={topUpForm.notes}
              onChange={(e) => setTopUpForm((p) => ({ ...p, notes: e.target.value }))}
              placeholder="Catatan (mis. Operasional mingguan)"
              className="w-full border border-slate-700 bg-slate-800 text-white placeholder:text-slate-400 rounded-xl px-3.5 py-3 text-[14px]"
            />
            <label className="flex items-center gap-2 text-[12px] text-slate-300">
              <input
                type="checkbox"
                checked={topUpForm.ignoreCarryover}
                onChange={(e) =>
                  setTopUpForm((p) => ({ ...p, ignoreCarryover: e.target.checked }))
                }
                className="w-4 h-4 rounded"
              />
              Abaikan sisa saldo sebelumnya (reset periode baru)
            </label>
            <button
              disabled={payableTeamMembers.length === 0}
              className="w-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 rounded-xl py-3 text-[14px] font-extrabold transition"
            >
              Simpan Top-Up Budget
            </button>
          </form>
        )}
      </div>

      {/* Posisi Kas Anggota */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Posisi Kas Anggota
          </h3>
          <span className="text-xs text-slate-400">{pettyCashRecipientCards.length} orang</span>
        </div>

        {pettyCashRecipientCards.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 text-center text-[14px] text-slate-400">
            Belum ada penerima petty cash.
          </div>
        ) : (
          <div className="space-y-2.5">
            {pettyCashRecipientCards.map((row) => {
              const label = getMemberLabel(row.userId);
              const ratio =
                row.totalAllocated > 0
                  ? Math.min(100, Math.max(0, (row.totalSpent / row.totalAllocated) * 100))
                  : 0;
              const isOver = row.cumulativeCashOnHand < 0;

              return (
                <div
                  key={row.userId}
                  className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-700 font-bold text-sm flex items-center justify-center shrink-0">
                        {getInitial(label)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-900 text-[14px] truncate">
                            {label}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px] font-bold uppercase shrink-0">
                            {row.role}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 truncate mt-0.5">
                          Terpakai {displayMoney(row.totalSpent)} dari{' '}
                          {displayMoney(row.totalAllocated)}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0 space-y-1">
                      <div
                        className={`text-sm font-extrabold tabular-nums ${
                          isOver ? 'text-rose-600' : 'text-emerald-600'
                        }`}
                      >
                        {displayMoney(row.cumulativeCashOnHand)}
                      </div>
                      {canManageBudget && (
                        <button
                          type="button"
                          onClick={() => onOpenTopUpForMember(row.userId)}
                          className="px-3 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition"
                        >
                          Top-Up
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      style={{ width: `${ratio}%` }}
                      className={`h-full rounded-full transition-all ${
                        isOver ? 'bg-rose-500' : ratio > 75 ? 'bg-amber-500' : 'bg-emerald-500'
                      }`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Riwayat Top-Up dengan Pill Filter + Edit/Hapus */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[15px] font-bold text-slate-900">Riwayat Top-Up</h3>
          <span className="text-xs text-slate-400">{filteredTopUpHistory.length} transaksi</span>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => setTopUpHistoryFilter('all')}
            className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition ${
              topUpHistoryFilter === 'all'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Semua
          </button>
          {pettyCashRecipientCards.map((r) => (
            <button
              key={r.userId}
              type="button"
              onClick={() => setTopUpHistoryFilter(r.userId)}
              className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition ${
                topUpHistoryFilter === r.userId
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {getMemberLabel(r.userId)}
            </button>
          ))}
        </div>

        {filteredTopUpHistory.length === 0 ? (
          <p className="text-[14px] text-slate-400 py-4 text-center">Belum ada riwayat top-up.</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-[14px]">
            {filteredTopUpHistory.map((b) => {
              const isEditing = editingId === b.id;
              return (
                <li key={b.id} className="py-3 space-y-2">
                  {isEditing ? (
                    <form onSubmit={(e) => submitEdit(e, b)} className="space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="number"
                          required
                          min="1"
                          value={editForm.allocated_amount}
                          onChange={(e) =>
                            setEditForm((p) => ({ ...p, allocated_amount: e.target.value }))
                          }
                          placeholder="Nominal (Rp)"
                          className="border border-slate-300 rounded-xl px-3 py-2 text-[14px]"
                        />
                        <input
                          type="date"
                          required
                          value={editForm.period_start}
                          onChange={(e) =>
                            setEditForm((p) => ({ ...p, period_start: e.target.value }))
                          }
                          className="border border-slate-300 rounded-xl px-3 py-2 text-[14px]"
                        />
                      </div>
                      <input
                        value={editForm.notes}
                        onChange={(e) => setEditForm((p) => ({ ...p, notes: e.target.value }))}
                        placeholder="Catatan top-up"
                        className="w-full border border-slate-300 rounded-xl px-3 py-2 text-[14px]"
                      />
                      <div className="flex gap-2">
                        <button
                          type="submit"
                          disabled={savingId === b.id}
                          className="px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold disabled:opacity-50"
                        >
                          {savingId === b.id ? 'Menyimpan...' : 'Simpan'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="px-3.5 py-2 rounded-lg border border-slate-200 text-slate-600 text-xs"
                        >
                          Batal
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 truncate">
                          {getMemberLabel(b.user_id)}
                        </div>
                        <div className="text-xs text-slate-500 truncate mt-0.5">
                          {formatDate(b.period_start)} • {b.notes || 'Top-Up Petty Cash'}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="font-bold text-emerald-600 tabular-nums mr-0.5">
                          +{displayMoney(b.allocated_amount)}
                        </span>
                        {canManageBudget && (
                          <>
                            <button
                              type="button"
                              onClick={() => startEdit(b)}
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                              title="Edit top-up"
                            >
                              <Icons.Edit size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteTopUp?.(b)}
                              className="p-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100"
                              title="Hapus top-up"
                            >
                              <Icons.Trash2 size={14} />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}