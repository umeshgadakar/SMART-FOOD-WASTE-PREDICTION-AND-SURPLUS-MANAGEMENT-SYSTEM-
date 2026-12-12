import { apiClient, apiRequest } from './client';
import { mockStore } from './mockStore';

const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true';

function normalizeUser(user) {
  if (!user) return null;
  const fullName = user.fullName || user.name || 'Kitchen User';
  const kitchenName = user.kitchenName || user.kitchen || '';
  return {
    ...user,
    fullName,
    name: fullName,
    kitchenId: user.kitchenId || null,
    kitchenName,
    kitchen: kitchenName,
    joinCode: user.joinCode ?? null,
  };
}

// 1. Auth
export async function login({ email, password }) {
  if (USE_MOCK) {
    return mockStore.login({ email, password });
  }
  const res = await apiClient.post(
    '/auth/login',
    { email, password },
    { skipAuthRedirect: true }
  );
  return {
    accessToken: res.accessToken,
    user: normalizeUser(res.user),
  };
}

export async function loginUser(credentials) {
  return login(credentials);
}

export async function register({
  fullName,
  name,
  email,
  password,
  role = 'staff',
  kitchenName,
  joinCode,
}) {
  const payload = {
    fullName: (fullName || name || '').trim(),
    email: email.trim(),
    password,
    role,
    kitchenName: role === 'manager' ? (kitchenName || '').trim() : undefined,
    joinCode: role === 'staff' ? (joinCode || '').trim().toUpperCase() : undefined,
  };
  if (USE_MOCK) {
    return mockStore.register(payload);
  }
  await apiClient.post('/auth/register', payload, { skipAuthRedirect: true });
  return login({ email: payload.email, password: payload.password });
}

export async function registerUser(payload) {
  return register(payload);
}

export async function getMe() {
  if (USE_MOCK) {
    return mockStore.getMe();
  }
  const user = await apiClient.get('/auth/me');
  return normalizeUser(user);
}

// 2. Dishes
export async function getDishes() {
  if (USE_MOCK) {
    return mockStore.getDishes();
  }
  return apiClient.get('/dishes');
}

export async function addDish(name) {
  if (USE_MOCK) {
    return mockStore.addDish(name);
  }
  return apiClient.post('/dishes', { name });
}

// 3. Entries (Multi-dish batch + single CRUD + grouped)
export async function addEntries(entriesArray) {
  const flatEntries = entriesArray.map((e) => ({
    entryDate: e.entryDate ?? e.date,
    mealType: e.mealType,
    dish: e.dish ?? e.item,
    quantityPrepared: Number(e.quantityPrepared ?? e.prepared),
    quantityConsumed: Number(e.quantityConsumed ?? e.consumed),
    wasteReason: e.wasteReason ?? e.reason ?? 'None',
    specialEvent: Boolean(e.specialEvent),
    notes: e.notes ?? '',
  }));

  if (USE_MOCK) {
    return mockStore.addEntries(flatEntries);
  }
  return apiClient.post('/entries/batch', { entries: flatEntries });
}

export async function addEntry(entry) {
  const payload = {
    entryDate: entry.entryDate ?? entry.date,
    mealType: entry.mealType,
    dish: entry.dish ?? entry.item,
    quantityPrepared: Number(entry.quantityPrepared ?? entry.prepared),
    quantityConsumed: Number(entry.quantityConsumed ?? entry.consumed),
    wasteReason: entry.wasteReason ?? entry.reason ?? 'None',
    specialEvent: Boolean(entry.specialEvent),
    notes: entry.notes ?? '',
  };
  if (USE_MOCK) {
    return mockStore.addEntry(payload);
  }
  return apiClient.post('/entries', payload);
}

export async function createFoodLog(entry) {
  return addEntry(entry);
}

export async function getEntries(params = {}) {
  if (USE_MOCK) {
    return mockStore.getEntries(params);
  }
  return apiClient.get('/entries', { params });
}

export async function getFoodLogs(params = {}) {
  const res = await getEntries(params);
  return res.items || [];
}

