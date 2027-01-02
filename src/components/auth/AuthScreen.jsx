import { Icons } from '../Icons';

export default function AuthScreen({
  authReady,
  isRecoveryMode,
  setIsRecoveryMode,
  authMode,
  setAuthMode,
  email,
  setEmail,
  password,
  setPassword,
  recoveryPassword,
  setRecoveryPassword,
  recoveryConfirmPassword,
  setRecoveryConfirmPassword,
  authBusy,
  toast,
  onAuthSubmit,
  onForgotPassword,
  onCompleteRecoveryPassword,
}) {
  if (!authReady) {
    return (
      <div className="min-h-[100dvh] bg-slate-50 flex items-center justify-center text-[15px] text-slate-500">
        Memuat Data Nginep...
      </div>
    );
  }

  if (isRecoveryMode) {
    return (
      <div className="min-h-[100dvh] overflow-x-hidden bg-slate-50 sm:bg-slate-200/70 flex items-center justify-center p-4 safe-top safe-bottom font-sans text-slate-900">
        <form
          onSubmit={onCompleteRecoveryPassword}
          className="w-full sm:max-w-sm bg-white rounded-3xl shadow-xl border border-slate-200/80 p-6 space-y-5"
        >
          <div className="flex flex-col items-center text-center space-y-2">
            <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-600">
              <Icons.Building size={28} />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Atur Password Baru</h1>
              <p className="text-[13px] text-slate-500 mt-1">
                Masukkan password baru untuk memulihkan akun Anda.
              </p>
            </div>
          </div>

          {toast && (
            <div
              className={`text-[13px] p-3 rounded-xl border ${
                toast.tone === 'error'
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
              }`}
            >
              {toast.message}
            </div>
          )}

          <div className="space-y-3">
            <input
              type="password"
              required
              minLength={6}
              placeholder="Password baru (min. 6 karakter)"
              value={recoveryPassword}
              onChange={(e) => setRecoveryPassword(e.target.value)}
              className="w-full border border-slate-200 bg-slate-50 rounded-xl px-4 py-3 text-[15px] outline-none focus:bg-white focus:border-slate-400"
            />
            <input
              type="password"
              required
              minLength={6}
              placeholder="Konfirmasi password baru"
              value={recoveryConfirmPassword}
              onChange={(e) => setRecoveryConfirmPassword(e.target.value)}
              className="w-full border border-slate-200 bg-slate-50 rounded-xl px-4 py-3 text-[15px] outline-none focus:bg-white focus:border-slate-400"
            />
          </div>

          <button
            type="submit"
            disabled={authBusy}
            className="w-full bg-slate-900 hover:bg-slate-800 text-white rounded-xl py-3 text-[15px] font-bold disabled:opacity-60"
          >
            {authBusy ? 'Menyimpan...' : 'Simpan Password Baru'}
          </button>

          <button
            type="button"
            onClick={() => {
              setIsRecoveryMode(false);
              setAuthMode('login');
            }}
            className="w-full text-[13px] text-slate-600 font-medium underline"
          >
            Kembali ke halaman masuk
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] overflow-x-hidden bg-slate-50 sm:bg-slate-200/70 flex items-center justify-center p-4 safe-top safe-bottom font-sans text-slate-900">
      <form
        onSubmit={authMode === 'forgot' ? onForgotPassword : onAuthSubmit}
        className="w-full sm:max-w-sm bg-white rounded-3xl shadow-xl border border-slate-200/80 p-6 space-y-5"
      >
        <div className="flex flex-col items-center text-center space-y-2">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-600">
            <Icons.Building size={28} />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Nginep</h1>
            <p className="text-[13px] text-slate-500 mt-1">
              {authMode === 'login'
                ? 'Masuk ke akun pengelola / staff'
                : authMode === 'register'
                  ? 'Daftar akun pengelola baru'
                  : 'Kirim tautan reset password ke email'}
            </p>
          </div>
        </div>

        {toast && (
          <div
            className={`text-[13px] p-3 rounded-xl border ${
              toast.tone === 'error'
                ? 'bg-rose-50 text-rose-700 border-rose-200'
                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
            }`}
          >
            {toast.message}
          </div>
        )}

        <div className="space-y-3">
          <input
            type="email"
            required
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full border border-slate-200 bg-slate-50 rounded-xl px-4 py-3 text-[15px] outline-none focus:bg-white focus:border-slate-400"
          />
          {authMode !== 'forgot' && (
            <input
              type="password"
              required
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full border border-slate-200 bg-slate-50 rounded-xl px-4 py-3 text-[15px] outline-none focus:bg-white focus:border-slate-400"
            />
          )}
        </div>

        <button
          type="submit"
          disabled={authBusy}
          className="w-full bg-slate-900 hover:bg-slate-800 text-white rounded-xl py-3 text-[15px] font-bold disabled:opacity-60"
        >
          {authBusy
            ? 'Memproses...'
            : authMode === 'login'
              ? 'Masuk'
              : authMode === 'register'
                ? 'Daftar'
                : 'Kirim Link Reset'}
        </button>

        <div className="flex flex-col items-center gap-2">
          {authMode === 'login' && (
            <button
              type="button"
              onClick={() => setAuthMode('forgot')}
              className="text-[13px] text-amber-700 font-semibold hover:underline"
            >
              Lupa password?
            </button>
          )}
          <button
            type="button"
            onClick={() => setAuthMode(authMode === 'login' ? 'register' : 'login')}
            className="w-full text-[13px] text-slate-600 font-medium underline"
          >
            {authMode === 'login' ? 'Belum punya akun? Daftar' : 'Sudah punya akun? Masuk'}
          </button>
        </div>
      </form>
    </div>
  );
}