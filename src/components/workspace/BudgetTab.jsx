import { useMemo, useState } from 'react';
import { Icons } from '../Icons';
import { formatDate, getYearMonthKey } from '../../lib/formatters';
import { formatThousandsId } from '../../lib/moneyInput';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function formatMonthGroupLabel(monthKey) {
  if (!monthKey || monthKey === 'unknown') return 'Tanpa tanggal';
  const [y, m] = monthKey.split('-');
  const idx = Math.max(0, Math.min(11, Number(m || 1) - 1));
  return `${MONTH_NAMES[idx]} ${y}`;
}

export default function BudgetTab({
  canManageBudget,
  isPropertyFrozen = false,
  isOffline = false,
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
  const [periodFilter, setPeriodFilter] = useState('all');
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [expandedRowId, setExpandedRowId] = useState(null);
  const [editingRowId, setEditingRowId] = useState(null);
  const [editPatch, setEditPatch] = useState({
    allocated_amount: '',
    period_start: '',
    notes: '',
  });
  const [savingEdit, setSavingEdit] = useState(false);

  const canMutateBudget = canManageBudget && !isPropertyFrozen;

  const now = new Date();
  const currentYear = String(now.getFullYear());
  const currentMonthKey = `${currentYear}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const periodFilteredHistory = useMemo(() => {
    if (periodFilter === 'all') return filteredTopUpHistory;
    return filteredTopUpHistory.filter((b) => {
      const ym = getYearMonthKey(b.period_start || b.created_at);
      if (periodFilter === 'month') return ym?.monthKey === currentMonthKey;
      if (periodFilter === 'ytd') return ym?.year === currentYear;
      return true;
    });
  }, [filteredTopUpHistory, periodFilter, currentMonthKey, currentYear]);

  const visibleHistoryRows = useMemo(() => {
    return showAllHistory ? periodFilteredHistory : periodFilteredHistory.slice(0, 5);
  }, [periodFilteredHistory, showAllHistory]);

  const groupedByMonth = useMemo(() => {
    const map = new Map();
    visibleHistoryRows.forEach((b) => {
      const ym = getYearMonthKey(b.period_start || b.created_at);
      const key = ym?.monthKey || 'unknown';
      if (!map.has(key)) {
        map.set(key, {
          key,
          label: formatMonthGroupLabel(key),
          subtotal: 0,
          items: [],
        });
      }
      const g = map.get(key);
      g.subtotal += Number(b.allocated_amount || 0);
      g.items.push(b);
    });
    return Array.from(map.values());
  }, [visibleHistoryRows]);

  const remainingCount = Math.max(0, periodFilteredHistory.length - visibleHistoryRows.length);

  const startEdit = (b) => {
    if (!canMutateBudget) return;
    setExpandedRowId(b.id);
    setEditingRowId(b.id);
    setEditPatch({
      allocated_amount: b.allocated_amount != null ? formatThousandsId(b.allocated_amount) : '',
      period_start: b.period_start || '',
      notes: b.notes || '',
    });
  };

  const handleSaveEdit = async (b) => {
    if (!canMutateBudget) return;
    setSavingEdit(true);
    try {
      await onEditTopUp(b, editPatch);
      setEditingRowId(null);
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <div className="space-y-4">
      {isPropertyFrozen && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[12px] text-amber-900 font-semibold">
          Unit dibekukan — top-up baru, edit, dan hapus petty cash dikunci.
        </div>
      )}

      <div className="bg-slate-900 text-white rounded-3xl p-5 shadow-lg space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-[12px] text-slate-300">Sisa Petty Cash Tim</div>
            <div className="text-3xl font-extrabold tracking-tight mt-1 tabular-nums">
              {displayMoney(staffTopUpSummary?.grandCashOnHand || 0)}
            </div>
          </div>
          {canMutateBudget && (
            <button
              type="button"
              onClick={() => setShowTopUpForm((v) => !v)}
              className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-[13px] font-bold shrink-0"
            >
              {showTopUpForm ? 'Tutup Form' : '+ Top-Up'}
            </button>
          )}
        </div>
        <div className="pt-3 border-t border-slate-800 grid grid-cols-2 gap-3 text-[13px]">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-slate-300">
              Total Disalurkan
            </div>
            <div className="text-[15px] font-bold text-emerald-400 mt-0.5 tabular-nums">
              {displayMoney(staffTopUpSummary?.grandTotal || 0)}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] uppercase tracking-wider text-slate-300">
              Total Terpakai
            </div>
            <div className="text-[15px] font-bold text-rose-400 mt-0.5 tabular-nums">
              {displayMoney(staffTopUpSummary?.grandSpent || 0)}
            </div>
          </div>
        </div>
      </div>

      {canMutateBudget && showTopUpForm && (
        <form
          onSubmit={onSubmitTopUp}
          className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-3"
        >
          <h3 className="text-[15px] font-bold text-slate-800">Top-Up Petty Cash Baru</h3>
          {isOffline && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200/90 text-xs text-amber-800 font-medium">
              Anda sedang offline. Top-up petty cash membutuhkan koneksi internet agar perhitungan
              carryover saldo akurat.
            </div>
          )}
          <select
            required
            disabled={isOffline}
            value={topUpForm.staffId}
            onChange={(e) => setTopUpForm((prev) => ({ ...prev, staffId: e.target.value }))}
            className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[14px] disabled:opacity-60"
          >
            <option value="">Pilih staff / manager...</option>
            {payableTeamMembers.map((m) => (
              <option key={m.user_id} value={m.user_id}>
                {getMemberLabel(m.user_id)} ({m.role})
              </option>
            ))}
          </select>
          <input
            type="text"
            inputMode="numeric"
            required
            disabled={isOffline}
            placeholder="Nominal top-up (Rp)"
            value={topUpForm.amount}
            onChange={(e) =>
              setTopUpForm((prev) => ({ ...prev, amount: formatThousandsId(e.target.value) }))
            }
            className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[14px] tabular-nums disabled:opacity-60"
          />
          <input
            disabled={isOffline}
            placeholder="Catatan (opsional)"
            value={topUpForm.notes}
            onChange={(e) => setTopUpForm((prev) => ({ ...prev, notes: e.target.value }))}
            className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[14px] disabled:opacity-60"
          />
          <label className="flex items-center gap-2 text-[13px] text-slate-600">
            <input
              type="checkbox"
              disabled={isOffline}
              checked={Boolean(topUpForm.ignoreCarryover)}
              onChange={(e) =>
                setTopUpForm((prev) => ({ ...prev, ignoreCarryover: e.target.checked }))
              }
            />
            Abaikan carryover saldo sebelumnya
          </label>
          <button
            type="submit"
            disabled={isOffline}
            className="w-full bg-slate-900 hover:bg-slate-800 text-white rounded-xl py-3 text-[14px] font-bold disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isOffline ? 'Offline — butuh internet untuk top-up' : 'Simpan Top-Up'}
          </button>
        </form>
      )}

      {pettyCashRecipientCards.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-2.5">
          <h2 className="text-[15px] font-bold text-slate-800">Ringkasan per Penerima</h2>
          <div className="space-y-2">
            {pettyCashRecipientCards.map((row) => {
              const isSelected = topUpHistoryFilter === row.userId;
              const isOver = row.cumulativeCashOnHand < 0;
              return (
                <div
                  key={row.userId}
                  className={`rounded-2xl border p-3 space-y-2 transition ${
                    isSelected
                      ? 'bg-slate-50 border-slate-900/40 ring-1 ring-slate-900/15'
                      : 'bg-slate-50/60 border-slate-200/80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-[14px] text-slate-900 truncate">
                        {getMemberLabel(row.userId)}
                      </div>
                      <div className="text-[11px] text-slate-500 uppercase">
                        {row.role} • {row.topUpCount}x top-up
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[11px] text-slate-500">Sisa Kas</div>
                      <div
                        className={`text-[14px] font-extrabold tabular-nums ${
                          isOver ? 'text-rose-600' : 'text-emerald-700'
                        }`}
                      >
                        {displayMoney(row.cumulativeCashOnHand)}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/70 text-[12px]">
                    <span className="text-slate-500 truncate tabular-nums">
                      Masuk {displayMoney(row.totalAllocated)} • Keluar {displayMoney(row.totalSpent)}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setTopUpHistoryFilter((prev) => (prev === row.userId ? 'all' : row.userId));
                          setShowAllHistory(false);
                        }}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 font-semibold text-[11px]"
                      >
                        {isSelected ? 'Tutup' : 'Riwayat'}
                      </button>
                      {canMutateBudget && (
                        <button
                          type="button"
                          onClick={() => onOpenTopUpForMember(row.userId)}
                          className="px-2.5 py-1 rounded-lg bg-slate-900 text-white font-semibold text-[11px]"
                        >
                          + Top-Up
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-bold text-slate-800">Riwayat Top-Up</h2>
            <p className="text-[11px] text-slate-400">
              {periodFilteredHistory.length} transaksi ditampilkan
            </p>
          </div>
          <div className="flex items-center bg-slate-100 p-0.5 rounded-xl shrink-0">
            {[
              { id: 'month', label: 'Bln' },
              { id: 'ytd', label: 'YTD' },
              { id: 'all', label: 'All' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setPeriodFilter(p.id);
                  setShowAllHistory(false);
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                  periodFilter === p.id
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => {
              setTopUpHistoryFilter('all');
              setShowAllHistory(false);
            }}
            className={`px-3 py-1.5 rounded-full text-[12px] font-bold whitespace-nowrap transition ${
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
              onClick={() => {
                setTopUpHistoryFilter(r.userId);
                setShowAllHistory(false);
              }}
              className={`px-3 py-1.5 rounded-full text-[12px] font-bold whitespace-nowrap transition ${
                topUpHistoryFilter === r.userId
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {getMemberLabel(r.userId)}
            </button>
          ))}
        </div>

        {groupedByMonth.length === 0 ? (
          <p className="text-[14px] text-slate-400 text-center py-6">
            Belum ada riwayat top-up pada filter ini.
          </p>
        ) : (
          <div className="space-y-3">
            {groupedByMonth.map((group) => (
              <div
                key={group.key}
                className="rounded-2xl border border-slate-200/70 overflow-hidden"
              >
                <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-100 flex items-center justify-between text-[12px]">
                  <span className="font-bold text-slate-700">{group.label}</span>
                  <span className="font-bold text-emerald-700 tabular-nums">
                    +{displayMoney(group.subtotal)}
                  </span>
                </div>
                <ul className="divide-y divide-slate-100 px-3.5">
                  {group.items.map((b) => {
                    const isExpanded = expandedRowId === b.id;
                    const isEditing = canMutateBudget && editingRowId === b.id;
                    return (
                      <li key={b.id} className="py-2.5 space-y-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (isEditing) return;
                            setExpandedRowId((prev) => (prev === b.id ? null : b.id));
                          }}
                          className="w-full text-left flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-[13px] text-slate-900 truncate">
                              {getMemberLabel(b.user_id)}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {formatDate(b.period_start)} • {b.notes || 'Top-Up Petty Cash'}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="font-bold text-[13px] text-emerald-600 tabular-nums">
                              +{displayMoney(b.allocated_amount)}
                            </span>
                            <Icons.ChevronDown
                              size={14}
                              className={`text-slate-400 transition-transform ${
                                isExpanded ? 'rotate-180' : ''
                              }`}
                            />
                          </div>
                        </button>

                        {isExpanded && !isEditing && (
                          <div className="bg-slate-50 rounded-xl p-2.5 space-y-2 text-[12px]">
                            <div className="text-slate-600 break-words">
                              <span className="font-semibold text-slate-800">Catatan: </span>
                              {b.notes || 'Tidak ada catatan'}
                            </div>
                            {canMutateBudget ? (
                              <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-slate-200/70">
                                <button
                                  type="button"
                                  onClick={() => startEdit(b)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 font-semibold"
                                >
                                  <Icons.Edit size={13} />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteTopUp(b)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 font-semibold"
                                >
                                  <Icons.Trash2 size={13} />
                                  <span>Hapus</span>
                                </button>
                              </div>
                            ) : (
                              isPropertyFrozen && (
                                <div className="text-[11px] font-semibold text-amber-800 pt-1 border-t border-slate-200/70">
                                  Unit dibekukan — edit & hapus dikunci.
                                </div>
                              )
                            )}
                          </div>
                        )}

                        {isEditing && (
                          <div className="bg-slate-50 rounded-xl p-3 space-y-2 text-[13px]">
                            <input
                              type="text"
                              inputMode="numeric"
                              value={editPatch.allocated_amount}
                              onChange={(e) =>
                                setEditPatch((p) => ({
                                  ...p,
                                  allocated_amount: formatThousandsId(e.target.value),
                                }))
                              }
                              placeholder="Nominal"
                              className="w-full border border-slate-300 bg-white rounded-lg px-3 py-1.5 tabular-nums"
                            />
                            <input
                              type="date"
                              value={editPatch.period_start}
                              onChange={(e) =>
                                setEditPatch((p) => ({ ...p, period_start: e.target.value }))
                              }
                              className="w-full border border-slate-300 bg-white rounded-lg px-3 py-1.5"
                            />
                            <input
                              value={editPatch.notes}
                              onChange={(e) =>
                                setEditPatch((p) => ({ ...p, notes: e.target.value }))
                              }
                              placeholder="Catatan"
                              className="w-full border border-slate-300 bg-white rounded-lg px-3 py-1.5"
                            />
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingRowId(null)}
                                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 font-semibold"
                              >
                                Batal
                              </button>
                              <button
                                type="button"
                                disabled={savingEdit}
                                onClick={() => handleSaveEdit(b)}
                                className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold disabled:opacity-50"
                              >
                                {savingEdit ? 'Menyimpan...' : 'Simpan'}
                              </button>
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}

            {periodFilteredHistory.length > 5 && (
              <button
                type="button"
                onClick={() => setShowAllHistory((v) => !v)}
                className="w-full py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[13px] font-bold text-slate-700 transition"
              >
                {showAllHistory
                  ? 'Tampilkan lebih ringkas'
                  : `Tampilkan semua (${remainingCount} lainnya)`}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}