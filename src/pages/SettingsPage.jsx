import { useCallback, useEffect, useState } from 'react';
import { BellRing, Moon, Save, Sun, User } from 'lucide-react';
import { getPrices, getSettings } from '../api/mockApi';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useAppData } from '../context/AppDataContext';
import { useToast } from '../context/ToastContext';
import Card from '../components/Card';
import Input from '../components/Input';
import Button from '../components/Button';
import Badge from '../components/Badge';
import SectionHeader from '../components/SectionHeader';
import ErrorCard from '../components/ErrorCard';
import { SkeletonBox } from '../components/Skeleton';

export default function SettingsPage() {
  const { user, saveProfile } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { saveSettings, savePrices } = useAppData();
  const { showToast } = useToast();

  const [profile, setProfile] = useState({
    fullName: user?.fullName || user?.name || '',
    kitchenName: user?.kitchenName || user?.kitchen || '',
  });
  const [thresholdDays, setThresholdDays] = useState('3');
  const [kgPerMeal, setKgPerMeal] = useState('0.45');
  const [defaultPrice, setDefaultPrice] = useState('60');
  const [prices, setPrices] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [savingPrices, setSavingPrices] = useState(false);

  const loadSettingsData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [s, p] = await Promise.all([getSettings(), getPrices()]);
      setThresholdDays(String(s?.alertThresholdDays ?? 3));
      setKgPerMeal(String(s?.kgPerMeal ?? 0.45));
      setDefaultPrice(String(s?.defaultPricePerKg ?? 60));
      setPrices(p || []);
    } catch (err) {
      setError(err.message || 'Could not load settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettingsData();
  }, [loadSettingsData]);

  useEffect(() => {
    if (user) {
      setProfile({
        fullName: user.fullName || user.name || '',
        kitchenName: user.kitchenName || user.kitchen || '',
      });
    }
  }, [user]);

  const handleProfileSave = async (e) => {
    e.preventDefault();
    if (!profile.fullName.trim()) {
      showToast('Name cannot be empty.', 'error');
      return;
    }
    setSavingProfile(true);
    try {
      await saveProfile({
        fullName: profile.fullName.trim(),
        kitchenName: profile.kitchenName.trim() || 'North Campus Hostel',
      });
      showToast('Profile updated.', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to update profile.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSettingsSave = async (e) => {
    e.preventDefault();
    const thresholdNum = Number(thresholdDays);
    const kgNum = Number(kgPerMeal);
    const defaultPriceNum = Number(defaultPrice);

    if (Number.isNaN(thresholdNum) || thresholdNum < 0 || thresholdNum > 30) {
      showToast('Alert threshold must be between 0 and 30 days.', 'error');
      return;
    }
    if (Number.isNaN(kgNum) || kgNum <= 0 || kgNum > 5) {
      showToast('Kg per meal must be between 0.1 and 5.', 'error');
      return;
    }
    if (Number.isNaN(defaultPriceNum) || defaultPriceNum < 0) {
      showToast('Default price must be 0 or higher.', 'error');
      return;
    }

    setSavingSettings(true);
    try {
      await saveSettings({
        alertThresholdDays: thresholdNum,
        kgPerMeal: kgNum,
        defaultPricePerKg: defaultPriceNum,
      });
      showToast('Kitchen settings saved.', 'success');
    } catch (err) {
      showToast(err.message || 'Could not save settings.', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handlePricesSave = async (e) => {
    e.preventDefault();
    const payload = [];
    for (const row of prices) {
      const num = Number(row.pricePerKg);
      if (Number.isNaN(num) || num < 0) {
        showToast(`Invalid price for ${row.itemName}.`, 'error');
        return;
      }
      payload.push({ itemName: row.itemName, pricePerKg: num });
    }

    setSavingPrices(true);
    try {
      const updated = await savePrices(payload);
      setPrices(updated || payload);
      showToast('Dish prices saved.', 'success');
    } catch (err) {
      showToast(err.message || 'Could not save item prices.', 'error');
    } finally {
      setSavingPrices(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <SkeletonBox className="h-24 w-full" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <SkeletonBox className="h-64 rounded-2xl" />
          <SkeletonBox className="h-64 rounded-2xl" />
        </div>
        <SkeletonBox className="h-72 rounded-2xl" />
      </div>
    );
  }

  if (error) {
    return (
      <ErrorCard
        title="Could not load settings"
        message={error}
        onRetry={loadSettingsData}
      />
    );
  }

  return (
    <div className="space-y-10">
      <SectionHeader
        eyebrow="Preferences & Valuation"
        title="Settings & Profile"
        subtitle="Manage your kitchen profile, theme preference, expiry lead time, and dish pricing."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card
          eyebrow="Account"
          title="Profile Information"
          subtitle="Manage your kitchen account details"
          className="lg:col-span-6"
          action={
            <Badge variant={user?.role === 'manager' ? 'info' : 'success'}>
              {user?.role === 'manager' ? 'Manager' : 'Staff'}
            </Badge>
          }
        >
          <form onSubmit={handleProfileSave} className="space-y-4">
            <Input
              label="Full Name"
              value={profile.fullName}
              onChange={(e) => setProfile({ ...profile, fullName: e.target.value })}
              required
            />
            <Input
              label="Kitchen / Canteen"
              value={profile.kitchenName}
              onChange={(e) =>
                setProfile({ ...profile, kitchenName: e.target.value })
              }
              required
            />
            <div className="flex justify-end pt-1">
              <Button type="submit" loading={savingProfile}>
                <User className="h-4 w-4" aria-hidden="true" />
                <span>Save Profile</span>
              </Button>
            </div>
          </form>
        </Card>

        <div className="space-y-6 lg:col-span-6">
          <Card
            eyebrow="Appearance"
            title="Theme Mode"
            subtitle="Switch between warm cream and deep aubergine dark mode"
          >
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-copper/25 bg-cream p-4 dark:border-copper/20 dark:bg-surface-darkElevated">
              <div className="flex items-center gap-3">
                {theme === 'dark' ? (
                  <Moon className="h-5 w-5 text-copper" />
                ) : (
                  <Sun className="h-5 w-5 text-copper" />
                )}
                <div>
                  <p className="text-[15px] font-semibold text-ink dark:text-cream">
                    {theme === 'dark' ? 'Deep Aubergine Mode' : 'Warm Cream Mode'}
                  </p>
                  <p className="text-[13px] text-ink-muted dark:text-ink-muted">
                    Stored in React state for the current session
                  </p>
                </div>
              </div>
              <Button variant="secondary" onClick={toggleTheme}>
                {theme === 'dark' ? 'Switch to Light' : 'Switch to Dark'}
              </Button>
            </div>
          </Card>

          <Card
            eyebrow="Thresholds"
            title="Kitchen Parameters"
            subtitle="Configure expiry threshold, meal portion weight, and fallback cost"
          >
            <form onSubmit={handleSettingsSave} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Input
                  label="Alert Threshold (days)"
                  type="number"
                  min="0"
                  max="30"
                  value={thresholdDays}
                  onChange={(e) => setThresholdDays(e.target.value)}
                />
                <Input
                  label="Kg per Meal"
                  type="number"
                  step="0.01"
                  min="0.1"
                  max="5"
                  value={kgPerMeal}
                  onChange={(e) => setKgPerMeal(e.target.value)}
                />
                <Input
                  label="Fallback Price (₹/kg)"
                  type="number"
                  min="0"
                  value={defaultPrice}
                  onChange={(e) => setDefaultPrice(e.target.value)}
                />
              </div>
              <div className="flex justify-end">
                <Button type="submit" variant="secondary" loading={savingSettings}>
                  <BellRing className="h-4 w-4" aria-hidden="true" />
                  <span>Update Parameters</span>
                </Button>
              </div>
            </form>
          </Card>
        </div>
      </div>

      <SectionHeader
        eyebrow="Cost Table"
        title="Menu Item Valuation (INR / kg)"
        subtitle="Used to calculate weekly cost lost and potential savings across dashboards and reports."
      />

      <Card>
        <form onSubmit={handlePricesSave} className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {prices.map((row, idx) => (
              <div
                key={row.itemName}
                className="flex items-center justify-between gap-3 rounded-xl border border-copper/25 bg-cream px-4 py-3 dark:border-copper/20 dark:bg-surface-darkElevated"
              >
                <label
                  htmlFor={`price-${row.itemName}`}
                  className="truncate text-[15px] font-medium text-ink dark:text-cream"
                >
                  {row.itemName}
                </label>
                <div className="flex items-center gap-1.5">
                  <span className="text-[13px] font-semibold text-copper">₹</span>
                  <input
                    id={`price-${row.itemName}`}
                    type="number"
                    min="0"
                    step="1"
                    value={row.pricePerKg}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPrices((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, pricePerKg: val } : item
                        )
                      );
                    }}
                    className="num-tabular min-h-[42px] w-24 rounded-xl border border-copper/30 bg-cream-card px-3 py-1 text-right text-[15px] font-semibold text-ink transition-all focus:border-maroon focus:outline-none focus:ring-4 focus:ring-blush/70 dark:border-copper/25 dark:bg-surface-darkCard dark:text-cream"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end">
            <Button type="submit" loading={savingPrices}>
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>Save Prices</span>
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
