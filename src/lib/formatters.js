export const formatRupiah = (n) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Number(n) || 0);

export const formatDate = (d) => {
  if (!d) return '-';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(d));
  } catch {
    return d;
  }
};

export const formatDateTimeId = (d) => {
  if (!d) return '-';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(d));
  } catch {
    return d;
  }
};

export const toIsoDate = (dateObj) => {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const diffNights = (startIso, endIso) => {
  if (!startIso || !endIso) return 0;
  const a = new Date(`${startIso}T00:00:00`);
  const b = new Date(`${endIso}T00:00:00`);
  const ms = b - a;
  return ms > 0 ? Math.round(ms / 86400000) : 0;
};

export const formatShortDateId = (iso) => {
  if (!iso) return '-';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(`${iso}T00:00:00`));
  } catch {
    return iso;
  }
};

export const getYearMonthKey = (rawDate) => {
  if (!rawDate) return null;
  const dt = new Date(rawDate);
  if (Number.isNaN(dt.getTime())) return null;
  const year = dt.getFullYear();
  const month = String(dt.getMonth() + 1).padStart(2, '0');
  return { year: String(year), monthKey: `${year}-${month}` };
};

export const isOlderThanOneMonth = (entry) => {
  const raw = entry.entry_date || entry.created_at;
  if (!raw) return true;
  const base = new Date(raw);
  if (Number.isNaN(base.getTime())) return true;
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - 1);
  return base < cutoff;
};

export const getEditedLabel = (entry) => {
  if (!entry.updated_at || !entry.created_at) return null;
  const createdTs = new Date(entry.created_at).getTime();
  const updatedTs = new Date(entry.updated_at).getTime();
  if (Number.isNaN(createdTs) || Number.isNaN(updatedTs)) return null;
  if (Math.abs(updatedTs - createdTs) < 1000 && !entry.updated_by) return null;
  return `Diedit ${formatDateTimeId(entry.updated_at)}`;
};

export const getCategoryBadgeStyle = (category, isIncome) => {
  if (isIncome) return 'bg-emerald-50 text-emerald-700 border-emerald-200/70';
  if (category === 'gaji') return 'bg-amber-50 text-amber-800 border-amber-200/70';
  return 'bg-rose-50 text-rose-700 border-rose-200/70';
};

export const getCategoryCardTheme = (category, isIncome) => {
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
};

export const getBookingBarStyle = (status) => {
  if (status === 'checked_in') {
    return {
      bar: 'bg-slate-900 text-white border border-slate-900',
      badge: 'bg-emerald-400 text-slate-950',
    };
  }
  return {
    bar: 'bg-amber-500 text-slate-950 border border-amber-600/30',
    badge: 'bg-slate-950/15 text-slate-950',
  };
};

export const buildCalendarMonthMeta = (monthOffset) => {
  const base = new Date();
  const dt = new Date(base.getFullYear(), base.getMonth() + monthOffset, 1);
  const year = dt.getFullYear();
  const month = dt.getMonth();
  const firstDay = dt.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthStartIso = toIsoDate(new Date(year, month, 1));
  const monthEndIso = toIsoDate(new Date(year, month + 1, 1));
  const label = new Intl.DateTimeFormat('id-ID', {
    month: 'long',
    year: 'numeric',
  }).format(dt);

  const cells = [];
  for (let i = 0; i < firstDay; i++) {
    cells.push({ type: 'empty', key: `e-${year}-${month}-${i}` });
  }
  for (let day = 1; day <= daysInMonth; day++) {
    const iso = toIsoDate(new Date(year, month, day));
    cells.push({ type: 'day', day, iso, key: iso });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ type: 'empty', key: `t-${year}-${month}-${cells.length}` });
  }

  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7));
  }

  return { year, month, firstDay, daysInMonth, monthStartIso, monthEndIso, label, weeks };
};

export const computeWeekLayouts = (weeks, filteredCalendarBookings) =>
  weeks.map((week, wIdx) => {
    const dayCells = week.filter((c) => c.type === 'day');
    if (dayCells.length === 0) {
      return { week, segments: [], overflowCounts: [0, 0, 0, 0, 0, 0, 0] };
    }

    const weekStartIso = dayCells[0].iso;
    const lastDayDt = new Date(`${dayCells[dayCells.length - 1].iso}T00:00:00`);
    lastDayDt.setDate(lastDayDt.getDate() + 1);
    const weekEndExclusiveIso = toIsoDate(lastDayDt);

    const overlapping = filteredCalendarBookings
      .filter((b) => b.check_in < weekEndExclusiveIso && b.check_out >= weekStartIso)
      .sort((a, b) => String(a.check_in).localeCompare(String(b.check_in)));

    const lanes = [];
    const segments = [];
    const overflowCounts = [0, 0, 0, 0, 0, 0, 0];

    overlapping.forEach((b) => {
      let firstDayCol = -1;
      let lastDayCol = -1;
      let hasCheckInInWeek = false;
      let hasCheckOutInWeek = false;

      for (let c = 0; c < 7; c++) {
        const cell = week[c];
        if (cell.type !== 'day') continue;
        if (cell.iso >= b.check_in && cell.iso <= b.check_out) {
          if (firstDayCol === -1) firstDayCol = c;
          lastDayCol = c;
        }
        if (cell.iso === b.check_in) hasCheckInInWeek = true;
        if (cell.iso === b.check_out) hasCheckOutInWeek = true;
      }
      if (firstDayCol === -1 || lastDayCol === -1) return;

      const startFrac = hasCheckInInWeek ? firstDayCol + 0.5 : firstDayCol;
      const endFrac = hasCheckOutInWeek ? lastDayCol + 0.5 : lastDayCol + 1;
      const spanFrac = endFrac - startFrac;
      if (spanFrac <= 0.1) return;

      const laneEndCol = Math.ceil(endFrac);
      let lane = lanes.findIndex((prevEnd) => prevEnd <= firstDayCol);
      if (lane === -1) {
        lane = lanes.length;
        lanes.push(laneEndCol);
      } else {
        lanes[lane] = Math.max(lanes[lane], laneEndCol);
      }

      if (lane < 2) {
        segments.push({
          booking: b,
          startFrac,
          spanFrac,
          lane,
          isActualCheckIn: hasCheckInInWeek,
          isActualCheckOut: hasCheckOutInWeek,
          isCheckoutOnlyPiece: !hasCheckInInWeek && hasCheckOutInWeek && spanFrac <= 0.6,
          key: `${wIdx}-${b.id}`,
        });
      } else {
        for (let c = firstDayCol; c <= lastDayCol; c++) {
          overflowCounts[c] += 1;
        }
      }
    });

    return { week, segments, overflowCounts };
  });