export async function getGroupedEntries(params = {}) {
  if (USE_MOCK) {
    return mockStore.getGroupedEntries(params);
  }
  return apiClient.get('/entries/grouped', { params });
}

export async function updateEntry(id, patch) {
  const payload = {
    entryDate: patch.entryDate ?? patch.date,
    mealType: patch.mealType,
    dish: patch.dish ?? patch.item,
    quantityPrepared: Number(patch.quantityPrepared ?? patch.prepared),
    quantityConsumed: Number(patch.quantityConsumed ?? patch.consumed),
    wasteReason: patch.wasteReason ?? patch.reason ?? 'None',
    specialEvent: Boolean(patch.specialEvent),
    notes: patch.notes ?? '',
  };
  if (USE_MOCK) {
    return mockStore.updateEntry(id, payload);
  }
  return apiClient.put(`/entries/${id}`, payload);
}

export async function updateFoodLog(id, patch) {
  return updateEntry(id, patch);
}

export async function deleteEntry(id) {
  if (USE_MOCK) {
    return mockStore.deleteEntry(id);
  }
  return apiClient.delete(`/entries/${id}`);
}

export async function deleteFoodLog(id) {
  return deleteEntry(id);
}

// 4. Dashboard & Alerts
export async function getDashboardSummary() {
  if (USE_MOCK) {
    return mockStore.getDashboardSummary();
  }
  return apiClient.get('/dashboard/summary');
}

export async function getPredictedVsActual(days = 14) {
  if (USE_MOCK) {
    return mockStore.getPredictedVsActual(days);
  }
  return apiClient.get('/dashboard/predicted-vs-actual', { params: { days } });
}

export async function getWasteByReason(days = 7) {
  if (USE_MOCK) {
    return mockStore.getWasteByReason(days);
  }
  return apiClient.get('/dashboard/waste-by-reason', { params: { days } });
}

export async function getTopWastedItems(limit = 5) {
  if (USE_MOCK) {
    return mockStore.getTopWastedItems(limit);
  }
  return apiClient.get('/dashboard/top-wasted-items', { params: { limit } });
}

export async function getByMeal() {
  if (USE_MOCK) {
    return mockStore.getByMeal();
  }
  return apiClient.get('/dashboard/by-meal');
}

export async function getExpiringSoon(limit = 3) {
  if (USE_MOCK) {
    return mockStore.getExpiringSoon(limit);
  }
  return apiClient.get('/dashboard/expiring-soon', { params: { limit } });
}

export async function getRecommendation() {
  if (USE_MOCK) {
    return mockStore.getRecommendation();
  }
  return apiClient.get('/dashboard/recommendation');
}

export async function getAlertsSummary() {
  if (USE_MOCK) {
    return mockStore.getAlertsSummary();
  }
  return apiClient.get('/alerts/summary');
}

// 5. Demand Prediction
export async function predictDemand({ date, mealType, specialEvent = false, isHoliday = false }) {
  const payload = {
    date,
    mealType,
    specialEvent: Boolean(specialEvent || isHoliday),
  };
  if (USE_MOCK) {
    return mockStore.predictDemand(payload);
  }
  return apiClient.post('/predict', payload);
}

// 6. Surplus Insights
export async function getInsights(params = {}) {
  if (USE_MOCK) {
    return mockStore.getInsights(params);
  }
  return apiClient.get('/insights', { params });
}

export async function getRecommendations(params = {}) {
  return getInsights(params);
}

// 7. Inventory & Alerts
export async function getInventory(params = {}) {
  if (USE_MOCK) {
    return mockStore.getInventory(params);
  }
  return apiClient.get('/inventory', { params });
}

export async function getInventoryAlerts() {
  if (USE_MOCK) {
    return mockStore.getInventoryAlerts();
  }
  return apiClient.get('/inventory/alerts');
}

