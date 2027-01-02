import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import {
  cacheLedgerSnapshot,
  discardConflictLedgerEntry,
  flushLedgerQueue,
  getCachedLedger,
  getConflictQueueItems,
  getPendingQueueItems,
  retryConflictLedgerEntry,
} from '../lib/offlineSync';
import { formatRupiah } from '../lib/formatters';
import {
  FROZEN_PROPERTY_MESSAGE,
  getFriendlyErrorMessage,
  isFrozenPropertyError,
} from '../lib/supabaseErrors';

function readSavedPropertyId(storageKey) {
  try {
    return localStorage.getItem(storageKey) || '';
  } catch {
    return '';
  }
}

function writeSavedPropertyId(storageKey, propertyId) {
  try {
    if (propertyId) {
      localStorage.setItem(storageKey, propertyId);
    } else {
      localStorage.removeItem(storageKey);
    }
  } catch {}
}

function hasFrozenConflict(items = []) {
  return items.some((item) => {
    const reason =
      item?.conflict_reason ||
      item?.last_error ||
      item?.error ||
      item?.error_message ||
      '';
    return isFrozenPropertyError({ message: reason });
  });
}

export function usePropertyData({
  session,
  isOffline,
  selectedPropertyStorageKey,
  setProfilesMap,
  setProfileFullName,
  setProfilePhone,
  resetProfileState,
  setAccountPageOpen,
  setManageMode,
  onPropertySwitched,
  showToast,
}) {
  const [memberships, setMemberships] = useState([]);
  const [propertyMembers, setPropertyMembers] = useState([]);
  const [properties, setProperties] = useState([]);
  const [selectedPropertyId, setSelectedPropertyId] = useState(() =>
    readSavedPropertyId(selectedPropertyStorageKey)
  );
  const [units, setUnits] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [bookingPayments, setBookingPayments] = useState([]);
  const [ledger, setLedger] = useState([]);
  const [budgets, setBudgets] = useState([]);
  const [loading, setLoading] = useState(false);

  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [conflictQueueItems, setConflictQueueItems] = useState([]);
  const [syncingQueue, setSyncingQueue] = useState(false);

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [pullDistance, setPullDistance] = useState(0);

  const propertiesRef = useRef(properties);
  useEffect(() => {
    propertiesRef.current = properties;
  }, [properties]);

  const selectProperty = useCallback(
    (propertyId) => {
      const nextId = propertyId || '';
      setSelectedPropertyId(nextId);
      writeSavedPropertyId(selectedPropertyStorageKey, nextId);
    },
    [selectedPropertyStorageKey]
  );

  const clearSavedPropertyId = useCallback(() => {
    writeSavedPropertyId(selectedPropertyStorageKey, '');
  }, [selectedPropertyStorageKey]);

  const refreshPendingQueueCount = useCallback(async (propertyId = '') => {
    try {
      const items = await getPendingQueueItems();
      const filtered = propertyId
        ? items.filter((i) => i.property_id === propertyId)
        : items;
      setPendingSyncCount(filtered.length);

      const conflicts = await getConflictQueueItems(propertyId);
      setConflictQueueItems(conflicts);
      return conflicts;
    } catch {
      return [];
    }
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

        const savedId = readSavedPropertyId(selectedPropertyStorageKey);
        setSelectedPropertyId((prev) => {
          const candidate = prev || savedId;
          const resolved = props.some((p) => p.id === candidate) ? candidate : props[0]?.id || '';
          writeSavedPropertyId(selectedPropertyStorageKey, resolved);
          return resolved;
        });
      } catch (err) {
        showToast(`Gagal memuat properti: ${getFriendlyErrorMessage(err)}`, 'error');
      } finally {
        setLoading(false);
      }
    },
    [selectedPropertyStorageKey, setManageMode, showToast]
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
            const latestConflicts = await refreshPendingQueueCount(propertyId);
            if (hasFrozenConflict(latestConflicts)) {
              showToast(
                `${syncRes.conflicts} transaksi tertahan karena unit dibekukan. Cek banner sync.`,
                'error'
              );
            } else {
              showToast(`${syncRes.conflicts} transaksi perlu dicek (konflik sync).`, 'error');
            }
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
          showToast(`Gagal memuat data: ${getFriendlyErrorMessage(err)}`, 'error');
        }
      } finally {
        await refreshPendingQueueCount(propertyId);
        setLoading(false);
      }
    },
    [
      session?.user?.id,
      refreshPendingQueueCount,
      showToast,
      setProfilesMap,
      setProfileFullName,
      setProfilePhone,
    ]
  );

  const loadPropertyDataRef = useRef(loadPropertyData);
  useEffect(() => {
    loadPropertyDataRef.current = loadPropertyData;
  }, [loadPropertyData]);

  const onPropertySwitchedRef = useRef(onPropertySwitched);
  useEffect(() => {
    onPropertySwitchedRef.current = onPropertySwitched;
  }, [onPropertySwitched]);

  useEffect(() => {
    if (!isOffline && selectedPropertyId && session?.user?.id) {
      loadPropertyData(selectedPropertyId);
    }
  }, [isOffline, selectedPropertyId, session?.user?.id, loadPropertyData]);

  useEffect(() => {
    if (session?.user?.id) {
      loadBase(session.user.id);
    } else {
      setMemberships([]);
      setProperties([]);
      setSelectedPropertyId('');
      resetProfileState();
      setAccountPageOpen(false);
    }
  }, [session?.user?.id, loadBase, resetProfileState, setAccountPageOpen]);

  useEffect(() => {
    if (selectedPropertyId) {
      onPropertySwitchedRef.current?.();
      loadPropertyData(selectedPropertyId);
    }
  }, [selectedPropertyId, loadPropertyData]);

  const handleRetryConflictItem = useCallback(
    async (itemOrId) => {
      if (!itemOrId || syncingQueue) return;
      const item =
        typeof itemOrId === 'string'
          ? conflictQueueItems.find((c) => c.queue_id === itemOrId || c.id === itemOrId)
          : itemOrId;
      const queueId = item?.queue_id || item?.id;
      if (!queueId) return;

      const targetPropId = item?.property_id || selectedPropertyId;
      const targetProp = propertiesRef.current.find((p) => p.id === targetPropId);
      if (targetProp && targetProp.is_active === false) {
        return showToast(FROZEN_PROPERTY_MESSAGE, 'error');
      }

      await retryConflictLedgerEntry(queueId);
      await refreshPendingQueueCount(selectedPropertyId || '');
      if (typeof navigator !== 'undefined' && navigator.onLine && selectedPropertyId) {
        await loadPropertyData(selectedPropertyId);
      } else {
        showToast('Item konflik dikembalikan ke antrean pending.');
      }
    },
    [
      syncingQueue,
      conflictQueueItems,
      selectedPropertyId,
      refreshPendingQueueCount,
      loadPropertyData,
      showToast,
    ]
  );

  const handleDiscardConflictItem = useCallback(
    async (itemOrId) => {
      if (!itemOrId || syncingQueue) return;
      const item =
        typeof itemOrId === 'string'
          ? conflictQueueItems.find((c) => c.queue_id === itemOrId || c.id === itemOrId)
          : itemOrId;
      if (!item) return;

      const label = item.payload?.notes || item.payload?.category || item.queue_id;
      const ok = window.confirm(
        `Buang transaksi konflik "${label}" (${formatRupiah(item.payload?.amount || 0)}) dari antrean lokal?`
      );
      if (!ok) return;
      await discardConflictLedgerEntry(item);
      if (selectedPropertyId) {
        const merged = await getCachedLedger(selectedPropertyId);
        setLedger(merged);
      }
      await refreshPendingQueueCount(selectedPropertyId || '');
      showToast('Item konflik dibuang dari antrean lokal.');
    },
    [syncingQueue, conflictQueueItems, selectedPropertyId, refreshPendingQueueCount, showToast]
  );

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
  }, [
    session?.user?.id,
    isRefreshing,
    isOffline,
    loadBase,
    selectedPropertyId,
    loadPropertyData,
    showToast,
  ]);

  return {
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
  };
}