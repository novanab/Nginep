import { useEffect, useRef } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { Icons } from './Icons';

export default function UpdateBanner({
  checkSignal = 0,
  applyUpdateSignal = 0,
  onCheckResult,
  onStateChange,
}) {
  const registrationRef = useRef(null);

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, r) {
      registrationRef.current = r || null;
      if (r) {
        setInterval(() => {
          r.update();
        }, 60 * 60 * 1000);
      }
    },
  });

  useEffect(() => {
    onStateChange?.({ needRefresh });
  }, [needRefresh, onStateChange]);

  useEffect(() => {
    if (!checkSignal) return;
    const reg = registrationRef.current;
    if (!reg) {
      onCheckResult?.('Service worker belum aktif di lingkungan ini.');
      return;
    }
    reg
      .update()
      .then(() => {
        onCheckResult?.(
          reg.waiting ? 'Pembaruan ditemukan.' : 'Aplikasi sudah menggunakan versi terbaru.'
        );
      })
      .catch(() => {
        onCheckResult?.('Gagal memeriksa pembaruan.');
      });
  }, [checkSignal, onCheckResult]);

  useEffect(() => {
    if (!applyUpdateSignal) return;
    updateServiceWorker(true);
  }, [applyUpdateSignal, updateServiceWorker]);

  if (!needRefresh) return null;

  return (
    <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-sm bg-slate-900 text-white rounded-2xl shadow-xl border border-slate-700 px-4 py-3 flex items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="text-[13px] font-bold">Pembaruan aplikasi siap</div>
        <div className="text-[11px] text-slate-300 truncate">
          Muat ulang untuk menerapkan perubahan terbaru.
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => updateServiceWorker(true)}
          className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-[12px] font-bold transition"
        >
          Perbarui
        </button>
        <button
          type="button"
          onClick={() => setNeedRefresh(false)}
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          aria-label="Tutup notifikasi"
        >
          {Icons?.X ? <Icons.X size={15} /> : <span className="text-xs font-bold px-1">x</span>}
        </button>
      </div>
    </div>
  );
}