export async function addInventoryItem(item) {
  const payload = {
    itemName: (item.itemName ?? item.item ?? '').trim(),
    quantity: Number(item.quantity),
    unit: item.unit || 'kg',
    dateAdded: item.dateAdded,
    expiryDate: item.expiryDate,
  };
  if (USE_MOCK) {
    return mockStore.addInventoryItem(payload);
  }
  return apiClient.post('/inventory', payload);
}

export async function updateInventoryItem(id, patch) {
  const payload = {
    itemName: (patch.itemName ?? patch.item ?? '').trim(),
    quantity: Number(patch.quantity),
    unit: patch.unit || 'kg',
    dateAdded: patch.dateAdded,
    expiryDate: patch.expiryDate,
  };
  if (USE_MOCK) {
    return mockStore.updateInventoryItem(id, payload);
  }
  return apiClient.put(`/inventory/${id}`, payload);
}

export async function deleteInventoryItem(id) {
  if (USE_MOCK) {
    return mockStore.deleteInventoryItem(id);
  }
  return apiClient.delete(`/inventory/${id}`);
}

// 8. Analytics (Manager only)
export async function getAnalytics({ from, to } = {}) {
  if (USE_MOCK) {
    return mockStore.getAnalytics({ from, to });
  }
  return apiClient.get('/analytics', { params: { from, to } });
}

export async function getAnalyticsData({ startDate, endDate } = {}) {
  return getAnalytics({ from: startDate, to: endDate });
}

// 9. Reports (Manager only)
export async function getReport({ type = 'waste', from, to } = {}) {
  if (USE_MOCK) {
    return mockStore.getReport({ type, from, to });
  }
  return apiClient.get('/reports', { params: { type, from, to } });
}

export async function getReportData({ reportType, startDate, endDate } = {}) {
  return getReport({ type: reportType, from: startDate, to: endDate });
}

export async function downloadReportCsv({ type = 'waste', from, to } = {}) {
  if (USE_MOCK) {
    const rep = await mockStore.getReport({ type, from, to });
    const escapeCell = (cell) => {
      const str = String(cell ?? '');
      return str.includes(',') || str.includes('"') || str.includes('\n')
        ? `"${str.replace(/"/g, '""')}"`
        : str;
    };
    const csv = [
      rep.columns.map(escapeCell).join(','),
      ...rep.rows.map((r) => r.map(escapeCell).join(',')),
    ].join('\n');
    return new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  }
  return apiRequest('/reports/export', {
    method: 'GET',
    params: { type, from, to },
    responseType: 'blob',
  });
}

// 10. Settings, Prices & Profile
export async function getSettings() {
  if (USE_MOCK) {
    return mockStore.getSettings();
  }
  return apiClient.get('/settings');
}

export async function updateSettings(payload) {
  if (USE_MOCK) {
    return mockStore.updateSettings(payload);
  }
  return apiClient.put('/settings', payload);
}

export async function getPrices() {
  if (USE_MOCK) {
    return mockStore.getPrices();
  }
  return apiClient.get('/prices');
}

export async function updatePrices(priceList) {
  if (USE_MOCK) {
    return mockStore.updatePrices(priceList);
  }
  return apiClient.put('/prices', priceList);
}

export async function updateProfile(payload) {
  const body = { fullName: (payload.fullName || payload.name || '').trim() };
  if (USE_MOCK) {
    return mockStore.updateProfile(body);
  }
  const user = await apiClient.put('/profile', body);
  return normalizeUser(user);
}

// 11. Kitchen & Team Management (Manager only for mutations & team list)
export async function getKitchen() {
  if (USE_MOCK) {
    return mockStore.getKitchen();
  }
  return apiClient.get('/kitchen');
}

export async function updateKitchen(payload) {
  if (USE_MOCK) {
    return mockStore.updateKitchen(payload);
  }
  return apiClient.put('/kitchen', payload);
}

export async function getKitchenTeam() {
  if (USE_MOCK) {
    return mockStore.getKitchenTeam();
  }
  return apiClient.get('/kitchen/team');
}

export async function regenerateJoinCode() {
  if (USE_MOCK) {
    return mockStore.regenerateJoinCode();
  }
  return apiClient.post('/kitchen/regenerate-code', {});
}
