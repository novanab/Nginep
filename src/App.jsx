import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { supabase } from './lib/supabase';
import { useAuthAndRecovery } from './hooks/useAuthAndRecovery';
import { useTeamAndAccount } from './hooks/useTeamAndAccount';
import { useBookingsManager } from './hooks/useBookingsManager';
import { useLedgerAndBudget } from './hooks/useLedgerAndBudget';
import { usePropertyData } from './hooks/usePropertyData';
import { Icons } from './components/Icons';
import {
  buildCalendarMonthMeta,
  diffNights,
  formatDate,
  formatRupiah,
  getCategoryCardTheme,
  getYearMonthKey,
} from './lib/formatters';
import {
  formatThousandsId,
  parseDigitsToNumber,
} from './lib/moneyInput';
import AuthScreen from './components/auth/AuthScreen';
import ScheduleTab from './components/schedule/ScheduleTab';
import AirbnbDateRangePicker from './components/schedule/AirbnbDateRangePicker';
import QuickActionModal from './components/modals/QuickActionModal';
import CheckoutDepositModal from './components/modals/CheckoutDepositModal';
import BookingEditModal from './components/modals/BookingEditModal';
import BookingPaymentModal from './components/modals/BookingPaymentModal';
import LedgerEntryEditModal from './components/modals/LedgerEntryEditModal';
import GuestListModal from './components/modals/GuestListModal';
import OverviewTab from './components/workspace/OverviewTab';
import BudgetTab from './components/workspace/BudgetTab';
import StaffOverviewTab from './components/workspace/StaffOverviewTab';
import HistoryTab from './components/workspace/HistoryTab';
import AccountProfilePage from './components/workspace/AccountProfilePage';
import UnitsManageTab from './components/workspace/UnitsManageTab';
import TeamManageTab from './components/workspace/TeamManageTab';
import SyncConflictBanner from './components/workspace/SyncConflictBanner';
import UpdateBanner from './components/UpdateBanner';

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev';
const DEFAULT_CHECK_IN_HOUR = 14;
const DEFAULT_CHECK_OUT_HOUR = 12;
const HIDE_AMOUNTS_STORAGE_KEY = 'catat_homestay_hide_amounts';
const SELECTED_PROPERTY_STORAGE_KEY = 'catat_homestay_selected_property_id';

function getLocalTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getBookingDateTime(dateStr, hour) {
  if (!dateStr) return null;
  const hh = String(hour).padStart(2, '0');
  return new Date(`${dateStr}T${hh}:00:00`);
}

function getDayGroupLabel(dateStr, todayIso) {
  if (!dateStr) return 'Tanpa tanggal';
  if (dateStr === todayIso) return 'Hari ini';
  const today = new Date(`${todayIso}T00:00:00`);
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (dateStr === yesterday.toISOString().slice(0, 10)) return 'Kemarin';
  return formatDate(dateStr);
}

function formatCompactRp(n) {
  const num = Number(n || 0);
  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')}jt`;
  if (abs >= 1_000) return `${sign}${Math.round(abs / 1_000)}rb`;
  return `${sign}${abs}`;
}

