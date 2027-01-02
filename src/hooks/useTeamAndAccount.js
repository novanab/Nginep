import { useCallback, useState } from 'react';
import { supabase } from '../lib/supabase';

export function useTeamAndAccount({
  session,
  currentProperty,
  propertyMembers,
  profilesMap,
  setProfilesMap,
  loadPropertyData,
  showToast,
}) {
  // State tim
  const [memberUserId, setMemberUserId] = useState('');
  const [memberRole, setMemberRole] = useState('staff');
  const [memberCanViewLedger, setMemberCanViewLedger] = useState(false);
  const [memberCanManageLedger, setMemberCanManageLedger] = useState(false);
  const [memberCanEditRates, setMemberCanEditRates] = useState(false);
  const [savingMember, setSavingMember] = useState(false);

  // State profil & kredensial akun
  const [profileFullName, setProfileFullName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [accountEmail, setAccountEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingEmail, setSavingEmail] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const resetProfileState = useCallback(() => {
    setProfileFullName('');
    setProfilePhone('');
    setNewPassword('');
    setConfirmPassword('');
  }, []);

  const loadOwnProfile = useCallback(
    async (userId, fallbackEmail = '') => {
      if (!userId) return;
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('id, email, full_name, phone')
          .eq('id', userId)
          .maybeSingle();
        if (error) return;
        if (data) {
          setProfileFullName(data.full_name || '');
          setProfilePhone(data.phone || '');
          setProfilesMap((prev) => ({ ...prev, [userId]: data }));
        } else if (fallbackEmail) {
          setAccountEmail(fallbackEmail);
        }
      } catch {}
    },
    [setProfilesMap]
  );

  const getMemberLabel = useCallback(
    (userId) => {
      if (!userId) return 'Tidak diketahui';
      const p = profilesMap[userId];
      if (p?.full_name) return p.full_name;
      if (p?.email) return p.email;
      return userId.slice(0, 8);
    },
    [profilesMap]
  );

  const getMemberRole = useCallback(
    (userId) => {
      if (!userId) return 'staff';
      if (currentProperty?.owner_user_id === userId) return 'owner';
      const found = propertyMembers.find((m) => m.user_id === userId);
      return found?.role || 'staff';
    },
    [propertyMembers, currentProperty?.owner_user_id]
  );

  const handleSelectInviteRole = useCallback((nextRole) => {
    setMemberRole(nextRole);
    if (nextRole === 'staff') {
      setMemberCanViewLedger(false);
      setMemberCanManageLedger(false);
      setMemberCanEditRates(false);
    } else if (nextRole === 'manager') {
      setMemberCanViewLedger(true);
      setMemberCanManageLedger(true);
      setMemberCanEditRates(false);
    }
  }, []);

  const handleAddOrUpdateMember = useCallback(
    async (e) => {
      e.preventDefault();
      if (!currentProperty || !memberUserId.trim()) return;
      const cleanId = memberUserId.trim();
      if (cleanId === session?.user?.id && memberRole !== 'owner') {
        return showToast('Akun owner tidak bisa diubah menjadi staff/manager.', 'error');
      }
      const isOwnerRole = memberRole === 'owner';
      setSavingMember(true);
      try {
        const { error } = await supabase.from('property_members').upsert(
          {
            property_id: currentProperty.id,
            user_id: cleanId,
            role: memberRole,
            can_view_ledger: isOwnerRole ? true : memberCanViewLedger,
            can_manage_ledger: isOwnerRole ? true : memberCanManageLedger,
            can_edit_rates: isOwnerRole ? true : memberCanEditRates,
            is_active: true,
          },
          { onConflict: 'property_id,user_id' }
        );
        if (error) throw error;
        setMemberUserId('');
        showToast('Anggota tim disimpan.');
        await loadPropertyData(currentProperty.id);
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        setSavingMember(false);
      }
    },
    [
      currentProperty,
      memberUserId,
      session?.user?.id,
      memberRole,
      memberCanViewLedger,
      memberCanManageLedger,
      memberCanEditRates,
      loadPropertyData,
      showToast,
    ]
  );

  const handleToggleMemberField = useCallback(
    async (member, patch) => {
      if (!currentProperty) return;
      if (member.role === 'owner' && patch.is_active === false) {
        return showToast('Akun owner tidak boleh dinonaktifkan.', 'error');
      }
      try {
        const { error } = await supabase
          .from('property_members')
          .update(patch)
          .eq('id', member.id)
          .eq('property_id', currentProperty.id);
        if (error) throw error;
        showToast('Otorisasi anggota diperbarui.');
        await loadPropertyData(currentProperty.id);
      } catch (err) {
        showToast(err.message, 'error');
      }
    },
    [currentProperty, loadPropertyData, showToast]
  );

  const handleToggleMemberPermission = useCallback(
    (member, permKey) => handleToggleMemberField(member, { [permKey]: !member[permKey] }),
    [handleToggleMemberField]
  );

  const handleToggleMemberActive = useCallback(
    (member) => handleToggleMemberField(member, { is_active: !member.is_active }),
    [handleToggleMemberField]
  );

  const handleChangeMemberRole = useCallback(
    (member, nextRole) => {
      if (member.role === 'owner' || member.role === nextRole) return;
      const preset =
        nextRole === 'manager'
          ? { role: 'manager', can_view_ledger: true, can_manage_ledger: true }
          : {
              role: 'staff',
              can_view_ledger: false,
              can_manage_ledger: false,
              can_edit_rates: false,
            };
      handleToggleMemberField(member, preset);
    },
    [handleToggleMemberField]
  );

  const handleRemoveMember = useCallback(
    async (member) => {
      if (!currentProperty) return;
      if (!session?.user?.id || member.user_id === session.user.id) {
        return showToast('Tidak bisa menghapus akun owner sendiri.', 'error');
      }
      try {
        const { error } = await supabase
          .from('property_members')
          .delete()
          .eq('id', member.id)
          .eq('property_id', currentProperty.id);
        if (error) throw error;
        showToast('Anggota dihapus dari properti.');
        await loadPropertyData(currentProperty.id);
      } catch (err) {
        showToast(err.message, 'error');
      }
    },
    [currentProperty, session?.user?.id, loadPropertyData, showToast]
  );

  const handleCopyUuid = useCallback(async () => {
    const uid = session?.user?.id;
    if (!uid) return;
    try {
      await navigator.clipboard.writeText(uid);
      showToast('UUID akun berhasil disalin.');
    } catch {
      showToast('Gagal menyalin UUID.', 'error');
    }
  }, [session?.user?.id, showToast]);

  const handleSaveProfile = useCallback(
    async (e) => {
      e.preventDefault();
      if (!session?.user?.id) return;
      setSavingProfile(true);
      try {
        const payload = {
          full_name: profileFullName.trim(),
          phone: profilePhone.trim(),
        };
        const { error } = await supabase.from('profiles').update(payload).eq('id', session.user.id);
        if (error) throw error;
        setProfilesMap((prev) => ({
          ...prev,
          [session.user.id]: {
            ...(prev[session.user.id] || { id: session.user.id, email: session.user.email || '' }),
            ...payload,
          },
        }));
        showToast('Profil (nama & no. telepon) berhasil disimpan.');
      } catch (err) {
        showToast(`Gagal menyimpan profil: ${err.message}`, 'error');
      } finally {
        setSavingProfile(false);
      }
    },
    [session?.user?.id, session?.user?.email, profileFullName, profilePhone, setProfilesMap, showToast]
  );

  const handleUpdateEmail = useCallback(
    async (e) => {
      e.preventDefault();
      const nextEmail = accountEmail.trim();
      if (!nextEmail) return showToast('Email tidak boleh kosong.', 'error');
      if (nextEmail === session?.user?.email) {
        return showToast('Email sudah sama dengan yang aktif.');
      }
      setSavingEmail(true);
      try {
        const { error } = await supabase.auth.updateUser({ email: nextEmail });
        if (error) throw error;
        showToast('Permintaan ganti email dikirim. Cek kotak masuk email baru untuk konfirmasi.');
      } catch (err) {
        showToast(`Gagal mengganti email: ${err.message}`, 'error');
      } finally {
        setSavingEmail(false);
      }
    },
    [accountEmail, session?.user?.email, showToast]
  );

  const handleUpdatePassword = useCallback(
    async (e) => {
      e.preventDefault();
      if (newPassword.length < 6) {
        return showToast('Password baru minimal 6 karakter.', 'error');
      }
      if (newPassword !== confirmPassword) {
        return showToast('Konfirmasi password baru tidak cocok.', 'error');
      }
      setSavingPassword(true);
      try {
        const { error } = await supabase.auth.updateUser({ password: newPassword });
        if (error) throw error;
        setNewPassword('');
        setConfirmPassword('');
        showToast('Password berhasil diperbarui.');
      } catch (err) {
        showToast(`Gagal mengubah password: ${err.message}`, 'error');
      } finally {
        setSavingPassword(false);
      }
    },
    [newPassword, confirmPassword, showToast]
  );

  return {
    // Tim
    memberUserId,
    setMemberUserId,
    memberRole,
    handleSelectInviteRole,
    memberCanViewLedger,
    setMemberCanViewLedger,
    memberCanManageLedger,
    setMemberCanManageLedger,
    memberCanEditRates,
    setMemberCanEditRates,
    savingMember,
    getMemberLabel,
    getMemberRole,
    handleAddOrUpdateMember,
    handleToggleMemberField,
    handleToggleMemberPermission,
    handleToggleMemberActive,
    handleChangeMemberRole,
    handleRemoveMember,
    // Profil & Akun
    profileFullName,
    setProfileFullName,
    profilePhone,
    setProfilePhone,
    accountEmail,
    setAccountEmail,
    newPassword,
    setNewPassword,
    confirmPassword,
    setConfirmPassword,
    savingProfile,
    savingEmail,
    savingPassword,
    loadOwnProfile,
    resetProfileState,
    handleCopyUuid,
    handleSaveProfile,
    handleUpdateEmail,
    handleUpdatePassword,
  };
}
