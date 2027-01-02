import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

function hasRecoveryUrlHint() {
  if (typeof window === 'undefined') return false;
  const hash = window.location.hash || '';
  const search = window.location.search || '';
  return hash.includes('type=recovery') || search.includes('type=recovery');
}

export function useAuthAndRecovery({ onSessionEmail, showToast }) {
  const [session, setSession] = useState(null);
  const [authReady, setAuthReady] = useState(false);

  const [authMode, setAuthMode] = useState('login');
  const [isRecoveryMode, setIsRecoveryMode] = useState(() => hasRecoveryUrlHint());
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [recoveryPassword, setRecoveryPassword] = useState('');
  const [recoveryConfirmPassword, setRecoveryConfirmPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  useEffect(() => {
    let active = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      const nextSession = data.session ?? null;
      setSession(nextSession);
      onSessionEmail?.(nextSession?.user?.email || '');
      setAuthReady(true);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      if (!active) return;
      const nextSession = next ?? null;
      setSession(nextSession);
      onSessionEmail?.(nextSession?.user?.email || '');
      if (event === 'PASSWORD_RECOVERY') {
        setIsRecoveryMode(true);
        setAuthMode('login');
      }
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [onSessionEmail]);

  const handleForgotPassword = useCallback(
    async (e) => {
      e.preventDefault();
      const targetEmail = email.trim();
      if (!targetEmail) {
        return showToast('Masukkan email akun terlebih dahulu.', 'error');
      }
      setAuthBusy(true);
      try {
        const redirectTo =
          typeof window !== 'undefined' ? `${window.location.origin}/` : undefined;
        const { error } = await supabase.auth.resetPasswordForEmail(targetEmail, {
          redirectTo,
        });
        if (error) throw error;
        showToast('Jika email terdaftar, tautan reset password telah dikirim ke kotak masuk.');
        setAuthMode('login');
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        setAuthBusy(false);
      }
    },
    [email, showToast]
  );

  const handleCompleteRecoveryPassword = useCallback(
    async (e) => {
      e.preventDefault();
      if (recoveryPassword.length < 6) {
        return showToast('Password baru minimal 6 karakter.', 'error');
      }
      if (recoveryPassword !== recoveryConfirmPassword) {
        return showToast('Konfirmasi password baru tidak cocok.', 'error');
      }
      setAuthBusy(true);
      try {
        const { error } = await supabase.auth.updateUser({ password: recoveryPassword });
        if (error) throw error;
        setRecoveryPassword('');
        setRecoveryConfirmPassword('');
        setIsRecoveryMode(false);
        if (typeof window !== 'undefined' && window.location.hash) {
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
        }
        showToast('Password berhasil direset. Anda sudah masuk.');
      } catch (err) {
        showToast(`Gagal mengatur password baru: ${err.message}`, 'error');
      } finally {
        setAuthBusy(false);
      }
    },
    [recoveryPassword, recoveryConfirmPassword, showToast]
  );

  const handleAuth = useCallback(
    async (e) => {
      e.preventDefault();
      setAuthBusy(true);
      try {
        const fn =
          authMode === 'login'
            ? supabase.auth.signInWithPassword({ email, password })
            : supabase.auth.signUp({ email, password });
        const { error } = await fn;
        if (error) throw error;
        showToast(
          authMode === 'login' ? 'Berhasil masuk.' : 'Akun dibuat. Cek email bila verifikasi aktif.'
        );
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        setAuthBusy(false);
      }
    },
    [authMode, email, password, showToast]
  );

  const signOut = useCallback(() => supabase.auth.signOut(), []);

  return {
    session,
    authReady,
    authMode,
    setAuthMode,
    isRecoveryMode,
    setIsRecoveryMode,
    email,
    setEmail,
    password,
    setPassword,
    recoveryPassword,
    setRecoveryPassword,
    recoveryConfirmPassword,
    setRecoveryConfirmPassword,
    authBusy,
    handleForgotPassword,
    handleCompleteRecoveryPassword,
    handleAuth,
    signOut,
  };
}