import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  getAlertsSummary,
  getPrices,
  getSettings,
  updateKitchen as apiUpdateKitchen,
  updatePrices as apiUpdatePrices,
  updateSettings as apiUpdateSettings,
} from '../api/mockApi';
import { useAuth } from './AuthContext';

const AppDataContext = createContext(null);

const DEFAULT_SETTINGS = {
  alertThresholdDays: 3,
  kgPerMeal: 0.45,
  defaultPricePerKg: 60,
  kitchenName: '',
};

export function AppDataProvider({ children }) {
  const { token, user, updateUserKitchen } = useAuth();
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [itemPrices, setItemPrices] = useState({});
  const [alertsSummary, setAlertsSummary] = useState({
    expiringCount: 0,
    predictedDemandTomorrowMeals: 0,
    wasteChangePct: 0,
  });
  const [dashboardRefreshKey, setDashboardRefreshKey] = useState(0);

  const refreshAlerts = useCallback(async () => {
    if (!token) return;
    try {
      const [summary, currentSettings, priceRows] = await Promise.all([
        getAlertsSummary(),
        getSettings(),
        getPrices(),
      ]);
      setAlertsSummary({
        expiringCount: Number(summary?.expiringCount ?? 0),
        predictedDemandTomorrowMeals: Number(summary?.predictedDemandTomorrowMeals ?? 0),
        wasteChangePct: Number(summary?.wasteChangePct ?? 0),
      });
      setSettings((prev) => ({
        ...prev,
        ...currentSettings,
        kitchenName: user?.kitchenName || prev.kitchenName,
      }));
      const priceMap = {};
      (priceRows || []).forEach((p) => {
        priceMap[p.itemName] = Number(p.pricePerKg);
      });
      setItemPrices(priceMap);
    } catch {
      // Errors are surfaced by page-level loaders
    }
  }, [token, user?.kitchenName]);

  useEffect(() => {
    if (token) {
      refreshAlerts();
    } else {
      setAlertsSummary({
        expiringCount: 0,
        predictedDemandTomorrowMeals: 0,
        wasteChangePct: 0,
      });
    }
  }, [token, refreshAlerts]);

  const refreshDashboardData = useCallback(() => {
    setDashboardRefreshKey((k) => k + 1);
    refreshAlerts();
  }, [refreshAlerts]);

  const saveSettings = async (patch) => {
    const updated = await apiUpdateSettings(patch);
    setSettings((prev) => ({ ...prev, ...updated }));
    await refreshAlerts();
    setDashboardRefreshKey((k) => k + 1);
    return updated;
  };

  const saveKitchen = async (patch) => {
    const updated = await apiUpdateKitchen(patch);
    setSettings((prev) => ({
      ...prev,
      kitchenName: updated.name,
      alertThresholdDays: updated.alertThresholdDays,
      kgPerMeal: updated.kgPerMeal,
      defaultPricePerKg: updated.defaultPricePerKg,
    }));
    updateUserKitchen({ name: updated.name, joinCode: updated.joinCode });
    await refreshAlerts();
    setDashboardRefreshKey((k) => k + 1);
    return updated;
  };

  const savePrices = async (priceList) => {
    const updatedList = await apiUpdatePrices(priceList);
    const priceMap = {};
    (updatedList || []).forEach((p) => {
      priceMap[p.itemName] = Number(p.pricePerKg);
    });
    setItemPrices(priceMap);
    setDashboardRefreshKey((k) => k + 1);
    return updatedList;
  };

  return (
    <AppDataContext.Provider
      value={{
        settings: { ...settings, itemPrices },
        itemPrices,
        alertsSummary,
        alertCount: alertsSummary.expiringCount,
        dashboardRefreshKey,
        refreshAlerts,
        refreshDashboardData,
        saveSettings,
        saveKitchen,
        savePrices,
      }}
    >
      {children}
    </AppDataContext.Provider>
  );
}

export function useAppData() {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used inside AppDataProvider');
  return ctx;
}
