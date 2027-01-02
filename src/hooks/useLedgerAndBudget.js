import { useCallback, useState } from 'react';
import { supabase } from '../lib/supabase';
import {
  cacheLedgerSnapshot,
  createMutationId,
  discardPendingLedgerEntry,
  enqueueLedgerInsert,
  getCachedLedger,
} from '../lib/offlineSync';
import { formatRupiah, isOlderThanOneMonth } from '../lib/formatters';
import {
  formatThousandsId,
  LEDGER_CATEGORY_VALUES,
  parseDigitsToNumber,
} from '../lib/moneyInput';
import { getFriendlyErrorMessage, isFrozenPropertyError } from '../lib/supabaseErrors';

function getLocalTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isNetworkFailure(err) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('load failed') ||
    msg.includes('offline') ||
    msg.includes('timeout')
  );
}

const LOCKED_EDIT_CATEGORIES = new Set(['sewa', 'gaji']);

export function useLedgerAndBudget({
  session,
  currentProperty,
  isOwner,
  isKostProperty,
  canManageBudget,
  isOffline,
  syncingQueue,
  ledger,
  setLedger,
  bookings,
  bookingPayments,
  activeStaffBudget,
  getMemberLabel,
  loadPropertyData,
  refreshPendingQueueCount,
  showToast,
  setShowQuickModal,
  setShowTopUpForm,
}) {
  const [editingEntry, setEditingEntry] = useState(null);
  const [editEntryForm, setEditEntryForm] = useState({
    amount: '',
    category: 'lainnya',
    date: '',
    notes: '',
  });
  const [savingEntry, setSavingEntry] = useState(false);

  const [staffExpForm, setStaffExpForm] = useState({
    amount: '',
    category: 'listrik',
    notes: '',
  });

  const [opExpForm, setOpExpForm] = useState({
    amount: '',
    category: 'laundry',
    date: getLocalTodayIso(),
    unitId: '',
    notes: '',
  });

  const [salaryForm, setSalaryForm] = useState({
    staffId: '',
    amount: '',
    date: getLocalTodayIso(),
    notes: '',
  });

  const [topUpForm, setTopUpForm] = useState({
    staffId: '',
    amount: '',
    notes: '',
    ignoreCarryover: false,
  });

  const reportMutationError = useCallback(
    async (err, fallbackPrefix) => {
      if (isFrozenPropertyError(err)) {
        showToast(getFriendlyErrorMessage(err), 'error');
        if (currentProperty?.id) {
          await loadPropertyData(currentProperty.id);
        }
        return;
      }
      const msg = getFriendlyErrorMessage(err, 'Terjadi kesalahan.');
      showToast(fallbackPrefix ? `${fallbackPrefix}: ${msg}` : msg, 'error');
    },
    [currentProperty?.id, loadPropertyData, showToast]
  );

  const openEditEntryModal = useCallback(
    (entry) => {
      if (entry._sync_status === 'pending') {
        return showToast(
          'Transaksi Pending Sync belum bisa diedit. Gunakan tombol Buang lalu catat ulang.',
          'error'
        );
      }
      if (entry.created_by !== session?.user?.id) {
        return showToast('Hanya pembuat transaksi yang bisa mengedit.', 'error');
      }
      setEditingEntry(entry);
      setEditEntryForm({
        amount: entry.amount != null ? formatThousandsId(entry.amount) : '',
        category: entry.category || 'lainnya',
        date: entry.entry_date || getLocalTodayIso(),
        notes: entry.notes || '',
      });
    },
    [session?.user?.id, showToast]
  );

  const handleSaveEditedEntry = useCallback(
    async (e) => {
      e.preventDefault();
      if (!editingEntry || !session?.user?.id || !currentProperty) return;
      if (editingEntry.created_by !== session.user.id) {
        return showToast('Hanya pembuat transaksi yang bisa mengedit.', 'error');
      }
      const amt = parseDigitsToNumber(editEntryForm.amount);
      if (!(amt > 0)) return showToast('Nominal harus lebih dari 0.', 'error');

      const originalCategory = String(editingEntry.category || '').toLowerCase();
      const requestedCategory = String(editEntryForm.category || 'lainnya').toLowerCase();
      const validCategory = LEDGER_CATEGORY_VALUES.has(requestedCategory)
        ? requestedCategory
        : 'lainnya';
      const nextCategory = LOCKED_EDIT_CATEGORIES.has(originalCategory)
        ? editingEntry.category
        : validCategory;

      setSavingEntry(true);
      try {
        const { error } = await supabase
          .from('ledger_entries')
          .update({
            amount: amt,
            category: nextCategory,
            entry_date: editEntryForm.date,
            notes: editEntryForm.notes.trim(),
            updated_by: session.user.id,
          })
          .eq('id', editingEntry.id)
          .eq('created_by', session.user.id);
        if (error) throw error;
        setEditingEntry(null);
        showToast('Transaksi diperbarui.');
        await loadPropertyData(currentProperty.id);
      } catch (err) {
        await reportMutationError(err, 'Gagal mengedit transaksi');
      } finally {
        setSavingEntry(false);
      }
    },
    [
      editingEntry,
      session?.user?.id,
      currentProperty,
      editEntryForm,
      loadPropertyData,
      reportMutationError,
      showToast,
    ]
  );

  const handleDiscardPendingEntry = useCallback(
    async (entry) => {
      if (!entry || entry._sync_status !== 'pending') return;
      if (syncingQueue) {
        return showToast('Sedang proses sinkronisasi. Tunggu sebentar lalu coba lagi.', 'error');
      }
      const ok = window.confirm(
        `Buang transaksi Pending Sync "${entry.notes || entry.category || entry.entry_type}" (${formatRupiah(entry.amount)}) dari antrean lokal?`
      );
      if (!ok) return;

      try {
        await discardPendingLedgerEntry({
          id: entry.id,
          clientMutationId: entry.client_mutation_id,
        });
        if (currentProperty?.id) {
          const merged = await getCachedLedger(currentProperty.id);
          setLedger(merged);
          await refreshPendingQueueCount(currentProperty.id);
        } else {
          setLedger((prev) => prev.filter((item) => item.id !== entry.id));
          await refreshPendingQueueCount();
        }
        showToast('Transaksi Pending Sync berhasil dibuang.');
      } catch (err) {
        showToast(`Gagal membuang transaksi lokal: ${err.message}`, 'error');
      }
    },
    [syncingQueue, currentProperty?.id, setLedger, refreshPendingQueueCount, showToast]
  );

  const handleDeleteLedgerEntry = useCallback(
    async (entry) => {
      if (entry._sync_status === 'pending') {
        await handleDiscardPendingEntry(entry);
        return;
      }
      if (!session?.user?.id || entry.created_by !== session.user.id) {
        return showToast('Hanya pembuat transaksi yang bisa menghapus.', 'error');
      }
      if (isOlderThanOneMonth(entry)) {
        return showToast(
          'Transaksi lebih dari 1 bulan sudah tutup buku dan tidak bisa dihapus.',
          'error'
        );
      }

      const linkedPayments = bookingPayments.filter((p) => p.ledger_entry_id === entry.id);
      const linkedBooking = entry.booking_id
        ? bookings.find((b) => b.id === entry.booking_id) || null
        : null;

      const linkWarning = linkedBooking
        ? '\nCatatan: reservasi terkait akan otomatis dibatalkan (cancelled) agar tidak muncul di kalender.'
        : linkedPayments.length > 0
          ? '\nCatatan: pembayaran terkait akan direset ke pending/cancelled.'
          : '';

      const ok = window.confirm(
        `Hapus transaksi "${entry.category || entry.entry_type}" (${formatRupiah(entry.amount)})?${linkWarning}`
      );
      if (!ok) return;

      try {
        if (linkedPayments.length > 0) {
          const { error: bpErr } = await supabase
            .from('booking_payments')
            .update({
              ledger_entry_id: null,
              paid_at: null,
              status: 'cancelled',
            })
            .eq('ledger_entry_id', entry.id)
            .eq('property_id', currentProperty.id);
          if (bpErr) throw bpErr;
        }

        const { error } = await supabase
          .from('ledger_entries')
          .delete()
          .eq('id', entry.id)
          .eq('created_by', session.user.id);
        if (error) throw error;

        if (linkedBooking) {
          await supabase
            .from('booking_payments')
            .update({ status: 'cancelled' })
            .eq('booking_id', linkedBooking.id)
            .eq('property_id', currentProperty.id)
            .eq('status', 'pending');

          const { error: bErr } = await supabase
            .from('bookings')
            .update({
              status: 'cancelled',
              payment_status: 'cancelled',
            })
            .eq('id', linkedBooking.id)
            .eq('property_id', currentProperty.id);
          if (bErr) throw bErr;
        }

        showToast(
          linkedBooking
            ? 'Transaksi dihapus & reservasi otomatis dibatalkan.'
            : 'Transaksi dihapus.'
        );
        await loadPropertyData(currentProperty.id);
      } catch (err) {
        await reportMutationError(err, 'Gagal menghapus transaksi');
      }
    },
    [
      handleDiscardPendingEntry,
      session?.user?.id,
      bookingPayments,
      bookings,
      currentProperty,
      loadPropertyData,
      reportMutationError,
      showToast,
    ]
  );

  const handleSaveEditedTopUp = useCallback(
    async (budgetRow, patch) => {
      if (!currentProperty || !canManageBudget || !budgetRow?.id) {
        return showToast('Tidak ada izin mengubah top-up.', 'error');
      }
      const nextAmount = parseDigitsToNumber(patch.allocated_amount);
      if (!(nextAmount > 0)) {
        return showToast('Nominal top-up harus lebih dari 0.', 'error');
      }
      try {
        const { error } = await supabase
          .from('staff_budgets')
          .update({
            allocated_amount: nextAmount,
            period_start: patch.period_start || budgetRow.period_start,
            notes: String(patch.notes || '').trim(),
          })
          .eq('id', budgetRow.id)
          .eq('property_id', currentProperty.id);
        if (error) throw error;
        showToast('Top-up berhasil diperbarui.');
        await loadPropertyData(currentProperty.id);
      } catch (err) {
        await reportMutationError(err, 'Gagal memperbarui top-up');
      }
    },
    [currentProperty, canManageBudget, loadPropertyData, reportMutationError, showToast]
  );

  const handleDeleteTopUp = useCallback(
    async (budgetRow) => {
      if (!currentProperty || !canManageBudget || !budgetRow?.id) {
        return showToast('Tidak ada izin menghapus top-up.', 'error');
      }
      const linkedExpenses = ledger.filter((e) => e.budget_id === budgetRow.id);
      const warning =
        linkedExpenses.length > 0
          ? `\nPeringatan: ada ${linkedExpenses.length} pengeluaran yang terhubung ke batch ini (akan dilepas tautannya).`
          : '';

      const ok = window.confirm(
        `Hapus top-up ${formatRupiah(budgetRow.allocated_amount)} untuk ${getMemberLabel(budgetRow.user_id)}?${warning}`
      );
      if (!ok) return;

      try {
        if (linkedExpenses.length > 0) {
          const { error: unlinkErr } = await supabase
            .from('ledger_entries')
            .update({ budget_id: null })
            .eq('budget_id', budgetRow.id)
            .eq('property_id', currentProperty.id);
          if (unlinkErr) throw unlinkErr;
        }

        const { error } = await supabase
          .from('staff_budgets')
          .delete()
          .eq('id', budgetRow.id)
          .eq('property_id', currentProperty.id);
        if (error) throw error;

        showToast('Top-up berhasil dihapus.');
        await loadPropertyData(currentProperty.id);
      } catch (err) {
        await reportMutationError(err, 'Gagal menghapus top-up');
      }
    },
    [currentProperty, canManageBudget, ledger, getMemberLabel, loadPropertyData, reportMutationError, showToast]
  );

  const submitHybridLedgerExpense = useCallback(
    async (payload, successOnlineMsg, successOfflineMsg) => {
      const queueOffline = async () => {
        await enqueueLedgerInsert(payload);
        const merged = await getCachedLedger(currentProperty.id);
        setLedger(merged);
        await refreshPendingQueueCount(currentProperty.id);
        showToast(successOfflineMsg);
      };

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        await queueOffline();
        return;
      }

      try {
        const { data, error } = await supabase
          .from('ledger_entries')
          .upsert(payload, { onConflict: 'client_mutation_id' })
          .select()
          .single();
        if (error) throw error;

        const updatedRows = [data, ...ledger.filter((r) => r.id !== data.id)];
        await cacheLedgerSnapshot(currentProperty.id, updatedRows);
        const merged = await getCachedLedger(currentProperty.id);
        setLedger(merged);
        showToast(successOnlineMsg);
      } catch (err) {
        if (isNetworkFailure(err)) {
          await queueOffline();
          return;
        }
        throw err;
      }
    },
    [currentProperty, ledger, setLedger, refreshPendingQueueCount, showToast]
  );

  const handleStaffExpense = useCallback(
    async (e) => {
      e.preventDefault();
      const amount = parseDigitsToNumber(staffExpForm.amount);
      if (!currentProperty || !session?.user?.id || !(amount > 0)) return;
      const payload = {
        property_id: currentProperty.id,
        budget_id: activeStaffBudget?.id || null,
        entry_type: 'expense',
        category: staffExpForm.category,
        amount,
        entry_date: getLocalTodayIso(),
        notes: staffExpForm.notes.trim(),
        client_mutation_id: createMutationId(),
        created_by: session.user.id,
      };

      try {
        await submitHybridLedgerExpense(
          payload,
          'Pengeluaran tercatat.',
          'Offline: pengeluaran disimpan lokal & menunggu sync.'
        );
        setStaffExpForm((prev) => ({ ...prev, amount: '', notes: '' }));
        setShowQuickModal(false);
      } catch (err) {
        await reportMutationError(err, 'Gagal mencatat pengeluaran');
      }
    },
    [staffExpForm, currentProperty, session?.user?.id, activeStaffBudget?.id, submitHybridLedgerExpense, setShowQuickModal, reportMutationError]
  );

  const handleOperationalExpense = useCallback(
    async (e) => {
      e.preventDefault();
      const amount = parseDigitsToNumber(opExpForm.amount);
      if (!currentProperty || !session?.user?.id || !(amount > 0)) return;
      const payload = {
        property_id: currentProperty.id,
        unit_id: isKostProperty && opExpForm.unitId ? opExpForm.unitId : null,
        entry_type: 'expense',
        category: opExpForm.category,
        amount,
        entry_date: opExpForm.date,
        notes: opExpForm.notes.trim(),
        client_mutation_id: createMutationId(),
        created_by: session.user.id,
      };

      try {
        await submitHybridLedgerExpense(
          payload,
          'Pengeluaran operasional tercatat.',
          'Offline: pengeluaran operasional disimpan lokal & menunggu sync.'
        );
        setOpExpForm((prev) => ({ ...prev, amount: '', unitId: '', notes: '' }));
        setShowQuickModal(false);
      } catch (err) {
        await reportMutationError(err, 'Gagal mencatat pengeluaran');
      }
    },
    [opExpForm, currentProperty, session?.user?.id, isKostProperty, submitHybridLedgerExpense, setShowQuickModal, reportMutationError]
  );

  const handleRecordSalary = useCallback(
    async (e) => {
      e.preventDefault();
      if (!isOwner) return showToast('Hanya owner yang bisa mencatat gaji staff.', 'error');
      const amount = parseDigitsToNumber(salaryForm.amount);
      if (!currentProperty || !session?.user?.id || !(amount > 0)) return;
      try {
        const staffLabel = salaryForm.staffId ? getMemberLabel(salaryForm.staffId) : '';
        const rawNote = salaryForm.notes.trim();
        const combinedNotes = [staffLabel ? `Gaji: ${staffLabel}` : 'Gaji Staff', rawNote]
          .filter(Boolean)
          .join(' • ');

        const payload = {
          property_id: currentProperty.id,
          entry_type: 'expense',
          category: 'gaji',
          amount,
          entry_date: salaryForm.date,
          period_month: salaryForm.date ? `${salaryForm.date.slice(0, 7)}-01` : null,
          notes: combinedNotes,
          client_mutation_id: createMutationId(),
          created_by: session.user.id,
        };

        await submitHybridLedgerExpense(
          payload,
          'Pembayaran gaji staff tercatat.',
          'Offline: gaji disimpan lokal & menunggu sync.'
        );
        setSalaryForm((prev) => ({ ...prev, amount: '', notes: '' }));
        setShowQuickModal(false);
      } catch (err) {
        await reportMutationError(err, 'Gagal mencatat gaji');
      }
    },
    [isOwner, salaryForm, currentProperty, session?.user?.id, getMemberLabel, submitHybridLedgerExpense, setShowQuickModal, reportMutationError, showToast]
  );

  const handleTopUp = useCallback(
    async (e) => {
      e.preventDefault();
      if (isOffline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        return showToast(
          'Top-up petty cash membutuhkan koneksi internet agar perhitungan carryover akurat.',
          'error'
        );
      }
      const amount = parseDigitsToNumber(topUpForm.amount);
      if (!currentProperty || !topUpForm.staffId || !(amount > 0)) return;
      try {
        const { error } = await supabase.rpc('top_up_staff_budget', {
          p_property_id: currentProperty.id,
          p_staff_user_id: topUpForm.staffId.trim(),
          p_allocated_amount: amount,
          p_notes: topUpForm.notes.trim(),
          p_ignore_carryover: topUpForm.ignoreCarryover,
        });
        if (error) throw error;
        setTopUpForm((prev) => ({ ...prev, amount: '', notes: '', ignoreCarryover: false }));
        setShowTopUpForm(false);
        showToast('Top-up budget berhasil.');
        loadPropertyData(currentProperty.id);
      } catch (err) {
        await reportMutationError(err, 'Gagal top-up budget');
      }
    },
    [isOffline, topUpForm, currentProperty, setShowTopUpForm, showToast, loadPropertyData, reportMutationError]
  );

  return {
    editingEntry,
    setEditingEntry,
    editEntryForm,
    setEditEntryForm,
    savingEntry,
    staffExpForm,
    setStaffExpForm,
    opExpForm,
    setOpExpForm,
    salaryForm,
    setSalaryForm,
    topUpForm,
    setTopUpForm,
    openEditEntryModal,
    handleSaveEditedEntry,
    handleDiscardPendingEntry,
    handleDeleteLedgerEntry,
    handleSaveEditedTopUp,
    handleDeleteTopUp,
    handleStaffExpense,
    handleOperationalExpense,
    handleRecordSalary,
    handleTopUp,
  };
}