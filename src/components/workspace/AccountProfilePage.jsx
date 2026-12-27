import { Icons } from '../Icons';

export default function AccountProfilePage({
  roleLabel,
  userId,
  onBack,
  onCopyUuid,
  profileFullName,
  setProfileFullName,
  profilePhone,
  setProfilePhone,
  savingProfile,
  onSaveProfile,
  accountEmail,
  setAccountEmail,
  savingEmail,
  onUpdateEmail,
  newPassword,
  setNewPassword,
  confirmPassword,
  setConfirmPassword,
  savingPassword,
  onUpdatePassword,
}) {
  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-[16px] font-bold text-slate-900">Profil & Email</h2>
          <p className="text-[12px] text-slate-500">Role: {roleLabel}</p>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-[13px] font-bold text-slate-700 hover:bg-slate-50"
        >
          <Icons.ChevronLeft size={15} />
          <span>Kembali</span>
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
              UUID Akun
            </div>
            <div className="text-[13px] font-mono text-slate-700 truncate mt-0.5">{userId}</div>
          </div>
          <button
            type="button"
            onClick={onCopyUuid}
            className="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-[13px] font-bold shrink-0"
          >
            Salin
          </button>
        </div>
      </div>

      <form
        onSubmit={onSaveProfile}
        className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-3"
      >
        <h3 className="text-[15px] font-bold text-slate-800">Profil Pengguna</h3>
        <input
          value={profileFullName}
          onChange={(e) => setProfileFullName(e.target.value)}
          placeholder="Nama lengkap"
          className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
        />
        <input
          value={profilePhone}
          onChange={(e) => setProfilePhone(e.target.value)}
          placeholder="No. telepon / WhatsApp"
          className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
        />
        <button
          type="submit"
          disabled={savingProfile}
          className="w-full bg-slate-900 text-white rounded-xl py-3 text-[15px] font-bold disabled:opacity-60"
        >
          {savingProfile ? 'Menyimpan...' : 'Simpan Profil'}
        </button>
      </form>

      <form
        onSubmit={onUpdateEmail}
        className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-3"
      >
        <h3 className="text-[15px] font-bold text-slate-800">Email Akun</h3>
        <input
          type="email"
          required
          value={accountEmail}
          onChange={(e) => setAccountEmail(e.target.value)}
          placeholder="Email akun"
          className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
        />
        <button
          type="submit"
          disabled={savingEmail}
          className="w-full bg-amber-600 hover:bg-amber-700 text-white rounded-xl py-3 text-[15px] font-bold disabled:opacity-60"
        >
          {savingEmail ? 'Mengirim...' : 'Ganti Email'}
        </button>
      </form>

      <form
        onSubmit={onUpdatePassword}
        className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-3"
      >
        <div>
          <h3 className="text-[15px] font-bold text-slate-800">Ubah Password</h3>
          <p className="text-[12px] text-slate-500 mt-0.5">Minimal 6 karakter.</p>
        </div>
        <input
          type="password"
          required
          minLength={6}
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          placeholder="Password baru"
          className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
        />
        <input
          type="password"
          required
          minLength={6}
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          placeholder="Konfirmasi password baru"
          className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
        />
        <button
          type="submit"
          disabled={savingPassword}
          className="w-full bg-slate-900 hover:bg-slate-800 text-white rounded-xl py-3 text-[15px] font-bold disabled:opacity-60"
        >
          {savingPassword ? 'Menyimpan...' : 'Simpan Password Baru'}
        </button>
      </form>
    </div>
  );
}