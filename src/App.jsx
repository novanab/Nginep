import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { supabase } from './lib/supabase';
import {
  cacheLedgerSnapshot,
  createMutationId,
  discardConflictLedgerEntry,
  discardPendingLedgerEntry,
  enqueueLedgerInsert,
  flushLedgerQueue,
  getCachedLedger,
  getConflictQueueItems,
  getPendingQueueItems,
  retryConflictLedgerEntry,
} from './lib/offlineSync';
import { Icons } from './components/Icons';
import {
  buildCalendarMonthMeta,
  diffNights,
  formatDate,
  formatRupiah,
  getEditedLabel,
  getYearMonthKey,
  isOlderThanOneMonth,
} from './lib/formatters';
import {
  formatThousandsId,
  LEDGER_CATEGORY_VALUES,
  parseDigitsToNumber,
} from './lib/moneyInput';
import MonthGridPanel from './components/schedule/MonthGridPanel';
import AirbnbDateRangePicker from './components/schedule/AirbnbDateRangePicker';
import QuickActionModal from './components/modals/QuickActionModal';
import BookingEditModal from './components/modals/BookingEditModal';
import BookingPaymentModal from './components/modals/BookingPaymentModal';
import LedgerEntryEditModal from './components/modals/LedgerEntryEditModal';
import BudgetTab from './components/workspace/BudgetTab';
import StaffOverviewTab from './components/workspace/StaffOverviewTab';
import AccountProfilePage from './components/workspace/AccountProfilePage';
import UpdateBanner from './components/UpdateBanner';

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev';
const DEFAULT_CHECK_IN_HOUR = 14;
const DEFAULT_CHECK_OUT_HOUR = 12;
const LOCKED_EDIT_CATEGORIES = new Set(['sewa', 'gaji']);
const HIDE_AMOUNTS_STORAGE_KEY = 'catat_homestay_hide_amounts';
const SELECTED_PROPERTY_STORAGE_KEY = 'catat_homestay_selected_property_id';

