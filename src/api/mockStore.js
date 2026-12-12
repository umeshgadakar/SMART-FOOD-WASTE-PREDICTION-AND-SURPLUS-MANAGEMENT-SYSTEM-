import {
  ENTRY_DISHES,
  INITIAL_DEMAND_HISTORY,
  INITIAL_FOOD_LOGS,
  INITIAL_INVENTORY,
  INITIAL_RECOMMENDATIONS,
  INITIAL_SETTINGS,
  INITIAL_USERS,
  WASTE_REASONS,
} from '../data/mockData';
import {
  addDays,
  diffDaysFromToday,
  formatDateShort,
  toISODate,
} from '../utils/formatters';

let usersStore = [...INITIAL_USERS];
let dishesStore = ENTRY_DISHES.map((name, idx) => ({
  id: `dish-${idx + 1}`,
  name,
  isCustom: false,
}));
let foodLogsStore = [...INITIAL_FOOD_LOGS];
let demandHistoryStore = [...INITIAL_DEMAND_HISTORY];
let inventoryStore = [...INITIAL_INVENTORY];
let recommendationsStore = [...INITIAL_RECOMMENDATIONS];
let settingsStore = {
  alertThresholdDays: INITIAL_SETTINGS.alertThresholdDays ?? 3,
  kgPerMeal: 0.45,
  defaultPricePerKg: 60,
  kitchenName: INITIAL_SETTINGS.kitchenName,
  itemPrices: { ...INITIAL_SETTINGS.itemPrices },
};

const delay = (ms = 140) => new Promise((resolve) => setTimeout(resolve, ms));

function getItemPrice(itemName) {
  return settingsStore.itemPrices[itemName] ?? settingsStore.defaultPricePerKg ?? 60;
}

function normalizeUser(u) {
  return {
    id: u.id,
    fullName: u.fullName || u.name,
    name: u.fullName || u.name,
    email: u.email,
    role: u.role,
    kitchenId: u.kitchenId || 'kitchen-1',
    kitchenName: u.kitchenName || u.kitchen || settingsStore.kitchenName || 'North Campus Hostel',
    kitchen: u.kitchenName || u.kitchen || settingsStore.kitchenName || 'North Campus Hostel',
    joinCode: u.role === 'manager' ? (settingsStore.joinCode || 'NCH101') : null,
  };
}

let mockJoinCode = 'NCH101';

