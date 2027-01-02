import { useCallback, useState } from 'react';
import { supabase } from '../lib/supabase';
import { formatThousandsId, parseDigitsToNumber } from '../lib/moneyInput';

export function usePropertyUnitsManager({
  session,
  properties,
  selectedPropertyId,
  currentProperty,
  isKostProperty,
  isOwner,
  canEditUnits,
  selectProperty,
  clearSavedPropertyId,
  loadBase,
  loadPropertyData,
  showToast,
}) {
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

  const resetPropertyUnitsEditState = useCallback(() => {
    setEditingPropId(null);
    setEditingUnitId(null);
  }, []);

  const handleCreateProperty = useCallback(
    async (e) => {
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
    },
    [propName, propType, session?.user?.id, loadBase, selectProperty, showToast]
  );

  const handleSavePropertyName = useCallback(
    async (propId) => {
      const trimmed = editingPropName.trim();
      if (!trimmed) return showToast('Nama properti tidak boleh kosong.', 'error');
      try {
        const targetProp = properties.find((p) => p.id === propId);
        const { error } = await supabase
          .from('properties')
          .update({ name: trimmed })
          .eq('id', propId);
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
    },
    [editingPropName, properties, session?.user?.id, selectedPropertyId, loadBase, loadPropertyData, showToast]
  );

  const handleDeleteProperty = useCallback(
    async (prop) => {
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
    },
    [isOwner, selectedPropertyId, clearSavedPropertyId, loadBase, session?.user?.id, showToast]
  );

  const handleAddRoom = useCallback(
    async (e) => {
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
    },
    [currentProperty, isKostProperty, newUnitName, newUnitBillingDay, newUnitRate, canEditUnits, loadPropertyData, showToast]
  );

  const startEditRoom = useCallback((unit) => {
    setEditingUnitId(unit.id);
    setEditUnitName(unit.name);
    setEditUnitRate(unit.base_rate != null ? formatThousandsId(unit.base_rate) : '0');
    setEditUnitBillingDay(String(unit.billing_day ?? 1));
  }, []);

  const handleSaveRoom = useCallback(
    async (unitId) => {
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
    },
    [editUnitName, editUnitRate, editUnitBillingDay, canEditUnits, currentProperty?.id, loadPropertyData, showToast]
  );

  const handleDeleteRoom = useCallback(
    async (unit) => {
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
    },
    [isOwner, currentProperty?.id, loadPropertyData, showToast]
  );

  return {
    propName,
    setPropName,
    propType,
    setPropType,
    editingPropId,
    setEditingPropId,
    editingPropName,
    setEditingPropName,
    newUnitName,
    setNewUnitName,
    newUnitRate,
    setNewUnitRate,
    newUnitBillingDay,
    setNewUnitBillingDay,
    editingUnitId,
    setEditingUnitId,
    editUnitName,
    setEditUnitName,
    editUnitRate,
    setEditUnitRate,
    editUnitBillingDay,
    setEditUnitBillingDay,
    resetPropertyUnitsEditState,
    handleCreateProperty,
    handleSavePropertyName,
    handleDeleteProperty,
    handleAddRoom,
    startEditRoom,
    handleSaveRoom,
    handleDeleteRoom,
  };
}
