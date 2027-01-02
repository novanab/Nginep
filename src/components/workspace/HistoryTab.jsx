import {
  formatDate,
  getCategoryBadgeStyle,
  getEditedLabel,
  isOlderThanOneMonth,
} from '../../lib/formatters';
import { Icons } from '../Icons';

function getRoleBadgeStyle(role) {
  const r = String(role || '').toLowerCase();
  if (r === 'owner') return 'bg-slate-900 text-white border-slate-900';
  if (r === 'manager') return 'bg-amber-100 text-amber-800 border-amber-200';
  return 'bg-sky-50 text-sky-700 border-sky-200';
}

export default function HistoryTab({
  currentUserId,
  isStaff,
  isPropertyFrozen = false,
  syncingQueue,
  currentMonthLabel,
  currentYear,
  historyPeriod,
  setHistoryPeriod,
  periodScopedLedger,
  memberHistorySummary,
  historyMemberFilter,
  setHistoryMemberFilter,
  historyCategoryFilter,
  setHistoryCategoryFilter,
  historyFilter,
  setHistoryFilter,
  filteredLedger,
  groupedHistory,
  historyCategoryChartData,
  visibleHistoryCategories,
  showAllHistoryCategories,
  setShowAllHistoryCategories,
  activeCategoryMeta,
  getMemberLabel,
  displayMoney,
  displayCompactMoney,
  onDiscardPendingEntry,
  onOpenEditEntry,
  onDeleteLedgerEntry,
  onLoadMore,
}) {
  return (
    <div className="space-y-3.5">
      {isPropertyFrozen && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[12px] text-amber-900 flex items-center justify-between gap-2">
          <span className="font-semibold">
            Unit dibekukan — riwayat hanya baca (edit, hapus, dan buang antrean dikunci).
          </span>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-[14px] font-bold text-slate-800">Ringkasan Anggota</h2>
            <p className="text-[11px] text-slate-400">
              {historyPeriod === 'month'
                ? `Bulan ${currentMonthLabel}`
                : historyPeriod === 'ytd'
                  ? `Tahun ${currentYear} (YTD)`
                  : 'Semua waktu'}{' '}
              • {periodScopedLedger.length} transaksi
            </p>
          </div>
          <div className="flex items-center bg-slate-100 p-0.5 rounded-xl shrink-0">
            {[
              { id: 'month', label: 'Bulan' },
              { id: 'ytd', label: 'YTD' },
              { id: 'all', label: 'All' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setHistoryPeriod(p.id);
                  setHistoryCategoryFilter(null);
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                  historyPeriod === p.id
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {memberHistorySummary.length === 0 ? (
          <p className="text-[13px] text-slate-400 text-center py-2">
            Belum ada transaksi pada periode ini.
          </p>
        ) : (
          <div className="space-y-1.5">
            {memberHistorySummary.map((m) => {
              const active = historyMemberFilter === m.userId;
              return (
                <button
                  key={m.userId}
                  type="button"
                  onClick={() => {
                    setHistoryMemberFilter((prev) => (prev === m.userId ? 'all' : m.userId));
                    setHistoryCategoryFilter(null);
                  }}
                  className={`w-full text-left rounded-xl border px-3 py-2 flex items-center justify-between gap-2 transition ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50/70 border-slate-200/70 hover:bg-slate-100/80 text-slate-900'
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[13px] font-bold truncate">{m.label}</span>
                      <span
                        className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full border shrink-0 ${
                          active
                            ? 'bg-white/15 text-white border-white/25'
                            : getRoleBadgeStyle(m.role)
                        }`}
                      >
                        {m.role}
                      </span>
                    </div>
                    <div
                      className={`text-[11px] truncate ${
                        active ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {m.count} transaksi • {m.topCategories.join(', ')}
                    </div>
                  </div>
                  <div className="text-right shrink-0 space-y-0.5 text-[11px] tabular-nums font-bold">
                    {m.income > 0 && (
                      <div className={active ? 'text-emerald-300' : 'text-emerald-600'}>
                        +{displayCompactMoney(m.income)}
                      </div>
                    )}
                    {m.expense > 0 && (
                      <div className={active ? 'text-rose-300' : 'text-rose-600'}>
                        -{displayCompactMoney(m.expense)}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {historyMemberFilter !== 'all' && (
          <div className="flex items-center justify-between pt-1 text-[11px]">
            <span className="text-slate-500">
              Filter aktif:{' '}
              <strong className="text-slate-800">{getMemberLabel(historyMemberFilter)}</strong>
            </span>
            <button
              type="button"
              onClick={() => {
                setHistoryMemberFilter('all');
                setHistoryCategoryFilter(null);
              }}
              className="font-bold text-amber-700 hover:underline"
            >
              Reset
            </button>
          </div>
        )}
      </div>

      {!isStaff && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {[
              { id: 'all', label: 'Semua' },
              { id: 'income', label: 'Masuk' },
              { id: 'expense', label: 'Keluar' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setHistoryFilter(f.id);
                  setHistoryCategoryFilter(null);
                }}
                className={`px-3.5 py-1.5 rounded-full text-[13px] font-bold transition ${
                  historyFilter === f.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <span className="text-[13px] text-slate-400 tabular-nums">
            {groupedHistory.shownCount}/{filteredLedger.length}
          </span>
        </div>
      )}

      {historyCategoryChartData.items.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-[14px] font-bold text-slate-800">Grafik per Kategori</h3>
              <p className="text-[11px] text-slate-400">
                Ketuk batang untuk melihat transaksi kategori
              </p>
            </div>
            {historyCategoryFilter && (
              <button
                type="button"
                onClick={() => setHistoryCategoryFilter(null)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-900 text-white text-[11px] font-bold shrink-0"
              >
                <span>Reset</span>
                <Icons.X size={11} />
              </button>
            )}
          </div>

          <div className="space-y-1.5">
            {visibleHistoryCategories.map((cat) => {
              const active = historyCategoryFilter === cat.key;
              const pctOfMax = Math.max(
                4,
                Math.round((cat.total / historyCategoryChartData.maxTotal) * 100)
              );
              const pctOfGrand =
                historyCategoryChartData.grandTotal > 0
                  ? Math.round((cat.total / historyCategoryChartData.grandTotal) * 100)
                  : 0;

              return (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() =>
                    setHistoryCategoryFilter((prev) => (prev === cat.key ? null : cat.key))
                  }
                  className={`w-full text-left rounded-xl border px-3 py-2 space-y-1.5 transition ${
                    active
                      ? `${cat.theme.cardBg} ring-2 ring-slate-900/15 border-slate-400`
                      : 'bg-slate-50/60 border-slate-200/70 hover:bg-slate-100/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[12px]">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${cat.theme.dot}`} />
                      <span className="font-bold text-slate-900 truncate">{cat.theme.label}</span>
                      <span className="text-[10px] font-semibold text-slate-500 shrink-0">
                        {cat.count}x • {pctOfGrand}%
                      </span>
                    </div>
                    <span className={`font-bold tabular-nums shrink-0 ${cat.theme.amount}`}>
                      {cat.isIncome ? '+' : '-'}
                      {displayCompactMoney(cat.total)}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-white border border-slate-200/60 overflow-hidden">
                    <div
                      style={{ width: `${pctOfMax}%` }}
                      className={`h-full rounded-full transition-all duration-300 ${cat.theme.bar}`}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          {historyCategoryChartData.items.length > 6 && (
            <button
              type="button"
              onClick={() => setShowAllHistoryCategories((v) => !v)}
              className="w-full py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[12px] font-bold text-slate-700 transition"
            >
              {showAllHistoryCategories
                ? 'Tampilkan lebih ringkas'
                : `Lihat semua kategori (${historyCategoryChartData.items.length})`}
            </button>
          )}
        </div>
      )}

      {activeCategoryMeta && (
        <div
          className={`rounded-2xl border px-3.5 py-2.5 flex items-center justify-between gap-2 text-[12px] ${activeCategoryMeta.theme.cardBg}`}
        >
          <div className="min-w-0">
            <span className="text-slate-600">Menampilkan: </span>
            <strong className="text-slate-900">{activeCategoryMeta.theme.label}</strong>
            <span className="text-slate-500"> ({activeCategoryMeta.count} transaksi)</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className={`font-extrabold tabular-nums ${activeCategoryMeta.theme.amount}`}>
              {activeCategoryMeta.isIncome ? '+' : '-'}
              {displayMoney(activeCategoryMeta.total)}
            </span>
            <button
              type="button"
              onClick={() => setHistoryCategoryFilter(null)}
              className="p-1 rounded-lg bg-white/80 text-slate-600 hover:text-slate-900 border border-slate-200/70"
              title="Hapus filter kategori"
            >
              <Icons.X size={13} />
            </button>
          </div>
        </div>
      )}

      {groupedHistory.groups.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 text-center text-[15px] text-slate-400">
          Belum ada transaksi.
        </div>
      ) : (
        <div className="space-y-3">
          {groupedHistory.groups.map((group) => (
            <div
              key={group.key}
              className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden"
            >
              <div className="px-4 py-2 bg-slate-50/90 border-b border-slate-100 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  {group.label}
                </span>
                <span className="text-xs text-slate-400">{group.items.length} item</span>
              </div>

              <ul className="divide-y divide-slate-100 px-4 text-[15px]">
                {group.items.map((e) => {
                  const isIncome = e.entry_type === 'rent_in' || e.entry_type === 'deposit_in';
                  const categoryLabel = e.category || e.entry_type;
                  const isCreator = e.created_by === currentUserId;
                  const isPending = e._sync_status === 'pending';
                  const expired = isOlderThanOneMonth(e);
                  const editedText = getEditedLabel(e);

                  return (
                    <li key={e.id} className="py-3.5 space-y-1.5">
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`text-[11px] font-bold uppercase px-2 py-0.5 rounded-full border shrink-0 ${getCategoryBadgeStyle(
                                categoryLabel,
                                isIncome
                              )}`}
                            >
                              {categoryLabel}
                            </span>
                            {isPending && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold shrink-0">
                                Pending Sync
                              </span>
                            )}
                            <span className="text-xs text-slate-400 truncate">
                              {formatDate(e.entry_date)}
                            </span>
                          </div>
                          {e.notes && (
                            <div className="font-semibold text-slate-900 text-[14px] break-words">
                              {e.notes}
                            </div>
                          )}
                        </div>
                        <div
                          className={`font-bold tabular-nums shrink-0 ${
                            isIncome ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {isIncome ? '+' : '-'}
                          {displayMoney(e.amount)}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                        <div className="min-w-0 truncate">
                          <span>Oleh {getMemberLabel(e.created_by)}</span>
                          {editedText && <span className="text-amber-700"> • {editedText}</span>}
                        </div>

                        {isPropertyFrozen ? (
                          <span className="px-2 py-1 rounded-lg bg-slate-100 text-slate-500 text-[11px] font-semibold shrink-0">
                            Dibekukan
                          </span>
                        ) : isPending ? (
                          <button
                            type="button"
                            disabled={syncingQueue}
                            onClick={() => onDiscardPendingEntry(e)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200/70 text-[11px] font-bold disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                            title="Buang transaksi Pending Sync dari antrean lokal"
                          >
                            <Icons.Trash2 size={13} />
                            <span>Buang</span>
                          </button>
                        ) : (
                          isCreator && (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => onOpenEditEntry(e)}
                                className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                                title="Edit transaksi"
                              >
                                <Icons.Edit size={15} />
                              </button>
                              <button
                                type="button"
                                disabled={expired}
                                onClick={() => onDeleteLedgerEntry(e)}
                                className="p-2 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 disabled:opacity-40 disabled:cursor-not-allowed"
                                title={
                                  expired
                                    ? 'Tutup buku (> 1 bulan), tidak bisa dihapus'
                                    : 'Hapus transaksi'
                                }
                              >
                                <Icons.Trash2 size={15} />
                              </button>
                            </div>
                          )
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}

          {groupedHistory.remainingCount > 0 && (
            <button
              type="button"
              onClick={onLoadMore}
              className="w-full py-3 rounded-2xl border border-slate-200 bg-white text-[14px] font-bold text-slate-700 hover:bg-slate-50 transition"
            >
              Muat lebih banyak ({groupedHistory.remainingCount} tersisa)
            </button>
          )}
        </div>
      )}
    </div>
  );
}