export const mockStore = {
  async login({ email, password }) {
    await delay(160);
    const normalizedEmail = email.trim().toLowerCase();
    const found = usersStore.find((u) => u.email.toLowerCase() === normalizedEmail);
    if (!found || found.password !== password) {
      throw new Error('Invalid email or password.');
    }
    const user = normalizeUser(found);
    return {
      accessToken: `mock-token-${found.id}`,
      user,
    };
  },

  async register({ fullName, name, email, password, role = 'staff', kitchenName, joinCode }) {
    await delay(180);
    const normalizedEmail = email.trim().toLowerCase();
    if (usersStore.some((u) => u.email.toLowerCase() === normalizedEmail)) {
      throw new Error('An account with this email already exists.');
    }
    if (role === 'staff' && (joinCode || '').trim().toUpperCase() !== mockJoinCode) {
      const err = new Error('Invalid kitchen join code.');
      err.field = 'joinCode';
      throw err;
    }
    const displayName = (fullName || name || '').trim();
    const assignedKitchen = role === 'manager' ? (kitchenName || 'New Kitchen').trim() : settingsStore.kitchenName;
    if (role === 'manager') {
      settingsStore.kitchenName = assignedKitchen;
      mockJoinCode = `K${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
    }
    const created = {
      id: `u-${Date.now()}`,
      name: displayName,
      fullName: displayName,
      email: normalizedEmail,
      password,
      role,
      kitchenId: 'kitchen-1',
      kitchen: assignedKitchen,
      kitchenName: assignedKitchen,
    };
    usersStore.push(created);
    const user = normalizeUser(created);
    return {
      accessToken: `mock-token-${created.id}`,
      user,
    };
  },

  async getMe() {
    await delay(80);
    return normalizeUser(usersStore[0]);
  },

  async getDishes() {
    await delay(80);
    return [...dishesStore];
  },

  async addDish(name) {
    await delay(80);
    const cleaned = name.trim();
    const existing = dishesStore.find(
      (d) => d.name.toLowerCase() === cleaned.toLowerCase()
    );
    if (existing) return existing;
    const created = { id: `dish-${Date.now()}`, name: cleaned, isCustom: true };
    dishesStore.push(created);
    return created;
  },

  async getEntries({ from, to, mealType, dish, page = 1, pageSize = 50 } = {}) {
    await delay(110);
    let items = [...foodLogsStore].sort((a, b) => b.date.localeCompare(a.date));
    if (from) items = items.filter((l) => l.date >= from);
    if (to) items = items.filter((l) => l.date <= to);
    if (mealType) items = items.filter((l) => l.mealType === mealType);
    if (dish) items = items.filter((l) => l.item.toLowerCase() === dish.toLowerCase());
    const start = (page - 1) * pageSize;
    return {
      items: items.slice(start, start + pageSize).map((l) => ({
        id: l.id,
        batchId: l.batchId || l.id,
        entryDate: l.date,
        mealType: l.mealType,
        dish: l.item,
        quantityPrepared: l.prepared,
        quantityConsumed: l.consumed,
        leftover: l.leftover,
        wasteReason: l.reason,
        specialEvent: Boolean(l.specialEvent),
        notes: l.notes || '',
      })),
      total: items.length,
    };
  },

  async getGroupedEntries() {
    await delay(110);
    const sorted = [...foodLogsStore].sort((a, b) => b.date.localeCompare(a.date));
    const map = new Map();
    sorted.forEach((l) => {
      const key = `${l.date}__${l.mealType}`;
      if (!map.has(key)) {
        map.set(key, {
          entryDate: l.date,
          mealType: l.mealType,
          specialEvent: Boolean(l.specialEvent),
          totals: { prepared: 0, consumed: 0, leftover: 0 },
          items: [],
        });
      }
      const grp = map.get(key);
      grp.totals.prepared = Number((grp.totals.prepared + Number(l.prepared)).toFixed(1));
      grp.totals.consumed = Number((grp.totals.consumed + Number(l.consumed)).toFixed(1));
      grp.totals.leftover = Number((grp.totals.leftover + Number(l.leftover)).toFixed(1));
      grp.items.push({
        id: l.id,
        batchId: l.batchId || l.id,
        entryDate: l.date,
        mealType: l.mealType,
        dish: l.item,
        quantityPrepared: l.prepared,
        quantityConsumed: l.consumed,
        leftover: l.leftover,
        wasteReason: l.reason,
        specialEvent: Boolean(l.specialEvent),
        notes: l.notes || '',
      });
    });
    return Array.from(map.values());
  },

  async addEntries(entriesArray) {
    await delay(140);
    const batchId = `batch-${Date.now()}`;
    const created = entriesArray.map((e, idx) => {
      const prep = Number(e.quantityPrepared ?? e.prepared);
      const cons = Number(e.quantityConsumed ?? e.consumed);
      const left = Number(Math.max(0, prep - cons).toFixed(1));
      return {
        id: `log-${Date.now()}-${idx}`,
        batchId,
        date: e.entryDate ?? e.date,
        mealType: e.mealType,
        item: e.dish ?? e.item,
        prepared: prep,
        consumed: cons,
        leftover: left,
        reason: e.wasteReason ?? e.reason ?? (left === 0 ? 'None' : 'Overcooked'),
        specialEvent: Boolean(e.specialEvent),
        notes: e.notes?.trim() || '',
      };
    });
    foodLogsStore = [...created, ...foodLogsStore];
    return {
      batchId,
      count: created.length,
      entries: created.map((c) => ({
        id: c.id,
        batchId,
        entryDate: c.date,
        mealType: c.mealType,
        dish: c.item,
        quantityPrepared: c.prepared,
        quantityConsumed: c.consumed,
        leftover: c.leftover,
        wasteReason: c.reason,
        specialEvent: c.specialEvent,
        notes: c.notes,
      })),
    };
  },

  async addEntry(entry) {
    const res = await this.addEntries([entry]);
    return res.entries[0];
  },

  async updateEntry(id, patch) {
    await delay(120);
    const prep = Number(patch.quantityPrepared ?? patch.prepared);
    const cons = Number(patch.quantityConsumed ?? patch.consumed);
    const left = Number(Math.max(0, prep - cons).toFixed(1));
    let updated = null;
    foodLogsStore = foodLogsStore.map((l) => {
      if (l.id !== id) return l;
      updated = {
        ...l,
        date: patch.entryDate ?? patch.date ?? l.date,
        mealType: patch.mealType ?? l.mealType,
        item: patch.dish ?? patch.item ?? l.item,
        prepared: prep,
        consumed: cons,
        leftover: left,
        reason: patch.wasteReason ?? patch.reason ?? l.reason,
        specialEvent:
          patch.specialEvent !== undefined ? Boolean(patch.specialEvent) : l.specialEvent,
        notes: patch.notes ?? l.notes,
      };
      return updated;
    });
    if (!updated) throw new Error('Food log entry not found.');
    return {
      id: updated.id,
      batchId: updated.batchId || updated.id,
      entryDate: updated.date,
      mealType: updated.mealType,
      dish: updated.item,
      quantityPrepared: updated.prepared,
      quantityConsumed: updated.consumed,
      leftover: updated.leftover,
      wasteReason: updated.reason,
      specialEvent: Boolean(updated.specialEvent),
      notes: updated.notes || '',
    };
  },

  async deleteEntry(id) {
    await delay(100);
    foodLogsStore = foodLogsStore.filter((l) => l.id !== id);
    return { deletedId: id };
  },

  async getDashboardSummary() {
    await delay(120);
    const today = toISODate(new Date());
    const weekStart = addDays(today, -6);
    const monthStart = addDays(today, -29);

    const todayLogs = foodLogsStore.filter((l) => l.date === today);
    const wasteTodayKg = Number(
      todayLogs.reduce((sum, l) => sum + Number(l.leftover || 0), 0).toFixed(1)
    );
    const weekLogs = foodLogsStore.filter((l) => l.date >= weekStart && l.date <= today);
    const costLostThisWeekInr = Math.round(
      weekLogs.reduce((sum, l) => sum + Number(l.leftover || 0) * getItemPrice(l.item), 0)
    );
    const monthDemand = demandHistoryStore.filter((d) => d.date >= monthStart);
    const mealsSavedThisMonth = monthDemand.reduce((sum, d) => sum + d.mealsSaved, 0);

    return {
      wasteTodayKg,
      predictedDemandTomorrowMeals: 360,
      costLostThisWeekInr,
      mealsSavedThisMonth,
      trends: {
        wasteTodayPct: -5.0,
        predictedDemandPct: 8.0,
        costLostPct: -6.0,
        mealsSavedPct: 12.0,
      },
      sparklines: {
        wasteToday: [14.2, 13.5, 15.1, 12.8, 11.4, 10.9, wasteTodayKg || 9.8],
        predictedDemand: [330, 342, 355, 348, 360, 352, 360],
        costLost: [2450, 2180, 2310, 1950, 1890, 1740, costLostThisWeekInr || 1620],
        mealsSaved: [14, 18, 22, 21, 26, 29, 34],
      },
    };
  },

  async getPredictedVsActual(days = 14) {
    await delay(80);
    return demandHistoryStore.slice(-days).map((d) => ({
      date: d.date,
      predictedMeals: d.predictedMeals,
      actualMeals: d.actualMeals,
    }));
  },

  async getWasteByReason(days = 7) {
    await delay(80);
    const today = toISODate(new Date());
    const start = addDays(today, -(days - 1));
    const map = WASTE_REASONS.reduce((acc, r) => ({ ...acc, [r]: 0 }), {});
    foodLogsStore
      .filter((l) => l.date >= start && l.date <= today)
      .forEach((l) => {
        if (map[l.reason] !== undefined) {
          map[l.reason] = Number((map[l.reason] + Number(l.leftover || 0)).toFixed(1));
        }
      });
    return Object.entries(map).map(([reason, kg]) => ({ reason, kg }));
  },

  async getTopWastedItems(limit = 5) {
    await delay(80);
    const totals = {};
    foodLogsStore.slice(0, 42).forEach((l) => {
      if (!totals[l.item]) totals[l.item] = { dish: l.item, wasteKg: 0, costInr: 0 };
      totals[l.item].wasteKg += Number(l.leftover || 0);
      totals[l.item].costInr += Number(l.leftover || 0) * getItemPrice(l.item);
    });
    return Object.values(totals)
      .map((t) => ({
        dish: t.dish,
        wasteKg: Number(t.wasteKg.toFixed(1)),
        costInr: Math.round(t.costInr),
      }))
      .sort((a, b) => b.wasteKg - a.wasteKg)
      .slice(0, limit);
  },

  async getByMeal() {
    await delay(80);
    const today = toISODate(new Date());
    const map = {
      Breakfast: { preparedKg: 0, consumedKg: 0, wasteKg: 0 },
      Lunch: { preparedKg: 0, consumedKg: 0, wasteKg: 0 },
      Dinner: { preparedKg: 0, consumedKg: 0, wasteKg: 0 },
      Snacks: { preparedKg: 0, consumedKg: 0, wasteKg: 0 },
    };
    foodLogsStore
      .filter((l) => l.date === today)
      .forEach((l) => {
        if (map[l.mealType]) {
          map[l.mealType].preparedKg = Number((map[l.mealType].preparedKg + l.prepared).toFixed(1));
          map[l.mealType].consumedKg = Number((map[l.mealType].consumedKg + l.consumed).toFixed(1));
          map[l.mealType].wasteKg = Number((map[l.mealType].wasteKg + l.leftover).toFixed(1));
        }
      });
    return Object.entries(map).map(([mealType, vals]) => ({ mealType, ...vals }));
  },

  async getExpiringSoon(limit = 3) {
    const items = await this.getInventory();
    return items.slice(0, limit);
  },

  async getRecommendation() {
    const list = await this.getInsights();
    return list[0] || null;
  },

  async getAlertsSummary() {
    const alerts = await this.getInventoryAlerts();
    return {
      expiringCount: alerts.count,
      predictedDemandTomorrowMeals: 360,
      wasteChangePct: -5.0,
    };
  },

  async predictDemand({ date, mealType, specialEvent = false }) {
    await delay(160);
    const targetDate = date || addDays(toISODate(new Date()), 1);
    const base = mealType === 'Breakfast' ? 95 : mealType === 'Dinner' ? 125 : 170;
    const predictedMeals = specialEvent ? Math.round(base * 1.2) : base;
    const recommendedQuantityKg = Number((predictedMeals * 0.45 * 1.05).toFixed(1));
    return {
      date: targetDate,
      mealType,
      predictedMeals,
      recommendedQuantityKg,
      expectedWasteKg: Number((recommendedQuantityKg * 0.04).toFixed(1)),
      confidence: { level: 'High', percent: 89 },
      factors: [
        { name: 'Recent Average', impactPercent: 42 },
        { name: 'Weekday', impactPercent: 24 },
        { name: 'Meal Type', impactPercent: 18 },
        { name: 'Special Event or Holiday', impactPercent: specialEvent ? 12 : 10 },
        { name: 'Season', impactPercent: 6 },
      ],
      comparison: {
        modelMeals: predictedMeals,
        movingAverageMeals: base,
      },
      dishBreakdown: [
        { dish: 'Steamed Rice', recommendedKg: Number((recommendedQuantityKg * 0.35).toFixed(1)) },
        { dish: 'Sambar', recommendedKg: Number((recommendedQuantityKg * 0.25).toFixed(1)) },
        { dish: 'Chapati', recommendedKg: Number((recommendedQuantityKg * 0.22).toFixed(1)) },
        { dish: 'Dal Tadka', recommendedKg: Number((recommendedQuantityKg * 0.18).toFixed(1)) },
      ],
      modelVersion: 'mock-gb-v1',
    };
  },

  async getInsights({ mealType, priority } = {}) {
    await delay(100);
    let list = recommendationsStore.map((r) => ({
      id: r.id,
      type: r.category?.toLowerCase().includes('reuse')
        ? 'reuse'
        : r.category?.toLowerCase().includes('combo')
        ? 'combo'
        : 'reduce',
      title: r.title,
      reason: r.reason,
      suggestedAction: r.action,
      expectedSavingInr: r.expectedSavingInr,
      priority: r.priority,
      mealType: r.mealType,
    }));
    if (mealType && mealType !== 'All') {
      list = list.filter((i) => i.mealType === mealType);
    }
    if (priority && priority !== 'All') {
      list = list.filter((i) => i.priority === priority);
    }
    return list;
  },

  async getInventory({ search, status, sort = 'expiry_asc' } = {}) {
    await delay(100);
    const threshold = settingsStore.alertThresholdDays;
    let items = inventoryStore.map((i) => {
      const daysLeft = diffDaysFromToday(i.expiryDate);
      const itemStatus =
        daysLeft <= 0 ? 'expired' : daysLeft < threshold ? 'useSoon' : 'fresh';
      return {
        id: i.id,
        itemName: i.item,
        quantity: i.quantity,
        unit: i.unit,
        dateAdded: i.dateAdded,
        expiryDate: i.expiryDate,
        daysLeft,
        status: itemStatus,
      };
    });
    if (search) {
      const q = search.trim().toLowerCase();
      items = items.filter((i) => i.itemName.toLowerCase().includes(q));
    }
    if (status && status !== 'all') {
      items = items.filter((i) => i.status === status);
    }
    if (sort === 'expiry_desc') items.sort((a, b) => b.daysLeft - a.daysLeft);
    else if (sort === 'name_asc') items.sort((a, b) => a.itemName.localeCompare(b.itemName));
    else items.sort((a, b) => a.daysLeft - b.daysLeft);
    return items;
  },

  async getInventoryAlerts() {
    const items = await this.getInventory();
    const risky = items.filter((i) => i.status === 'expired' || i.status === 'useSoon');
    return { count: risky.length, items: risky };
  },

  async addInventoryItem(payload) {
    await delay(100);
    const created = {
      id: `inv-${Date.now()}`,
      item: (payload.itemName || payload.item).trim(),
      quantity: Number(payload.quantity),
      unit: payload.unit || 'kg',
      dateAdded: payload.dateAdded || toISODate(new Date()),
      expiryDate: payload.expiryDate,
    };
    inventoryStore = [created, ...inventoryStore];
    const items = await this.getInventory();
    return items.find((i) => i.id === created.id);
  },

  async updateInventoryItem(id, payload) {
    await delay(100);
    inventoryStore = inventoryStore.map((i) =>
      i.id === id
        ? {
            ...i,
            item: (payload.itemName || payload.item || i.item).trim(),
            quantity: Number(payload.quantity ?? i.quantity),
            unit: payload.unit || i.unit,
            dateAdded: payload.dateAdded || i.dateAdded,
            expiryDate: payload.expiryDate || i.expiryDate,
          }
        : i
    );
    const items = await this.getInventory();
    return items.find((i) => i.id === id);
  },

  async deleteInventoryItem(id) {
    await delay(80);
    inventoryStore = inventoryStore.filter((i) => i.id !== id);
    return { deletedId: id };
  },

  async getAnalytics({ from, to } = {}) {
    await delay(120);
    const filteredLogs = foodLogsStore.filter(
      (l) => (!from || l.date >= from) && (!to || l.date <= to)
    );
    const dailyMap = {};
    filteredLogs.forEach((l) => {
      if (!dailyMap[l.date]) dailyMap[l.date] = { date: l.date, wasteKg: 0, costInr: 0 };
      dailyMap[l.date].wasteKg = Number((dailyMap[l.date].wasteKg + l.leftover).toFixed(1));
      dailyMap[l.date].costInr += Math.round(l.leftover * getItemPrice(l.item));
    });
    const sorted = Object.values(dailyMap).sort((a, b) => a.date.localeCompare(b.date));
    const reasonMap = WASTE_REASONS.reduce((acc, r) => ({ ...acc, [r]: 0 }), {});
    filteredLogs.forEach((l) => {
      if (reasonMap[l.reason] !== undefined) {
        reasonMap[l.reason] = Number((reasonMap[l.reason] + l.leftover).toFixed(1));
      }
    });
    const itemMap = {};
    filteredLogs.forEach((l) => {
      itemMap[l.item] = Number(((itemMap[l.item] || 0) + l.leftover).toFixed(1));
    });
    return {
      wasteTrend: sorted.map((d) => ({ date: d.date, wasteKg: d.wasteKg })),
      costLostTrend: sorted.map((d) => ({ date: d.date, costInr: d.costInr })),
      wasteByReason: Object.entries(reasonMap).map(([reason, kg]) => ({ reason, kg })),
      itemWiseWaste: Object.entries(itemMap)
        .map(([dish, wasteKg]) => ({ dish, wasteKg }))
        .sort((a, b) => b.wasteKg - a.wasteKg)
        .slice(0, 8),
      mealsSavedTrend: demandHistoryStore
        .filter((d) => (!from || d.date >= from) && (!to || d.date <= to))
        .map((d) => ({ date: d.date, mealsSaved: d.mealsSaved })),
    };
  },

  async getReport({ type = 'waste', from, to } = {}) {
    await delay(100);
    if (type === 'inventory') {
      const items = await this.getInventory();
      return {
        columns: ['Item Name', 'Quantity', 'Unit', 'Date Added', 'Expiry Date', 'Days Left', 'Status'],
        rows: items.map((i) => [
          i.itemName,
          i.quantity,
          i.unit,
          i.dateAdded,
          i.expiryDate,
          i.daysLeft,
          i.status,
        ]),
      };
    }
    if (type === 'predictions') {
      const rows = demandHistoryStore
        .filter((d) => (!from || d.date >= from) && (!to || d.date <= to))
        .map((d) => [d.date, d.predictedMeals, d.actualMeals, d.actualMeals - d.predictedMeals]);
      return {
        columns: ['Date', 'Predicted Meals', 'Actual Meals', 'Variance'],
        rows,
      };
    }
    const rows = foodLogsStore
      .filter((l) => (!from || l.date >= from) && (!to || l.date <= to))
      .map((l) => [
        l.date,
        l.mealType,
        l.item,
        l.prepared,
        l.consumed,
        l.leftover,
        l.reason,
        Math.round(l.leftover * getItemPrice(l.item)),
      ]);
    return {
      columns: ['Date', 'Meal Type', 'Dish', 'Prepared (kg)', 'Consumed (kg)', 'Leftover (kg)', 'Waste Reason', 'Est. Loss (INR)'],
      rows,
    };
  },

  async getSettings() {
    await delay(80);
    return {
      alertThresholdDays: settingsStore.alertThresholdDays,
      kgPerMeal: settingsStore.kgPerMeal,
      defaultPricePerKg: settingsStore.defaultPricePerKg,
    };
  },

  async updateSettings(payload) {
    await delay(80);
    settingsStore = { ...settingsStore, ...payload };
    return {
      alertThresholdDays: settingsStore.alertThresholdDays,
      kgPerMeal: settingsStore.kgPerMeal,
      defaultPricePerKg: settingsStore.defaultPricePerKg,
    };
  },

  async getPrices() {
    await delay(80);
    return Object.entries(settingsStore.itemPrices).map(([itemName, pricePerKg]) => ({
      itemName,
      pricePerKg,
    }));
  },

  async updatePrices(list) {
    await delay(80);
    const next = {};
    list.forEach((p) => {
      next[p.itemName] = Number(p.pricePerKg);
    });
    settingsStore.itemPrices = { ...settingsStore.itemPrices, ...next };
    return this.getPrices();
  },

  async updateProfile({ fullName }) {
    await delay(80);
    return {
      id: usersStore[0].id,
      fullName,
      name: fullName,
      role: usersStore[0].role,
      kitchenId: 'kitchen-1',
      kitchenName: settingsStore.kitchenName,
      kitchen: settingsStore.kitchenName,
    };
  },

  async getKitchen() {
    await delay(80);
    return {
      id: 'kitchen-1',
      name: settingsStore.kitchenName,
      joinCode: mockJoinCode,
      alertThresholdDays: settingsStore.alertThresholdDays,
      kgPerMeal: settingsStore.kgPerMeal,
      defaultPricePerKg: settingsStore.defaultPricePerKg,
    };
  },

  async updateKitchen(payload) {
    await delay(80);
    if (payload.name) settingsStore.kitchenName = payload.name.trim();
    if (payload.alertThresholdDays !== undefined) {
      settingsStore.alertThresholdDays = Number(payload.alertThresholdDays);
    }
    if (payload.kgPerMeal !== undefined) {
      settingsStore.kgPerMeal = Number(payload.kgPerMeal);
    }
    if (payload.defaultPricePerKg !== undefined) {
      settingsStore.defaultPricePerKg = Number(payload.defaultPricePerKg);
    }
    return this.getKitchen();
  },

  async getKitchenTeam() {
    await delay(80);
    return {
      joinCode: mockJoinCode,
      kitchenName: settingsStore.kitchenName,
      members: usersStore.map((u) => ({
        id: u.id,
        fullName: u.fullName || u.name,
        role: u.role,
        createdAt: '2026-01-01T00:00:00Z',
      })),
    };
  },

  async regenerateJoinCode() {
    await delay(80);
    mockJoinCode = `K${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
    return { joinCode: mockJoinCode };
  },
};
