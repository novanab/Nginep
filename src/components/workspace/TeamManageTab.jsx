import { useState } from 'react';
import { Icons } from '../Icons';

function getInitials(label) {
  const clean = String(label || '').trim();
  if (!clean) return 'MB';
  const parts = clean.split(/[\s@._-]+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return clean.slice(0, 2).toUpperCase();
}

function getPermissionSummary(member) {
  if (member.role === 'owner') return 'Akses penuh';
  if (member.role === 'staff' && !member.can_view_ledger && !member.can_manage_ledger) {
    return 'Akses dasar';
  }
  const items = [];
  if (member.can_view_ledger) items.push('Lihat kas');
  if (member.can_manage_ledger) items.push('Kelola kas');
  if (member.can_edit_rates) items.push('Ubah tarif');
  return items.length > 0 ? items.join(' · ') : 'Akses terbatas';
}

const PERMISSION_OPTIONS = [
  { key: 'can_view_ledger', label: 'Lihat kas' },
  { key: 'can_manage_ledger', label: 'Kelola kas' },
  { key: 'can_edit_rates', label: 'Ubah tarif' },
];

export default function TeamManageTab({
  propertyName,
  currentUserId,
  onClose,
  onCopyUuid,
  members,
  getMemberLabel,
  memberUserId,
  setMemberUserId,
  memberRole,
  setMemberRole,
  memberCanViewLedger,
  setMemberCanViewLedger,
  memberCanManageLedger,
  setMemberCanManageLedger,
  memberCanEditRates,
  setMemberCanEditRates,
  savingMember,
  onSaveMember,
  onToggleMemberPermission,
  onToggleMemberActive,
  onChangeMemberRole,
  isOwner,
  onRemoveMember,
}) {
  const [showInviteForm, setShowInviteForm] = useState(false);
  const [expandedMemberId, setExpandedMemberId] = useState(null);

  const TrashIcon = Icons?.Trash || Icons?.Trash2 || null;
  const activeCount = members.filter((m) => m.is_active || m.role === 'owner').length;

  return (
    <section className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-[16px] font-bold text-slate-900">Tim {propertyName}</h2>
            <p className="text-[13px] text-slate-500">{activeCount} aktif</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[13px] font-semibold text-slate-500 hover:text-slate-800 px-2.5 py-1 rounded-lg hover:bg-slate-100 transition"
          >
            Tutup
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowInviteForm((v) => !v)}
          className="w-full py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[14px] font-semibold flex items-center justify-center gap-2 transition"
        >
          <Icons.Plus size={16} />
          <span>{showInviteForm ? 'Tutup Form Undang' : 'Undang Anggota'}</span>
        </button>

        {showInviteForm && (
          <form
            onSubmit={async (e) => {
              await onSaveMember(e);
              setShowInviteForm(false);
            }}
            className="pt-3 border-t border-slate-100 space-y-3"
          >
            <div className="flex items-center justify-between gap-2 bg-slate-50 rounded-xl px-3 py-2 border border-slate-200/70">
              <div className="text-[12px] text-slate-500 truncate">
                UUID Anda: <span className="font-mono text-slate-700">{currentUserId}</span>
              </div>
              <button
                type="button"
                onClick={() => onCopyUuid(currentUserId)}
                className="text-[12px] font-semibold text-amber-700 hover:text-amber-800 shrink-0"
              >
                Salin
              </button>
            </div>

            <input
              type="text"
              placeholder="User ID (UUID) anggota"
              value={memberUserId}
              onChange={(e) => setMemberUserId(e.target.value)}
              className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-[14px] font-mono bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/30"
              required
            />

            <div className="grid grid-cols-2 gap-2">
              <select
                value={memberRole}
                onChange={(e) => setMemberRole(e.target.value)}
                className="border border-slate-200 rounded-xl px-3 py-2.5 text-[14px] bg-white"
              >
                <option value="staff">Staff</option>
                <option value="manager">Manager</option>
                <option value="owner">Owner</option>
              </select>

              <button
                type="submit"
                disabled={savingMember}
                className="bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-slate-950 font-semibold rounded-xl px-4 py-2.5 text-[14px] transition"
              >
                {savingMember ? 'Menyimpan...' : 'Simpan Anggota'}
              </button>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {[
                { label: 'Lihat kas', checked: memberCanViewLedger, setter: setMemberCanViewLedger },
                { label: 'Kelola kas', checked: memberCanManageLedger, setter: setMemberCanManageLedger },
                { label: 'Ubah tarif', checked: memberCanEditRates, setter: setMemberCanEditRates },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => item.setter((prev) => !prev)}
                  className={`px-3 py-1.5 rounded-full text-[12px] font-semibold border transition ${
                    item.checked
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </form>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-3">
        <div className="flex items-center justify-between px-1">
          <span className="text-[12px] font-bold uppercase tracking-wider text-slate-400">
            Daftar Anggota ({members.length})
          </span>
        </div>

        {members.length === 0 ? (
          <p className="text-[14px] text-slate-400 py-6 text-center">Belum ada anggota terdaftar.</p>
        ) : (
          <ul className="space-y-2.5">
            {members.map((m) => {
              const isOwnerRow = m.role === 'owner';
              const isSelf = m.user_id === currentUserId;
              const label = getMemberLabel(m.user_id);
              const isExpanded = !isOwnerRow && expandedMemberId === m.id;

              return (
                <li
                  key={m.id}
                  className={`rounded-2xl border p-3 transition ${
                    isOwnerRow
                      ? 'bg-amber-50/45 border-amber-200/70'
                      : isExpanded
                        ? 'bg-slate-50/90 border-slate-300 shadow-xs'
                        : 'bg-white border-slate-200/75 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center text-[13px] font-bold shrink-0 ring-1 ${
                          isOwnerRow
                            ? 'bg-amber-100 text-amber-900 ring-amber-200'
                            : m.is_active
                              ? 'bg-slate-900 text-white ring-slate-900/10'
                              : 'bg-slate-100 text-slate-500 ring-slate-200'
                        }`}
                      >
                        {getInitials(label)}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[14px] font-semibold text-slate-900 truncate">
                            {label}
                          </span>
                          <span
                            className={`text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full ${
                              isOwnerRow
                                ? 'bg-amber-200/80 text-amber-950'
                                : m.role === 'manager'
                                  ? 'bg-sky-50 text-sky-700 border border-sky-200/70'
                                  : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {m.role}
                          </span>
                        </div>
                        <div className="text-[12px] text-slate-500 truncate mt-0.5">
                          {getPermissionSummary(m)}
                        </div>
                      </div>
                    </div>

                    {!isOwnerRow && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onToggleMemberActive(m)}
                          className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border transition ${
                            m.is_active
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80 hover:bg-emerald-100'
                              : 'bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200'
                          }`}
                        >
                          {m.is_active ? 'Aktif' : 'Nonaktif'}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setExpandedMemberId((prev) => (prev === m.id ? null : m.id))
                          }
                          aria-label={`Atur ${label}`}
                          className={`p-1.5 rounded-xl border transition ${
                            isExpanded
                              ? 'bg-white text-slate-900 border-slate-300'
                              : 'bg-white/70 text-slate-400 border-slate-200/70 hover:text-slate-700'
                          }`}
                        >
                          <Icons.ChevronDown
                            size={16}
                            className={`transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                          />
                        </button>
                      </div>
                    )}
                  </div>

                  {isExpanded && (
                    <div className="mt-3 pt-3 border-t border-slate-200/75 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <label className="flex items-center gap-2 text-[12px] font-medium text-slate-600 flex-1 min-w-0">
                          <span className="shrink-0">Peran</span>
                          <select
                            value={m.role}
                            onChange={(e) => onChangeMemberRole(m, e.target.value)}
                            className="w-full border border-slate-200 rounded-xl px-2.5 py-1.5 text-[13px] font-semibold text-slate-800 bg-white"
                          >
                            <option value="staff">Staff</option>
                            <option value="manager">Manager</option>
                          </select>
                        </label>

                        {isOwner && !isSelf && (
                          <button
                            type="button"
                            onClick={() => onRemoveMember(m)}
                            className="inline-flex items-center gap-1 text-[12px] font-semibold text-rose-600 hover:text-rose-700 px-3 py-1.5 rounded-xl bg-rose-50/80 hover:bg-rose-100 border border-rose-200/60 shrink-0 transition"
                          >
                            {TrashIcon && <TrashIcon size={14} />}
                            <span>Hapus</span>
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {PERMISSION_OPTIONS.map((opt) => {
                          const active = Boolean(m[opt.key]);
                          return (
                            <button
                              key={opt.key}
                              type="button"
                              onClick={() => onToggleMemberPermission(m, opt.key)}
                              className={`px-3 py-1.5 rounded-full text-[12px] font-semibold border transition ${
                                active
                                  ? 'bg-slate-900 text-white border-slate-900'
                                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}