export default function App() {
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);
  const manageMenuRef = useRef(null);
  const accountMenuRef = useRef(null);
  const mainScrollRef = useRef(null);
  const touchStartYRef = useRef(null);
  const autoFilledTotalRef = useRef('');
  const setAccountEmailRef = useRef(() => {});

  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  const earningContainerRef = useRef(null);
  const earningTrackRef = useRef(null);
  const earningSwipeRef = useRef({
    x: 0,
    y: 0,
    active: false,
    locked: false,
    colWidth: 64,
    swiped: false,
  });
  const earningAnimatingRef = useRef(false);
  const earningPendingResetRef = useRef(false);
  const earningDragOffsetRef = useRef(0);
  const earningRafRef = useRef(null);
  const earningFallbackTimerRef = useRef(null);

  const calContainerRef = useRef(null);
  const calTrackRef = useRef(null);
  const calSwipeRef = useRef({ x: 0, y: 0, active: false, locked: false, width: 360 });
  const calAnimatingRef = useRef(false);
  const calFallbackTimerRef = useRef(null);

  const [activeTab, setActiveTab] = useState('overview');
  const [cashCardPeriod, setCashCardPeriod] = useState('month');
  const [historyFilter, setHistoryFilter] = useState('all');
  const [historyPeriod, setHistoryPeriod] = useState('month');
  const [historyMemberFilter, setHistoryMemberFilter] = useState('all');
  const [historyCategoryFilter, setHistoryCategoryFilter] = useState(null);
  const [showAllHistoryCategories, setShowAllHistoryCategories] = useState(false);
  const [historyVisibleCount, setHistoryVisibleCount] = useState(20);
  const [guestModalType, setGuestModalType] = useState(null);
  const [showQuickModal, setShowQuickModal] = useState(false);
  const [quickModalMode, setQuickModalMode] = useState('menu');
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [accountPageOpen, setAccountPageOpen] = useState(false);
  const [manageMenuOpen, setManageMenuOpen] = useState(false);
  const [manageMode, setManageMode] = useState(null);
  const [updateCheckSignal, setUpdateCheckSignal] = useState(0);
  const [applyUpdateSignal, setApplyUpdateSignal] = useState(0);
  const [hasPendingUpdate, setHasPendingUpdate] = useState(false);
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [datePickerTarget, setDatePickerTarget] = useState('create');
  const [showTopUpForm, setShowTopUpForm] = useState(false);
  const [topUpHistoryFilter, setTopUpHistoryFilter] = useState('all');
  const [revenueChartOffset, setRevenueChartOffset] = useState(0);
  const [selectedRevenueMonthKey, setSelectedRevenueMonthKey] = useState(null);
  const [hideAmounts, setHideAmounts] = useState(() => {
    try {
      return localStorage.getItem(HIDE_AMOUNTS_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  const [calendarMonthOffset, setCalendarMonthOffset] = useState(0);
  const [calendarUnitFilter, setCalendarUnitFilter] = useState('all');
  const [selectedCalendarDate, setSelectedCalendarDate] = useState('');

  const [profilesMap, setProfilesMap] = useState({});

  const [propName, setPropName] = useState('');
  const [propType, setPropType] = useState('kost');
  const [editingPropId, setEditingPropId] = useState(null);
  const [editingPropName, setEditingPropName] = useState('');

  const [newUnitName, setNewUnitName] = useState('');
  const [newUnitRate, setNewUnitRate] = useState('');
  const [newUnitBillingDay, setNewUnitBillingDay] = useState('1');
  const [editingUnitId, setEditingUnitId] = useState(null);
  const [editUnitName, setEditUnitName] = useState('');
  const [editUnitRate, setEditUnitRate] = useState('');
  const [editUnitBillingDay, setEditUnitBillingDay] = useState('1');

  const toggleHideAmounts = () => {
    setHideAmounts((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(HIDE_AMOUNTS_STORAGE_KEY, next ? '1' : '0');
      } catch {}
      return next;
    });
  };

  const displayMoney = useCallback(
    (n) => (hideAmounts ? 'Rp •••••••' : formatRupiah(n)),
    [hideAmounts]
  );

  const displayCompactMoney = useCallback(
    (n) => (hideAmounts ? 'Rp •••' : `Rp ${formatCompactRp(n)}`),
    [hideAmounts]
  );

  const showToast = useCallback((message, tone = 'ok') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, tone });
    toastTimerRef.current = setTimeout(() => setToast(null), 3500);
  }, []);

  const handleSessionEmail = useCallback((nextEmail) => {
    setAccountEmailRef.current?.(nextEmail);
  }, []);

  const auth = useAuthAndRecovery({
    onSessionEmail: handleSessionEmail,
    showToast,
  });

  const { session, authReady } = auth;

  const resetOnPropertySwitchRef = useRef(() => {});

  const teamAccount = useTeamAndAccount({
    session,
    currentProperty: null,
    propertyMembers: [],
    profilesMap,
    setProfilesMap,
    loadPropertyData: async () => {},
    showToast,
  });

  const {
    setAccountEmail,
    setProfileFullName,
    setProfilePhone,
    loadOwnProfile,
    resetProfileState,
  } = teamAccount;

  useEffect(() => {
    setAccountEmailRef.current = setAccountEmail;
  }, [setAccountEmail]);

  const propertyData = usePropertyData({
    session,
    isOffline,
    selectedPropertyStorageKey: SELECTED_PROPERTY_STORAGE_KEY,
    setProfilesMap,
    setProfileFullName,
    setProfilePhone,
    resetProfileState,
    setAccountPageOpen,
    setManageMode,
    onPropertySwitched: () => resetOnPropertySwitchRef.current(),
    showToast,
  });

  const {
    memberships,
    propertyMembers,
    properties,
    selectedPropertyId,
    selectProperty,
    clearSavedPropertyId,
    units,
    bookings,
    bookingPayments,
    ledger,
    setLedger,
    budgets,
    loading,
    pendingSyncCount,
    conflictQueueItems,
    syncingQueue,
    isRefreshing,
    pullDistance,
    setPullDistance,
    loadBase,
    loadPropertyData,
    loadPropertyDataRef,
    refreshPendingQueueCount,
    handleRetryConflictItem,
    handleDiscardConflictItem,
    handleManualRefresh,
  } = propertyData;

  const currentProperty = useMemo(
    () => properties.find((p) => p.id === selectedPropertyId) || null,
    [properties, selectedPropertyId]
  );

  const isCurrentPropertyActive = currentProperty?.is_active !== false;
  const isPropertyFrozen = Boolean(currentProperty) && !isCurrentPropertyActive;

  const currentMember = useMemo(
    () => memberships.find((m) => m.property_id === selectedPropertyId) || null,
    [memberships, selectedPropertyId]
  );

  const isKostProperty = currentProperty?.business_type === 'kost';
  const isOwner =
    currentMember?.role === 'owner' ||
    Boolean(session?.user?.id && currentProperty?.owner_user_id === session.user.id);
  const isManager = !isOwner && currentMember?.role === 'manager';
  const isStaff = !isOwner && !isManager && currentMember?.role === 'staff';
  const canEditProperty = isOwner || isManager;
  const canEditUnits = isOwner || (isManager && Boolean(currentMember?.can_edit_rates));
  const canManageBudget =
    isCurrentPropertyActive && (isOwner || (isManager && Boolean(currentMember?.can_manage_ledger)));
  const canEditBookings = isCurrentPropertyActive && (isOwner || isManager);

  const teamAccountBound = useTeamAndAccount({
    session,
    currentProperty,
    propertyMembers,
    profilesMap,
    setProfilesMap,
    loadPropertyData: (pid) => loadPropertyDataRef.current(pid),
    showToast,
  });

  const { getMemberLabel, getMemberRole } = teamAccountBound;

  const bookingsMgr = useBookingsManager({
    session,
    currentProperty,
    isKostProperty,
    canEditBookings,
    units,
    bookings,
    bookingPayments,
    ledger,
    loadPropertyData: (pid) => loadPropertyDataRef.current(pid),
    showToast,
    setGuestModalType,
    setShowQuickModal,
    autoFilledTotalRef,
  });

  const {
    bookingForm,
    setBookingForm,
    editingBooking,
    setEditingBooking,
    editBookingForm,
    setEditBookingForm,
    checkoutDepositBooking,
    setCheckoutDepositBooking,
    payingBooking,
    setPayingBooking,
    paymentForm,
    setPaymentForm,
    getBookingPaymentSummary,
    resetBookingModals,
    openPaymentModal: rawOpenPaymentModal,
    openEditBookingModal,
    handleUpdateBookingStatus,
  } = bookingsMgr;

  const openPaymentModal = useCallback(
    (b) => {
      if (!isCurrentPropertyActive) {
        return showToast('Unit ini sedang nonaktif. Pembayaran baru dikunci.', 'error');
      }
      rawOpenPaymentModal(b);
    },
    [isCurrentPropertyActive, rawOpenPaymentModal, showToast]
  );

  const ownStaffLedger = useMemo(() => {
    if (!session?.user?.id) return [];
    return ledger.filter(
      (e) => e.created_by === session.user.id && e.entry_type === 'expense' && e.category !== 'gaji'
    );
  }, [ledger, session?.user?.id]);

  const ownStaffBudgets = useMemo(() => {
    if (!session?.user?.id) return [];
    return budgets.filter((b) => b.user_id === session.user.id);
  }, [budgets, session?.user?.id]);

  const activeStaffBudget = useMemo(() => {
    if (!session?.user?.id) return null;
    return ownStaffBudgets.find((b) => b.status === 'active') || ownStaffBudgets[0] || null;
  }, [ownStaffBudgets, session?.user?.id]);

  const ledgerBudget = useLedgerAndBudget({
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
    loadPropertyData: (pid) => loadPropertyDataRef.current(pid),
    refreshPendingQueueCount,
    showToast,
    setShowQuickModal,
    setShowTopUpForm,
  });

  const {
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
  } = ledgerBudget;

  useEffect(() => {
    resetOnPropertySwitchRef.current = () => {
      setEditingPropId(null);
      setEditingUnitId(null);
      setEditingEntry(null);
      resetBookingModals();
      setGuestModalType(null);
      setCalendarUnitFilter('all');
      setSelectedCalendarDate('');
      setShowTopUpForm(false);
      setTopUpHistoryFilter('all');
      setHistoryMemberFilter('all');
      setHistoryCategoryFilter(null);
      setShowAllHistoryCategories(false);
      setRevenueChartOffset(0);
      setSelectedRevenueMonthKey(null);
      setHistoryVisibleCount(20);
    };
  }, [resetBookingModals, setEditingEntry]);

  const applyTrackTransform = useCallback((offsetPx, withTransition) => {
    const el = calTrackRef.current;
    if (!el) return;
    el.style.transition = withTransition
      ? 'transform 220ms cubic-bezier(0.2, 0.8, 0.2, 1)'
      : 'none';
    el.style.transform = `translate3d(calc(-33.333333% + ${offsetPx}px), 0, 0)`;
  }, []);

  const getEarningColWidth = useCallback(() => {
    const w = earningContainerRef.current?.clientWidth || 320;
    return w / 5;
  }, []);

  const applyEarningTrackTransform = useCallback(
    (extraPx, mode = 'none') => {
      const el = earningTrackRef.current;
      if (!el) return;
      const basePx = -1 * getEarningColWidth();
      if (mode === 'glide') {
        el.style.transition = 'transform 320ms cubic-bezier(0.16, 1, 0.3, 1)';
      } else if (mode === 'spring') {
        el.style.transition = 'transform 240ms cubic-bezier(0.22, 1, 0.36, 1)';
      } else {
        el.style.transition = 'none';
      }
      el.style.transform = `translate3d(${basePx + extraPx}px, 0, 0)`;
    },
    [getEarningColWidth]
  );

  const scheduleEarningTransform = useCallback(
    (px) => {
      earningDragOffsetRef.current = px;
      if (earningRafRef.current) return;
      earningRafRef.current = requestAnimationFrame(() => {
        earningRafRef.current = null;
        applyEarningTrackTransform(earningDragOffsetRef.current, 'none');
      });
    },
    [applyEarningTrackTransform]
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (calFallbackTimerRef.current) clearTimeout(calFallbackTimerRef.current);
      if (earningFallbackTimerRef.current) clearTimeout(earningFallbackTimerRef.current);
      if (earningRafRef.current) cancelAnimationFrame(earningRafRef.current);
    };
  }, []);

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (activeTab === 'schedule') {
      applyTrackTransform(0, false);
    }
  }, [activeTab, calendarMonthOffset, applyTrackTransform]);

  useLayoutEffect(() => {
    if (activeTab !== 'overview') return;
    earningDragOffsetRef.current = 0;
    earningAnimatingRef.current = false;
    earningPendingResetRef.current = false;
    applyEarningTrackTransform(0, 'none');
  }, [activeTab, revenueChartOffset, applyEarningTrackTransform]);

  useEffect(() => {
    const el = earningContainerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (!earningAnimatingRef.current && !earningSwipeRef.current.active) {
        applyEarningTrackTransform(0, 'none');
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [applyEarningTrackTransform]);

  useEffect(() => {
    if (!manageMenuOpen && !accountMenuOpen) return;
    const onDocClick = (e) => {
      if (manageMenuOpen && manageMenuRef.current && !manageMenuRef.current.contains(e.target)) {
        setManageMenuOpen(false);
      }
      if (accountMenuOpen && accountMenuRef.current && !accountMenuRef.current.contains(e.target)) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [manageMenuOpen, accountMenuOpen]);

  useEffect(() => {
    if (session?.user?.id) {
      loadOwnProfile(session.user.id, session.user.email || '');
    }
  }, [session?.user?.id, session?.user?.email, loadOwnProfile]);

  const handleTouchStart = (e) => {
    if (isRefreshing || calSwipeRef.current.active || earningSwipeRef.current.active) return;
    const el = mainScrollRef.current;
    if (el && el.scrollTop <= 0) {
      touchStartYRef.current = e.touches[0].clientY;
    } else {
      touchStartYRef.current = null;
    }
  };

  const handleTouchMove = (e) => {
    if (
      calSwipeRef.current.active ||
      earningSwipeRef.current.active ||
      touchStartYRef.current === null ||
      isRefreshing
    ) {
      return;
    }
    const el = mainScrollRef.current;
    if (!el || el.scrollTop > 0) {
      touchStartYRef.current = null;
      setPullDistance(0);
      return;
    }
    const delta = e.touches[0].clientY - touchStartYRef.current;
    if (delta > 0) {
      setPullDistance(Math.min(110, delta * 0.55));
    }
  };

  const handleTouchEnd = () => {
    if (touchStartYRef.current === null) return;
    touchStartYRef.current = null;
    if (pullDistance >= 62) {
      handleManualRefresh();
    } else {
      setPullDistance(0);
    }
  };

  const commitEarningStep = useCallback(
    (dirOrSteps) => {
      const el = earningTrackRef.current;
      if (!el) return;
      const steps = Math.max(-2, Math.min(2, Math.trunc(dirOrSteps)));
      if (steps === 0) return;

      const stepPx = getEarningColWidth();
      if (earningFallbackTimerRef.current) clearTimeout(earningFallbackTimerRef.current);
      earningAnimatingRef.current = true;
      earningPendingResetRef.current = false;

      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        el.removeEventListener('transitionend', onEnd);
        if (earningFallbackTimerRef.current) clearTimeout(earningFallbackTimerRef.current);
        earningPendingResetRef.current = true;
        setRevenueChartOffset((prev) => prev + steps);
        setSelectedRevenueMonthKey(null);
      };
      const onEnd = (e) => {
        if (e.target === el && e.propertyName === 'transform') finish();
      };

      el.addEventListener('transitionend', onEnd);
      earningFallbackTimerRef.current = window.setTimeout(finish, 340);
      applyEarningTrackTransform(-steps * stepPx, 'glide');
    },
    [getEarningColWidth, applyEarningTrackTransform]
  );

  const handleEarningTouchStart = (e) => {
    const t = e.touches[0];
    if (earningRafRef.current) {
      cancelAnimationFrame(earningRafRef.current);
      earningRafRef.current = null;
    }
    earningAnimatingRef.current = false;
    earningSwipeRef.current = {
      x: t.clientX,
      y: t.clientY,
      active: true,
      locked: false,
      colWidth: getEarningColWidth(),
      swiped: false,
    };
    applyEarningTrackTransform(0, 'none');
    touchStartYRef.current = null;
    setPullDistance(0);
  };

  const handleEarningTouchMove = (e) => {
    if (!earningSwipeRef.current.active) return;
    const t = e.touches[0];
    const dx = t.clientX - earningSwipeRef.current.x;
    const dy = t.clientY - earningSwipeRef.current.y;

    if (!earningSwipeRef.current.locked && Math.hypot(dx, dy) > 6) {
      earningSwipeRef.current.locked = Math.abs(dx) > Math.abs(dy) * 1.1;
      if (!earningSwipeRef.current.locked) {
        earningSwipeRef.current.active = false;
        return;
      }
      earningSwipeRef.current.swiped = true;
    }

    if (earningSwipeRef.current.locked) {
      const colW = earningSwipeRef.current.colWidth;
      const limit = colW * 1.35;
      const damped =
        Math.abs(dx) <= limit
          ? dx
          : Math.sign(dx) * (limit + (Math.abs(dx) - limit) * 0.25);
      scheduleEarningTransform(damped);
    }
  };

  const handleEarningTouchEnd = (e) => {
    if (!earningSwipeRef.current.active) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - earningSwipeRef.current.x;
    const { colWidth, locked } = earningSwipeRef.current;
    earningSwipeRef.current.active = false;

    if (!locked) {
      applyEarningTrackTransform(0, 'spring');
      return;
    }

    const rawSteps = -dx / colWidth;
    const steps = Math.max(-2, Math.min(2, Math.round(rawSteps)));
    if (steps !== 0) {
      commitEarningStep(steps);
    } else if (Math.abs(dx) > colWidth * 0.28) {
      commitEarningStep(dx < 0 ? 1 : -1);
    } else {
      applyEarningTrackTransform(0, 'spring');
    }
  };

  useEffect(() => {
    setHistoryVisibleCount(20);
  }, [historyFilter, historyPeriod, historyMemberFilter, historyCategoryFilter, activeTab]);

  useEffect(() => {
    setBookingForm((prev) => {
      if (units.length > 0 && !units.some((u) => u.id === prev.unitId)) {
        return { ...prev, unitId: units[0].id };
      }
      if (units.length === 0 && prev.unitId) {
        return { ...prev, unitId: '' };
      }
      return prev;
    });
  }, [units, setBookingForm]);

  const todayIso = getLocalTodayIso();
  const currentYear = todayIso.slice(0, 4);
  const currentMonthKey = todayIso.slice(0, 7);
  const now = new Date();

  const checkedInBookings = useMemo(
    () =>
      bookings
        .filter((b) => {
          if (b.status === 'cancelled' || b.status === 'checked_out') return false;
          if (b.status === 'checked_in') return true;
          const ci = getBookingDateTime(b.check_in, DEFAULT_CHECK_IN_HOUR);
          const co = getBookingDateTime(b.check_out, DEFAULT_CHECK_OUT_HOUR);
          return b.status === 'confirmed' && ci && co && now >= ci && now < co;
        })
        .sort((a, b) => String(a.check_out).localeCompare(String(b.check_out))),
    [bookings, todayIso]
  );

  const upcomingBookings = useMemo(
    () =>
      bookings
        .filter((b) => {
          if (b.status !== 'confirmed') return false;
          const ci = getBookingDateTime(b.check_in, DEFAULT_CHECK_IN_HOUR);
          return ci ? now < ci : b.check_in > todayIso;
        })
        .sort((a, b) => String(a.check_in).localeCompare(String(b.check_in))),
    [bookings, todayIso]
  );

  const overdueBookings = useMemo(
    () =>
      bookings
        .filter((b) => {
          if (b.status === 'cancelled' || b.status === 'checked_out') return false;
          const co = getBookingDateTime(b.check_out, DEFAULT_CHECK_OUT_HOUR);
          return co ? now >= co : b.check_out <= todayIso;
        })
        .sort((a, b) => String(a.check_out).localeCompare(String(b.check_out))),
    [bookings, todayIso]
  );

  const selectedBookingUnit = useMemo(
    () => units.find((u) => u.id === (isKostProperty ? bookingForm.unitId : units[0]?.id)) || null,
    [units, isKostProperty, bookingForm.unitId]
  );

  useEffect(() => {
    if (!isKostProperty) return;
    const baseRate = Number(selectedBookingUnit?.base_rate || 0);
    if (!(baseRate > 0)) return;
    const months = Math.max(1, Number(bookingForm.billingMonths) || 1);
    const formattedAuto = formatThousandsId(baseRate * months);
    setBookingForm((prev) => {
      const currentTrimmed = String(prev.totalAmount || '').trim();
      const canAutoFill = currentTrimmed === '' || currentTrimmed === autoFilledTotalRef.current;
      if (!canAutoFill || prev.totalAmount === formattedAuto) return prev;
      autoFilledTotalRef.current = formattedAuto;
      return { ...prev, totalAmount: formattedAuto };
    });
  }, [isKostProperty, selectedBookingUnit?.id, selectedBookingUnit?.base_rate, bookingForm.billingMonths, setBookingForm]);

  const bookedRangesForPicker = useMemo(() => {
    if (datePickerTarget === 'edit' && editingBooking) {
      return bookings.filter(
        (b) =>
          b.id !== editingBooking.id &&
          b.status !== 'cancelled' &&
          (!editingBooking.unit_id || b.unit_id === editingBooking.unit_id)
      );
    }
    const targetId = isKostProperty ? bookingForm.unitId : units[0]?.id;
    return bookings.filter(
      (b) => b.status !== 'cancelled' && (!targetId || b.unit_id === targetId)
    );
  }, [datePickerTarget, editingBooking, bookings, isKostProperty, bookingForm.unitId, units]);

  const openManageMode = (mode) => {
    setManageMode(mode);
    setManageMenuOpen(false);
    setAccountMenuOpen(false);
    setAccountPageOpen(false);
  };

  const handleSelectTab = (tabId) => {
    setActiveTab(tabId);
    setManageMode(null);
    setManageMenuOpen(false);
    setAccountMenuOpen(false);
    setAccountPageOpen(false);
  };

  const openQuickActionModal = () => {
    if (!isCurrentPropertyActive) {
      return showToast('Unit ini sedang nonaktif. Transaksi baru dikunci.', 'error');
    }
    setAccountPageOpen(false);
    setQuickModalMode(isStaff ? 'expense' : 'menu');
    setShowQuickModal(true);
  };

  const payableTeamMembers = useMemo(
    () =>
      propertyMembers.filter(
        (m) =>
          (m.role === 'staff' || m.role === 'manager') &&
          m.is_active &&
          m.user_id !== session?.user?.id
      ),
    [propertyMembers, session?.user?.id]
  );

  useEffect(() => {
    if (payableTeamMembers.length === 0) return;
    const firstId = payableTeamMembers[0].user_id;
    setTopUpForm((prev) =>
      payableTeamMembers.some((m) => m.user_id === prev.staffId) ? prev : { ...prev, staffId: firstId }
    );
    setSalaryForm((prev) =>
      payableTeamMembers.some((m) => m.user_id === prev.staffId) ? prev : { ...prev, staffId: firstId }
    );
  }, [payableTeamMembers, setTopUpForm, setSalaryForm]);

  const openTopUpForMember = (userId = '') => {
    if (!isCurrentPropertyActive) {
      return showToast('Unit ini sedang nonaktif. Top-up baru dikunci.', 'error');
    }
    if (userId) setTopUpForm((prev) => ({ ...prev, staffId: userId }));
    setShowTopUpForm(true);
  };

  const prevCalendarMeta = useMemo(
    () => buildCalendarMonthMeta(calendarMonthOffset - 1),
    [calendarMonthOffset]
  );
  const calendarMeta = useMemo(
    () => buildCalendarMonthMeta(calendarMonthOffset),
    [calendarMonthOffset]
  );
  const nextCalendarMeta = useMemo(
    () => buildCalendarMonthMeta(calendarMonthOffset + 1),
    [calendarMonthOffset]
  );

  const filteredCalendarBookings = useMemo(() => {
    return bookings.filter((b) => {
      if (b.status === 'cancelled') return false;
      if (isKostProperty && calendarUnitFilter !== 'all') {
        return b.unit_id === calendarUnitFilter;
      }
      return true;
    });
  }, [bookings, isKostProperty, calendarUnitFilter]);

  const bookingsInViewedMonth = useMemo(() => {
    return filteredCalendarBookings
      .filter((b) => b.check_in < calendarMeta.monthEndIso && b.check_out > calendarMeta.monthStartIso)
      .sort((a, b) => String(a.check_in).localeCompare(String(b.check_in)));
  }, [filteredCalendarBookings, calendarMeta.monthStartIso, calendarMeta.monthEndIso]);

  const displayedMonthBookings = useMemo(() => {
    if (!selectedCalendarDate) return bookingsInViewedMonth;
    return bookingsInViewedMonth.filter(
      (b) => selectedCalendarDate >= b.check_in && selectedCalendarDate <= b.check_out
    );
  }, [bookingsInViewedMonth, selectedCalendarDate]);

  const commitMonthStep = useCallback(
    (dir) => {
      const el = calTrackRef.current;
      if (!el || calAnimatingRef.current) return;
      const width = calContainerRef.current?.clientWidth || 360;
      calAnimatingRef.current = true;

      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        el.removeEventListener('transitionend', onEnd);
        if (calFallbackTimerRef.current) clearTimeout(calFallbackTimerRef.current);
        setCalendarMonthOffset((prev) => prev + dir);
        setSelectedCalendarDate('');
        calAnimatingRef.current = false;
      };
      const onEnd = (e) => {
        if (e.target === el && e.propertyName === 'transform') finish();
      };

      el.addEventListener('transitionend', onEnd);
      calFallbackTimerRef.current = window.setTimeout(finish, 260);
      applyTrackTransform(-dir * width, true);
    },
    [applyTrackTransform]
  );

  const handleCalendarTouchStart = (e) => {
    if (calAnimatingRef.current) return;
    const t = e.touches[0];
    calSwipeRef.current = {
      x: t.clientX,
      y: t.clientY,
      active: true,
      locked: false,
      width: calContainerRef.current?.clientWidth || 360,
    };
    applyTrackTransform(0, false);
    setPullDistance(0);
  };

  const handleCalendarTouchMove = (e) => {
    if (!calSwipeRef.current.active || calAnimatingRef.current) return;
    const t = e.touches[0];
    const dx = t.clientX - calSwipeRef.current.x;
    const dy = t.clientY - calSwipeRef.current.y;

    if (!calSwipeRef.current.locked && Math.hypot(dx, dy) > 8) {
      calSwipeRef.current.locked = Math.abs(dx) > Math.abs(dy) * 1.15;
      if (!calSwipeRef.current.locked) {
        calSwipeRef.current.active = false;
        return;
      }
    }

    if (calSwipeRef.current.locked) {
      const maxOffset = calSwipeRef.current.width * 0.92;
      const clamped = Math.max(-maxOffset, Math.min(maxOffset, dx));
      applyTrackTransform(clamped, false);
    }
  };

  const handleCalendarTouchEnd = (e) => {
    if (!calSwipeRef.current.active || calAnimatingRef.current) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - calSwipeRef.current.x;
    const { width, locked } = calSwipeRef.current;
    calSwipeRef.current.active = false;

    const threshold = Math.min(85, width * 0.22);
    if (locked && Math.abs(dx) >= threshold) {
      commitMonthStep(dx < 0 ? 1 : -1);
    } else {
      applyTrackTransform(0, true);
    }
  };

  const staffBudgetSummary = useMemo(() => {
    const nowLocal = new Date();
    const currentYearLocal = String(nowLocal.getFullYear());
    const currentMonth = `${currentYearLocal}-${String(nowLocal.getMonth() + 1).padStart(2, '0')}`;

    const totalAllocated = ownStaffBudgets.reduce((s, b) => s + Number(b.allocated_amount || 0), 0);
    let totalSpent = 0;
    let monthlySpent = 0;
    let yearlySpent = 0;

    ownStaffLedger.forEach((e) => {
      const amt = Number(e.amount || 0);
      totalSpent += amt;
      const key = getYearMonthKey(e.entry_date || e.created_at);
      if (key?.year === currentYearLocal) yearlySpent += amt;
      if (key?.monthKey === currentMonth) monthlySpent += amt;
    });

    const cumulativeCash = totalAllocated - totalSpent;
    return {
      totalAllocated,
      totalSpent,
      monthlySpent,
      yearlySpent,
      expenseCount: ownStaffLedger.length,
      cumulativeCash,
      currentYear: currentYearLocal,
      level: cumulativeCash < 0 ? 'over' : 'ok',
    };
  }, [ownStaffBudgets, ownStaffLedger]);

  const pettyCashRecipientCards = useMemo(() => {
    const recipientIds = new Set(budgets.map((b) => b.user_id).filter(Boolean));
    propertyMembers
      .filter((m) => m.is_active && (m.role === 'staff' || m.role === 'manager'))
      .forEach((m) => recipientIds.add(m.user_id));

    return Array.from(recipientIds)
      .map((userId) => {
        const member = propertyMembers.find((m) => m.user_id === userId);
        const memberBudgets = budgets.filter((b) => b.user_id === userId);
        const totalAllocated = memberBudgets.reduce((s, b) => s + Number(b.allocated_amount || 0), 0);
        const memberExpenses = ledger.filter(
          (e) => e.created_by === userId && e.entry_type === 'expense' && e.category !== 'gaji'
        );
        const totalSpent = memberExpenses.reduce((s, e) => s + Number(e.amount || 0), 0);
        return {
          userId,
          role: member?.role || 'staff',
          totalAllocated,
          totalSpent,
          cumulativeCashOnHand: totalAllocated - totalSpent,
          topUpCount: memberBudgets.length,
        };
      })
      .filter((row) => row.topUpCount > 0 || row.role === 'staff')
      .sort((a, b) => b.cumulativeCashOnHand - a.cumulativeCashOnHand);
  }, [propertyMembers, budgets, ledger]);

  const staffTopUpSummary = useMemo(() => {
    let grandTotal = 0;
    let grandSpent = 0;
    budgets.forEach((b) => {
      grandTotal += Number(b.allocated_amount || 0);
    });
    pettyCashRecipientCards.forEach((r) => {
      grandSpent += Number(r.totalSpent || 0);
    });
    return {
      grandTotal,
      grandSpent,
      grandCashOnHand: grandTotal - grandSpent,
    };
  }, [budgets, pettyCashRecipientCards]);

  const filteredTopUpHistory = useMemo(() => {
    if (topUpHistoryFilter === 'all') return budgets;
    return budgets.filter((b) => b.user_id === topUpHistoryFilter);
  }, [budgets, topUpHistoryFilter]);

  const ledgerSummary = useMemo(() => {
    let income = 0;
    let expense = 0;
    ledger.forEach((e) => {
      if (e.entry_type === 'rent_in' || e.entry_type === 'deposit_in') {
        income += Number(e.amount || 0);
      } else {
        expense += Number(e.amount || 0);
      }
    });
    return { income, expense, net: income - expense };
  }, [ledger]);

  const heldDepositSummary = useMemo(() => {
    const heldBookings = bookings.filter(
      (b) => b.status !== 'cancelled' && b.deposit_status === 'held' && Number(b.deposit_amount || 0) > 0
    );
    const totalHeld = heldBookings.reduce((s, b) => s + Number(b.deposit_amount || 0), 0);
    return { count: heldBookings.length, totalHeld };
  }, [bookings]);

  const cashPeriodSummary = useMemo(() => {
    const monthly = { income: 0, expense: 0, net: 0 };
    const ytd = { income: 0, expense: 0, net: 0 };

    ledger.forEach((e) => {
      const amt = Number(e.amount || 0);
      const isIncome = e.entry_type === 'rent_in' || e.entry_type === 'deposit_in';
      const periodYm = getYearMonthKey(e.period_month);
      const dateYm = getYearMonthKey(e.entry_date || e.created_at);
      const effectiveMonthKey = periodYm?.monthKey || dateYm?.monthKey;
      const effectiveYear = periodYm?.year || dateYm?.year;

      if (effectiveMonthKey === currentMonthKey) {
        if (isIncome) monthly.income += amt;
        else monthly.expense += amt;
      }

      if (effectiveYear === currentYear) {
        if (isIncome) ytd.income += amt;
        else ytd.expense += amt;
      }
    });

    monthly.net = monthly.income - monthly.expense;
    ytd.net = ytd.income - ytd.expense;
    return { monthly, ytd };
  }, [ledger, currentMonthKey, currentYear]);

  const receivablesSummary = useMemo(() => {
    let unpaidAmount = 0;
    let unpaidCount = 0;
    let pendingPayoutAmount = 0;
    let pendingPayoutCount = 0;

    bookings.forEach((b) => {
      if (b.status === 'cancelled') return;
      const summary = getBookingPaymentSummary(b);
      if (summary.remaining <= 0) return;

      if (b.payment_scheme === 'airbnb_payout' || b.payment_status === 'pending_payout') {
        pendingPayoutAmount += summary.remaining;
        pendingPayoutCount += 1;
      } else {
        unpaidAmount += summary.remaining;
        unpaidCount += 1;
      }
    });

    return {
      unpaidAmount,
      unpaidCount,
      pendingPayoutAmount,
      pendingPayoutCount,
      totalPending: unpaidAmount + pendingPayoutAmount,
    };
  }, [bookings, getBookingPaymentSummary]);

  const revenueChartData = useMemo(() => {
    const nowLocal = new Date();
    const baseYear = nowLocal.getFullYear();
    const baseMonth = nowLocal.getMonth() + revenueChartOffset;
    const months = [];
    const byKey = {};

    for (let offset = -3; offset <= 3; offset += 1) {
      const d = new Date(baseYear, baseMonth + offset, 1);
      const y = d.getFullYear();
      const m = d.getMonth();
      const key = `${y}-${String(m + 1).padStart(2, '0')}`;
      const row = {
        key,
        label: SHORT_MONTHS[m],
        yearShort: String(y).slice(-2),
        isCurrent: d.getFullYear() === nowLocal.getFullYear() && d.getMonth() === nowLocal.getMonth(),
        paid: 0,
        upcoming: 0,
        expense: 0,
      };
      months.push(row);
      byKey[key] = row;
    }

    ledger.forEach((e) => {
      const km = getYearMonthKey(e.entry_date || e.created_at);
      if (!km?.monthKey || !byKey[km.monthKey]) return;
      const amt = Number(e.amount || 0);
      if (e.entry_type === 'rent_in' || e.entry_type === 'deposit_in') {
        byKey[km.monthKey].paid += amt;
      } else {
        byKey[km.monthKey].expense += amt;
      }
    });

    bookings.forEach((b) => {
      if (b.status === 'cancelled') return;
      const summary = getBookingPaymentSummary(b);
      if (summary.remaining <= 0) return;
      const refDate =
        b.payment_scheme === 'airbnb_payout' && b.expected_payout_date
          ? b.expected_payout_date
          : b.check_in;
      const km = getYearMonthKey(refDate);
      if (km?.monthKey && byKey[km.monthKey]) {
        byKey[km.monthKey].upcoming += summary.remaining;
      }
    });

    const visibleMonths = months.slice(1, 6);
    const totalPaid = visibleMonths.reduce((s, m) => s + m.paid, 0);
    const totalUpcoming = visibleMonths.reduce((s, m) => s + m.upcoming, 0);
    const totalExpense = visibleMonths.reduce((s, m) => s + m.expense, 0);
    const maxTotal = Math.max(
      1,
      ...months.map((m) => Math.max(m.paid + m.upcoming, m.expense))
    );
    return { months, visibleMonths, totalPaid, totalUpcoming, totalExpense, maxTotal };
  }, [ledger, bookings, revenueChartOffset, getBookingPaymentSummary]);

  const activeChartMonthKey = selectedRevenueMonthKey || currentMonthKey;

  const activeChartMonthLabel = useMemo(() => {
    const [y, m] = activeChartMonthKey.split('-');
    const monthIdx = Math.max(0, Math.min(11, Number(m || 1) - 1));
    return `${SHORT_MONTHS[monthIdx]} ${y}`;
  }, [activeChartMonthKey]);

  const activeEarningSummary = useMemo(() => {
    const found = revenueChartData.months.find((m) => m.key === activeChartMonthKey);
    if (found) {
      return {
        paid: found.paid,
        upcoming: found.upcoming,
        expense: found.expense,
        balance: found.paid + found.upcoming - found.expense,
        label: selectedRevenueMonthKey ? `${found.label} ${found.yearShort}` : null,
      };
    }
    return {
      paid: cashPeriodSummary.monthly.income,
      upcoming: 0,
      expense: cashPeriodSummary.monthly.expense,
      balance: cashPeriodSummary.monthly.net,
      label: selectedRevenueMonthKey ? activeChartMonthLabel : null,
    };
  }, [activeChartMonthKey, activeChartMonthLabel, revenueChartData.months, selectedRevenueMonthKey, cashPeriodSummary.monthly]);

  const visibleLedger = useMemo(
    () => (isStaff ? ownStaffLedger : ledger),
    [isStaff, ownStaffLedger, ledger]
  );

  const currentMonthLabel = useMemo(() => {
    const [y, m] = currentMonthKey.split('-');
    const monthIdx = Math.max(0, Math.min(11, Number(m || 1) - 1));
    return `${SHORT_MONTHS[monthIdx]} ${y}`;
  }, [currentMonthKey]);

  const activeCashCardData = useMemo(() => {
    if (cashCardPeriod === 'month') {
      return {
        label: `Arus Kas Bulan Ini (${currentMonthLabel})`,
        net: cashPeriodSummary.monthly.net,
        income: cashPeriodSummary.monthly.income,
        expense: cashPeriodSummary.monthly.expense,
        compareText: `YTD ${currentYear}: ${cashPeriodSummary.ytd.net >= 0 ? '+' : ''}${displayCompactMoney(cashPeriodSummary.ytd.net)} · Total: ${displayCompactMoney(ledgerSummary.net)}`,
      };
    }
    if (cashCardPeriod === 'ytd') {
      return {
        label: `Arus Kas YTD (${currentYear})`,
        net: cashPeriodSummary.ytd.net,
        income: cashPeriodSummary.ytd.income,
        expense: cashPeriodSummary.ytd.expense,
        compareText: `Bulan ini: ${cashPeriodSummary.monthly.net >= 0 ? '+' : ''}${displayCompactMoney(cashPeriodSummary.monthly.net)} · Total: ${displayCompactMoney(ledgerSummary.net)}`,
      };
    }
    return {
      label: `Saldo Bersih Kas (${currentProperty?.name || ''})`,
      net: ledgerSummary.net,
      income: ledgerSummary.income,
      expense: ledgerSummary.expense,
      compareText: `Bulan ini: ${cashPeriodSummary.monthly.net >= 0 ? '+' : ''}${displayCompactMoney(cashPeriodSummary.monthly.net)} · YTD ${currentYear}: ${cashPeriodSummary.ytd.net >= 0 ? '+' : ''}${displayCompactMoney(cashPeriodSummary.ytd.net)}`,
    };
  }, [
    cashCardPeriod,
    currentMonthLabel,
    currentYear,
    currentProperty?.name,
    cashPeriodSummary,
    ledgerSummary,
    displayCompactMoney,
  ]);

  const periodScopedLedger = useMemo(() => {
    if (historyPeriod === 'all') return visibleLedger;
    return visibleLedger.filter((e) => {
      const periodYm = getYearMonthKey(e.period_month);
      const dateYm = getYearMonthKey(e.entry_date || e.created_at);
      const effMonthKey = periodYm?.monthKey || dateYm?.monthKey;
      const effYear = periodYm?.year || dateYm?.year;
      if (historyPeriod === 'month') return effMonthKey === currentMonthKey;
      if (historyPeriod === 'ytd') return effYear === currentYear;
      return true;
    });
  }, [visibleLedger, historyPeriod, currentMonthKey, currentYear]);

  const memberHistorySummary = useMemo(() => {
    const map = new Map();
    periodScopedLedger.forEach((e) => {
      const uid = e.created_by || 'unknown';
      const isIncome = e.entry_type === 'rent_in' || e.entry_type === 'deposit_in';
      const amt = Number(e.amount || 0);
      const cat = String(e.category || e.entry_type || 'lainnya').toLowerCase();

      if (!map.has(uid)) {
        map.set(uid, {
          userId: uid,
          label: getMemberLabel(uid),
          role: getMemberRole(uid),
          count: 0,
          income: 0,
          expense: 0,
          net: 0,
          cats: {},
        });
      }
      const row = map.get(uid);
      row.count += 1;
      if (isIncome) row.income += amt;
      else row.expense += amt;
      row.net = row.income - row.expense;
      row.cats[cat] = (row.cats[cat] || 0) + 1;
    });

    return Array.from(map.values())
      .map((row) => ({
        ...row,
        topCategories: Object.entries(row.cats)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([k]) => k),
      }))
      .sort((a, b) => b.income + b.expense - (a.income + a.expense));
  }, [periodScopedLedger, getMemberLabel, getMemberRole]);

  const baseHistoryLedger = useMemo(() => {
    let list = periodScopedLedger;
    if (historyMemberFilter !== 'all') {
      list = list.filter((e) => (e.created_by || 'unknown') === historyMemberFilter);
    }
    if (historyFilter === 'income') {
      return list.filter((e) => e.entry_type === 'rent_in' || e.entry_type === 'deposit_in');
    }
    if (historyFilter === 'expense') {
      return list.filter((e) => e.entry_type !== 'rent_in' && e.entry_type !== 'deposit_in');
    }
    return list;
  }, [periodScopedLedger, historyMemberFilter, historyFilter]);

  const historyCategoryChartData = useMemo(() => {
    const map = new Map();
    let maxTotal = 1;
    let grandTotal = 0;

    baseHistoryLedger.forEach((e) => {
      const isIncome = e.entry_type === 'rent_in' || e.entry_type === 'deposit_in';
      const rawCat = String(e.category || e.entry_type || 'lainnya').toLowerCase();
      const key = `${isIncome ? 'in' : 'out'}:${rawCat}`;
      const amt = Number(e.amount || 0);
      grandTotal += amt;

      if (!map.has(key)) {
        map.set(key, {
          key,
          category: rawCat,
          isIncome,
          total: 0,
          count: 0,
          theme: getCategoryCardTheme(rawCat, isIncome),
        });
      }
      const row = map.get(key);
      row.total += amt;
      row.count += 1;
      if (row.total > maxTotal) maxTotal = row.total;
    });

    const items = Array.from(map.values()).sort((a, b) => b.total - a.total);
    return { items, maxTotal, grandTotal };
  }, [baseHistoryLedger]);

  const activeCategoryMeta = useMemo(() => {
    if (!historyCategoryFilter) return null;
    return historyCategoryChartData.items.find((i) => i.key === historyCategoryFilter) || null;
  }, [historyCategoryFilter, historyCategoryChartData.items]);

  const groupedRecentByCategory = useMemo(() => {
    const targetEntries = visibleLedger.filter((entry) => {
      const ym =
        getYearMonthKey(entry.period_month)?.monthKey ||
        getYearMonthKey(entry.entry_date || entry.created_at)?.monthKey;
      return ym === activeChartMonthKey;
    });

    const map = new Map();
    let maxTotal = 1;

    targetEntries.forEach((entry) => {
      const isIncome = entry.entry_type === 'rent_in' || entry.entry_type === 'deposit_in';
      const rawCat = String(entry.category || entry.entry_type || 'lainnya').toLowerCase();
      const key = `${isIncome ? 'in' : 'out'}:${rawCat}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          category: rawCat,
          isIncome,
          total: 0,
          items: [],
          theme: getCategoryCardTheme(rawCat, isIncome),
        });
      }
      const g = map.get(key);
      g.total += Number(entry.amount || 0);
      g.items.push(entry);
      if (g.total > maxTotal) maxTotal = g.total;
    });

    const groups = Array.from(map.values()).sort((a, b) => b.total - a.total);
    return { groups, maxTotal, totalCount: targetEntries.length };
  }, [visibleLedger, activeChartMonthKey]);

  const filteredLedger = useMemo(() => {
    if (!historyCategoryFilter) return baseHistoryLedger;
    return baseHistoryLedger.filter((e) => {
      const isIncome = e.entry_type === 'rent_in' || e.entry_type === 'deposit_in';
      const rawCat = String(e.category || e.entry_type || 'lainnya').toLowerCase();
      return `${isIncome ? 'in' : 'out'}:${rawCat}` === historyCategoryFilter;
    });
  }, [baseHistoryLedger, historyCategoryFilter]);

  const groupedHistory = useMemo(() => {
    const currentTodayIso = getLocalTodayIso();
    const sliced = filteredLedger.slice(0, historyVisibleCount);
    const groups = [];
    const map = new Map();
    for (const entry of sliced) {
      const key = entry.entry_date || 'unknown';
      if (!map.has(key)) {
        const g = { key, label: getDayGroupLabel(entry.entry_date, currentTodayIso), items: [] };
        map.set(key, g);
        groups.push(g);
      }
      map.get(key).items.push(entry);
    }
    return {
      groups,
      shownCount: sliced.length,
      remainingCount: Math.max(0, filteredLedger.length - sliced.length),
    };
  }, [filteredLedger, historyVisibleCount]);

  const handleCreateProperty = async (e) => {
    e.preventDefault();
    if (!propName.trim() || !session?.user?.id) return;
    try {
      const bookingMode = propType === 'villa' ? 'full_unit' : 'per_room';
      const { data, error } = await supabase
        .from('properties')
        .insert({
          owner_user_id: session.user.id,
          name: propName.trim(),
          business_type: propType,
          booking_mode: bookingMode,
          is_active: true,
        })
        .select()
        .single();
      if (error) throw error;

      if (propType === 'villa') {
        await supabase.from('units').insert({
          property_id: data.id,
          name: data.name,
          unit_kind: 'entire_home',
          billing_cycle: 'nightly',
          capacity: 4,
          base_rate: 0,
        });
      }

      setPropName('');
      showToast('Properti berhasil dibuat.');
      await loadBase(session.user.id);
      selectProperty(data.id);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSavePropertyName = async (propId) => {
    const trimmed = editingPropName.trim();
    if (!trimmed) return showToast('Nama properti tidak boleh kosong.', 'error');
    try {
      const targetProp = properties.find((p) => p.id === propId);
      const { error } = await supabase.from('properties').update({ name: trimmed }).eq('id', propId);
      if (error) throw error;

      if (targetProp?.business_type === 'villa') {
        await supabase
          .from('units')
          .update({ name: trimmed })
          .eq('property_id', propId)
          .eq('unit_kind', 'entire_home');
      }

      setEditingPropId(null);
      setEditingPropName('');
      showToast('Nama properti diperbarui.');
      await loadBase(session.user.id);
      if (propId === selectedPropertyId) {
        await loadPropertyData(propId);
      }
    } catch (err) {
      showToast(`Gagal mengubah nama: ${err.message}`, 'error');
    }
  };

  const handleTogglePropertyActive = async (prop) => {
    if (!isOwner) return showToast('Hanya owner yang bisa mengubah status unit.', 'error');
    const currentActive = prop.is_active !== false;
    const nextActive = !currentActive;

    if (!nextActive) {
      const ok = window.confirm(
        `Nonaktifkan unit "${prop.name}"? Transaksi baru (reservasi, pengeluaran, pembayaran, top-up) akan dikunci sampai diaktifkan kembali.`
      );
      if (!ok) return;
    }

    try {
      const { error } = await supabase
        .from('properties')
        .update({ is_active: nextActive })
        .eq('id', prop.id);
      if (error) throw error;

      showToast(
        nextActive
          ? `Unit "${prop.name}" diaktifkan kembali.`
          : `Unit "${prop.name}" dinonaktifkan. Transaksi baru dikunci.`
      );
      await loadBase(session.user.id);
      if (prop.id === selectedPropertyId) {
        await loadPropertyData(prop.id);
      }
    } catch (err) {
      showToast(`Gagal mengubah status unit: ${err.message}`, 'error');
    }
  };

  const handleDeleteProperty = async (prop) => {
    if (!isOwner) return showToast('Hanya owner yang bisa menghapus properti.', 'error');
    const ok = window.confirm(
      `Hapus properti "${prop.name}"? Jika masih ada reservasi atau kas terkait, penghapusan bisa ditolak database.`
    );
    if (!ok) return;
    try {
      const { error } = await supabase.from('properties').delete().eq('id', prop.id);
      if (error) throw error;
      if (prop.id === selectedPropertyId) {
        clearSavedPropertyId();
      }
      showToast(`Properti "${prop.name}" dihapus.`);
      await loadBase(session.user.id);
    } catch (err) {
      showToast(
        `Tidak bisa menghapus properti: ${err.message}. Pastikan tidak ada riwayat transaksi aktif.`,
        'error'
      );
    }
  };

  const handleAddRoom = async (e) => {
    e.preventDefault();
    if (!currentProperty || !isKostProperty || !newUnitName.trim()) return;
    if (!canEditUnits) return showToast('Tidak ada izin menambah kamar.', 'error');
    try {
      const { error } = await supabase.from('units').insert({
        property_id: currentProperty.id,
        name: newUnitName.trim(),
        unit_kind: 'room',
        billing_cycle: 'monthly',
        billing_day: Math.min(28, Math.max(1, Number(newUnitBillingDay) || 1)),
        base_rate: parseDigitsToNumber(newUnitRate),
      });
      if (error) throw error;
      setNewUnitName('');
      setNewUnitRate('');
      showToast('Kamar Kost ditambahkan.');
      loadPropertyData(currentProperty.id);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const startEditRoom = (unit) => {
    setEditingUnitId(unit.id);
    setEditUnitName(unit.name);
    setEditUnitRate(unit.base_rate != null ? formatThousandsId(unit.base_rate) : '0');
    setEditUnitBillingDay(String(unit.billing_day ?? 1));
  };

  const handleSaveRoom = async (unitId) => {
    const trimmed = editUnitName.trim();
    if (!trimmed) return showToast('Nama kamar tidak boleh kosong.', 'error');
    if (!canEditUnits) return showToast('Tidak ada izin mengubah kamar.', 'error');
    try {
      const { error } = await supabase
        .from('units')
        .update({
          name: trimmed,
          base_rate: parseDigitsToNumber(editUnitRate),
          billing_day: Math.min(28, Math.max(1, Number(editUnitBillingDay) || 1)),
        })
        .eq('id', unitId);
      if (error) throw error;
      setEditingUnitId(null);
      showToast('Kamar diperbarui.');
      loadPropertyData(currentProperty.id);
    } catch (err) {
      showToast(`Gagal memperbarui kamar: ${err.message}`, 'error');
    }
  };

  const handleDeleteRoom = async (unit) => {
    if (!isOwner) return showToast('Hanya owner yang bisa menghapus kamar.', 'error');
    const ok = window.confirm(`Hapus kamar "${unit.name}"?`);
    if (!ok) return;
    try {
      const { error } = await supabase.from('units').delete().eq('id', unit.id);
      if (error) throw error;
      showToast(`Kamar "${unit.name}" dihapus.`);
      loadPropertyData(currentProperty.id);
    } catch (err) {
      showToast(
        `Gagal menghapus kamar: ${err.message}. Kamar yang sudah punya riwayat booking/kas tidak bisa dihapus langsung.`,
        'error'
      );
    }
  };

  if (!authReady || !session) {
    return (
      <AuthScreen
        authReady={authReady}
        isRecoveryMode={auth.isRecoveryMode}
        setIsRecoveryMode={auth.setIsRecoveryMode}
        authMode={auth.authMode}
        setAuthMode={auth.setAuthMode}
        email={auth.email}
        setEmail={auth.setEmail}
        password={auth.password}
        setPassword={auth.setPassword}
        recoveryPassword={auth.recoveryPassword}
        setRecoveryPassword={auth.setRecoveryPassword}
        recoveryConfirmPassword={auth.recoveryConfirmPassword}
        setRecoveryConfirmPassword={auth.setRecoveryConfirmPassword}
        authBusy={auth.authBusy}
        toast={toast}
        onAuthSubmit={auth.handleAuth}
        onForgotPassword={auth.handleForgotPassword}
        onCompleteRecoveryPassword={auth.handleCompleteRecoveryPassword}
      />
    );
  }

  const renderPaymentBadge = (b) => {
    if (isStaff) return null;
    const summary = getBookingPaymentSummary(b);
    if (b.payment_status === 'paid' || summary.isPaid) {
      return (
        <span className="inline-flex px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/70 text-[10px] font-bold">
          Lunas
        </span>
      );
    }
    if (b.payment_scheme === 'airbnb_payout' || b.payment_status === 'pending_payout') {
      return (
        <span className="inline-flex px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200/70 text-[10px] font-bold">
          Menunggu Cair
        </span>
      );
    }
    if (summary.remaining > 0) {
      return (
        <span className="inline-flex px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200/70 text-[10px] font-bold">
          Sisa {displayMoney(summary.remaining)}
        </span>
      );
    }
    return null;
  };

  const renderBookingRow = (b, compact = false, showOverdueActions = false) => {
    const unit = units.find((u) => u.id === b.unit_id);
    const label = isKostProperty ? unit?.name || 'Kamar' : currentProperty?.name || 'Vila';
    const summary = getBookingPaymentSummary(b);
    const isCheckInToday = b.check_in === todayIso && b.status === 'confirmed';
    const isHighlighted =
      !compact &&
      selectedCalendarDate &&
      selectedCalendarDate >= b.check_in &&
      selectedCalendarDate <= b.check_out;

    return (
      <li
        key={b.id}
        className={`py-3 px-2.5 -mx-2.5 rounded-xl flex items-center justify-between gap-2.5 transition ${
          isHighlighted ? 'bg-amber-50/80' : ''
        }`}
      >
        <div className="min-w-0 space-y-0.5">
          <div className="font-bold text-slate-900 truncate flex flex-wrap items-center gap-1.5">
            <span className="truncate">
              {b.guest_name} • {label}
            </span>
            {isCheckInToday && (
              <span className="inline-flex px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold shrink-0">
                Check-In Hari Ini
              </span>
            )}
          </div>
          <div className="text-[12px] text-slate-500">
            {formatDate(b.check_in)} → {formatDate(b.check_out)} • {b.status}
          </div>
          {!isStaff && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {renderPaymentBadge(b)}
              {Number(b.deposit_amount || 0) > 0 && (
                <span className="inline-flex px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200/70 text-[10px] font-bold">
                  Dep: {b.deposit_status || 'unpaid'} ({displayCompactMoney(b.deposit_amount)})
                </span>
              )}
              {b.expected_payout_date && b.payment_status === 'pending_payout' && (
                <span className="text-[10px] text-slate-400">
                  Est. {formatDate(b.expected_payout_date)}
                </span>
              )}
            </div>
          )}
        </div>
        {(!compact || showOverdueActions) && (
          <div className="flex items-center gap-1.5 shrink-0">
            {canEditBookings ? (
              <>
                {!compact && !summary.isPaid && b.status !== 'cancelled' && (
                  <button
                    type="button"
                    onClick={() => openPaymentModal(b)}
                    className="px-2.5 py-1.5 rounded-lg bg-amber-50 text-amber-800 border border-amber-200/80 text-xs font-bold"
                    title="Catat pembayaran / konfirmasi payout"
                  >
                    {b.payment_status === 'pending_payout' ? 'Cair' : '+ Bayar'}
                  </button>
                )}
                {showOverdueActions ? (
                  <button
                    type="button"
                    onClick={() => handleUpdateBookingStatus(b.id, 'checked_out')}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold"
                  >
                    Selesai
                  </button>
                ) : (
                  <>
                    {b.status === 'confirmed' && (
                      <button
                        type="button"
                        onClick={() => handleUpdateBookingStatus(b.id, 'checked_in')}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                      >
                        Check-In
                      </button>
                    )}
                    {b.status === 'checked_in' && (
                      <button
                        type="button"
                        onClick={() => handleUpdateBookingStatus(b.id, 'checked_out')}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold"
                      >
                        Check-Out
                      </button>
                    )}
                  </>
                )}
                <button
                  type="button"
                  onClick={() => openEditBookingModal(b)}
                  className="p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
                  title="Edit reservasi"
                >
                  <Icons.Edit size={15} />
                </button>
              </>
            ) : (
              <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-xs font-medium">
                {b.status}
              </span>
            )}
          </div>
        )}
      </li>
    );
  };

  const scheduleTabElement = (
    <ScheduleTab
      calContainerRef={calContainerRef}
      calTrackRef={calTrackRef}
      onCalendarTouchStart={handleCalendarTouchStart}
      onCalendarTouchMove={handleCalendarTouchMove}
      onCalendarTouchEnd={handleCalendarTouchEnd}
      isKostProperty={isKostProperty}
      units={units}
      calendarUnitFilter={calendarUnitFilter}
      onChangeCalendarUnitFilter={setCalendarUnitFilter}
      prevCalendarMeta={prevCalendarMeta}
      calendarMeta={calendarMeta}
      nextCalendarMeta={nextCalendarMeta}
      filteredCalendarBookings={filteredCalendarBookings}
      selectedCalendarDate={selectedCalendarDate}
      onSelectCalendarDate={(iso) => setSelectedCalendarDate((prev) => (prev === iso ? '' : iso))}
      canEditBookings={canEditBookings}
      onEditBooking={openEditBookingModal}
      onCommitMonthStep={commitMonthStep}
      onClearSelectedDate={() => setSelectedCalendarDate('')}
      displayedMonthBookings={displayedMonthBookings}
      renderBookingRow={renderBookingRow}
    />
  );

  const visibleHistoryCategories = showAllHistoryCategories
    ? historyCategoryChartData.items
    : historyCategoryChartData.items.slice(0, 6);

  const historyTabElement = (
    <HistoryTab
      currentUserId={session.user.id}
      isStaff={isStaff}
      isPropertyFrozen={isPropertyFrozen}
      syncingQueue={syncingQueue}
      currentMonthLabel={currentMonthLabel}
      currentYear={currentYear}
      historyPeriod={historyPeriod}
      setHistoryPeriod={setHistoryPeriod}
      periodScopedLedger={periodScopedLedger}
      memberHistorySummary={memberHistorySummary}
      historyMemberFilter={historyMemberFilter}
      setHistoryMemberFilter={setHistoryMemberFilter}
      historyCategoryFilter={historyCategoryFilter}
      setHistoryCategoryFilter={setHistoryCategoryFilter}
      historyFilter={historyFilter}
      setHistoryFilter={setHistoryFilter}
      filteredLedger={filteredLedger}
      groupedHistory={groupedHistory}
      historyCategoryChartData={historyCategoryChartData}
      visibleHistoryCategories={visibleHistoryCategories}
      showAllHistoryCategories={showAllHistoryCategories}
      setShowAllHistoryCategories={setShowAllHistoryCategories}
      activeCategoryMeta={activeCategoryMeta}
      getMemberLabel={getMemberLabel}
      displayMoney={displayMoney}
      displayCompactMoney={displayCompactMoney}
      onDiscardPendingEntry={handleDiscardPendingEntry}
      onOpenEditEntry={openEditEntryModal}
      onDeleteLedgerEntry={handleDeleteLedgerEntry}
      onLoadMore={() => setHistoryVisibleCount((prev) => prev + 20)}
    />
  );

  const isEditingBookingDatePickerOpen = datePickerOpen && datePickerTarget === 'edit';
  const roleLabel = isOwner ? 'OWNER' : isManager ? 'MANAGER' : isStaff ? 'STAFF' : 'ANGGOTA';
  const modalBookings =
    guestModalType === 'checked_in'
      ? checkedInBookings
      : guestModalType === 'confirmed'
        ? upcomingBookings
        : guestModalType === 'overdue'
          ? overdueBookings
          : [];
  const payingSummary = payingBooking
    ? getBookingPaymentSummary(payingBooking)
    : { list: [], paidRent: 0, remaining: 0, total: 0 };

  return (
    <div className="h-[100dvh] w-full overflow-hidden bg-slate-50 sm:bg-slate-200/70 sm:py-4 flex justify-center items-center font-sans text-slate-900">
      <div className="w-full sm:max-w-md h-full sm:h-[860px] sm:max-h-[92dvh] bg-slate-50 sm:rounded-[32px] sm:shadow-2xl sm:border sm:border-slate-200/90 flex flex-col relative overflow-hidden">
        <header className="shrink-0 bg-white/95 backdrop-blur border-b border-slate-100 px-4 safe-top pb-3.5 z-20">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-600 shrink-0">
                <Icons.Building size={20} />
              </div>
              <div className="min-w-0">
                <h1 className="font-bold text-base text-slate-900 leading-tight truncate">
                  Nginep
                </h1>
                <div className="flex items-center gap-1.5 text-xs text-slate-500 truncate">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      isOffline ? 'bg-amber-500' : 'bg-emerald-500'
                    }`}
                  />
                  <span className="truncate">{isOffline ? 'OFFLINE' : roleLabel}</span>
                  {pendingSyncCount > 0 && (
                    <span className="px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 text-[10px] font-bold shrink-0">
                      {syncingQueue ? 'Sync...' : `${pendingSyncCount} sync`}
                    </span>
                  )}
                  <span className="text-slate-300">•</span>
                  <span className="text-slate-400">v{APP_VERSION}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleManualRefresh}
                disabled={isRefreshing}
                title="Muat ulang data / sync"
                className="p-2.5 rounded-full text-slate-600 hover:bg-slate-100 disabled:opacity-50"
              >
                <Icons.RefreshCw
                  size={18}
                  className={isRefreshing || syncingQueue ? 'animate-spin text-amber-600' : ''}
                />
              </button>
              <button
                type="button"
                onClick={toggleHideAmounts}
                title={hideAmounts ? 'Tampilkan nominal' : 'Sembunyikan nominal'}
                className="p-2.5 rounded-full text-slate-600 hover:bg-slate-100"
              >
                {hideAmounts ? <Icons.EyeOff size={18} /> : <Icons.Eye size={18} />}
              </button>

              <div ref={accountMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setAccountMenuOpen((v) => !v);
                    setManageMenuOpen(false);
                  }}
                  className="inline-flex items-center gap-1 text-[13px] font-semibold text-slate-700 hover:text-slate-900 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200"
                >
                  <Icons.User size={15} />
                  <span>Akun</span>
                  <Icons.ChevronDown size={14} />
                </button>

                {accountMenuOpen && (
                  <div className="absolute right-0 mt-1.5 w-60 bg-white rounded-2xl shadow-xl border border-slate-200 py-1.5 z-30 text-[14px]">
                    <button
                      type="button"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        setManageMode(null);
                        setAccountPageOpen(true);
                      }}
                      className="w-full text-left px-4 py-2.5 hover:bg-slate-50 font-semibold text-slate-700"
                    >
                      Profil & Email
                    </button>

                    <div className="px-4 py-2.5 hover:bg-slate-50 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          setUpdateCheckSignal((n) => n + 1);
                        }}
                        className="flex-1 text-left font-semibold text-slate-700 flex items-center justify-between gap-2 min-w-0"
                      >
                        <span className="truncate">Cek Update</span>
                        {hasPendingUpdate ? (
                          <span className="px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[10px] font-bold shrink-0">
                            Baru
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400 shrink-0">v{APP_VERSION}</span>
                        )}
                      </button>

                      {hasPendingUpdate && (
                        <button
                          type="button"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            setApplyUpdateSignal((n) => n + 1);
                          }}
                          className="px-2.5 py-0.5 rounded-md bg-amber-500 text-slate-950 text-[10px] font-bold shrink-0"
                        >
                          Perbarui
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        auth.signOut();
                      }}
                      className="w-full text-left px-4 py-2.5 border-t border-slate-100 text-rose-600 hover:bg-rose-50 font-semibold"
                    >
                      Keluar dari Akun
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar flex-1">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400 shrink-0">
                UNIT:
              </span>
              {properties.map((p) => {
                const active = p.id === selectedPropertyId;
                const inactive = p.is_active === false;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setAccountPageOpen(false);
                      selectProperty(p.id);
                    }}
                    className={`px-3.5 py-1.5 rounded-full text-[13px] font-semibold whitespace-nowrap transition flex items-center gap-1.5 ${
                      active
                        ? 'bg-slate-900 text-white shadow-sm'
                        : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <span>{p.name}</span>
                    {inactive && (
                      <span
                        className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                          active ? 'bg-amber-400 text-slate-950' : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        Nonaktif
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {!isStaff && (
              <div ref={manageMenuRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setManageMenuOpen((v) => !v);
                    setAccountMenuOpen(false);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[13px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200"
                >
                  <Icons.Edit size={13} />
                  <span>
                    {manageMode === 'units'
                      ? 'Kelola Unit'
                      : manageMode === 'team'
                        ? 'Kelola Tim'
                        : 'Kelola'}
                  </span>
                  <Icons.ChevronDown size={14} />
                </button>

                {manageMenuOpen && (
                  <div className="absolute right-0 mt-1.5 w-48 bg-white rounded-2xl shadow-xl border border-slate-200 py-1.5 z-30 text-[15px]">
                    <button
                      type="button"
                      onClick={() => openManageMode('units')}
                      className={`w-full text-left px-4 py-2.5 hover:bg-slate-50 font-semibold ${
                        manageMode === 'units' ? 'text-amber-600' : 'text-slate-700'
                      }`}
                    >
                      Kelola Unit
                    </button>
                    <button
                      type="button"
                      onClick={() => openManageMode('team')}
                      className={`w-full text-left px-4 py-2.5 hover:bg-slate-50 font-semibold ${
                        manageMode === 'team' ? 'text-amber-600' : 'text-slate-700'
                      }`}
                    >
                      Kelola Tim
                    </button>
                    {manageMode && (
                      <button
                        type="button"
                        onClick={() => {
                          setManageMode(null);
                          setManageMenuOpen(false);
                        }}
                        className="w-full text-left px-4 py-2.5 border-t border-slate-100 text-slate-500 hover:bg-slate-50"
                      >
                        Tutup Pengelolaan
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </header>

        <main
          ref={mainScrollRef}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-contain pt-4 px-4 pb-6 space-y-4"
        >
          {(pullDistance > 0 || isRefreshing) && (
            <div
              style={{ height: isRefreshing ? 44 : Math.min(58, pullDistance) }}
              className="flex items-center justify-center gap-2 text-[13px] font-semibold text-slate-600 transition-all"
            >
              <Icons.RefreshCw
                size={16}
                className={isRefreshing ? 'animate-spin text-amber-600' : 'text-slate-500'}
              />
              <span>
                {isRefreshing
                  ? 'Memuat ulang data...'
                  : pullDistance >= 62
                    ? 'Lepas untuk refresh'
                    : 'Tarik ke bawah untuk refresh'}
              </span>
            </div>
          )}

          {!accountPageOpen && currentProperty && isPropertyFrozen && (
            <div className="bg-amber-50 border border-amber-200/80 text-amber-900 rounded-2xl px-4 py-3 text-[13px] flex items-center justify-between gap-2">
              <span>
                Unit <b>{currentProperty.name}</b> sedang <b>nonaktif (dibekukan)</b>. Riwayat tetap bisa dibaca, seluruh aktivitas tulis dikunci.
              </span>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => handleTogglePropertyActive(currentProperty)}
                  className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 font-bold text-[12px] shrink-0"
                >
                  Aktifkan
                </button>
              )}
            </div>
          )}

          <SyncConflictBanner
            items={conflictQueueItems}
            syncing={syncingQueue}
            onRetry={handleRetryConflictItem}
            onDiscard={handleDiscardConflictItem}
          />

          {toast && (
            <div
              className={`text-[13px] p-3.5 rounded-2xl border ${
                toast.tone === 'error'
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
              }`}
            >
              {toast.message}
            </div>
          )}

          {loading && !isRefreshing && (
            <div className="text-xs text-slate-400 text-right">Menyinkronkan data...</div>
          )}

          {accountPageOpen && (
            <AccountProfilePage
              roleLabel={roleLabel}
              userId={session.user.id}
              onBack={() => setAccountPageOpen(false)}
              onCopyUuid={teamAccountBound.handleCopyUuid}
              profileFullName={teamAccountBound.profileFullName}
              setProfileFullName={teamAccountBound.setProfileFullName}
              profilePhone={teamAccountBound.profilePhone}
              setProfilePhone={teamAccountBound.setProfilePhone}
              savingProfile={teamAccountBound.savingProfile}
              onSaveProfile={teamAccountBound.handleSaveProfile}
              accountEmail={teamAccountBound.accountEmail}
              setAccountEmail={teamAccountBound.setAccountEmail}
              savingEmail={teamAccountBound.savingEmail}
              onUpdateEmail={teamAccountBound.handleUpdateEmail}
              newPassword={teamAccountBound.newPassword}
              setNewPassword={teamAccountBound.setNewPassword}
              confirmPassword={teamAccountBound.confirmPassword}
              setConfirmPassword={teamAccountBound.setConfirmPassword}
              savingPassword={teamAccountBound.savingPassword}
              onUpdatePassword={teamAccountBound.handleUpdatePassword}
            />
          )}

          {!accountPageOpen && !isStaff && manageMode === 'units' && (
            <UnitsManageTab
              properties={properties}
              selectedPropertyId={selectedPropertyId}
              currentProperty={currentProperty}
              isKostProperty={isKostProperty}
              units={units}
              isOwner={isOwner}
              canEditProperty={canEditProperty}
              canEditUnits={canEditUnits}
              propName={propName}
              setPropName={setPropName}
              propType={propType}
              setPropType={setPropType}
              onCreateProperty={handleCreateProperty}
              editingPropId={editingPropId}
              setEditingPropId={setEditingPropId}
              editingPropName={editingPropName}
              setEditingPropName={setEditingPropName}
              onSavePropertyName={handleSavePropertyName}
              onTogglePropertyActive={handleTogglePropertyActive}
              onDeleteProperty={handleDeleteProperty}
              onSelectProperty={selectProperty}
              onClose={() => setManageMode(null)}
              newUnitName={newUnitName}
              setNewUnitName={setNewUnitName}
              newUnitRate={newUnitRate}
              setNewUnitRate={setNewUnitRate}
              newUnitBillingDay={newUnitBillingDay}
              setNewUnitBillingDay={setNewUnitBillingDay}
              onAddRoom={handleAddRoom}
              editingUnitId={editingUnitId}
              setEditingUnitId={setEditingUnitId}
              editUnitName={editUnitName}
              setEditUnitName={setEditUnitName}
              editUnitRate={editUnitRate}
              setEditUnitRate={setEditUnitRate}
              editUnitBillingDay={editUnitBillingDay}
              setEditUnitBillingDay={setEditUnitBillingDay}
              onStartEditRoom={startEditRoom}
              onSaveRoom={handleSaveRoom}
              onDeleteRoom={handleDeleteRoom}
            />
          )}

          {!accountPageOpen && !isStaff && manageMode === 'team' && (
            <TeamManageTab
              propertyName={currentProperty?.name}
              currentUserId={session.user.id}
              onClose={() => setManageMode(null)}
              onCopyUuid={teamAccountBound.handleCopyUuid}
              members={propertyMembers}
              getMemberLabel={getMemberLabel}
              memberUserId={teamAccountBound.memberUserId}
              setMemberUserId={teamAccountBound.setMemberUserId}
              memberRole={teamAccountBound.memberRole}
              setMemberRole={teamAccountBound.handleSelectInviteRole}
              memberCanViewLedger={teamAccountBound.memberCanViewLedger}
              setMemberCanViewLedger={teamAccountBound.setMemberCanViewLedger}
              memberCanManageLedger={teamAccountBound.memberCanManageLedger}
              setMemberCanManageLedger={teamAccountBound.setMemberCanManageLedger}
              memberCanEditRates={teamAccountBound.memberCanEditRates}
              setMemberCanEditRates={teamAccountBound.setMemberCanEditRates}
              savingMember={teamAccountBound.savingMember}
              onSaveMember={teamAccountBound.handleAddOrUpdateMember}
              onToggleMemberPermission={teamAccountBound.handleToggleMemberPermission}
              onToggleMemberActive={teamAccountBound.handleToggleMemberActive}
              onChangeMemberRole={teamAccountBound.handleChangeMemberRole}
              isOwner={isOwner}
              onRemoveMember={teamAccountBound.handleRemoveMember}
            />
          )}

          {!accountPageOpen && !currentProperty && !manageMode && (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4 text-[15px] text-slate-500 text-center">
              Belum ada properti aktif. Tekan <b>Kelola → Kelola Unit</b> di atas.
            </div>
          )}

          {!accountPageOpen && currentProperty && isStaff && !manageMode && (
            <>
              {activeTab === 'overview' && (
                <StaffOverviewTab
                  propertyName={currentProperty.name}
                  displayMoney={displayMoney}
                  hideAmounts={hideAmounts}
                  staffBudgetSummary={staffBudgetSummary}
                  ownStaffBudgets={ownStaffBudgets}
                  ownStaffLedger={ownStaffLedger}
                  bookings={bookings}
                  getMemberLabel={getMemberLabel}
                  onSelectTab={handleSelectTab}
                  onOpenStaffExpense={() => {
                    if (!isCurrentPropertyActive) {
                      return showToast('Unit ini sedang nonaktif. Transaksi baru dikunci.', 'error');
                    }
                    setQuickModalMode('expense');
                    setShowQuickModal(true);
                  }}
                />
              )}

              {activeTab === 'budget' && (
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-[15px] font-bold text-slate-800">Riwayat Top-Up Saya</h2>
                    <span className="text-[13px] text-slate-400">{ownStaffBudgets.length} batch</span>
                  </div>
                  {ownStaffBudgets.length === 0 ? (
                    <p className="text-[15px] text-slate-400 py-6 text-center">
                      Belum ada top-up petty cash.
                    </p>
                  ) : (
                    <ul className="divide-y divide-slate-100 text-[15px]">
                      {ownStaffBudgets.map((b) => (
                        <li key={b.id} className="py-3 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 truncate">
                              {b.notes || 'Top-Up Petty Cash'}
                            </div>
                            <div className="text-[13px] text-slate-500">
                              {formatDate(b.period_start)} • {b.status}
                            </div>
                          </div>
                          <div className="font-bold text-emerald-600 shrink-0">
                            +{displayMoney(b.allocated_amount)}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {activeTab === 'history' && historyTabElement}
              {activeTab === 'schedule' && scheduleTabElement}
            </>
          )}

          {!accountPageOpen && currentProperty && !isStaff && !manageMode && (
            <>
              {activeTab === 'overview' && (
                <OverviewTab
                  cashCardPeriod={cashCardPeriod}
                  setCashCardPeriod={setCashCardPeriod}
                  activeCashCardData={activeCashCardData}
                  heldDepositSummary={heldDepositSummary}
                  receivablesSummary={receivablesSummary}
                  overdueBookings={overdueBookings}
                  onOpenGuestModal={setGuestModalType}
                  isKostProperty={isKostProperty}
                  unitsCount={units.length}
                  checkedInCount={checkedInBookings.length}
                  upcomingCount={upcomingBookings.length}
                  earningContainerRef={earningContainerRef}
                  earningTrackRef={earningTrackRef}
                  earningSwipeRef={earningSwipeRef}
                  onEarningTouchStart={handleEarningTouchStart}
                  onEarningTouchMove={handleEarningTouchMove}
                  onEarningTouchEnd={handleEarningTouchEnd}
                  onCommitEarningStep={commitEarningStep}
                  activeEarningSummary={activeEarningSummary}
                  onClearSelectedRevenueMonth={() => setSelectedRevenueMonthKey(null)}
                  revenueChartOffset={revenueChartOffset}
                  selectedRevenueMonthKey={selectedRevenueMonthKey}
                  onResetRevenueChart={() => {
                    setRevenueChartOffset(0);
                    setSelectedRevenueMonthKey(null);
                  }}
                  revenueChartData={revenueChartData}
                  activeChartMonthKey={activeChartMonthKey}
                  onToggleRevenueMonthKey={(key) =>
                    setSelectedRevenueMonthKey((prev) => (prev === key ? null : key))
                  }
                  activeChartMonthLabel={activeChartMonthLabel}
                  groupedRecentByCategory={groupedRecentByCategory}
                  onSelectTab={handleSelectTab}
                  getMemberLabel={getMemberLabel}
                  hideAmounts={hideAmounts}
                  displayMoney={displayMoney}
                />
              )}

              {activeTab === 'history' && historyTabElement}
              {activeTab === 'schedule' && scheduleTabElement}

              {activeTab === 'budget' && (
                <BudgetTab
                  canManageBudget={canManageBudget}
                  isPropertyFrozen={isPropertyFrozen}
                  isOffline={isOffline}
                  displayMoney={displayMoney}
                  staffTopUpSummary={staffTopUpSummary}
                  showTopUpForm={isCurrentPropertyActive && showTopUpForm}
                  setShowTopUpForm={(val) => {
                    if (val && !isCurrentPropertyActive) {
                      return showToast('Unit ini sedang nonaktif. Top-up baru dikunci.', 'error');
                    }
                    setShowTopUpForm(val);
                  }}
                  payableTeamMembers={payableTeamMembers}
                  getMemberLabel={getMemberLabel}
                  topUpForm={topUpForm}
                  setTopUpForm={setTopUpForm}
                  onSubmitTopUp={handleTopUp}
                  pettyCashRecipientCards={pettyCashRecipientCards}
                  onOpenTopUpForMember={openTopUpForMember}
                  topUpHistoryFilter={topUpHistoryFilter}
                  setTopUpHistoryFilter={setTopUpHistoryFilter}
                  filteredTopUpHistory={filteredTopUpHistory}
                  onEditTopUp={handleSaveEditedTopUp}
                  onDeleteTopUp={handleDeleteTopUp}
                />
              )}
            </>
          )}
        </main>

        {currentProperty && (
          <nav className="shrink-0 bg-white/95 backdrop-blur border-t border-slate-100 px-2 pt-2 safe-bottom z-20">
            <div className="grid grid-cols-5 items-center">
              <button
                type="button"
                onClick={() => handleSelectTab('overview')}
                className={`flex flex-col items-center gap-1 py-1 text-xs font-bold ${
                  activeTab === 'overview' && !manageMode && !accountPageOpen
                    ? 'text-amber-600'
                    : 'text-slate-400'
                }`}
              >
                <Icons.Home size={20} />
                <span>Beranda</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectTab('history')}
                className={`flex flex-col items-center gap-1 py-1 text-xs font-bold ${
                  activeTab === 'history' && !manageMode && !accountPageOpen
                    ? 'text-amber-600'
                    : 'text-slate-400'
                }`}
              >
                <Icons.Receipt size={20} />
                <span>Riwayat</span>
              </button>
              <div className="flex justify-center -mt-6">
                <button
                  type="button"
                  onClick={openQuickActionModal}
                  title={
                    !isCurrentPropertyActive
                      ? 'Unit nonaktif — transaksi baru dikunci'
                      : isStaff
                        ? 'Catat Pengeluaran'
                        : 'Aksi Cepat'
                  }
                  className={`w-14 h-14 rounded-full text-white shadow-lg flex items-center justify-center border-4 border-slate-50 active:scale-95 transition-transform shrink-0 ${
                    isCurrentPropertyActive
                      ? 'bg-slate-900 hover:bg-slate-800'
                      : 'bg-slate-400 cursor-not-allowed'
                  }`}
                >
                  <Icons.Plus size={24} />
                </button>
              </div>
              <button
                type="button"
                onClick={() => handleSelectTab('budget')}
                className={`flex flex-col items-center gap-1 py-1 text-xs font-bold ${
                  activeTab === 'budget' && !manageMode && !accountPageOpen
                    ? 'text-amber-600'
                    : 'text-slate-400'
                }`}
              >
                <Icons.Wallet size={20} />
                <span>Budget</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectTab('schedule')}
                className={`flex flex-col items-center gap-1 py-1 text-xs font-bold ${
                  activeTab === 'schedule' && !manageMode && !accountPageOpen
                    ? 'text-amber-600'
                    : 'text-slate-400'
                }`}
              >
                <Icons.Calendar size={20} />
                <span>Jadwal</span>
              </button>
            </div>
          </nav>
        )}

        <CheckoutDepositModal
          booking={isCurrentPropertyActive ? checkoutDepositBooking : null}
          onClose={() => setCheckoutDepositBooking(null)}
          onSubmit={bookingsMgr.handleConfirmCheckoutDeposit}
          saving={bookingsMgr.savingCheckoutDeposit}
        />

        <GuestListModal
          guestModalType={guestModalType}
          propertyName={currentProperty?.name || ''}
          bookings={modalBookings}
          renderBookingRow={renderBookingRow}
          onClose={() => setGuestModalType(null)}
          onOpenSchedule={() => handleSelectTab('schedule')}
        />

        <BookingPaymentModal
          booking={isCurrentPropertyActive ? payingBooking : null}
          onClose={() => setPayingBooking(null)}
          payments={payingSummary.list}
          totalPaid={payingSummary.paidRent}
          remaining={payingSummary.remaining}
          form={paymentForm}
          setForm={setPaymentForm}
          onSubmit={bookingsMgr.handleSaveBookingPayment}
          saving={bookingsMgr.savingPayment}
        />

        <AirbnbDateRangePicker
          open={datePickerOpen}
          onClose={() => setDatePickerOpen(false)}
          checkIn={datePickerTarget === 'edit' ? editBookingForm.checkIn : bookingForm.checkIn}
          checkOut={datePickerTarget === 'edit' ? editBookingForm.checkOut : bookingForm.checkOut}
          isKost={isKostProperty}
          baseRate={Number(selectedBookingUnit?.base_rate || 0)}
          bookedRanges={bookedRangesForPicker}
          onSave={(nextIn, nextOut) => {
            if (datePickerTarget === 'edit') {
              setEditBookingForm((prev) => ({ ...prev, checkIn: nextIn, checkOut: nextOut }));
            } else {
              setBookingForm((prev) => {
                const autoTotal =
                  !isKostProperty &&
                  !parseDigitsToNumber(prev.totalAmount) &&
                  selectedBookingUnit?.base_rate > 0
                    ? formatThousandsId(
                        diffNights(nextIn, nextOut) * Number(selectedBookingUnit.base_rate)
                      )
                    : prev.totalAmount;
                return { ...prev, checkIn: nextIn, checkOut: nextOut, totalAmount: autoTotal };
              });
            }
          }}
        />

        <BookingEditModal
          booking={canEditBookings && !isEditingBookingDatePickerOpen ? editingBooking : null}
          onClose={() => setEditingBooking(null)}
          form={editBookingForm}
          setForm={setEditBookingForm}
          onOpenDatePicker={() => {
            setDatePickerTarget('edit');
            setDatePickerOpen(true);
          }}
          onSubmit={bookingsMgr.handleSaveEditedBooking}
          saving={bookingsMgr.savingBooking}
        />

        <LedgerEntryEditModal
          entry={editingEntry}
          isPropertyFrozen={isPropertyFrozen}
          onClose={() => setEditingEntry(null)}
          form={editEntryForm}
          setForm={setEditEntryForm}
          onSubmit={handleSaveEditedEntry}
          saving={savingEntry}
        />

        <QuickActionModal
          open={showQuickModal && Boolean(currentProperty) && isCurrentPropertyActive}
          onClose={() => setShowQuickModal(false)}
          isStaff={isStaff}
          isOwner={isOwner}
          isKostProperty={isKostProperty}
          currentPropertyName={currentProperty?.name || ''}
          units={units}
          payableTeamMembers={payableTeamMembers}
          getMemberLabel={getMemberLabel}
          quickModalMode={quickModalMode}
          setQuickModalMode={setQuickModalMode}
          onOpenDatePicker={() => {
            setDatePickerTarget('create');
            setDatePickerOpen(true);
          }}
          bookingForm={bookingForm}
          setBookingForm={setBookingForm}
          onSubmitBooking={bookingsMgr.handleCreateBooking}
          savingBooking={bookingsMgr.savingNewBooking}
          isOffline={isOffline}
          staffExpForm={staffExpForm}
          setStaffExpForm={setStaffExpForm}
          onSubmitStaffExpense={handleStaffExpense}
          opExpForm={opExpForm}
          setOpExpForm={setOpExpForm}
          onSubmitOpExpense={handleOperationalExpense}
          salaryForm={salaryForm}
          setSalaryForm={setSalaryForm}
          onSubmitSalary={handleRecordSalary}
        />

        <UpdateBanner
          checkSignal={updateCheckSignal}
          applyUpdateSignal={applyUpdateSignal}
          onCheckResult={(msg) => showToast(msg)}
          onStateChange={({ needRefresh }) => setHasPendingUpdate(Boolean(needRefresh))}
        />
      </div>
    </div>
  );
}