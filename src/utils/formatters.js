export function toISODate(date) {
  const d = new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDays(dateStr, days) {
  const d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

export function diffDaysFromToday(dateStr) {
  const today = new Date(toISODate(new Date()) + 'T00:00:00');
  const target = new Date(dateStr + 'T00:00:00');
  return Math.round((target - today) / (1000 * 60 * 60 * 24));
}

export function formatDDMMYYYY(dateStr) {
  if (!dateStr) return '—';
  const iso = String(dateStr).slice(0, 10);
  const parts = iso.split('-');
  if (parts.length === 3 && parts[0].length === 4) {
    return `${parts[2]}-${parts[1]}-${parts[0]}`;
  }
  return iso;
}

export function formatDateShort(dateStr) {
  return formatDDMMYYYY(dateStr);
}

export function formatDateFull(dateStr) {
  return formatDDMMYYYY(dateStr);
}

export function formatINR(amount) {
  const num = Number(amount) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatKg(val) {
  return `${Number(val || 0).toFixed(1)} kg`;
}

export function getStatusBadgeFromKey(statusKey, daysLeft) {
  if (statusKey === 'expired') {
    return {
      key: 'expired',
      label: daysLeft < 0 ? 'Expired' : 'Expires today',
      variant: 'danger',
    };
  }
  if (statusKey === 'useSoon' || statusKey === 'soon') {
    return {
      key: 'useSoon',
      label: 'Use soon',
      variant: 'warning',
    };
  }
  return {
    key: 'fresh',
    label: 'Fresh',
    variant: 'success',
  };
}

export function getExpiryStatus(daysLeft, thresholdDays = 3) {
  if (daysLeft <= 0) {
    return getStatusBadgeFromKey('expired', daysLeft);
  }
  if (daysLeft < thresholdDays) {
    return getStatusBadgeFromKey('useSoon', daysLeft);
  }
  return getStatusBadgeFromKey('fresh', daysLeft);
}
