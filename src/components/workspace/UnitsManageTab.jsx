import { formatRupiah } from '../../lib/formatters';
import { formatThousandsId } from '../../lib/moneyInput';
import { Icons } from '../Icons';

export default function UnitsManageTab({
  properties,
  selectedPropertyId,
  currentProperty,
  isKostProperty,
  units,
  isOwner,
  canEditProperty,
  canEditUnits,
  propName,
  setPropName,
  propType,
  setPropType,
  onCreateProperty,
  editingPropId,
  setEditingPropId,
  editingPropName,
  setEditingPropName,
  onSavePropertyName,
  onTogglePropertyActive,
  onDeleteProperty,
  onSelectProperty,
  onClose,
  newUnitName,
  setNewUnitName,
  newUnitRate,
  setNewUnitRate,
  newUnitBillingDay,
  setNewUnitBillingDay,
  onAddRoom,
  editingUnitId,
  setEditingUnitId,
  editUnitName,
  setEditUnitName,
  editUnitRate,
  setEditUnitRate,
  editUnitBillingDay,
  setEditUnitBillingDay,
  onStartEditRoom,
  onSaveRoom,
  onDeleteRoom,
}) {
  return (
    <div className="space-y-4">
      <form
        onSubmit={onCreateProperty}
        className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-3"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wide text-slate-600">
            Tambah Properti Baru
          </h2>
          {properties.length > 0 && (
            <button
              type="button"
              onClick={onClose}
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
            const isActiveUnit = p.is_active !== false;

            return (
              <li
                key={p.id}
                className={`py-3 space-y-2 rounded-xl transition ${
                  !isActiveUnit ? 'bg-slate-50/80 px-2.5 -mx-2.5' : ''
                }`}
              >
                {isEditing ? (
                  <div className="flex items-center gap-2">
                    <input
                      value={editingPropName}
                      onChange={(e) => setEditingPropName(e.target.value)}
                      className="flex-1 border border-slate-300 rounded-xl px-3 py-2 text-[15px]"
                    />
                    <button
                      type="button"
                      onClick={() => onSavePropertyName(p.id)}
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
                      <div className="font-bold text-slate-900 truncate flex items-center gap-1.5 flex-wrap">
                        <span className="truncate">{p.name}</span>
                        {isSelected && (
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-900 text-white shrink-0">
                            Dipilih
                          </span>
                        )}
                        {!isActiveUnit && (
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 shrink-0">
                            Nonaktif
                          </span>
                        )}
                      </div>
                      <div className="text-[13px] text-slate-500">
                        {p.business_type === 'kost' ? 'Kost · Per Kamar' : 'Vila · Full Unit'}
                        {!isActiveUnit ? ' • Transaksi baru dikunci' : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {!isSelected && (
                        <button
                          type="button"
                          onClick={() => onSelectProperty(p.id)}
                          className="text-[12px] font-semibold text-amber-700 hover:text-amber-800 hover:underline px-1.5"
                        >
                          Pilih
                        </button>
                      )}

                      {isOwner && typeof onTogglePropertyActive === 'function' && (
                        <button
                          type="button"
                          onClick={() => onTogglePropertyActive(p)}
                          className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border transition ${
                            isActiveUnit
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80 hover:bg-emerald-100'
                              : 'bg-slate-200/80 text-slate-600 border-slate-300 hover:bg-slate-300/70'
                          }`}
                          title="Ubah status operasional unit"
                        >
                          {isActiveUnit ? 'Aktif' : 'Nonaktif'}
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
                          onClick={() => onDeleteProperty(p)}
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
            <form onSubmit={onAddRoom} className="space-y-2.5">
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
                            onChange={(e) => setEditUnitRate(formatThousandsId(e.target.value))}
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
                            onClick={() => onSaveRoom(u.id)}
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
                              onClick={() => onStartEditRoom(u)}
                              className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                              title="Edit kamar"
                            >
                              <Icons.Edit size={15} />
                            </button>
                          )}
                          {isOwner && (
                            <button
                              type="button"
                              onClick={() => onDeleteRoom(u)}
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
  );
}