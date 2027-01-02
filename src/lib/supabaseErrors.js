export const FROZEN_PROPERTY_MESSAGE =
  'Unit ini sedang nonaktif (dibekukan). Transaksi tidak bisa ditambah, diubah, atau dihapus sampai unit diaktifkan kembali.';

export function isFrozenPropertyError(err) {
  if (!err) return false;
  const code = String(err.code || '').toUpperCase();
  const msg = String(err.message || err.details || '').toLowerCase();

  return (
    code === 'P0001' ||
    msg.includes('dibekukan') ||
    msg.includes('sedang nonaktif')
  );
}

export function getFriendlyErrorMessage(err, fallback = 'Terjadi kesalahan. Silakan coba lagi.') {
  if (isFrozenPropertyError(err)) {
    return FROZEN_PROPERTY_MESSAGE;
  }
  return err?.message || fallback;
}