function readSavedPropertyId() {
  try {
    return localStorage.getItem(SELECTED_PROPERTY_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function writeSavedPropertyId(propertyId) {
  try {
    if (propertyId) {
      localStorage.setItem(SELECTED_PROPERTY_STORAGE_KEY, propertyId);
    } else {
      localStorage.removeItem(SELECTED_PROPERTY_STORAGE_KEY);
    }
  } catch {}
}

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

function getCategoryBadgeStyle(category, isIncome) {
  if (isIncome) return 'bg-emerald-50 text-emerald-700 border-emerald-200/70';
  if (category === 'gaji') return 'bg-amber-50 text-amber-800 border-amber-200/70';
  return 'bg-rose-50 text-rose-700 border-rose-200/70';
}

function getRoleBadgeStyle(role) {
  const r = String(role || '').toLowerCase();
  if (r === 'owner') return 'bg-slate-900 text-white border-slate-900';
  if (r === 'manager') return 'bg-amber-100 text-amber-800 border-amber-200';
  return 'bg-sky-50 text-sky-700 border-sky-200';
}

function getCategoryCardTheme(category, isIncome) {
  const key = String(category || '').toLowerCase();
  if (isIncome || key === 'sewa' || key === 'deposit') {
    return {
      cardBg: 'bg-emerald-50/45 border-emerald-200/70',
      badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
      dot: 'bg-emerald-500',
      bar: 'bg-emerald-500',
      amount: 'text-emerald-700',
      label: key === 'sewa' ? 'Sewa' : key === 'deposit' ? 'Deposit' : 'Pemasukan',
    };
  }
  if (key === 'deposit_refund') {
    return {
      cardBg: 'bg-amber-50/55 border-amber-200/70',
      badge: 'bg-amber-100 text-amber-800 border-amber-200',
      dot: 'bg-amber-500',
      bar: 'bg-amber-500',
      amount: 'text-amber-700',
      label: 'Refund Deposit',
    };
  }
  if (key === 'gaji') {
    return {
      cardBg: 'bg-amber-50/55 border-amber-200/70',
      badge: 'bg-amber-100 text-amber-800 border-amber-200',
      dot: 'bg-amber-500',
      bar: 'bg-amber-500',
      amount: 'text-amber-700',
      label: 'Gaji',
    };
  }
  if (key === 'listrik' || key === 'air' || key === 'internet') {
    return {
      cardBg: 'bg-sky-50/55 border-sky-200/70',
      badge: 'bg-sky-100 text-sky-800 border-sky-200',
      dot: 'bg-sky-500',
      bar: 'bg-sky-500',
      amount: 'text-sky-700',
      label: key.charAt(0).toUpperCase() + key.slice(1),
    };
  }
  if (key === 'laundry' || key === 'cleaning' || key === 'maintenance' || key === 'snack') {
    return {
      cardBg: 'bg-violet-50/55 border-violet-200/70',
      badge: 'bg-violet-100 text-violet-800 border-violet-200',
      dot: 'bg-violet-500',
      bar: 'bg-violet-500',
      amount: 'text-violet-700',
      label: key.charAt(0).toUpperCase() + key.slice(1),
    };
  }
  return {
    cardBg: 'bg-rose-50/45 border-rose-200/70',
    badge: 'bg-rose-100 text-rose-800 border-rose-200',
    dot: 'bg-rose-500',
    bar: 'bg-rose-500',
    amount: 'text-rose-700',
    label: key ? key.charAt(0).toUpperCase() + key.slice(1) : 'Lainnya',
  };
}

function addDaysIso(dateStr, days) {
  if (!dateStr) return null;
  const d = new Date(`${dateStr}T00:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function hasRecoveryUrlHint() {
  if (typeof window === 'undefined') return false;
  const hash = window.location.hash || '';
  const search = window.location.search || '';
  return hash.includes('type=recovery') || search.includes('type=recovery');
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

export default function App() {
  const [session, setSession] = useState(null);
  const [authReady, setAuthReady] = useState(false);

  const [authMode, setAuthMode] = useState('login');
  const [isRecoveryMode, setIsRecoveryMode] = useState(() => hasRecoveryUrlHint());
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [recoveryPassword, setRecoveryPassword] = useState('');
  const [recoveryConfirmPassword, setRecoveryConfirmPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);
  const manageMenuRef = useRef(null);
  const accountMenuRef = useRef(null);
  const mainScrollRef = useRef(null);
  const touchStartYRef = useRef(null);
  const autoFilledTotalRef = useRef('');

  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [conflictQueueItems, setConflictQueueItems] = useState([]);
  const [syncingQueue, setSyncingQueue] = useState(false);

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
  const [pullDistance, setPullDistance] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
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
  const [editingBooking, setEditingBooking] = useState(null);
  const [editBookingForm, setEditBookingForm] = useState({
    guestName: '',
    guestPhone: '',
    checkIn: '',
    checkOut: '',
    status: 'confirmed',
  });
  const [savingBooking, setSavingBooking] = useState(false);
  const [savingNewBooking, setSavingNewBooking] = useState(false);

  const [checkoutDepositBooking, setCheckoutDepositBooking] = useState(null);
  const [checkoutDepositForm, setCheckoutDepositForm] = useState({
    action: 'full_refund',
    refundAmount: '',
    deductionAmount: '',
    deductionCategory: 'maintenance',
    notes: '',
  });
  const [savingCheckoutDeposit, setSavingCheckoutDeposit] = useState(false);

  const [payingBooking, setPayingBooking] = useState(null);
  const [paymentForm, setPaymentForm] = useState({
    kind: 'rent',
    amount: '',
    paidAt: getLocalTodayIso(),
    label: '',
  });
  const [savingPayment, setSavingPayment] = useState(false);

  const [memberships, setMemberships] = useState([]);
  const [propertyMembers, setPropertyMembers] = useState([]);
  const [profilesMap, setProfilesMap] = useState({});
  const [properties, setProperties] = useState([]);
  const [selectedPropertyId, setSelectedPropertyId] = useState(() => readSavedPropertyId());
  const [units, setUnits] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [bookingPayments, setBookingPayments] = useState([]);
  const [ledger, setLedger] = useState([]);
  const [budgets, setBudgets] = useState([]);
  const [loading, setLoading] = useState(false);

  const [editingEntry, setEditingEntry] = useState(null);
  const [editEntryForm, setEditEntryForm] = useState({
    amount: '',
    category: 'lainnya',
    date: '',
    notes: '',
  });
  const [savingEntry, setSavingEntry] = useState(false);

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

  const [memberUserId, setMemberUserId] = useState('');
  const [memberRole, setMemberRole] = useState('staff');
  const [memberCanViewLedger, setMemberCanViewLedger] = useState(false);
  const [memberCanManageLedger, setMemberCanManageLedger] = useState(false);
  const [memberCanEditRates, setMemberCanEditRates] = useState(false);

  const [profileFullName, setProfileFullName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [accountEmail, setAccountEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingEmail, setSavingEmail] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const selectProperty = useCallback((propertyId) => {
    setSelectedPropertyId(propertyId || '');
    writeSavedPropertyId(propertyId || '');
  }, []);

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

  const refreshPendingQueueCount = useCallback(async (propertyId = '') => {
    try {
      const items = await getPendingQueueItems();
      const filtered = propertyId
        ? items.filter((i) => i.property_id === propertyId)
        : items;
      setPendingSyncCount(filtered.length);

      const conflicts = await getConflictQueueItems(propertyId);
      setConflictQueueItems(conflicts);
    } catch {}
  }, []);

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
    supabase.auth.getSession().then(({ data }) => {
      const nextSession = data.session ?? null;
      setSession(nextSession);
      setAccountEmail(nextSession?.user?.email || '');
      setAuthReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      const nextSession = next ?? null;
      setSession(nextSession);
      setAccountEmail(nextSession?.user?.email || '');
      if (event === 'PASSWORD_RECOVERY') {
        setIsRecoveryMode(true);
        setAuthMode('login');
      }
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const loadOwnProfile = useCallback(async (userId, fallbackEmail = '') => {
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
  }, []);

  const loadBase = useCallback(
    async (userId) => {
      setLoading(true);
      try {
        const [memRes, propRes] = await Promise.all([
          supabase
            .from('property_members')
            .select('*')
            .eq('user_id', userId)
            .eq('is_active', true),
          supabase.from('properties').select('*').order('created_at', { ascending: true }),
        ]);
        if (memRes.error) throw memRes.error;
        if (propRes.error) throw propRes.error;

        const props = propRes.data || [];
        setMemberships(memRes.data || []);
        setProperties(props);
        setManageMode(props.length === 0 ? 'units' : null);

        const savedId = readSavedPropertyId();
        setSelectedPropertyId((prev) => {
          const candidate = prev || savedId;
          const resolved = props.some((p) => p.id === candidate) ? candidate : props[0]?.id || '';
          writeSavedPropertyId(resolved);
          return resolved;
        });
      } catch (err) {
        showToast(`Gagal memuat properti: ${err.message}`, 'error');
      } finally {
        setLoading(false);
      }
    },
    [showToast]
  );

  const loadPropertyData = useCallback(
    async (propertyId) => {
      if (!propertyId) return;
      setLoading(true);

      let cachedRows = [];
      try {
        cachedRows = await getCachedLedger(propertyId);
        if (cachedRows.length > 0) {
          setLedger(cachedRows);
        }
        await refreshPendingQueueCount(propertyId);
      } catch {}

      try {
        if (typeof navigator !== 'undefined' && navigator.onLine) {
          setSyncingQueue(true);
          const syncRes = await flushLedgerQueue(supabase);
          if (syncRes.synced > 0) {
            showToast(`${syncRes.synced} transaksi offline berhasil disinkronkan.`);
          }
          if (syncRes.conflicts > 0) {
            showToast(`${syncRes.conflicts} transaksi perlu dicek (konflik sync).`, 'error');
          }
        }
      } catch {} finally {
        setSyncingQueue(false);
      }

      try {
        const [uRes, bRes, bpRes, lRes, bgRes, mRes] = await Promise.all([
          supabase.from('units').select('*').eq('property_id', propertyId).order('name'),
          supabase
            .from('bookings')
            .select('*')
            .eq('property_id', propertyId)
            .order('check_in', { ascending: true }),
          supabase
            .from('booking_payments')
            .select('*')
            .eq('property_id', propertyId)
            .order('created_at', { ascending: false }),
          supabase
            .from('ledger_entries')
            .select('*')
            .eq('property_id', propertyId)
            .order('entry_date', { ascending: false })
            .limit(300),
          supabase
            .from('staff_budgets')
            .select('*')
            .eq('property_id', propertyId)
            .order('period_start', { ascending: false }),
          supabase
            .from('property_members')
            .select('*')
            .eq('property_id', propertyId)
            .order('created_at', { ascending: true }),
        ]);
        if (uRes.error) throw uRes.error;
        if (bRes.error) throw bRes.error;
        if (lRes.error) throw lRes.error;
        if (bgRes.error) throw bgRes.error;

        const ledgerRows = lRes.data || [];
        await cacheLedgerSnapshot(propertyId, ledgerRows);
        const mergedLedger = await getCachedLedger(propertyId);

        setUnits(uRes.data || []);
        setBookings(bRes.data || []);
        setBookingPayments(bpRes.error ? [] : bpRes.data || []);
        setLedger(mergedLedger.length > 0 ? mergedLedger : ledgerRows);
        setBudgets(bgRes.data || []);

        const membersList = mRes.error ? [] : mRes.data || [];
        setPropertyMembers(membersList);

        const userIds = [
          ...new Set([
            ...membersList.map((m) => m.user_id).filter(Boolean),
            ...ledgerRows.map((e) => e.created_by).filter(Boolean),
          ]),
        ];
        if (userIds.length > 0) {
          const profRes = await supabase
            .from('profiles')
            .select('id, email, full_name, phone')
            .in('id', userIds);
          if (!profRes.error && profRes.data) {
            const nextMap = {};
            profRes.data.forEach((pr) => {
              nextMap[pr.id] = pr;
            });
            setProfilesMap((prev) => ({ ...prev, ...nextMap }));
            if (session?.user?.id && nextMap[session.user.id]) {
              setProfileFullName(nextMap[session.user.id].full_name || '');
              setProfilePhone(nextMap[session.user.id].phone || '');
            }
          }
        }
      } catch (err) {
        if (cachedRows.length === 0) {
          showToast(`Gagal memuat data: ${err.message}`, 'error');
        }
      } finally {
        await refreshPendingQueueCount(propertyId);
        setLoading(false);
      }
    },
    [session?.user?.id, refreshPendingQueueCount, showToast]
  );

  useEffect(() => {
    if (!isOffline && selectedPropertyId && session?.user?.id) {
      loadPropertyData(selectedPropertyId);
    }
  }, [isOffline, selectedPropertyId, session?.user?.id, loadPropertyData]);

  const currentProperty = useMemo(
    () => properties.find((p) => p.id === selectedPropertyId) || null,
    [properties, selectedPropertyId]
  );

  const handleRetryConflictItem = async (item) => {
    if (!item || syncingQueue) return;
    await retryConflictLedgerEntry(item.queue_id);
    await refreshPendingQueueCount(currentProperty?.id || '');
    if (typeof navigator !== 'undefined' && navigator.onLine && currentProperty?.id) {
      await loadPropertyData(currentProperty.id);
    } else {
      showToast('Item konflik dikembalikan ke antrean pending.');
    }
  };

  const handleDiscardConflictItem = async (item) => {
    if (!item || syncingQueue) return;
    const label = item.payload?.notes || item.payload?.category || item.queue_id;
    const ok = window.confirm(
      `Buang transaksi konflik "${label}" (${formatRupiah(item.payload?.amount || 0)}) dari antrean lokal?`
    );
    if (!ok) return;
    await discardConflictLedgerEntry(item);
    if (currentProperty?.id) {
      const merged = await getCachedLedger(currentProperty.id);
      setLedger(merged);
    }
    await refreshPendingQueueCount(currentProperty?.id || '');
    showToast('Item konflik dibuang dari antrean lokal.');
  };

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

  const openPaymentModal = (b) => {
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
  };

  const handleSaveBookingPayment = async (e) => {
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
        (isDeposit ? 'Deposit' : effectiveKind === 'payout' ? 'Payout Airbnb / OTA' : 'Pembayaran Sewa');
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
      showToast(`Gagal mencatat pembayaran: ${err.message}`, 'error');
    } finally {
      setSavingPayment(false);
    }
  };

  const applyCheckoutStatusUpdate = async (bookingId, nextStatus = 'checked_out') => {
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
  };

  const openCheckoutDepositModal = (b) => {
    const depAmt = Number(b.deposit_amount || 0);
    setGuestModalType(null);
    setCheckoutDepositBooking(b);
    setCheckoutDepositForm({
      action: 'full_refund',
      refundAmount: depAmt > 0 ? formatThousandsId(depAmt) : '0',
      deductionAmount: '',
      deductionCategory: 'maintenance',
      notes: '',
    });
  };

  const handleConfirmCheckoutDeposit = async (e) => {
    e.preventDefault();
    if (!checkoutDepositBooking || !currentProperty || !session?.user?.id) return;
    const b = checkoutDepositBooking;
    const depAmt = Number(b.deposit_amount || 0);
    const today = getLocalTodayIso();
    const action = checkoutDepositForm.action;

    const deductionInput = parseDigitsToNumber(checkoutDepositForm.deductionAmount);
    const autoRefund = Math.max(0, depAmt - deductionInput);

    if (action === 'partial_refund') {
      if (!(deductionInput > 0) || deductionInput > depAmt) {
        return showToast(
          `Potongan kerusakan harus antara Rp 1 dan ${formatRupiah(depAmt)}.`,
          'error'
        );
      }
    }

    setSavingCheckoutDeposit(true);
    try {
      let nextDepositStatus = b.deposit_status || 'unpaid';
      const customNote = checkoutDepositForm.notes.trim();

      if (action === 'full_refund') {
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
      } else if (action === 'partial_refund') {
        if (autoRefund > 0) {
          const { data: refundLedger, error: lErr } = await supabase
            .from('ledger_entries')
            .insert({
              property_id: currentProperty.id,
              unit_id: b.unit_id || null,
              booking_id: b.id,
              entry_type: 'deposit_refund',
              category: 'deposit_refund',
              amount: autoRefund,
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
            amount: autoRefund,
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
            category: checkoutDepositForm.deductionCategory || 'maintenance',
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
        nextDepositStatus = 'partially_refunded';
      } else if (action === 'forfeit') {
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
      showToast(`Gagal memproses deposit check-out: ${err.message}`, 'error');
    } finally {
      setSavingCheckoutDeposit(false);
    }
  };

  const handleManualRefresh = useCallback(async () => {
    if (!session?.user?.id || isRefreshing) return;
    setIsRefreshing(true);
    try {
      if (typeof navigator !== 'undefined' && navigator.onLine) {
        await loadBase(session.user.id);
      }
      if (selectedPropertyId) {
        await loadPropertyData(selectedPropertyId);
      }
      showToast(isOffline ? 'Menampilkan data cache lokal.' : 'Data diperbarui.');
    } finally {
      setIsRefreshing(false);
      setPullDistance(0);
    }
  }, [session?.user?.id, isRefreshing, isOffline, loadBase, selectedPropertyId, loadPropertyData, showToast]);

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
    if (session?.user?.id) {
      loadOwnProfile(session.user.id, session.user.email || '');
      loadBase(session.user.id);
    } else {
      setMemberships([]);
      setProperties([]);
      setSelectedPropertyId('');
      setProfileFullName('');
      setProfilePhone('');
      setAccountPageOpen(false);
    }
  }, [session?.user?.id, session?.user?.email, loadOwnProfile, loadBase]);

  useEffect(() => {
    if (selectedPropertyId) {
      setEditingPropId(null);
      setEditingUnitId(null);
      setEditingEntry(null);
      setEditingBooking(null);
      setCheckoutDepositBooking(null);
      setPayingBooking(null);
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
      loadPropertyData(selectedPropertyId);
    }
  }, [selectedPropertyId, loadPropertyData]);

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
  }, [units]);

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
  const canManageBudget = isOwner || (isManager && Boolean(currentMember?.can_manage_ledger));
  const canEditBookings = isOwner || isManager;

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
  }, [isKostProperty, selectedBookingUnit?.id, selectedBookingUnit?.base_rate, bookingForm.billingMonths]);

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
  }, [payableTeamMembers]);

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

  const openTopUpForMember = (userId = '') => {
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

  const openEditBookingModal = (b) => {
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
  };

  const handleSaveEditedBooking = async (e) => {
    e.preventDefault();
    if (!editingBooking || !canEditBookings) return;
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
      showToast(`Gagal memperbarui reservasi: ${err.message}`, 'error');
    } finally {
      setSavingBooking(false);
    }
  };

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

  const openEditEntryModal = (entry) => {
    if (entry._sync_status === 'pending') {
      return showToast('Transaksi Pending Sync belum bisa diedit. Gunakan tombol Buang lalu catat ulang.', 'error');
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
  };

  const handleSaveEditedEntry = async (e) => {
    e.preventDefault();
    if (!editingEntry || !session?.user?.id) return;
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
      showToast(`Gagal mengedit transaksi: ${err.message}`, 'error');
    } finally {
      setSavingEntry(false);
    }
  };

  const handleDiscardPendingEntry = async (entry) => {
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
  };

  const handleDeleteLedgerEntry = async (entry) => {
    if (entry._sync_status === 'pending') {
      await handleDiscardPendingEntry(entry);
      return;
    }
    if (!session?.user?.id || entry.created_by !== session.user.id) {
      return showToast('Hanya pembuat transaksi yang bisa menghapus.', 'error');
    }
    if (isOlderThanOneMonth(entry)) {
      return showToast('Transaksi lebih dari 1 bulan sudah tutup buku dan tidak bisa dihapus.', 'error');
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
      showToast(`Gagal menghapus transaksi: ${err.message}`, 'error');
    }
  };

  const handleSaveEditedTopUp = async (budgetRow, patch) => {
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
      showToast(`Gagal memperbarui top-up: ${err.message}`, 'error');
    }
  };

  const handleDeleteTopUp = async (budgetRow) => {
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
      showToast(`Gagal menghapus top-up: ${err.message}`, 'error');
    }
  };

  const handleCopyUuid = async () => {
    const uid = session?.user?.id;
    if (!uid) return;
    try {
      await navigator.clipboard.writeText(uid);
      showToast('UUID akun berhasil disalin.');
    } catch {
      showToast('Gagal menyalin UUID.', 'error');
    }
  };

  const handleSaveProfile = async (e) => {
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
  };

  const handleUpdateEmail = async (e) => {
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
  };

  const handleUpdatePassword = async (e) => {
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
  };

  const handleForgotPassword = async (e) => {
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
  };

  const handleCompleteRecoveryPassword = async (e) => {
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
  };

  const handleAuth = async (e) => {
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
  };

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
        writeSavedPropertyId('');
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

  const handleCreateBooking = async (e) => {
    e.preventDefault();
    if (savingNewBooking) return;
    if (!currentProperty || !bookingForm.guestName.trim() || !bookingForm.checkIn || !bookingForm.checkOut) {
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
        ? new Date(checkInDate.setMonth(checkInDate.getMonth() + months)).toISOString().slice(0, 10)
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

      autoFilledTotalRef.current = '';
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
      showToast(err.message, 'error');
    } finally {
      setSavingNewBooking(false);
    }
  };

  const handleUpdateBookingStatus = async (bookingId, nextStatus) => {
    if (!canEditBookings) return showToast('Hanya owner/manager yang bisa mengubah status.', 'error');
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
      showToast(err.message, 'error');
    }
  };

  const submitHybridLedgerExpense = async (payload, successOnlineMsg, successOfflineMsg) => {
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
  };

  const handleStaffExpense = async (e) => {
    e.preventDefault();
    const amount = parseDigitsToNumber(staffExpForm.amount);
    if (!currentProperty || !session?.user?.id || !(amount > 0)) return;
    const currentTodayIso = getLocalTodayIso();
    const payload = {
      property_id: currentProperty.id,
      budget_id: activeStaffBudget?.id || null,
      entry_type: 'expense',
      category: staffExpForm.category,
      amount,
      entry_date: currentTodayIso,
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
      showToast(err.message, 'error');
    }
  };

  const handleOperationalExpense = async (e) => {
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
      showToast(`Gagal mencatat pengeluaran: ${err.message}`, 'error');
    }
  };

  const handleRecordSalary = async (e) => {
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
      showToast(`Gagal mencatat gaji: ${err.message}`, 'error');
    }
  };

  const handleTopUp = async (e) => {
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
      showToast(err.message, 'error');
    }
  };

  const handleAddOrUpdateMember = async (e) => {
    e.preventDefault();
    if (!currentProperty || !memberUserId.trim()) return;
    const cleanId = memberUserId.trim();
    if (cleanId === session?.user?.id && memberRole !== 'owner') {
      return showToast('Akun owner tidak bisa diubah menjadi staff/manager.', 'error');
    }
    const isOwnerRole = memberRole === 'owner';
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
      loadPropertyData(currentProperty.id);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleToggleMemberField = async (member, patch) => {
    try {
      const { error } = await supabase
        .from('property_members')
        .update(patch)
        .eq('id', member.id)
        .eq('property_id', currentProperty.id);
      if (error) throw error;
      showToast('Otorisasi anggota diperbarui.');
      loadPropertyData(currentProperty.id);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleRemoveMember = async (member) => {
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
      loadPropertyData(currentProperty.id);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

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
          onSubmit={handleCompleteRecoveryPassword}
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

  if (!session) {
    return (
      <div className="min-h-[100dvh] overflow-x-hidden bg-slate-50 sm:bg-slate-200/70 flex items-center justify-center p-4 safe-top safe-bottom font-sans text-slate-900">
        <form
          onSubmit={authMode === 'forgot' ? handleForgotPassword : handleAuth}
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
              {authMode === 'login'
                ? 'Belum punya akun? Daftar'
                : 'Sudah punya akun? Masuk'}
            </button>
          </div>
        </form>
      </div>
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

  const revenueChartCard = (
    <div
      onTouchStart={handleEarningTouchStart}
      onTouchMove={handleEarningTouchMove}
      onTouchEnd={handleEarningTouchEnd}
      className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-3 touch-pan-y overscroll-x-contain select-none"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-[15px] font-bold text-slate-800">Earning vs Expense</h2>
          {activeEarningSummary.label && (
            <button
              type="button"
              onClick={() => setSelectedRevenueMonthKey(null)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold"
              title="Kembali ke bulan ini"
            >
              <span>{activeEarningSummary.label}</span>
              <Icons.X size={11} />
            </button>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => commitEarningStep(-1)}
            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
            title="Geser bulan sebelumnya"
          >
            <Icons.ChevronLeft size={16} />
          </button>
          <button
            type="button"
            onClick={() => commitEarningStep(1)}
            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
            title="Geser bulan berikutnya"
          >
            <Icons.ChevronRight size={16} />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[11px] text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
          <span>Paid:</span>
          <strong className="text-slate-900 tabular-nums">
            {displayMoney(activeEarningSummary.paid)}
          </strong>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-emerald-200" />
          <span>Upcoming:</span>
          <strong className="text-slate-900 tabular-nums">
            {displayMoney(activeEarningSummary.upcoming)}
          </strong>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" />
          <span>Expense:</span>
          <strong className="text-rose-700 tabular-nums">
            {displayMoney(activeEarningSummary.expense)}
          </strong>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span>Balance:</span>
          <strong
            className={`tabular-nums ${
              activeEarningSummary.balance >= 0 ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {activeEarningSummary.balance > 0 ? '+' : ''}
            {displayMoney(activeEarningSummary.balance)}
          </strong>
        </span>
        {(revenueChartOffset !== 0 || selectedRevenueMonthKey) && (
          <button
            type="button"
            onClick={() => {
              setRevenueChartOffset(0);
              setSelectedRevenueMonthKey(null);
            }}
            className="ml-auto text-[11px] font-semibold text-amber-700 hover:underline"
          >
            Bulan ini
          </button>
        )}
      </div>

      <div ref={earningContainerRef} className="pt-3 overflow-hidden border-b border-slate-100">
        <div
          ref={earningTrackRef}
          style={{
            width: '140%',
            willChange: 'transform',
          }}
          className="flex items-end h-48 pb-2"
        >
          {revenueChartData.months.map((m) => {
            const earningTotal = m.paid + m.upcoming;
            const earningPct = Math.round((earningTotal / revenueChartData.maxTotal) * 100);
            const expensePct = Math.round((m.expense / revenueChartData.maxTotal) * 100);
            const paidPct = earningTotal > 0 ? (m.paid / earningTotal) * 100 : 0;
            const upcomingPct = earningTotal > 0 ? (m.upcoming / earningTotal) * 100 : 0;
            const isSelected = activeChartMonthKey === m.key;

            return (
              <button
                key={m.key}
                type="button"
                onClick={() => {
                  if (earningSwipeRef.current.swiped) {
                    earningSwipeRef.current.swiped = false;
                    return;
                  }
                  setSelectedRevenueMonthKey((prev) => (prev === m.key ? null : m.key));
                }}
                style={{ width: '14.285714%' }}
                className={`shrink-0 flex flex-col items-center justify-end h-full gap-1 min-w-0 rounded-xl px-0.5 py-1.5 transition ${
                  isSelected
                    ? 'bg-emerald-50/70 ring-1 ring-inset ring-emerald-400/50'
                    : 'hover:bg-slate-50'
                }`}
                title={`Lihat balance ${m.label} ${m.yearShort}`}
              >
                <div className="flex flex-col items-center leading-tight w-full">
                  <span className="text-[9px] font-bold text-emerald-700 tabular-nums truncate w-full text-center">
                    {earningTotal > 0 ? (hideAmounts ? '•••' : formatCompactRp(earningTotal)) : '-'}
                  </span>
                  <span className="text-[9px] font-bold text-rose-600 tabular-nums truncate w-full text-center">
                    {m.expense > 0 ? (hideAmounts ? '-•••' : `-${formatCompactRp(m.expense)}`) : '-'}
                  </span>
                </div>

                <div className="w-full flex-1 flex items-end justify-center gap-1 min-h-[76px] px-0.5">
                  <div
                    style={{ height: earningTotal > 0 ? `${Math.max(8, earningPct)}%` : '3px' }}
                    className="w-3 sm:w-3.5 rounded-t-md overflow-hidden flex flex-col-reverse bg-slate-100"
                  >
                    {m.paid > 0 && (
                      <div style={{ height: `${paidPct}%` }} className="w-full bg-emerald-500" />
                    )}
                    {m.upcoming > 0 && (
                      <div style={{ height: `${upcomingPct}%` }} className="w-full bg-emerald-200" />
                    )}
                  </div>
                  <div
                    style={{ height: m.expense > 0 ? `${Math.max(8, expensePct)}%` : '3px' }}
                    className="w-3 sm:w-3.5 rounded-t-md overflow-hidden flex flex-col-reverse bg-slate-100"
                  >
                    {m.expense > 0 && <div className="w-full h-full bg-rose-500" />}
                  </div>
                </div>

                <div
                  className={`text-[11px] leading-none font-bold truncate ${
                    isSelected
                      ? 'text-emerald-700 underline underline-offset-2'
                      : m.isCurrent
                        ? 'text-slate-900'
                        : 'text-slate-400'
                  }`}
                >
                  {m.label} {m.yearShort}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );

  const scheduleCalendarContent = (
    <div className="space-y-4">
      <div
        ref={calContainerRef}
        onTouchStart={handleCalendarTouchStart}
        onTouchMove={handleCalendarTouchMove}
        onTouchEnd={handleCalendarTouchEnd}
        className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-3.5 space-y-3 touch-pan-y overscroll-x-contain select-none overflow-hidden"
      >
        {isKostProperty && units.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setCalendarUnitFilter('all')}
              className={`px-3 py-1.5 rounded-full text-[13px] font-bold whitespace-nowrap ${
                calendarUnitFilter === 'all' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              Semua kamar
            </button>
            {units.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => setCalendarUnitFilter(u.id)}
                className={`px-3 py-1.5 rounded-full text-[13px] font-bold whitespace-nowrap ${
                  calendarUnitFilter === u.id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {u.name}
              </button>
            ))}
          </div>
        )}

        <div className="overflow-hidden">
          <div
            ref={calTrackRef}
            style={{
              transform: 'translate3d(-33.333333%, 0, 0)',
              willChange: 'transform',
            }}
            className="flex w-[300%]"
          >
            {[prevCalendarMeta, calendarMeta, nextCalendarMeta].map((meta, idx) => (
              <MonthGridPanel
                key={`${meta.year}-${meta.month}-${idx}`}
                meta={meta}
                filteredCalendarBookings={filteredCalendarBookings}
                selectedCalendarDate={selectedCalendarDate}
                onSelectDate={(iso) => setSelectedCalendarDate((prev) => (prev === iso ? '' : iso))}
                canEditBookings={canEditBookings}
                onEditBooking={openEditBookingModal}
                onPrevMonth={() => commitMonthStep(-1)}
                onNextMonth={() => commitMonthStep(1)}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h3 className="text-[15px] font-bold text-slate-800 capitalize truncate">
              Daftar Reservasi {calendarMeta.label}
            </h3>
            {selectedCalendarDate && (
              <button
                type="button"
                onClick={() => setSelectedCalendarDate('')}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-900 text-white text-[11px] font-bold shrink-0"
              >
                <span>Tgl {selectedCalendarDate.slice(-2)}</span>
                <Icons.X size={12} />
              </button>
            )}
          </div>
          <span className="text-[13px] text-slate-400 shrink-0">{displayedMonthBookings.length} data</span>
        </div>

        {displayedMonthBookings.length === 0 ? (
          <p className="text-[15px] text-slate-400 py-4 text-center">
            {selectedCalendarDate
              ? 'Tidak ada reservasi yang menyentuh tanggal ini.'
              : 'Belum ada reservasi pada bulan ini.'}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 text-[15px]">
            {displayedMonthBookings.map((b) => renderBookingRow(b, false))}
          </ul>
        )}
      </div>
    </div>
  );

  const recentLedgerCard = (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-bold text-slate-800">Transaksi Terakhir</h2>
          <p className="text-[11px] text-slate-400">
            Bulan {activeChartMonthLabel} • {groupedRecentByCategory.totalCount} transaksi
          </p>
        </div>
        <button
          type="button"
          onClick={() => handleSelectTab('history')}
          className="text-[13px] font-semibold text-amber-700 hover:underline shrink-0"
        >
          Lihat semua →
        </button>
      </div>

      {groupedRecentByCategory.groups.length === 0 ? (
        <div className="py-5 text-center space-y-1.5">
          <p className="text-[14px] text-slate-400">
            Belum ada transaksi pada bulan {activeChartMonthLabel}.
          </p>
          <button
            type="button"
            onClick={() => handleSelectTab('history')}
            className="text-[12px] font-semibold text-amber-700 hover:underline"
          >
            Buka Riwayat bulan lainnya →
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {groupedRecentByCategory.groups.map((group) => {
            const pct = Math.max(
              6,
              Math.round((group.total / groupedRecentByCategory.maxTotal) * 100)
            );
            return (
              <div
                key={group.key}
                className={`rounded-2xl border p-3 space-y-2 ${group.theme.cardBg}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${group.theme.dot}`} />
                    <span
                      className={`text-[11px] font-bold uppercase px-2 py-0.5 rounded-full border shrink-0 ${group.theme.badge}`}
                    >
                      {group.theme.label}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500 shrink-0">
                      {group.items.length}x
                    </span>
                  </div>
                  <div className={`text-[14px] font-extrabold tabular-nums shrink-0 ${group.theme.amount}`}>
                    {group.isIncome ? '+' : '-'}
                    {displayMoney(group.total)}
                  </div>
                </div>

                <div className="h-1.5 w-full rounded-full bg-white/80 overflow-hidden">
                  <div
                    style={{ width: `${pct}%` }}
                    className={`h-full rounded-full transition-all duration-300 ${group.theme.bar}`}
                  />
                </div>

                <ul className="divide-y divide-slate-200/60">
                  {group.items.map((e) => (
                    <li
                      key={e.id}
                      className="py-1.5 first:pt-0.5 last:pb-0 flex items-center justify-between gap-2 text-[12px]"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-800 truncate flex items-center gap-1.5">
                          <span className="truncate">{e.notes || group.theme.label}</span>
                          {e._sync_status === 'pending' && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-bold shrink-0">
                              Pending Sync
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {formatDate(e.entry_date)} • {getMemberLabel(e.created_by)}
                        </div>
                      </div>
                      <span
                        className={`font-bold tabular-nums shrink-0 ${
                          group.isIncome ? 'text-emerald-700' : 'text-slate-700'
                        }`}
                      >
                        {displayMoney(e.amount)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  const visibleHistoryCategories = showAllHistoryCategories
    ? historyCategoryChartData.items
    : historyCategoryChartData.items.slice(0, 6);

  const historyTabContent = (
    <div className="space-y-3.5">
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-[14px] font-bold text-slate-800">Ringkasan Anggota</h2>
            <p className="text-[11px] text-slate-400">
              {historyPeriod === 'month'
                ? `Bulan ${currentMonthLabel}`
                : historyPeriod === 'ytd'
                  ? `Tahun ${currentYear} (YTD)`
                  : 'Semua waktu'}{' '}
              • {periodScopedLedger.length} transaksi
            </p>
          </div>
          <div className="flex items-center bg-slate-100 p-0.5 rounded-xl shrink-0">
            {[
              { id: 'month', label: 'Bulan' },
              { id: 'ytd', label: 'YTD' },
              { id: 'all', label: 'All' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setHistoryPeriod(p.id);
                  setHistoryCategoryFilter(null);
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                  historyPeriod === p.id
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {memberHistorySummary.length === 0 ? (
          <p className="text-[13px] text-slate-400 text-center py-2">
            Belum ada transaksi pada periode ini.
          </p>
        ) : (
          <div className="space-y-1.5">
            {memberHistorySummary.map((m) => {
              const active = historyMemberFilter === m.userId;
              return (
                <button
                  key={m.userId}
                  type="button"
                  onClick={() => {
                    setHistoryMemberFilter((prev) => (prev === m.userId ? 'all' : m.userId));
                    setHistoryCategoryFilter(null);
                  }}
                  className={`w-full text-left rounded-xl border px-3 py-2 flex items-center justify-between gap-2 transition ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50/70 border-slate-200/70 hover:bg-slate-100/80 text-slate-900'
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[13px] font-bold truncate">{m.label}</span>
                      <span
                        className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full border shrink-0 ${
                          active
                            ? 'bg-white/15 text-white border-white/25'
                            : getRoleBadgeStyle(m.role)
                        }`}
                      >
                        {m.role}
                      </span>
                    </div>
                    <div
                      className={`text-[11px] truncate ${
                        active ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {m.count} transaksi • {m.topCategories.join(', ')}
                    </div>
                  </div>
                  <div className="text-right shrink-0 space-y-0.5 text-[11px] tabular-nums font-bold">
                    {m.income > 0 && (
                      <div className={active ? 'text-emerald-300' : 'text-emerald-600'}>
                        +{displayCompactMoney(m.income)}
                      </div>
                    )}
                    {m.expense > 0 && (
                      <div className={active ? 'text-rose-300' : 'text-rose-600'}>
                        -{displayCompactMoney(m.expense)}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {historyMemberFilter !== 'all' && (
          <div className="flex items-center justify-between pt-1 text-[11px]">
            <span className="text-slate-500">
              Filter aktif: <strong className="text-slate-800">{getMemberLabel(historyMemberFilter)}</strong>
            </span>
            <button
              type="button"
              onClick={() => {
                setHistoryMemberFilter('all');
                setHistoryCategoryFilter(null);
              }}
              className="font-bold text-amber-700 hover:underline"
            >
              Reset
            </button>
          </div>
        )}
      </div>

      {!isStaff && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {[
              { id: 'all', label: 'Semua' },
              { id: 'income', label: 'Masuk' },
              { id: 'expense', label: 'Keluar' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setHistoryFilter(f.id);
                  setHistoryCategoryFilter(null);
                }}
                className={`px-3.5 py-1.5 rounded-full text-[13px] font-bold transition ${
                  historyFilter === f.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <span className="text-[13px] text-slate-400 tabular-nums">
            {groupedHistory.shownCount}/{filteredLedger.length}
          </span>
        </div>
      )}

      {historyCategoryChartData.items.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-[14px] font-bold text-slate-800">Grafik per Kategori</h3>
              <p className="text-[11px] text-slate-400">
                Ketuk batang untuk melihat transaksi kategori
              </p>
            </div>
            {historyCategoryFilter && (
              <button
                type="button"
                onClick={() => setHistoryCategoryFilter(null)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-900 text-white text-[11px] font-bold shrink-0"
              >
                <span>Reset</span>
                <Icons.X size={11} />
              </button>
            )}
          </div>

          <div className="space-y-1.5">
            {visibleHistoryCategories.map((cat) => {
              const active = historyCategoryFilter === cat.key;
              const pctOfMax = Math.max(
                4,
                Math.round((cat.total / historyCategoryChartData.maxTotal) * 100)
              );
              const pctOfGrand =
                historyCategoryChartData.grandTotal > 0
                  ? Math.round((cat.total / historyCategoryChartData.grandTotal) * 100)
                  : 0;

              return (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() =>
                    setHistoryCategoryFilter((prev) => (prev === cat.key ? null : cat.key))
                  }
                  className={`w-full text-left rounded-xl border px-3 py-2 space-y-1.5 transition ${
                    active
                      ? `${cat.theme.cardBg} ring-2 ring-slate-900/15 border-slate-400`
                      : 'bg-slate-50/60 border-slate-200/70 hover:bg-slate-100/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[12px]">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${cat.theme.dot}`} />
                      <span className="font-bold text-slate-900 truncate">
                        {cat.theme.label}
                      </span>
                      <span className="text-[10px] font-semibold text-slate-500 shrink-0">
                        {cat.count}x • {pctOfGrand}%
                      </span>
                    </div>
                    <span className={`font-bold tabular-nums shrink-0 ${cat.theme.amount}`}>
                      {cat.isIncome ? '+' : '-'}
                      {displayCompactMoney(cat.total)}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-white border border-slate-200/60 overflow-hidden">
                    <div
                      style={{ width: `${pctOfMax}%` }}
                      className={`h-full rounded-full transition-all duration-300 ${cat.theme.bar}`}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          {historyCategoryChartData.items.length > 6 && (
            <button
              type="button"
              onClick={() => setShowAllHistoryCategories((v) => !v)}
              className="w-full py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[12px] font-bold text-slate-700 transition"
            >
              {showAllHistoryCategories
                ? 'Tampilkan lebih ringkas'
                : `Lihat semua kategori (${historyCategoryChartData.items.length})`}
            </button>
          )}
        </div>
      )}

      {activeCategoryMeta && (
        <div
          className={`rounded-2xl border px-3.5 py-2.5 flex items-center justify-between gap-2 text-[12px] ${activeCategoryMeta.theme.cardBg}`}
        >
          <div className="min-w-0">
            <span className="text-slate-600">Menampilkan: </span>
            <strong className="text-slate-900">{activeCategoryMeta.theme.label}</strong>
            <span className="text-slate-500"> ({activeCategoryMeta.count} transaksi)</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className={`font-extrabold tabular-nums ${activeCategoryMeta.theme.amount}`}>
              {activeCategoryMeta.isIncome ? '+' : '-'}
              {displayMoney(activeCategoryMeta.total)}
            </span>
            <button
              type="button"
              onClick={() => setHistoryCategoryFilter(null)}
              className="p-1 rounded-lg bg-white/80 text-slate-600 hover:text-slate-900 border border-slate-200/70"
              title="Hapus filter kategori"
            >
              <Icons.X size={13} />
            </button>
          </div>
        </div>
      )}

      {groupedHistory.groups.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 text-center text-[15px] text-slate-400">
          Belum ada transaksi.
        </div>
      ) : (
        <div className="space-y-3">
          {groupedHistory.groups.map((group) => (
            <div
              key={group.key}
              className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden"
            >
              <div className="px-4 py-2 bg-slate-50/90 border-b border-slate-100 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  {group.label}
                </span>
                <span className="text-xs text-slate-400">{group.items.length} item</span>
              </div>

              <ul className="divide-y divide-slate-100 px-4 text-[15px]">
                {group.items.map((e) => {
                  const isIncome = e.entry_type === 'rent_in' || e.entry_type === 'deposit_in';
                  const categoryLabel = e.category || e.entry_type;
                  const isCreator = e.created_by === session.user.id;
                  const isPending = e._sync_status === 'pending';
                  const expired = isOlderThanOneMonth(e);
                  const editedText = getEditedLabel(e);

                  return (
                    <li key={e.id} className="py-3.5 space-y-1.5">
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`text-[11px] font-bold uppercase px-2 py-0.5 rounded-full border shrink-0 ${getCategoryBadgeStyle(
                                categoryLabel,
                                isIncome
                              )}`}
                            >
                              {categoryLabel}
                            </span>
                            {isPending && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold shrink-0">
                                Pending Sync
                              </span>
                            )}
                            <span className="text-xs text-slate-400 truncate">
                              {formatDate(e.entry_date)}
                            </span>
                          </div>
                          {e.notes && (
                            <div className="font-semibold text-slate-900 text-[14px] break-words">
                              {e.notes}
                            </div>
                          )}
                        </div>
                        <div
                          className={`font-bold tabular-nums shrink-0 ${
                            isIncome ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {isIncome ? '+' : '-'}
                          {displayMoney(e.amount)}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                        <div className="min-w-0 truncate">
                          <span>Oleh {getMemberLabel(e.created_by)}</span>
                          {editedText && <span className="text-amber-700"> • {editedText}</span>}
                        </div>

                        {isPending ? (
                          <button
                            type="button"
                            disabled={syncingQueue}
                            onClick={() => handleDiscardPendingEntry(e)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200/70 text-[11px] font-bold disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                            title="Buang transaksi Pending Sync dari antrean lokal"
                          >
                            <Icons.Trash2 size={13} />
                            <span>Buang</span>
                          </button>
                        ) : (
                          isCreator && (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => openEditEntryModal(e)}
                                className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                                title="Edit transaksi"
                              >
                                <Icons.Edit size={15} />
                              </button>
                              <button
                                type="button"
                                disabled={expired}
                                onClick={() => handleDeleteLedgerEntry(e)}
                                className="p-2 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 disabled:opacity-40 disabled:cursor-not-allowed"
                                title={
                                  expired
                                    ? 'Tutup buku (> 1 bulan), tidak bisa dihapus'
                                    : 'Hapus transaksi'
                                }
                              >
                                <Icons.Trash2 size={15} />
                              </button>
                            </div>
                          )
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}

          {groupedHistory.remainingCount > 0 && (
            <button
              type="button"
              onClick={() => setHistoryVisibleCount((prev) => prev + 20)}
              className="w-full py-3 rounded-2xl border border-slate-200 bg-white text-[14px] font-bold text-slate-700 hover:bg-slate-50 transition"
            >
              Muat lebih banyak ({groupedHistory.remainingCount} tersisa)
            </button>
          )}
        </div>
      )}
    </div>
  );

  const teamManageSectionContent = (
    <div className="space-y-3.5">
      {isOwner && (
        <form
          onSubmit={handleAddOrUpdateMember}
          className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-bold text-slate-800">Undang / Atur Anggota Tim</h2>
            <button
              type="button"
              onClick={() => setManageMode(null)}
              className="text-[13px] font-semibold text-slate-500 hover:text-slate-800"
            >
              Tutup
            </button>
          </div>
          <input
            required
            value={memberUserId}
            onChange={(e) => setMemberUserId(e.target.value)}
            placeholder="UUID user_id (dari Supabase Auth)"
            className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[13px]"
          />
          <select
            value={memberRole}
            onChange={(e) => {
              const nextRole = e.target.value;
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
            }}
            className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
          >
            <option value="staff">Staff (Operasional & Budget Pribadi)</option>
            <option value="manager">Manager (Koordinator)</option>
            <option value="owner">Owner (Akses Penuh)</option>
          </select>

          {memberRole !== 'owner' && (
            <div className="grid grid-cols-3 gap-2 text-[13px] text-slate-700">
              <label className="flex items-center gap-1.5 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                <input
                  type="checkbox"
                  checked={memberCanViewLedger}
                  onChange={(e) => setMemberCanViewLedger(e.target.checked)}
                />
                Lihat Kas
              </label>
              <label className="flex items-center gap-1.5 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                <input
                  type="checkbox"
                  checked={memberCanManageLedger}
                  onChange={(e) => setMemberCanManageLedger(e.target.checked)}
                />
                Kelola Kas
              </label>
              <label className="flex items-center gap-1.5 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                <input
                  type="checkbox"
                  checked={memberCanEditRates}
                  onChange={(e) => setMemberCanEditRates(e.target.checked)}
                />
                Ubah Tarif
              </label>
            </div>
          )}

          <button className="w-full bg-slate-900 text-white rounded-xl py-3 text-[15px] font-bold">
            Simpan Anggota & Otorisasi
          </button>
        </form>
      )}

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-2.5">
        <h2 className="text-[15px] font-bold text-slate-800">
          Daftar Anggota ({propertyMembers.length})
        </h2>
        <ul className="divide-y divide-slate-100 text-[15px] space-y-2.5">
          {propertyMembers.map((m) => (
            <li key={m.id} className="pt-3 first:pt-0 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 truncate">{getMemberLabel(m.user_id)}</div>
                  <div className="text-xs text-slate-500 uppercase">
                    {m.role} • {m.is_active ? 'Aktif' : 'Nonaktif'}
                  </div>
                </div>
                {isOwner && m.user_id !== session.user.id && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleMemberField(m, { is_active: !m.is_active })}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs"
                    >
                      {m.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveMember(m)}
                      className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 text-xs"
                    >
                      Hapus
                    </button>
                  </div>
                )}
              </div>

              {isOwner && m.role !== 'owner' && (
                <div className="flex flex-wrap gap-3 text-[13px] text-slate-600">
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={Boolean(m.can_view_ledger)}
                      onChange={(e) =>
                        handleToggleMemberField(m, { can_view_ledger: e.target.checked })
                      }
                    />
                    Lihat Kas
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={Boolean(m.can_manage_ledger)}
                      onChange={(e) =>
                        handleToggleMemberField(m, { can_manage_ledger: e.target.checked })
                      }
                    />
                    Kelola Kas
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={Boolean(m.can_edit_rates)}
                      onChange={(e) =>
                        handleToggleMemberField(m, { can_edit_rates: e.target.checked })
                      }
                    />
                    Ubah Tarif
                  </label>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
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

  const checkoutDepAmt = Number(checkoutDepositBooking?.deposit_amount || 0);
  const checkoutDeductionAmt = parseDigitsToNumber(checkoutDepositForm.deductionAmount);
  const checkoutAutoRefundAmt = Math.max(0, checkoutDepAmt - checkoutDeductionAmt);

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
                        supabase.auth.signOut();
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
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setAccountPageOpen(false);
                      selectProperty(p.id);
                    }}
                    className={`px-3.5 py-1.5 rounded-full text-[13px] font-semibold whitespace-nowrap transition ${
                      active
                        ? 'bg-slate-900 text-white shadow-sm'
                        : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {p.name}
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

          {conflictQueueItems.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 space-y-2.5">
              <div className="text-[13px] font-bold text-amber-900">
                {conflictQueueItems.length} transaksi gagal sync (conflict)
              </div>
              <ul className="space-y-2">
                {conflictQueueItems.map((item) => (
                  <li
                    key={item.queue_id}
                    className="bg-white rounded-xl border border-amber-200/80 p-2.5 flex items-center justify-between gap-2 text-[12px]"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">
                        {item.payload?.notes || item.payload?.category || 'Transaksi'} •{' '}
                        {formatRupiah(item.payload?.amount || 0)}
                      </div>
                      <div className="text-rose-700 truncate">
                        {item.last_error || 'Konflik sinkronisasi'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={syncingQueue}
                        onClick={() => handleRetryConflictItem(item)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white font-bold disabled:opacity-40"
                      >
                        Retry
                      </button>
                      <button
                        type="button"
                        disabled={syncingQueue}
                        onClick={() => handleDiscardConflictItem(item)}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 font-bold disabled:opacity-40"
                      >
                        Buang
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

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
              onCopyUuid={handleCopyUuid}
              profileFullName={profileFullName}
              setProfileFullName={setProfileFullName}
              profilePhone={profilePhone}
              setProfilePhone={setProfilePhone}
              savingProfile={savingProfile}
              onSaveProfile={handleSaveProfile}
              accountEmail={accountEmail}
              setAccountEmail={setAccountEmail}
              savingEmail={savingEmail}
              onUpdateEmail={handleUpdateEmail}
              newPassword={newPassword}
              setNewPassword={setNewPassword}
              confirmPassword={confirmPassword}
              setConfirmPassword={setConfirmPassword}
              savingPassword={savingPassword}
              onUpdatePassword={handleUpdatePassword}
            />
          )}

          {!accountPageOpen && !isStaff && manageMode === 'units' && (
            <div className="space-y-4">
              <form
                onSubmit={handleCreateProperty}
                className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-bold uppercase tracking-wide text-slate-600">
                    Tambah Properti Baru
                  </h2>
                  {properties.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setManageMode(null)}
                      className="text-[13px] font-semibold text-slate-500 hover:text-slate-800"
                    >
                      Tutup
                    </button>
                  )}
                </div>
                <div className="flex gap-2">
                  <input
                    value={propName}
                    onChange={(e) => setPropName(e.target.value)}
                    placeholder="Nama kost / vila"
                    className="flex-1 border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
                  />
                  <select
                    value={propType}
                    onChange={(e) => setPropType(e.target.value)}
                    className="border border-slate-200 bg-slate-50 rounded-xl px-3 py-3 text-[15px]"
                  >
                    <option value="kost">Kost</option>
                    <option value="villa">Vila</option>
                  </select>
                </div>
                <button className="w-full bg-slate-900 text-white rounded-xl py-3 text-[15px] font-bold">
                  Simpan Properti
                </button>
              </form>

              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-3">
                <h2 className="text-[15px] font-bold text-slate-800">
                  Daftar Properti ({properties.length})
                </h2>
                <ul className="divide-y divide-slate-100 text-[15px]">
                  {properties.map((p) => {
                    const isEditing = editingPropId === p.id;
                    const isSelected = p.id === selectedPropertyId;
                    return (
                      <li key={p.id} className="py-3 space-y-2">
                        {isEditing ? (
                          <div className="flex items-center gap-2">
                            <input
                              value={editingPropName}
                              onChange={(e) => setEditingPropName(e.target.value)}
                              className="flex-1 border border-slate-300 rounded-xl px-3 py-2 text-[15px]"
                            />
                            <button
                              type="button"
                              onClick={() => handleSavePropertyName(p.id)}
                              className="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-[13px] font-bold"
                            >
                              Simpan
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingPropId(null)}
                              className="px-3.5 py-2 rounded-xl border border-slate-200 text-slate-600 text-[13px]"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 truncate flex items-center gap-2">
                                <span className="truncate">{p.name}</span>
                                {isSelected && (
                                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-slate-900 text-white shrink-0">
                                    Aktif
                                  </span>
                                )}
                              </div>
                              <div className="text-[13px] text-slate-500">
                                {p.business_type === 'kost' ? 'Kost · Per Kamar' : 'Vila · Full Unit'}
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {!isSelected && (
                                <button
                                  type="button"
                                  onClick={() => selectProperty(p.id)}
                                  className="text-[13px] font-semibold text-amber-700 hover:text-amber-800 hover:underline px-1"
                                >
                                  Aktifkan
                                </button>
                              )}
                              {canEditProperty && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingPropId(p.id);
                                    setEditingPropName(p.name);
                                  }}
                                  className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                                  title="Ubah nama properti"
                                >
                                  <Icons.Edit size={15} />
                                </button>
                              )}
                              {isOwner && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteProperty(p)}
                                  className="p-2 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100"
                                  title="Hapus properti"
                                >
                                  <Icons.Trash2 size={15} />
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>

              {currentProperty && isKostProperty && (
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-[15px] font-bold text-slate-800">
                      Kelola Kamar Kost ({units.length})
                    </h2>
                    {!canEditUnits && (
                      <span className="text-xs text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full">
                        Baca saja
                      </span>
                    )}
                  </div>

                  {canEditUnits && (
                    <form onSubmit={handleAddRoom} className="space-y-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          required
                          value={newUnitName}
                          onChange={(e) => setNewUnitName(e.target.value)}
                          placeholder="Nama kamar (mis. Kamar 02)"
                          className="border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
                        />
                        <input
                          type="text"
                          inputMode="numeric"
                          value={newUnitRate}
                          onChange={(e) => setNewUnitRate(formatThousandsId(e.target.value))}
                          placeholder="Tarif / bulan"
                          className="border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px] tabular-nums"
                        />
                      </div>
                      <input
                        type="number"
                        min="1"
                        max="28"
                        value={newUnitBillingDay}
                        onChange={(e) => setNewUnitBillingDay(e.target.value)}
                        placeholder="Tanggal jatuh tempo (1-28)"
                        className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-3 text-[15px]"
                      />
                      <button className="w-full bg-amber-600 hover:bg-amber-700 text-white rounded-xl py-3 text-[15px] font-bold">
                        + Tambah Kamar
                      </button>
                    </form>
                  )}

                  {units.length === 0 ? (
                    <p className="text-[15px] text-slate-400">Belum ada kamar terdaftar.</p>
                  ) : (
                    <ul className="divide-y divide-slate-100 text-[15px]">
                      {units.map((u) => {
                        const isEditing = editingUnitId === u.id;
                        return (
                          <li key={u.id} className="py-2.5 space-y-2">
                            {isEditing ? (
                              <div className="space-y-2">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  <input
                                    value={editUnitName}
                                    onChange={(e) => setEditUnitName(e.target.value)}
                                    className="border border-slate-300 rounded-xl px-3 py-2 text-[15px]"
                                  />
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    value={editUnitRate}
                                    onChange={(e) =>
                                      setEditUnitRate(formatThousandsId(e.target.value))
                                    }
                                    className="border border-slate-300 rounded-xl px-3 py-2 text-[15px] tabular-nums"
                                  />
                                </div>
                                <input
                                  type="number"
                                  min="1"
                                  max="28"
                                  value={editUnitBillingDay}
                                  onChange={(e) => setEditUnitBillingDay(e.target.value)}
                                  placeholder="Jatuh tempo (1-28)"
                                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-[15px]"
                                />
                                <div className="flex gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handleSaveRoom(u.id)}
                                    className="px-3.5 py-2 rounded-lg bg-slate-900 text-white text-[13px] font-bold"
                                  >
                                    Simpan
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingUnitId(null)}
                                    className="px-3.5 py-2 rounded-lg border border-slate-200 text-slate-600 text-[13px]"
                                  >
                                    Batal
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-center justify-between gap-2">
                                <div>
                                  <div className="font-bold text-slate-900">{u.name}</div>
                                  <div className="text-[13px] text-slate-500">
                                    {formatRupiah(u.base_rate)}/bln
                                    {u.billing_day ? ` • Jatuh tempo tgl ${u.billing_day}` : ''}
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  {canEditUnits && (
                                    <button
                                      type="button"
                                      onClick={() => startEditRoom(u)}
                                      className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                                      title="Edit kamar"
                                    >
                                      <Icons.Edit size={15} />
                                    </button>
                                  )}
                                  {isOwner && (
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteRoom(u)}
                                      className="p-2 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100"
                                      title="Hapus kamar"
                                    >
                                      <Icons.Trash2 size={15} />
                                    </button>
                                  )}
                                </div>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}

          {!accountPageOpen && !isStaff && manageMode === 'team' && teamManageSectionContent}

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

              {activeTab === 'history' && historyTabContent}
              {activeTab === 'schedule' && scheduleCalendarContent}
            </>
          )}

          {!accountPageOpen && currentProperty && !isStaff && !manageMode && (
            <>
              {activeTab === 'overview' && (
                <>
                  <div className="bg-slate-900 text-white rounded-3xl p-5 shadow-lg space-y-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[12px] text-slate-300 truncate">
                          {activeCashCardData.label}
                        </div>
                        <div className="text-3xl font-extrabold tracking-tight mt-1 tabular-nums">
                          {cashCardPeriod !== 'all' && activeCashCardData.net > 0 ? '+' : ''}
                          {displayMoney(activeCashCardData.net)}
                        </div>
                      </div>
                      <div className="flex items-center bg-slate-800 p-0.5 rounded-xl shrink-0">
                        {[
                          { id: 'month', label: 'Bln' },
                          { id: 'ytd', label: 'YTD' },
                          { id: 'all', label: 'All' },
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setCashCardPeriod(opt.id)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                              cashCardPeriod === opt.id
                                ? 'bg-amber-400 text-slate-950 shadow-sm'
                                : 'text-slate-300 hover:text-white'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-800 grid grid-cols-2 gap-3 text-[13px]">
                      <div>
                        <div className="text-[11px] uppercase tracking-wider text-slate-300">
                          Pemasukan Kas
                        </div>
                        <div className="text-[15px] font-bold text-emerald-400 mt-0.5 tabular-nums">
                          ↗ {displayMoney(activeCashCardData.income)}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[11px] uppercase tracking-wider text-slate-300">
                          Pengeluaran
                        </div>
                        <div className="text-[15px] font-bold text-rose-400 mt-0.5 tabular-nums">
                          ↘ {displayMoney(activeCashCardData.expense)}
                        </div>
                      </div>
                    </div>

                    <div className="text-[11px] text-slate-300/90 truncate">
                      {activeCashCardData.compareText}
                    </div>

                    {heldDepositSummary.totalHeld > 0 && (
                      <div className="text-[11px] text-amber-200/90 truncate">
                        Deposit ditahan ({heldDepositSummary.count}):{' '}
                        <strong className="tabular-nums">
                          {displayMoney(heldDepositSummary.totalHeld)}
                        </strong>
                      </div>
                    )}

                    {receivablesSummary.totalPending > 0 && (
                      <div className="pt-3 border-t border-slate-800 grid grid-cols-2 gap-2 text-[12px]">
                        <div className="bg-slate-800/70 rounded-xl px-3 py-2">
                          <div className="text-slate-300">
                            Belum Lunas ({receivablesSummary.unpaidCount})
                          </div>
                          <div className="font-bold text-amber-300 mt-0.5 tabular-nums">
                            {displayMoney(receivablesSummary.unpaidAmount)}
                          </div>
                        </div>
                        <div className="bg-slate-800/70 rounded-xl px-3 py-2">
                          <div className="text-slate-300">
                            Menunggu Cair ({receivablesSummary.pendingPayoutCount})
                          </div>
                          <div className="font-bold text-sky-300 mt-0.5 tabular-nums">
                            {displayMoney(receivablesSummary.pendingPayoutAmount)}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {overdueBookings.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setGuestModalType('overdue')}
                      className="w-full text-left bg-amber-50 hover:bg-amber-100/80 border border-amber-200 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 transition"
                    >
                      <div className="min-w-0">
                        <div className="text-[13px] font-bold text-amber-900">
                          {overdueBookings.length} reservasi terlewat belum ditutup
                        </div>
                        <div className="text-[12px] text-amber-700 truncate">
                          Tap untuk selesaikan / tinjau
                        </div>
                      </div>
                      <span className="text-[12px] font-bold text-amber-900 shrink-0">
                        Tinjau →
                      </span>
                    </button>
                  )}

                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-3.5">
                      <div className="text-xs text-slate-500">
                        {isKostProperty ? 'Total Kamar' : 'Tipe Unit'}
                      </div>
                      <div className="text-base font-extrabold text-slate-900 mt-1 truncate">
                        {isKostProperty ? `${units.length} kamar` : 'Full Unit'}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setGuestModalType('checked_in')}
                      className="text-left bg-white rounded-2xl border border-slate-200/80 shadow-sm p-3.5 hover:border-emerald-300 active:scale-[0.99] transition"
                    >
                      <div className="flex items-start justify-between gap-1 text-xs text-slate-500">
                        <span>Sedang Menginap</span>
                        <Icons.ChevronRight size={13} className="text-slate-400 shrink-0 mt-0.5" />
                      </div>
                      <div className="text-xl font-extrabold text-emerald-600 mt-1">
                        {checkedInBookings.length}{' '}
                        <span className="text-xs font-normal text-slate-500">tamu</span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setGuestModalType('confirmed')}
                      className="text-left bg-white rounded-2xl border border-slate-200/80 shadow-sm p-3.5 hover:border-amber-300 active:scale-[0.99] transition"
                    >
                      <div className="flex items-start justify-between gap-1 text-xs text-slate-500">
                        <span>Akan Datang</span>
                        <Icons.ChevronRight size={13} className="text-slate-400 shrink-0 mt-0.5" />
                      </div>
                      <div className="text-xl font-extrabold text-amber-600 mt-1">
                        {upcomingBookings.length}{' '}
                        <span className="text-xs font-normal text-slate-500">tamu</span>
                      </div>
                    </button>
                  </div>

                  {revenueChartCard}
                  {recentLedgerCard}
                </>
              )}

              {activeTab === 'history' && historyTabContent}
              {activeTab === 'schedule' && scheduleCalendarContent}

              {activeTab === 'budget' && (
                <BudgetTab
                  canManageBudget={canManageBudget}
                  isOffline={isOffline}
                  displayMoney={displayMoney}
                  staffTopUpSummary={staffTopUpSummary}
                  showTopUpForm={showTopUpForm}
                  setShowTopUpForm={setShowTopUpForm}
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
                  title={isStaff ? 'Catat Pengeluaran' : 'Aksi Cepat'}
                  className="w-14 h-14 rounded-full bg-slate-900 hover:bg-slate-800 text-white shadow-lg flex items-center justify-center border-4 border-slate-50 active:scale-95 transition-transform shrink-0"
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

        {checkoutDepositBooking && (
          <div
            className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-3"
            onClick={() => setCheckoutDepositBooking(null)}
          >
            <form
              onSubmit={handleConfirmCheckoutDeposit}
              className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 p-4 space-y-3.5 safe-bottom"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[15px] font-bold text-slate-900">
                    Check-Out & Deposit
                  </h3>
                  <p className="text-xs text-slate-500">
                    {checkoutDepositBooking.guest_name} • Deposit ditahan{' '}
                    {formatRupiah(checkoutDepAmt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCheckoutDepositBooking(null)}
                  className="p-2 rounded-xl text-slate-500 hover:bg-slate-100"
                >
                  <Icons.X size={18} />
                </button>
              </div>

              <div className="space-y-2 text-[13px]">
                <label className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200">
                  <input
                    type="radio"
                    name="depositAction"
                    checked={checkoutDepositForm.action === 'full_refund'}
                    onChange={() =>
                      setCheckoutDepositForm((prev) => ({
                        ...prev,
                        action: 'full_refund',
                        deductionAmount: '',
                        refundAmount: formatThousandsId(checkoutDepAmt),
                      }))
                    }
                  />
                  <span>Kembalikan deposit penuh ({formatRupiah(checkoutDepAmt)})</span>
                </label>

                <label className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200">
                  <input
                    type="radio"
                    name="depositAction"
                    checked={checkoutDepositForm.action === 'partial_refund'}
                    onChange={() => {
                      const ded = parseDigitsToNumber(checkoutDepositForm.deductionAmount);
                      const safeDed = Math.min(ded, checkoutDepAmt);
                      setCheckoutDepositForm((prev) => ({
                        ...prev,
                        action: 'partial_refund',
                        deductionAmount: safeDed > 0 ? formatThousandsId(safeDed) : '',
                        refundAmount: formatThousandsId(Math.max(0, checkoutDepAmt - safeDed)),
                      }));
                    }}
                  />
                  <span>Potong sebagian (kerusakan / tagihan) & refund sisa</span>
                </label>

                <label className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200">
                  <input
                    type="radio"
                    name="depositAction"
                    checked={checkoutDepositForm.action === 'forfeit'}
                    onChange={() =>
                      setCheckoutDepositForm((prev) => ({
                        ...prev,
                        action: 'forfeit',
                        deductionAmount: '',
                        refundAmount: '0',
                      }))
                    }
                  />
                  <span>Deposit hangus (forfeited)</span>
                </label>
              </div>

              {checkoutDepositForm.action === 'partial_refund' && (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] font-semibold text-slate-500">
                        Potongan (expense)
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="0"
                        value={checkoutDepositForm.deductionAmount}
                        onChange={(e) => {
                          const rawDed = parseDigitsToNumber(e.target.value);
                          const clampedDed = Math.min(rawDed, checkoutDepAmt);
                          const autoRefund = Math.max(0, checkoutDepAmt - clampedDed);
                          setCheckoutDepositForm((prev) => ({
                            ...prev,
                            deductionAmount: clampedDed > 0 ? formatThousandsId(clampedDed) : '',
                            refundAmount: formatThousandsId(autoRefund),
                          }));
                        }}
                        className="w-full border border-slate-200 bg-white rounded-xl px-3 py-2 text-[14px] tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-slate-500">
                        Refund ke tamu (otomatis)
                      </label>
                      <input
                        type="text"
                        readOnly
                        tabIndex={-1}
                        value={formatThousandsId(checkoutAutoRefundAmt)}
                        className="w-full border border-slate-200 bg-slate-100 text-slate-600 rounded-xl px-3 py-2 text-[14px] tabular-nums cursor-not-allowed"
                      />
                    </div>
                  </div>
                  <select
                    value={checkoutDepositForm.deductionCategory}
                    onChange={(e) =>
                      setCheckoutDepositForm((prev) => ({
                        ...prev,
                        deductionCategory: e.target.value,
                      }))
                    }
                    className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3 py-2 text-[14px]"
                  >
                    <option value="maintenance">Maintenance / Perbaikan</option>
                    <option value="cleaning">Cleaning</option>
                    <option value="lainnya">Lainnya</option>
                  </select>
                </div>
              )}

              <input
                value={checkoutDepositForm.notes}
                onChange={(e) =>
                  setCheckoutDepositForm((prev) => ({ ...prev, notes: e.target.value }))
                }
                placeholder="Catatan (opsional)"
                className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3 py-2.5 text-[14px]"
              />

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setCheckoutDepositBooking(null)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 text-[14px] font-bold text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingCheckoutDeposit}
                  className="flex-1 py-2.5 rounded-xl bg-slate-900 text-white text-[14px] font-bold disabled:opacity-60"
                >
                  {savingCheckoutDeposit ? 'Menyimpan...' : 'Simpan Check-Out'}
                </button>
              </div>
            </form>
          </div>
        )}

        {guestModalType && (
          <div
            className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-3"
            onClick={() => setGuestModalType(null)}
          >
            <div
              className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 max-h-[75dvh] flex flex-col overflow-hidden safe-bottom"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[15px] font-bold text-slate-900">
                    {guestModalType === 'checked_in'
                      ? 'Sedang Menginap'
                      : guestModalType === 'confirmed'
                        ? 'Akan Datang'
                        : 'Reservasi Terlewat'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {currentProperty?.name} • {modalBookings.length} tamu
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setGuestModalType(null)}
                  className="p-2 rounded-xl text-slate-500 hover:bg-slate-100"
                >
                  <Icons.X size={18} />
                </button>
              </div>

              <div className="p-4 overflow-y-auto flex-1">
                {modalBookings.length === 0 ? (
                  <p className="text-[14px] text-slate-400 text-center py-6">
                    {guestModalType === 'checked_in'
                      ? 'Belum ada tamu yang sedang menginap.'
                      : guestModalType === 'confirmed'
                        ? 'Belum ada reservasi yang akan datang.'
                        : 'Tidak ada reservasi terlewat yang belum ditutup.'}
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 text-[14px]">
                    {modalBookings.map((b) =>
                      renderBookingRow(b, true, guestModalType === 'overdue')
                    )}
                  </ul>
                )}
              </div>

              <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between gap-2 bg-slate-50/70">
                <button
                  type="button"
                  onClick={() => setGuestModalType(null)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-[13px] font-bold text-slate-700"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setGuestModalType(null);
                    handleSelectTab('schedule');
                  }}
                  className="px-4 py-2.5 rounded-xl bg-slate-900 text-white text-[13px] font-bold"
                >
                  Buka Jadwal Lengkap
                </button>
              </div>
            </div>
          </div>
        )}

        <BookingPaymentModal
          booking={payingBooking}
          onClose={() => setPayingBooking(null)}
          payments={payingSummary.list}
          totalPaid={payingSummary.paidRent}
          remaining={payingSummary.remaining}
          form={paymentForm}
          setForm={setPaymentForm}
          onSubmit={handleSaveBookingPayment}
          saving={savingPayment}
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
          onSubmit={handleSaveEditedBooking}
          saving={savingBooking}
        />

        <LedgerEntryEditModal
          entry={editingEntry}
          onClose={() => setEditingEntry(null)}
          form={editEntryForm}
          setForm={setEditEntryForm}
          onSubmit={handleSaveEditedEntry}
          saving={savingEntry}
        />

        <QuickActionModal
          open={showQuickModal && Boolean(currentProperty)}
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
          onSubmitBooking={handleCreateBooking}
          savingBooking={savingNewBooking}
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
