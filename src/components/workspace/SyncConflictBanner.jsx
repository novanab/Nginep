import React from 'react';
import { AlertTriangle, RefreshCw, Trash2 } from 'lucide-react';

export default function SyncConflictBanner({
  items = [],
  syncing = false,
  onRetry,
  onDiscard,
}) {
  if (!items || items.length === 0) return null;

  return (
    <div className="mb-3 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-amber-950 shadow-sm">
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <div className="min-w-0 flex-1 space-y-2">
          <div>
            <div className="text-xs font-semibold text-amber-900">
              {items.length} transaksi gagal sinkronisasi
            </div>
            <p className="text-[11px] text-amber-800">
              Periksa lalu coba kirim ulang atau buang dari antrean lokal.
            </p>
          </div>

          <div className="space-y-2">
            {items.map((item) => {
              const title =
                item?.label ||
                item?.title ||
                item?.payload?.description ||
                item?.payload?.guest_name ||
                item?.type ||
                'Perubahan lokal';
              const reason = item?.error || item?.lastError || 'Gagal dikirim ke server';

              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-amber-200/80 bg-white px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-slate-900">{title}</div>
                    <div className="truncate text-[10px] text-rose-600">{reason}</div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      disabled={syncing}
                      onClick={() => onRetry?.(item.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-100 px-2 py-1 text-[10px] font-semibold text-amber-900 hover:bg-amber-200 disabled:opacity-60"
                    >
                      <RefreshCw className={`h-3 w-3 ${syncing ? 'animate-spin' : ''}`} />
                      Retry
                    </button>
                    <button
                      type="button"
                      disabled={syncing}
                      onClick={() => onDiscard?.(item.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-medium text-slate-600 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-60"
                    >
                      <Trash2 className="h-3 w-3" />
                      Buang
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
