import { useCallback, useEffect, useState } from 'react';
import {
  BellRing,
  Building2,
  Check,
  Copy,
  KeyRound,
  Moon,
  RefreshCw,
  Save,
  Sun,
  User,
  Users,
} from 'lucide-react';
import {
  getKitchen,
  getKitchenTeam,
  getPrices,
  regenerateJoinCode,
} from '../api/mockApi';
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
  const { user, saveProfile, updateUserKitchen } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { saveKitchen, savePrices } = useAppData();
  const { showToast } = useToast();

  const isManager = user?.role === 'manager';

  const [fullName, setFullName] = useState(user?.fullName || user?.name || '');
  const [kitchenName, setKitchenName] = useState(user?.kitchenName || user?.kitchen || '');
  const [thresholdDays, setThresholdDays] = useState('3');
  const [kgPerMeal, setKgPerMeal] = useState('0.45');
  const [defaultPrice, setDefaultPrice] = useState('60');

  const [team, setTeam] = useState({ joinCode: '', kitchenName: '', members: [] });
  const [prices, setPrices] = useState([]);
  const [copied, setCopied] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingKitchen, setSavingKitchen] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [savingPrices, setSavingPrices] = useState(false);

  const loadSettingsData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const kitchenPromise = getKitchen();
      const pricesPromise = isManager ? getPrices() : Promise.resolve([]);
      const teamPromise = isManager ? getKitchenTeam() : Promise.resolve(null);

      const [kitchenData, priceRows, teamData] = await Promise.all([
        kitchenPromise,
        pricesPromise,
        teamPromise,
      ]);

      setKitchenName(kitchenData?.name || user?.kitchenName || '');
      setThresholdDays(String(kitchenData?.alertThresholdDays ?? 3));
      setKgPerMeal(String(kitchenData?.kgPerMeal ?? 0.45));
      setDefaultPrice(String(kitchenData?.defaultPricePerKg ?? 60));

      if (isManager) {
        setPrices(priceRows || []);
        if (teamData) {
          setTeam(teamData);
        }
      }
    } catch (err) {
      setError(err.message || 'Could not load settings.');
    } finally {
      setLoading(false);
    }
  }, [isManager, user?.kitchenName]);

  useEffect(() => {
    loadSettingsData();
  }, [loadSettingsData]);

  useEffect(() => {
    if (user) {
      setFullName(user.fullName || user.name || '');
      setKitchenName(user.kitchenName || user.kitchen || '');
    }
  }, [user]);

  const handleProfileSave = async (e) => {
    e.preventDefault();
    if (fullName.trim().length < 2) {
      showToast('Full name must be at least 2 characters.', 'error');
      return;
    }
    setSavingProfile(true);
    try {
      await saveProfile({ fullName: fullName.trim() });
      showToast('Profile name updated.', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to update profile.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleKitchenSave = async (e) => {
    e.preventDefault();
    const cleanedName = kitchenName.trim();
    const thresholdNum = Number(thresholdDays);
    const kgNum = Number(kgPerMeal);
    const defaultPriceNum = Number(defaultPrice);

    if (cleanedName.length < 2) {
      showToast('Kitchen name must be at least 2 characters.', 'error');
      return;
    }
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

    setSavingKitchen(true);
    try {
      const updated = await saveKitchen({
        name: cleanedName,
        alertThresholdDays: thresholdNum,
        kgPerMeal: kgNum,
        defaultPricePerKg: defaultPriceNum,
      });
      setTeam((prev) => ({ ...prev, kitchenName: updated.name }));
      showToast('Kitchen details & parameters saved.', 'success');
    } catch (err) {
      showToast(err.message || 'Could not save kitchen settings.', 'error');
    } finally {
      setSavingKitchen(false);
    }
  };

  const handleCopyCode = async () => {
    if (!team.joinCode) return;
    try {
      await navigator.clipboard.writeText(team.joinCode);
      setCopied(true);
      showToast('Join code copied to clipboard.', 'success');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Could not copy automatically. Please copy the code manually.', 'warning');
    }
  };

  const handleRegenerateCode = async () => {
    setRegenerating(true);
    try {
      const res = await regenerateJoinCode();
      setTeam((prev) => ({ ...prev, joinCode: res.joinCode }));
      updateUserKitchen({ joinCode: res.joinCode });
      showToast(`New join code generated: ${res.joinCode}`, 'success');
    } catch (err) {
      showToast(err.message || 'Could not regenerate join code.', 'error');
    } finally {
      setRegenerating(false);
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
        {isManager && <SkeletonBox className="h-72 rounded-2xl" />}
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
        eyebrow="Account & Kitchen"
        title="Settings & Profile"
        subtitle={
          isManager
            ? 'Manage your profile, theme, kitchen parameters, team join code, and dish pricing.'
            : 'Manage your display name and theme preference for your assigned kitchen.'
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card
          eyebrow="Account"
          title="Profile Information"
          subtitle="Update your personal display name"
          className="lg:col-span-6"
          action={
            <Badge variant={isManager ? 'info' : 'success'}>
              {isManager ? 'Manager' : 'Staff'}
            </Badge>
          }
        >
          <form onSubmit={handleProfileSave} className="space-y-4">
            <Input
              label="Full Name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />

            <div className="rounded-xl border border-copper/25 bg-cream px-4 py-3 dark:border-copper/20 dark:bg-surface-darkElevated">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-copper">
                Assigned Kitchen
              </p>
              <div className="mt-1 flex items-center gap-2 text-[15px] font-medium text-ink dark:text-cream">
                <Building2 className="h-4 w-4 shrink-0 text-copper" aria-hidden="true" />
                <span>{user?.kitchenName || kitchenName || 'Unassigned'}</span>
              </div>
              {!isManager && (
                <p className="mt-1 text-[12px] text-ink-muted dark:text-ink-muted">
                  Only your kitchen manager can rename the kitchen or adjust parameters.
                </p>
              )}
            </div>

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

          {!isManager && (
            <Card
              eyebrow="Kitchen Parameters"
              title={kitchenName || 'Assigned Kitchen'}
              subtitle="Read-only thresholds set by your kitchen manager"
            >
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-xl border border-copper/25 bg-cream p-3 dark:border-copper/20 dark:bg-surface-darkElevated">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-copper">
                    Alert Window
                  </p>
                  <p className="num-tabular mt-1 font-display text-xl font-semibold text-maroon-heading dark:text-cream">
                    {thresholdDays} d
                  </p>
                </div>
                <div className="rounded-xl border border-copper/25 bg-cream p-3 dark:border-copper/20 dark:bg-surface-darkElevated">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-copper">
                    Kg / Meal
                  </p>
                  <p className="num-tabular mt-1 font-display text-xl font-semibold text-maroon-heading dark:text-cream">
                    {kgPerMeal}
                  </p>
                </div>
                <div className="rounded-xl border border-copper/25 bg-cream p-3 dark:border-copper/20 dark:bg-surface-darkElevated">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-copper">
                    Fallback Rate
                  </p>
                  <p className="num-tabular mt-1 font-display text-xl font-semibold text-maroon-heading dark:text-cream">
                    ₹{defaultPrice}
                  </p>
                </div>
              </div>
            </Card>
          )}
        </div>
      </div>

      {isManager && (
        <>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <Card
              eyebrow="Manager Controls"
              title="Kitchen"
              subtitle="Rename your kitchen and configure waste & forecasting parameters"
              className="lg:col-span-6"
            >
              <form onSubmit={handleKitchenSave} className="space-y-4">
                <Input
                  label="Kitchen / Hotel Name"
                  value={kitchenName}
                  onChange={(e) => setKitchenName(e.target.value)}
                  required
                />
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
                <div className="flex justify-end pt-1">
                  <Button type="submit" loading={savingKitchen}>
                    <BellRing className="h-4 w-4" aria-hidden="true" />
                    <span>Save Kitchen Settings</span>
                  </Button>
                </div>
              </form>
            </Card>

            <Card
              eyebrow="Access & Roster"
              title="Team"
              subtitle="Share your kitchen join code with staff members"
              className="lg:col-span-6"
              action={
                <Badge variant="info">
                  {team.members.length} {team.members.length === 1 ? 'Member' : 'Members'}
                </Badge>
              }
            >
              <div className="space-y-5">
                <div className="rounded-2xl border border-copper/35 bg-gradient-to-br from-cream to-blush/40 p-4 dark:border-copper/25 dark:from-surface-darkElevated dark:to-surface-darkCard">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-copper">
                        <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Kitchen Join Code</span>
                      </p>
                      <p className="num-tabular mt-1 font-mono text-2xl font-bold tracking-[0.22em] text-maroon-heading dark:text-cream">
                        {team.joinCode || '------'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={handleCopyCode}
                      >
                        {copied ? (
                          <Check className="h-4 w-4 text-status-fresh" />
                        ) : (
                          <Copy className="h-4 w-4" />
                        )}
                        <span>{copied ? 'Copied' : 'Copy'}</span>
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        loading={regenerating}
                        onClick={handleRegenerateCode}
                      >
                        <RefreshCw className="h-4 w-4" />
                        <span>Regenerate</span>
                      </Button>
                    </div>
                  </div>
                </div>

                <div>
                  <p className="mb-2.5 flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.16em] text-ink-muted">
                    <Users className="h-3.5 w-3.5 text-copper" aria-hidden="true" />
                    <span>Kitchen Team</span>
                  </p>
                  <ul className="divide-y divide-blush rounded-xl border border-copper/25 bg-cream dark:divide-copper/15 dark:border-copper/20 dark:bg-surface-darkElevated">
                    {team.members.map((member) => (
                      <li
                        key={member.id}
                        className="flex items-center justify-between gap-3 px-4 py-3"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-maroon/15 font-display text-sm font-semibold text-maroon dark:bg-copper/20 dark:text-cream">
                            {(member.fullName || '?').charAt(0).toUpperCase()}
                          </div>
                          <span className="truncate text-[14px] font-medium text-ink dark:text-cream">
                            {member.fullName}
                          </span>
                        </div>
                        <Badge variant={member.role === 'manager' ? 'info' : 'success'}>
                          {member.role === 'manager' ? 'Manager' : 'Staff'}
                        </Badge>
                      </li>
                    ))}
                    {team.members.length === 0 && (
                      <li className="px-4 py-3 text-[13px] text-ink-muted">
                        No team members found yet.
                      </li>
                    )}
                  </ul>
                </div>
              </div>
            </Card>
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
        </>
      )}
    </div>
  );
}
