import { useCallback, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { createMutationId } from '../lib/offlineSync';
import { formatDate, formatRupiah } from '../lib/formatters';
import { parseDigitsToNumber } from '../lib/moneyInput';
import { getFriendlyErrorMessage, isFrozenPropertyError } from '../lib/supabaseErrors';

function getLocalTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysIso(dateStr, days) {
  if (!dateStr) return null;
  const d = new Date(`${dateStr}T00:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function useBookingsManager({
  session,
  currentProperty,
  isKostProperty,
  canEditBookings,
  units,
  bookings,
  bookingPayments,
  ledger,
  loadPropertyData,
  showToast,
  setGuestModalType,
  setShowQuickModal,
  autoFilledTotalRef,
}) {
  const [bookingForm, setBookingForm] = useState({
    unitId: '',
    guestName: '',
    guestPhone: '',
    checkIn: getLocalTodayIso(),
    checkOut: '',
    billingMonths: '1',
    totalAmount: '',
    depositAmount: '',
    recordInitialCash: false,
    channel: 'direct',
    paymentScheme: 'cash_full',
    initialPaidAmount: '',
  });
  const [savingNewBooking, setSavingNewBooking] = useState(false);

  const [editingBooking, setEditingBooking] = useState(null);
  const [editBookingForm, setEditBookingForm] = useState({
    guestName: '',
    guestPhone: '',
    checkIn: '',
    checkOut: '',
    status: 'confirmed',
  });
  const [savingBooking, setSavingBooking] = useState(false);

  const [checkoutDepositBooking, setCheckoutDepositBooking] = useState(null);
  const [savingCheckoutDeposit, setSavingCheckoutDeposit] = useState(false);

  const [payingBooking, setPayingBooking] = useState(null);
  const [paymentForm, setPaymentForm] = useState({
    kind: 'rent',
    amount: '',
    paidAt: getLocalTodayIso(),
    label: '',
  });
  const [savingPayment, setSavingPayment] = useState(false);

  const reportBookingError = useCallback(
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

  const resetBookingModals = useCallback(() => {
    setEditingBooking(null);
    setCheckoutDepositBooking(null);
    setPayingBooking(null);
  }, []);

  const paymentsByBookingId = useMemo(() => {
    const map = {};
    bookingPayments.forEach((p) => {
      if (!map[p.booking_id]) map[p.booking_id] = [];
      map[p.booking_id].push(p);
    });
    return map;
  }, [bookingPayments]);

  const getBookingPaymentSummary = useCallback(
    (b) => {
      const list = paymentsByBookingId[b.id] || [];
      const paidFromPayments = list
        .filter((p) => p.status === 'paid' && (p.kind === 'rent' || p.kind === 'payout'))
        .reduce((s, p) => s + Number(p.amount || 0), 0);

      const linkedLedgerIds = new Set(list.map((p) => p.ledger_entry_id).filter(Boolean));
      const paidFromUnlinkedLedger = ledger
        .filter(
          (e) =>
            e.booking_id === b.id &&
            e.entry_type === 'rent_in' &&
            !linkedLedgerIds.has(e.id)
        )
        .reduce((s, e) => s + Number(e.amount || 0), 0);

      const paidRent = paidFromPayments + paidFromUnlinkedLedger;
      const total = Number(b.total_amount || 0);
      const remaining = Math.max(0, total - paidRent);
      const isPaid = total > 0 && remaining === 0;

      const depositRefunded = list
        .filter((p) => p.status === 'paid' && p.kind === 'refund')
        .reduce((s, p) => s + Number(p.amount || 0), 0);

      return { list, paidRent, remaining, total, isPaid, depositRefunded };
    },
    [paymentsByBookingId, ledger]
  );

  const openPaymentModal = useCallback(
    (b) => {
      const summary = getBookingPaymentSummary(b);
      const defaultKind = b.payment_scheme === 'airbnb_payout' ? 'payout' : 'rent';
      setGuestModalType(null);
      setPayingBooking(b);
      setPaymentForm({
        kind: defaultKind,
        amount: summary.remaining > 0 ? String(summary.remaining) : '',
        paidAt: getLocalTodayIso(),
        label:
          defaultKind === 'payout'
            ? 'Payout Airbnb H+1'
            : summary.paidRent > 0
              ? 'Pelunasan'
              : 'DP / Termin 1',
      });
    },
    [getBookingPaymentSummary, setGuestModalType]
  );

  const handleSaveBookingPayment = useCallback(
    async (e) => {
      e.preventDefault();
      if (savingPayment || !payingBooking || !currentProperty || !session?.user?.id) return;
      const amt = parseDigitsToNumber(paymentForm.amount);
      if (!(amt > 0)) return showToast('Nominal harus lebih dari 0.', 'error');

      const paidAtIso = String(paymentForm.paidAt || '').trim() || getLocalTodayIso();
      const expectedKind = payingBooking.payment_scheme === 'airbnb_payout' ? 'payout' : 'rent';
      const effectiveKind =
        paymentForm.kind === 'deposit'
          ? 'deposit'
          : paymentForm.kind === 'rent' || paymentForm.kind === 'payout'
            ? paymentForm.kind
            : expectedKind;
      const isDeposit = effectiveKind === 'deposit';
      const prev = getBookingPaymentSummary(payingBooking);

      if (!isDeposit) {
        if (prev.remaining <= 0) {
          return showToast(
            'Tagihan sewa reservasi ini sudah lunas. Perbarui rate/total tagihan dulu jika ada kenaikan.',
            'error'
          );
        }
        if (amt > prev.remaining) {
          return showToast(
            `Nominal melebihi sisa tagihan (${formatRupiah(prev.remaining)}). Perbarui rate reservasi jika tagihan sah lebih besar.`,
            'error'
          );
        }
      }

      setSavingPayment(true);
      try {
        const labelText =
          paymentForm.label?.trim() ||
          (isDeposit
            ? 'Deposit'
            : effectiveKind === 'payout'
              ? 'Payout Airbnb / OTA'
              : 'Pembayaran Sewa');
        const noteText = [labelText, payingBooking.guest_name].filter(Boolean).join(' - ');
        const periodMonthIso = `${paidAtIso.slice(0, 7)}-01`;
        const clientMutationId = createMutationId();

        const { data: ledgerRow, error: ledgerErr } = await supabase
          .from('ledger_entries')
          .insert({
            property_id: currentProperty.id,
            unit_id: payingBooking.unit_id || null,
            booking_id: payingBooking.id,
            entry_type: isDeposit ? 'deposit_in' : 'rent_in',
            category: isDeposit ? 'deposit' : 'sewa',
            amount: amt,
            entry_date: paidAtIso,
            period_month: isDeposit ? null : periodMonthIso,
            notes: noteText,
            client_mutation_id: clientMutationId,
            created_by: session.user.id,
          })
          .select()
          .single();
        if (ledgerErr) throw ledgerErr;

        const pendingRow = (prev.list || []).find(
          (p) => p.status === 'pending' && p.kind === effectiveKind && !p.ledger_entry_id
        );

        if (pendingRow) {
          const { error: updErr } = await supabase
            .from('booking_payments')
            .update({
              label: labelText,
              amount: amt,
              paid_at: paidAtIso,
              status: 'paid',
              ledger_entry_id: ledgerRow?.id || null,
            })
            .eq('id', pendingRow.id)
            .eq('property_id', currentProperty.id);
          if (updErr) throw updErr;
        } else {
          const { error: bpErr } = await supabase.from('booking_payments').insert({
            property_id: currentProperty.id,
            booking_id: payingBooking.id,
            kind: effectiveKind,
            label: labelText,
            amount: amt,
            paid_at: paidAtIso,
            status: 'paid',
            ledger_entry_id: ledgerRow?.id || null,
            created_by: session.user.id,
          });
          if (bpErr) throw bpErr;
        }

        if (!isDeposit) {
          const nextTotalPaid = prev.paidRent + amt;
          const nextStatus =
            nextTotalPaid >= prev.total ? 'paid' : nextTotalPaid > 0 ? 'partial' : 'unpaid';
          await supabase
            .from('bookings')
            .update({ payment_status: nextStatus })
            .eq('id', payingBooking.id)
            .eq('property_id', currentProperty.id);
        } else {
          await supabase
            .from('bookings')
            .update({
              deposit_amount: Math.max(Number(payingBooking.deposit_amount || 0), amt),
              deposit_status: 'held',
            })
            .eq('id', payingBooking.id)
            .eq('property_id', currentProperty.id);
        }

        setPayingBooking(null);
        showToast('Pembayaran berhasil dicatat ke kas.');
        await loadPropertyData(currentProperty.id);
      } catch (err) {
        await reportBookingError(err, 'Gagal mencatat pembayaran');
      } finally {
        setSavingPayment(false);
      }
    },
    [
      savingPayment,
      payingBooking,
      currentProperty,
      session?.user?.id,
      paymentForm,
      getBookingPaymentSummary,
      loadPropertyData,
      reportBookingError,
      showToast,
    ]
  );

  const applyCheckoutStatusUpdate = useCallback(
    async (bookingId, nextStatus = 'checked_out') => {
      const { data, error } = await supabase
        .from('bookings')
        .update({ status: nextStatus })
        .eq('id', bookingId)
        .eq('property_id', currentProperty.id)
        .select();
      if (error) throw error;
      if (!data || data.length === 0) {
        throw new Error('Tidak ada baris yang ter-update.');
      }
    },
    [currentProperty]
  );

  const openCheckoutDepositModal = useCallback(
    (b) => {
      setGuestModalType(null);
      setCheckoutDepositBooking(b);
    },
    [setGuestModalType]
  );

  const handleConfirmCheckoutDeposit = useCallback(
    async (payload) => {
      const targetBooking = payload?.booking || checkoutDepositBooking;
      if (!targetBooking || !currentProperty || !session?.user?.id) return;

      const b = targetBooking;
      const depAmt = Math.max(0, Number(payload?.depositAmount ?? b.deposit_amount ?? 0));
      const today = getLocalTodayIso();
      const actionType = payload?.actionType || 'refund';
      const deductionInput = Math.max(0, Number(payload?.deductionAmount || 0));
      const refundInput =
        payload?.refundAmount !== undefined
          ? Math.max(0, Math.min(depAmt, Number(payload.refundAmount || 0)))
          : Math.max(0, depAmt - deductionInput);

      if (actionType === 'partial' && deductionInput > depAmt) {
        return showToast(
          `Potongan deposit tidak boleh melebihi ${formatRupiah(depAmt)}.`,
          'error'
        );
      }

      setSavingCheckoutDeposit(true);
      try {
        let nextDepositStatus = payload?.depositStatus || b.deposit_status || 'unpaid';
        const customNote = String(payload?.notes || '').trim();

        if (actionType === 'refund') {
          if (depAmt > 0) {
            const { data: refundLedger, error: lErr } = await supabase
              .from('ledger_entries')
              .insert({
                property_id: currentProperty.id,
                unit_id: b.unit_id || null,
                booking_id: b.id,
                entry_type: 'deposit_refund',
                category: 'deposit_refund',
                amount: depAmt,
                entry_date: today,
                notes: [customNote || 'Pengembalian deposit penuh', b.guest_name]
                  .filter(Boolean)
                  .join(' - '),
                client_mutation_id: createMutationId(),
                created_by: session.user.id,
              })
              .select()
              .single();
            if (lErr) throw lErr;

            await supabase.from('booking_payments').insert({
              property_id: currentProperty.id,
              booking_id: b.id,
              kind: 'refund',
              label: 'Refund Deposit Penuh',
              amount: depAmt,
              paid_at: today,
              status: 'paid',
              ledger_entry_id: refundLedger?.id || null,
              created_by: session.user.id,
            });
          }
          nextDepositStatus = 'refunded';
        } else if (actionType === 'partial') {
          if (refundInput > 0) {
            const { data: refundLedger, error: lErr } = await supabase
              .from('ledger_entries')
              .insert({
                property_id: currentProperty.id,
                unit_id: b.unit_id || null,
                booking_id: b.id,
                entry_type: 'deposit_refund',
                category: 'deposit_refund',
                amount: refundInput,
                entry_date: today,
                notes: [customNote || 'Pengembalian deposit sebagian', b.guest_name]
                  .filter(Boolean)
                  .join(' - '),
                client_mutation_id: createMutationId(),
                created_by: session.user.id,
              })
              .select()
              .single();
            if (lErr) throw lErr;

            await supabase.from('booking_payments').insert({
              property_id: currentProperty.id,
              booking_id: b.id,
              kind: 'refund',
              label: 'Refund Deposit Sebagian',
              amount: refundInput,
              paid_at: today,
              status: 'paid',
              ledger_entry_id: refundLedger?.id || null,
              created_by: session.user.id,
            });
          }

          if (deductionInput > 0) {
            const { error: expErr } = await supabase.from('ledger_entries').insert({
              property_id: currentProperty.id,
              unit_id: b.unit_id || null,
              booking_id: b.id,
              entry_type: 'expense',
              category: payload?.deductionCategory || 'maintenance',
              amount: deductionInput,
              entry_date: today,
              notes: [customNote || 'Potongan deposit (kerusakan/tagihan)', b.guest_name]
                .filter(Boolean)
                .join(' - '),
              client_mutation_id: createMutationId(),
              created_by: session.user.id,
            });
            if (expErr) throw expErr;
          }
          nextDepositStatus = refundInput > 0 ? 'partially_refunded' : 'forfeited';
        } else if (actionType === 'forfeit') {
          nextDepositStatus = 'forfeited';
        }

        const { error: bErr } = await supabase
          .from('bookings')
          .update({
            status: 'checked_out',
            deposit_status: nextDepositStatus,
          })
          .eq('id', b.id)
          .eq('property_id', currentProperty.id);
        if (bErr) throw bErr;

        setCheckoutDepositBooking(null);
        showToast('Check-out & penyelesaian deposit berhasil disimpan.');
        await loadPropertyData(currentProperty.id);
      } catch (err) {
        await reportBookingError(err, 'Gagal memproses deposit check-out');
      } finally {
        setSavingCheckoutDeposit(false);
      }
    },
    [checkoutDepositBooking, currentProperty, session?.user?.id, loadPropertyData, reportBookingError, showToast]
  );

  const openEditBookingModal = useCallback(
    (b) => {
      if (!canEditBookings) return;
      setGuestModalType(null);
      setEditingBooking(b);
      setEditBookingForm({
        guestName: b.guest_name || '',
        guestPhone: b.guest_phone || '',
        checkIn: b.check_in || '',
        checkOut: b.check_out || '',
        status: b.status || 'confirmed',
      });
    },
    [canEditBookings, setGuestModalType]
  );

  const handleSaveEditedBooking = useCallback(
    async (e) => {
      e.preventDefault();
      if (!editingBooking || !canEditBookings || !currentProperty || !session?.user?.id) return;
      const { guestName, guestPhone, checkIn: nextIn, checkOut: nextOut, status } = editBookingForm;
      if (!nextIn || !nextOut || nextOut <= nextIn) {
        return showToast('Tanggal check-out harus lebih besar dari check-in.', 'error');
      }

      const overlap =
        status !== 'cancelled' &&
        bookings.some(
          (b) =>
            b.id !== editingBooking.id &&
            b.status !== 'cancelled' &&
            (!editingBooking.unit_id || b.unit_id === editingBooking.unit_id) &&
            b.check_in < nextOut &&
            b.check_out > nextIn
        );
      if (overlap) {
        return showToast('Rentang tanggal bentrok dengan reservasi lain.', 'error');
      }

      const summary = getBookingPaymentSummary(editingBooking);
      const isCancelling = status === 'cancelled' && editingBooking.status !== 'cancelled';
      const depAmount = Number(editingBooking.deposit_amount || 0);
      const hasHeldDeposit = depAmount > 0 && editingBooking.deposit_status === 'held';

      let refundAmount = 0;
      let depositRefundAmount = 0;
      let nextDepositStatus = editingBooking.deposit_status || 'unpaid';

      if (isCancelling) {
        if (summary.paidRent > 0) {
          const doRefund = window.confirm(
            `Reservasi ini sudah tercatat masuk kas sewa ${formatRupiah(summary.paidRent)}.\n\n` +
              `OK = Catat refund sewa keluar ke kas\n` +
              `Cancel = Anggap hangus (kas sewa tetap masuk)`
          );
          if (doRefund) {
            const raw = window.prompt(
              `Nominal refund sewa (maks. ${formatRupiah(summary.paidRent)}):`,
              String(summary.paidRent)
            );
            const parsed = parseDigitsToNumber(raw);
            if (!Number.isFinite(parsed) || parsed <= 0 || parsed > summary.paidRent) {
              return showToast('Nominal refund sewa tidak valid. Pembatalan dibatalkan.', 'error');
            }
            refundAmount = parsed;
          }
        }

        if (hasHeldDeposit) {
          const refundDep = window.confirm(
            `Deposit ditahan sebesar ${formatRupiah(depAmount)}.\n\n` +
              `OK = Kembalikan deposit ke tamu\n` +
              `Cancel = Deposit hangus (forfeited)`
          );
          if (refundDep) {
            const rawDep = window.prompt(
              `Nominal refund deposit (maks. ${formatRupiah(depAmount)}):`,
              String(depAmount)
            );
            const parsedDep = parseDigitsToNumber(rawDep);
            if (!Number.isFinite(parsedDep) || parsedDep <= 0 || parsedDep > depAmount) {
              return showToast('Nominal refund deposit tidak valid. Pembatalan dibatalkan.', 'error');
            }
            depositRefundAmount = parsedDep;
            nextDepositStatus = parsedDep >= depAmount ? 'refunded' : 'partially_refunded';
          } else {
            nextDepositStatus = 'forfeited';
          }
        }
      }

      setSavingBooking(true);
      try {
        const nextPaymentStatus =
          status === 'cancelled' && summary.paidRent === 0
            ? 'cancelled'
            : editingBooking.payment_status;

        const { data, error } = await supabase
          .from('bookings')
          .update({
            guest_name: guestName.trim(),
            guest_phone: guestPhone.trim(),
            check_in: nextIn,
            check_out: nextOut,
            status,
            payment_status: nextPaymentStatus,
            deposit_status: nextDepositStatus,
          })
          .eq('id', editingBooking.id)
          .eq('property_id', currentProperty.id)
          .select();
        if (error) throw error;
        if (!data || data.length === 0) {
          throw new Error('Tidak ada baris yang ter-update (cek izin RLS booking).');
        }

        if (status === 'cancelled') {
          await supabase
            .from('booking_payments')
            .update({ status: 'cancelled' })
            .eq('booking_id', editingBooking.id)
            .eq('property_id', currentProperty.id)
            .eq('status', 'pending');
        }

        const currentTodayIso = getLocalTodayIso();

        if (refundAmount > 0) {
          const { data: refundLedger, error: refundLedgerErr } = await supabase
            .from('ledger_entries')
            .insert({
              property_id: currentProperty.id,
              unit_id: editingBooking.unit_id || null,
              booking_id: editingBooking.id,
              entry_type: 'expense',
              category: 'lainnya',
              amount: refundAmount,
              entry_date: currentTodayIso,
              notes: `Refund sewa cancel - ${guestName.trim()}`,
              client_mutation_id: createMutationId(),
              created_by: session.user.id,
            })
            .select()
            .single();
          if (refundLedgerErr) throw refundLedgerErr;

          await supabase.from('booking_payments').insert({
            property_id: currentProperty.id,
            booking_id: editingBooking.id,
            kind: 'refund',
            label: 'Refund Sewa Pembatalan',
            amount: refundAmount,
            paid_at: currentTodayIso,
            status: 'paid',
            ledger_entry_id: refundLedger?.id || null,
            created_by: session.user.id,
          });
        }

        if (depositRefundAmount > 0) {
          const { data: depLedger, error: depLedgerErr } = await supabase
            .from('ledger_entries')
            .insert({
              property_id: currentProperty.id,
              unit_id: editingBooking.unit_id || null,
              booking_id: editingBooking.id,
              entry_type: 'deposit_refund',
              category: 'deposit_refund',
              amount: depositRefundAmount,
              entry_date: currentTodayIso,
              notes: `Refund deposit cancel - ${guestName.trim()}`,
              client_mutation_id: createMutationId(),
              created_by: session.user.id,
            })
            .select()
            .single();
          if (depLedgerErr) throw depLedgerErr;

          await supabase.from('booking_payments').insert({
            property_id: currentProperty.id,
            booking_id: editingBooking.id,
            kind: 'refund',
            label: 'Refund Deposit Pembatalan',
            amount: depositRefundAmount,
            paid_at: currentTodayIso,
            status: 'paid',
            ledger_entry_id: depLedger?.id || null,
            created_by: session.user.id,
          });
        }

        setEditingBooking(null);
        showToast('Jadwal reservasi diperbarui.');
        await loadPropertyData(currentProperty.id);
      } catch (err) {
        await reportBookingError(err, 'Gagal memperbarui reservasi');
      } finally {
        setSavingBooking(false);
      }
    },
    [
      editingBooking,
      canEditBookings,
      currentProperty,
      session?.user?.id,
      editBookingForm,
      bookings,
      getBookingPaymentSummary,
      loadPropertyData,
      reportBookingError,
      showToast,
    ]
  );

  const handleCreateBooking = useCallback(
    async (e) => {
      e.preventDefault();
      if (savingNewBooking) return;
      if (
        !currentProperty ||
        !session?.user?.id ||
        !bookingForm.guestName.trim() ||
        !bookingForm.checkIn ||
        !bookingForm.checkOut
      ) {
        return;
      }
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        return showToast(
          'Pembuatan reservasi baru membutuhkan koneksi internet agar tidak terjadi double booking.',
          'error'
        );
      }

      const targetUnitId = isKostProperty ? bookingForm.unitId : units[0]?.id || '';
      if (isKostProperty && !targetUnitId) {
        return showToast('Tambahkan kamar Kost terlebih dahulu di Kelola Unit.', 'error');
      }
      if (bookingForm.checkOut <= bookingForm.checkIn) {
        return showToast('Tanggal keluar / akhir harus lebih besar dari tanggal masuk.', 'error');
      }

      setSavingNewBooking(true);
      try {
        const localOverlap =
          targetUnitId &&
          bookings.some(
            (b) =>
              b.unit_id === targetUnitId &&
              b.status !== 'cancelled' &&
              b.check_in < bookingForm.checkOut &&
              b.check_out > bookingForm.checkIn
          );
        if (localOverlap) {
          showToast('Tanggal bentrok dengan reservasi aktif pada unit ini.', 'error');
          return;
        }

        let conflictQuery = supabase
          .from('bookings')
          .select('id, guest_name, check_in, check_out')
          .eq('property_id', currentProperty.id)
          .neq('status', 'cancelled')
          .lt('check_in', bookingForm.checkOut)
          .gt('check_out', bookingForm.checkIn)
          .limit(1);

        if (targetUnitId) {
          conflictQuery = conflictQuery.eq('unit_id', targetUnitId);
        }

        const { data: conflicts, error: conflictErr } = await conflictQuery;
        if (conflictErr) throw conflictErr;
        if (conflicts && conflicts.length > 0) {
          const c = conflicts[0];
          showToast(
            `Tanggal bentrok dengan ${c.guest_name} (${formatDate(c.check_in)} → ${formatDate(c.check_out)}).`,
            'error'
          );
          await loadPropertyData(currentProperty.id);
          return;
        }

        const unit = units.find((u) => u.id === targetUnitId);
        const months = isKostProperty ? Math.max(1, Number(bookingForm.billingMonths) || 1) : 1;
        const parsedTotal = parseDigitsToNumber(bookingForm.totalAmount);
        const total =
          parsedTotal > 0
            ? parsedTotal
            : isKostProperty
              ? Number(unit?.base_rate || 0) * months
              : 0;
        const channel = bookingForm.channel || 'direct';
        const isOtaChannel = !isKostProperty && (channel === 'airbnb' || channel === 'ota');
        const deposit = isOtaChannel ? 0 : parseDigitsToNumber(bookingForm.depositAmount);
        const rawPaidInput = parseDigitsToNumber(bookingForm.initialPaidAmount);

        if (!isOtaChannel && total > 0 && rawPaidInput > total) {
          showToast(
            'Nominal bayar melebihi total tagihan. Perbarui rate/total reservasi terlebih dahulu.',
            'error'
          );
          return;
        }

        const initialPaid = isOtaChannel ? 0 : Math.max(0, rawPaidInput);
        const scheme = isOtaChannel
          ? 'airbnb_payout'
          : initialPaid > 0 && initialPaid < total
            ? 'installment'
            : 'cash_full';

        const paymentStatus =
          scheme === 'airbnb_payout'
            ? 'pending_payout'
            : initialPaid >= total && total > 0
              ? 'paid'
              : initialPaid > 0
                ? 'partial'
                : 'unpaid';

        const expectedPayoutDate =
          scheme === 'airbnb_payout' ? addDaysIso(bookingForm.checkIn, 1) : null;

        const checkInDate = new Date(`${bookingForm.checkIn}T00:00:00`);
        const paidUntil = isKostProperty
          ? new Date(checkInDate.setMonth(checkInDate.getMonth() + months))
              .toISOString()
              .slice(0, 10)
          : null;

        const { data: created, error } = await supabase
          .from('bookings')
          .insert({
            property_id: currentProperty.id,
            unit_id: targetUnitId || null,
            guest_name: bookingForm.guestName.trim(),
            guest_phone: bookingForm.guestPhone.trim(),
            check_in: bookingForm.checkIn,
            check_out: bookingForm.checkOut,
            status: 'confirmed',
            billing_cycle: isKostProperty ? 'monthly' : 'nightly',
            billing_months: months,
            total_amount: total,
            deposit_amount: deposit,
            deposit_status: deposit > 0 ? 'held' : 'unpaid',
            paid_until: paidUntil,
            channel,
            payment_scheme: scheme,
            payment_status: paymentStatus,
            expected_payout_date: expectedPayoutDate,
            created_by: session.user.id,
          })
          .select()
          .single();
        if (error) throw error;

        if (initialPaid > 0) {
          const rentMutationId = createMutationId();
          const { data: rentLedger } = await supabase
            .from('ledger_entries')
            .insert({
              property_id: currentProperty.id,
              unit_id: targetUnitId || null,
              booking_id: created.id,
              entry_type: 'rent_in',
              category: 'sewa',
              amount: initialPaid,
              entry_date: bookingForm.checkIn,
              period_month: isKostProperty ? `${bookingForm.checkIn.slice(0, 7)}-01` : null,
              notes: `${initialPaid < total ? 'DP / Cicilan' : 'Sewa'} ${bookingForm.guestName.trim()}`,
              client_mutation_id: rentMutationId,
              created_by: session.user.id,
            })
            .select()
            .single();

          await supabase.from('booking_payments').insert({
            property_id: currentProperty.id,
            booking_id: created.id,
            kind: 'rent',
            label: initialPaid < total ? 'DP / Pembayaran Awal' : 'Cash Lunas',
            amount: initialPaid,
            paid_at: bookingForm.checkIn,
            status: 'paid',
            ledger_entry_id: rentLedger?.id || null,
            created_by: session.user.id,
          });
        } else if (scheme === 'airbnb_payout' && total > 0) {
          await supabase.from('booking_payments').insert({
            property_id: currentProperty.id,
            booking_id: created.id,
            kind: 'payout',
            label: 'Payout Airbnb H+1',
            amount: total,
            due_date: expectedPayoutDate,
            status: 'pending',
            created_by: session.user.id,
          });
        }

        if (deposit > 0) {
          const depMutationId = createMutationId();
          const { data: depLedger } = await supabase
            .from('ledger_entries')
            .insert({
              property_id: currentProperty.id,
              unit_id: targetUnitId || null,
              booking_id: created.id,
              entry_type: 'deposit_in',
              category: 'deposit',
              amount: deposit,
              entry_date: bookingForm.checkIn,
              notes: `Deposit ${bookingForm.guestName.trim()}`,
              client_mutation_id: depMutationId,
              created_by: session.user.id,
            })
            .select()
            .single();

          await supabase.from('booking_payments').insert({
            property_id: currentProperty.id,
            booking_id: created.id,
            kind: 'deposit',
            label: 'Deposit Jaminan',
            amount: deposit,
            paid_at: bookingForm.checkIn,
            status: 'paid',
            ledger_entry_id: depLedger?.id || null,
            created_by: session.user.id,
          });
        }

        if (autoFilledTotalRef) autoFilledTotalRef.current = '';
        setBookingForm((prev) => ({
          ...prev,
          guestName: '',
          guestPhone: '',
          checkOut: '',
          totalAmount: '',
          depositAmount: '',
          initialPaidAmount: '',
          recordInitialCash: false,
        }));
        setShowQuickModal(false);
        showToast(isKostProperty ? 'Penghuni kost tersimpan.' : 'Reservasi vila tersimpan.');
        loadPropertyData(currentProperty.id);
      } catch (err) {
        await reportBookingError(err, 'Gagal menyimpan reservasi');
      } finally {
        setSavingNewBooking(false);
      }
    },
    [
      savingNewBooking,
      currentProperty,
      session?.user?.id,
      bookingForm,
      isKostProperty,
      units,
      bookings,
      loadPropertyData,
      reportBookingError,
      showToast,
      setShowQuickModal,
      autoFilledTotalRef,
    ]
  );

  const handleUpdateBookingStatus = useCallback(
    async (bookingId, nextStatus) => {
      if (!canEditBookings) {
        return showToast('Hanya owner/manager yang bisa mengubah status.', 'error');
      }
      if (nextStatus === 'checked_out') {
        const target = bookings.find((b) => b.id === bookingId);
        if (
          target &&
          Number(target.deposit_amount || 0) > 0 &&
          target.deposit_status === 'held'
        ) {
          openCheckoutDepositModal(target);
          return;
        }
      }
      try {
        await applyCheckoutStatusUpdate(bookingId, nextStatus);
        showToast(`Status diubah menjadi ${nextStatus}.`);
        await loadPropertyData(currentProperty.id);
      } catch (err) {
        await reportBookingError(err, 'Gagal mengubah status reservasi');
      }
    },
    [
      canEditBookings,
      bookings,
      openCheckoutDepositModal,
      applyCheckoutStatusUpdate,
      loadPropertyData,
      currentProperty,
      reportBookingError,
      showToast,
    ]
  );

  return {
    bookingForm,
    setBookingForm,
    savingNewBooking,
    editingBooking,
    setEditingBooking,
    editBookingForm,
    setEditBookingForm,
    savingBooking,
    checkoutDepositBooking,
    setCheckoutDepositBooking,
    savingCheckoutDeposit,
    payingBooking,
    setPayingBooking,
    paymentForm,
    setPaymentForm,
    savingPayment,
    paymentsByBookingId,
    getBookingPaymentSummary,
    resetBookingModals,
    openPaymentModal,
    handleSaveBookingPayment,
    openCheckoutDepositModal,
    handleConfirmCheckoutDeposit,
    openEditBookingModal,
    handleSaveEditedBooking,
    handleCreateBooking,
    handleUpdateBookingStatus,
  };
}