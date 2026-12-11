import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  Coffee,
  Cookie,
  Edit3,
  Flame,
  Plus,
  Search,
  Soup,
  Trash2,
  Utensils,
  UtensilsCrossed,
  Wheat,
  X,
} from 'lucide-react';
import {
  addDish,
  addEntries,
  deleteEntry,
  getDishes,
  getGroupedEntries,
  updateEntry,
} from '../api/mockApi';
import {
  ENTRY_MEAL_TYPES,
  ENTRY_WASTE_REASONS,
} from '../utils/constants';
import { useAppData } from '../context/AppDataContext';
import { useToast } from '../context/ToastContext';
import { formatDateShort, formatINR, toISODate } from '../utils/formatters';
import Card from '../components/Card';
import Input from '../components/Input';
import Select from '../components/Select';
import Button from '../components/Button';
import Badge from '../components/Badge';
import Modal from '../components/Modal';
import EmptyState from '../components/EmptyState';
import SectionHeader from '../components/SectionHeader';
import ErrorCard from '../components/ErrorCard';
import { SkeletonBox } from '../components/Skeleton';

function getDishIcon(dishName) {
  const lower = dishName.toLowerCase();
  if (lower.includes('rice') || lower.includes('pulao') || lower.includes('chapati')) {
    return Wheat;
  }
  if (lower.includes('sambar') || lower.includes('rasam') || lower.includes('dal') || lower.includes('curry')) {
    return Soup;
  }
  if (lower.includes('idli') || lower.includes('dosa') || lower.includes('upma') || lower.includes('poha')) {
    return Coffee;
  }
  if (lower.includes('payasam') || lower.includes('curd')) {
    return Cookie;
  }
  if (lower.includes('egg') || lower.includes('paneer')) {
    return Flame;
  }
  return UtensilsCrossed;
}

const BACKEND_FIELD_MAP = {
  quantityPrepared: 'prepared',
  quantityConsumed: 'consumed',
  wasteReason: 'reason',
  dish: 'rowMessage',
};

export default function DailyEntryPage() {
  // Shared submission fields
  const [date, setDate] = useState(toISODate(new Date()));
  const [mealType, setMealType] = useState('Lunch');
  const [specialEvent, setSpecialEvent] = useState(false);
  const [notes, setNotes] = useState('');

  // Dish picker state
  const [availableDishes, setAvailableDishes] = useState([]);
  const [loadingDishes, setLoadingDishes] = useState(true);
  const [dishesError, setDishesError] = useState(null);
  const [dishSearch, setDishSearch] = useState('');
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [customDishName, setCustomDishName] = useState('');
  const [customDishError, setCustomDishError] = useState('');
  const [addingDish, setAddingDish] = useState(false);

  // Selected dish rows in tick order: [{ dish, prepared, consumed, reason }]
  const [rows, setRows] = useState([]);
  const [rowErrors, setRowErrors] = useState({});
  const [sharedErrors, setSharedErrors] = useState({});
  const [pickerError, setPickerError] = useState('');

  // Confirmation modal before removing a row that already has numbers typed
  const [pendingRemoveDish, setPendingRemoveDish] = useState(null);

  // Grouped recent entries & edit modal state
  const [groupedLogs, setGroupedLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [logsError, setLogsError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState({});

  const [editRecord, setEditRecord] = useState(null);
  const [editErrors, setEditErrors] = useState({});
  const [savingEdit, setSavingEdit] = useState(false);

  const pickerRef = useRef(null);
  const rowRefs = useRef({});

  const { settings, refreshDashboardData } = useAppData();
  const { showToast } = useToast();

  const loadDishes = useCallback(async () => {
    setLoadingDishes(true);
    setDishesError(null);
    try {
      const list = await getDishes();
      setAvailableDishes((list || []).map((d) => d.name));
    } catch (err) {
      setDishesError(err.message || 'Could not load dishes.');
    } finally {
      setLoadingDishes(false);
    }
  }, []);

  const loadGroupedLogs = useCallback(async () => {
    setLoadingLogs(true);
    setLogsError(null);
    try {
      const data = await getGroupedEntries();
      setGroupedLogs(data || []);
    } catch (err) {
      setLogsError(err.message || 'Could not load recent entries.');
    } finally {
      setLoadingLogs(false);
    }
  }, []);

  useEffect(() => {
    loadDishes();
    loadGroupedLogs();
  }, [loadDishes, loadGroupedLogs]);

  const selectedSet = useMemo(() => new Set(rows.map((r) => r.dish)), [rows]);

  const filteredDishes = useMemo(() => {
    const q = dishSearch.trim().toLowerCase();
    if (!q) return availableDishes;
    return availableDishes.filter((d) => d.toLowerCase().includes(q));
  }, [availableDishes, dishSearch]);

  // Live summary totals
  const summary = useMemo(() => {
    let totalPrepared = 0;
    let totalConsumed = 0;
    let totalLeftover = 0;
    let estimatedCost = 0;
    let hasAnyPricedLeftover = false;

    rows.forEach((r) => {
      const prep = parseFloat(r.prepared);
      const cons = parseFloat(r.consumed);
      if (!Number.isNaN(prep) && prep >= 0) totalPrepared += prep;
      if (!Number.isNaN(cons) && cons >= 0) totalConsumed += cons;
      if (!Number.isNaN(prep) && !Number.isNaN(cons) && prep >= cons) {
        const left = prep - cons;
        totalLeftover += left;
        const unitPrice = settings?.itemPrices?.[r.dish];
        if (typeof unitPrice === 'number' && unitPrice > 0) {
          hasAnyPricedLeftover = true;
          estimatedCost += left * unitPrice;
        }
      }
    });

    return {
      dishCount: rows.length,
      totalPrepared: Number(totalPrepared.toFixed(1)),
      totalConsumed: Number(totalConsumed.toFixed(1)),
      totalLeftover: Number(totalLeftover.toFixed(1)),
      estimatedCost: hasAnyPricedLeftover ? Math.round(estimatedCost) : null,
    };
  }, [rows, settings]);

  const handleToggleDish = (dish) => {
    setPickerError('');
    if (selectedSet.has(dish)) {
      const existing = rows.find((r) => r.dish === dish);
      const hasTypedNumbers =
        existing && (existing.prepared.trim() !== '' || existing.consumed.trim() !== '');
      if (hasTypedNumbers) {
        setPendingRemoveDish(dish);
      } else {
        removeRowImmediately(dish);
      }
      return;
    }

    setRows((prev) => [
      ...prev,
      {
        dish,
        prepared: '',
        consumed: '',
        reason: ENTRY_WASTE_REASONS[0],
      },
    ]);
  };

  const removeRowImmediately = (dish) => {
    setRows((prev) => prev.filter((r) => r.dish !== dish));
    setRowErrors((prev) => {
      const copy = { ...prev };
      delete copy[dish];
      return copy;
    });
    setPendingRemoveDish(null);
  };

  const handleRowChange = (dish, field, value) => {
    setRows((prev) =>
      prev.map((row) => {
        if (row.dish !== dish) return row;
        const updated = { ...row, [field]: value };

        const prep = Number(updated.prepared);
        const cons = Number(updated.consumed);
        const bothEntered =
          updated.prepared !== '' &&
          updated.consumed !== '' &&
          !Number.isNaN(prep) &&
          !Number.isNaN(cons);

        if (bothEntered) {
          const left = Number((prep - cons).toFixed(1));
          if (left === 0) {
            updated.reason = 'None';
          } else if (left > 0 && updated.reason === 'None' && field !== 'reason') {
            updated.reason = ENTRY_WASTE_REASONS[0];
          }
        }
        return updated;
      })
    );

    setRowErrors((prev) => {
      if (!prev[dish]) return prev;
      const copy = { ...prev };
      delete copy[dish];
      return copy;
    });
  };

  const handleAddCustomDish = async (e) => {
    e.preventDefault();
    const cleaned = customDishName.trim();
    if (cleaned.length < 2) {
      setCustomDishError('Enter at least 2 characters.');
      return;
    }

    setAddingDish(true);
    try {
      const created = await addDish(cleaned);
      const dishName = created.name || cleaned;
      setAvailableDishes((prev) =>
        prev.some((d) => d.toLowerCase() === dishName.toLowerCase())
          ? prev
          : [...prev, dishName]
      );
      if (!selectedSet.has(dishName)) {
        setRows((prev) => [
          ...prev,
          {
            dish: dishName,
            prepared: '',
            consumed: '',
            reason: ENTRY_WASTE_REASONS[0],
          },
        ]);
      }
      setPickerError('');
      setCustomDishName('');
      setCustomDishError('');
      setShowCustomInput(false);
      showToast(`Added "${dishName}" to dish picker.`, 'success');
    } catch (err) {
      setCustomDishError(err.message || 'Could not add custom dish.');
    } finally {
      setAddingDish(false);
    }
  };

  const validateAll = () => {
    const nextShared = {};
    if (!date) nextShared.date = 'Date is required.';
    if (!mealType) nextShared.mealType = 'Select a meal type.';
    setSharedErrors(nextShared);

    if (rows.length === 0) {
      setPickerError('Select at least one dish before saving.');
      pickerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return false;
    }
    setPickerError('');

    const nextRowErrors = {};
    let firstInvalidDish = null;

    rows.forEach((row) => {
      const errs = {};
      const prep = Number(row.prepared);
      const cons = Number(row.consumed);

      if (row.prepared === '' || Number.isNaN(prep)) {
        errs.prepared = 'Required';
      } else if (prep < 0) {
        errs.prepared = 'Cannot be negative';
      } else if (prep === 0) {
        errs.prepared = 'Must be > 0';
      }

      if (row.consumed === '' || Number.isNaN(cons)) {
        errs.consumed = 'Required';
      } else if (cons < 0) {
        errs.consumed = 'Cannot be negative';
      } else if (!Number.isNaN(prep) && prep >= 0 && cons > prep) {
        errs.consumed = 'Consumed cannot be greater than prepared.';
      }

      const leftover =
        !Number.isNaN(prep) && !Number.isNaN(cons)
          ? Number((prep - cons).toFixed(1))
          : null;

      if (leftover !== null && leftover > 0 && (!row.reason || row.reason === 'None')) {
        errs.reason = 'Select a waste reason when leftover > 0.';
      }

      if (Object.keys(errs).length > 0) {
        nextRowErrors[row.dish] = errs;
        if (!firstInvalidDish) firstInvalidDish = row.dish;
      }
    });

    setRowErrors(nextRowErrors);

    if (Object.keys(nextShared).length > 0) return false;

    if (firstInvalidDish) {
      rowRefs.current[firstInvalidDish]?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
      return false;
    }

    return true;
  };

  const handleSaveBatch = async (e) => {
    e.preventDefault();
    if (!validateAll()) return;

    setSaving(true);
    try {
      const payload = rows.map((row) => {
        const prepared = Number(row.prepared);
        const consumed = Number(row.consumed);
        const leftover = Number(Math.max(0, prepared - consumed).toFixed(1));
        return {
          entryDate: date,
          mealType,
          dish: row.dish,
          quantityPrepared: prepared,
          quantityConsumed: consumed,
          wasteReason: leftover === 0 ? 'None' : row.reason,
          specialEvent,
          notes,
        };
      });

      const res = await addEntries(payload);
      const count = res?.count ?? payload.length;

      showToast(
        `${count} ${count === 1 ? 'dish' : 'dishes'} logged for ${mealType}`,
        'success'
      );

      setRows([]);
      setRowErrors({});
      setPickerError('');
      setSpecialEvent(false);
      setNotes('');

      await Promise.all([loadGroupedLogs(), Promise.resolve(refreshDashboardData())]);
    } catch (err) {
      const msg = err.message || 'Could not save entries.';
      if (err.index !== null && err.index !== undefined && rows[err.index]) {
        const targetDish = rows[err.index].dish;
        const localField = BACKEND_FIELD_MAP[err.field] || 'rowMessage';
        setRowErrors((prev) => ({
          ...prev,
          [targetDish]: {
            ...(prev[targetDish] || {}),
            [localField]: msg,
          },
        }));
        rowRefs.current[targetDish]?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      } else if (err.field && (err.field === 'entryDate' || err.field === 'mealType')) {
        setSharedErrors((prev) => ({
          ...prev,
          [err.field === 'entryDate' ? 'date' : 'mealType']: msg,
        }));
      }
      showToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleGroupExpand = (key) => {
    setExpandedGroups((prev) => ({
      ...prev,
      [key]: prev[key] === undefined ? false : !prev[key],
    }));
  };

  const handleDeleteLog = async (id) => {
    try {
      await deleteEntry(id);
      showToast('Dish entry deleted.', 'info');
      await Promise.all([loadGroupedLogs(), Promise.resolve(refreshDashboardData())]);
    } catch (err) {
      showToast(err.message || 'Failed to delete entry.', 'error');
    }
  };

  const openEditModal = (entry) => {
    setEditRecord({
      ...entry,
      prepared: String(entry.quantityPrepared),
      consumed: String(entry.quantityConsumed),
      reason: entry.wasteReason || 'None',
      notes: entry.notes || '',
    });
    setEditErrors({});
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editRecord) return;
    const prep = Number(editRecord.prepared);
    const cons = Number(editRecord.consumed);
    const errs = {};

    if (!editRecord.entryDate) errs.date = 'Required';
    if (editRecord.prepared === '' || Number.isNaN(prep) || prep < 0) {
      errs.prepared = 'Cannot be negative';
    }
    if (editRecord.consumed === '' || Number.isNaN(cons) || cons < 0) {
      errs.consumed = 'Cannot be negative';
    } else if (!Number.isNaN(prep) && cons > prep) {
      errs.consumed = 'Consumed cannot be greater than prepared';
    }

    setEditErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSavingEdit(true);
    try {
      const leftover = Number(Math.max(0, prep - cons).toFixed(1));
      await updateEntry(editRecord.id, {
        entryDate: editRecord.entryDate,
        mealType: editRecord.mealType,
        dish: editRecord.dish,
        quantityPrepared: prep,
        quantityConsumed: cons,
        wasteReason: leftover === 0 ? 'None' : editRecord.reason,
        specialEvent: Boolean(editRecord.specialEvent),
        notes: editRecord.notes,
      });
      setEditRecord(null);
      showToast('Entry updated successfully.', 'success');
      await Promise.all([loadGroupedLogs(), Promise.resolve(refreshDashboardData())]);
    } catch (err) {
      const msg = err.message || 'Could not update entry.';
      if (err.field) {
        const mapped = BACKEND_FIELD_MAP[err.field] || err.field;
        setEditErrors({ [mapped]: msg });
      }
      showToast(msg, 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <div className="space-y-10">
      <SectionHeader
        eyebrow="Kitchen Ledger"
        title="Daily Kitchen Entry"
        subtitle="Select multiple dishes prepared for a meal service, log quantities together, and save the entire batch at once."
      />

      <form onSubmit={handleSaveBatch} noValidate>
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Left / Main Form Column */}
          <div className="space-y-6 lg:col-span-8">
            <Card
              eyebrow="Step 1 · Shared Details"
              title="Meal Service Context"
              subtitle="Applies to every dish selected below"
            >
              <div className="space-y-5">
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <Input
                    label="Date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    error={sharedErrors.date}
                    required
                  />
                  <Select
                    label="Meal Type"
                    value={mealType}
                    options={ENTRY_MEAL_TYPES}
                    onChange={(e) => setMealType(e.target.value)}
                    error={sharedErrors.mealType}
                    required
                  />
                </div>

                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <label className="flex min-h-[48px] cursor-pointer items-center justify-between rounded-xl border border-copper/30 bg-cream px-4 py-2.5 dark:border-copper/25 dark:bg-surface-darkElevated">
                    <span className="text-[15px] font-medium text-ink dark:text-cream">
                      Special Event or Campus Holiday
                    </span>
                    <input
                      type="checkbox"
                      checked={specialEvent}
                      onChange={(e) => setSpecialEvent(e.target.checked)}
                      className="h-5 w-5 rounded accent-maroon"
                    />
                  </label>

                  <Input
                    label="Kitchen Notes (optional)"
                    placeholder="e.g. Rainy weather reduced evening footfall"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>
              </div>
            </Card>

            {/* 2. Multi-Select Dish Picker */}
            <div ref={pickerRef}>
              <Card
                eyebrow="Step 2 · Dish Selection"
                title="Select Dishes Prepared"
                subtitle="Tap cards to tick or untick multiple dishes for this meal"
                action={
                  <span className="num-tabular inline-flex items-center gap-1.5 rounded-full border border-copper/35 bg-blush/55 px-3.5 py-1 text-[13px] font-semibold text-maroon dark:bg-blush/30 dark:text-cream">
                    <Check className="h-3.5 w-3.5 text-copper" aria-hidden="true" />
                    {rows.length} {rows.length === 1 ? 'dish' : 'dishes'} selected
                  </span>
                }
              >
                <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="relative flex-1">
                    <Search
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-copper"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      aria-label="Search dishes"
                      placeholder="Filter dishes (e.g. Rice, Sambar, Idli)..."
                      value={dishSearch}
                      onChange={(e) => setDishSearch(e.target.value)}
                      className="min-h-[48px] w-full rounded-xl border border-copper/30 bg-cream pl-10 pr-4 text-[15px] text-ink placeholder:text-ink-muted/70 transition-all focus:border-maroon focus:outline-none focus:ring-4 focus:ring-blush/70 dark:border-copper/25 dark:bg-surface-darkElevated dark:text-cream"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setShowCustomInput((prev) => !prev);
                      setCustomDishError('');
                    }}
                    className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-full border border-maroon/65 bg-cream px-4 py-2 text-[13px] font-semibold text-maroon transition-colors hover:bg-blush/45 dark:border-copper/50 dark:bg-surface-darkElevated dark:text-cream"
                  >
                    <Plus className="h-4 w-4 text-copper" aria-hidden="true" />
                    <span>+ Add custom dish</span>
                  </button>
                </div>

                {showCustomInput && (
                  <div className="animate-slide-in mb-5 rounded-xl border border-copper/35 bg-cream p-4 dark:border-copper/25 dark:bg-surface-darkElevated">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                      <div className="flex-1">
                        <Input
                          aria-label="Custom dish name"
                          placeholder="Enter custom dish name (e.g. Bisibelebath)"
                          value={customDishName}
                          onChange={(e) => {
                            setCustomDishName(e.target.value);
                            setCustomDishError('');
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddCustomDish(e);
                            }
                          }}
                          error={customDishError}
                        />
                      </div>
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          size="md"
                          loading={addingDish}
                          onClick={handleAddCustomDish}
                        >
                          Add Dish
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="md"
                          onClick={() => {
                            setShowCustomInput(false);
                            setCustomDishName('');
                            setCustomDishError('');
                          }}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  </div>
                )}

                {pickerError && (
                  <div
                    role="alert"
                    className="mb-4 flex items-center gap-2 rounded-xl border border-status-expired/35 bg-status-expired/10 px-4 py-3 text-[13px] font-medium text-status-expired"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{pickerError}</span>
                  </div>
                )}

                {loadingDishes ? (
                  <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
                      <SkeletonBox key={i} className="h-[68px] rounded-xl" />
                    ))}
                  </div>
                ) : dishesError ? (
                  <ErrorCard
                    title="Could not load dish list"
                    message={dishesError}
                    onRetry={loadDishes}
                  />
                ) : filteredDishes.length === 0 ? (
                  <p className="py-6 text-center text-[14px] text-ink-muted">
                    No dishes match &ldquo;{dishSearch}&rdquo;. Use &ldquo;+ Add custom dish&rdquo; to add it.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
                    {filteredDishes.map((dish) => {
                      const isSelected = selectedSet.has(dish);
                      const DishIcon = getDishIcon(dish);
                      return (
                        <button
                          key={dish}
                          type="button"
                          aria-pressed={isSelected}
                          aria-label={`${dish}, ${isSelected ? 'selected' : 'not selected'}`}
                          onClick={() => handleToggleDish(dish)}
                          className={`group relative flex min-h-[68px] flex-col items-start justify-between rounded-xl border p-3.5 text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-maroon focus-visible:ring-offset-2 ${
                            isSelected
                              ? 'border-maroon bg-blush/65 shadow-xs dark:border-copper dark:bg-blush/35'
                              : 'border-copper/25 bg-cream hover:border-copper/60 hover:bg-blush/25 dark:border-copper/20 dark:bg-surface-darkElevated'
                          }`}
                        >
                          <div className="flex w-full items-center justify-between gap-2">
                            <span
                              className={`flex h-7 w-7 items-center justify-center rounded-full ${
                                isSelected
                                  ? 'bg-cream-card text-maroon dark:bg-surface-darkCard dark:text-copper'
                                  : 'bg-blush/45 text-copper dark:bg-surface-darkCard'
                              }`}
                            >
                              <DishIcon className="h-3.5 w-3.5" aria-hidden="true" />
                            </span>

                            <span
                              aria-hidden="true"
                              className={`flex h-5 w-5 items-center justify-center rounded-full border transition-all ${
                                isSelected
                                  ? 'border-maroon bg-maroon text-cream dark:border-copper dark:bg-copper'
                                  : 'border-copper/50 bg-transparent'
                              }`}
                            >
                              {isSelected && <Check className="h-3.5 w-3.5 stroke-[2.5]" />}
                            </span>
                          </div>

                          <span
                            className={`mt-2.5 text-[14px] leading-snug ${
                              isSelected
                                ? 'font-semibold text-maroon dark:text-cream'
                                : 'font-medium text-ink dark:text-cream/90'
                            }`}
                          >
                            {dish}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </Card>
            </div>

            {/* 3. Per-Dish Entry Rows */}
            <Card
              eyebrow="Step 3 · Quantities & Reason"
              title="Dish Quantities"
              subtitle={
                rows.length > 0
                  ? 'Enter prepared and consumed weight (kg) for each selected dish'
                  : 'Tick one or more dishes above to enter quantities'
              }
            >
              {rows.length === 0 ? (
                <EmptyState
                  icon={Utensils}
                  title="No dishes selected yet"
                  description="Select dishes from the grid above to log prepared, consumed, and leftover quantities."
                />
              ) : (
                <div className="space-y-4">
                  {rows.map((row, index) => {
                    const errs = rowErrors[row.dish] || {};
                    const hasRowError = Object.keys(errs).length > 0;
                    const prep = Number(row.prepared);
                    const cons = Number(row.consumed);
                    const hasBoth =
                      row.prepared !== '' &&
                      row.consumed !== '' &&
                      !Number.isNaN(prep) &&
                      !Number.isNaN(cons);
                    const leftover = hasBoth ? Number((prep - cons).toFixed(1)) : null;
                    const isZeroLeftover = leftover === 0;

                    return (
                      <div
                        key={row.dish}
                        ref={(el) => {
                          rowRefs.current[row.dish] = el;
                        }}
                        className={`animate-slide-in rounded-2xl border p-4 transition-colors sm:p-5 ${
                          hasRowError
                            ? 'border-status-expired bg-status-expired/5 dark:bg-status-expired/10'
                            : 'border-copper/25 bg-cream dark:border-copper/20 dark:bg-surface-darkElevated'
                        }`}
                      >
                        <div className="mb-4 flex items-center justify-between gap-3 border-b border-blush/80 pb-3 dark:border-copper/15">
                          <div className="flex items-center gap-2.5">
                            <span className="num-tabular flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-copper/40 bg-blush/55 text-[12px] font-semibold text-maroon dark:bg-blush/30 dark:text-cream">
                              {index + 1}
                            </span>
                            <h3 className="font-display text-[19px] font-bold text-maroon-heading dark:text-cream">
                              {row.dish}
                            </h3>
                          </div>

                          <button
                            type="button"
                            aria-label={`Remove ${row.dish}`}
                            onClick={() => handleToggleDish(row.dish)}
                            className="flex h-11 w-11 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-blush/55 hover:text-status-expired dark:text-ink-muted dark:hover:bg-surface-darkCard"
                          >
                            <X className="h-4.5 w-4.5" />
                          </button>
                        </div>

                        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                          <Input
                            label="Prepared (kg)"
                            type="number"
                            inputMode="decimal"
                            step="0.1"
                            min="0"
                            placeholder="e.g. 25"
                            value={row.prepared}
                            onChange={(e) =>
                              handleRowChange(row.dish, 'prepared', e.target.value)
                            }
                            error={errs.prepared}
                            required
                          />

                          <Input
                            label="Consumed (kg)"
                            type="number"
                            inputMode="decimal"
                            step="0.1"
                            min="0"
                            placeholder="e.g. 22.5"
                            value={row.consumed}
                            onChange={(e) =>
                              handleRowChange(row.dish, 'consumed', e.target.value)
                            }
                            error={errs.consumed}
                            required
                          />

                          <div>
                            <span className="mb-1.5 block text-[13px] font-medium text-ink dark:text-cream">
                              Leftover
                            </span>
                            <div
                              className={`num-tabular flex min-h-[48px] items-center justify-between rounded-xl border px-4 py-2.5 text-[15px] font-semibold ${
                                leftover !== null && leftover < 0
                                  ? 'border-status-expired bg-status-expired/10 text-status-expired'
                                  : 'border-copper/25 bg-cream-card text-maroon dark:border-copper/20 dark:bg-surface-darkCard dark:text-copper'
                              }`}
                            >
                              <span>
                                {leftover !== null ? `${leftover.toFixed(1)} kg` : '0.0 kg'}
                              </span>
                            </div>
                          </div>

                          <Select
                            label={
                              isZeroLeftover
                                ? 'Waste Reason (optional)'
                                : 'Primary Waste Reason'
                            }
                            value={row.reason}
                            options={ENTRY_WASTE_REASONS}
                            onChange={(e) =>
                              handleRowChange(row.dish, 'reason', e.target.value)
                            }
                            error={errs.reason}
                          />
                        </div>

                        {errs.rowMessage && (
                          <p
                            role="alert"
                            className="mt-3 flex items-center gap-2 rounded-xl border border-status-expired/30 bg-status-expired/10 px-3.5 py-2 text-[13px] font-medium text-status-expired"
                          >
                            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>{errs.rowMessage}</span>
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          </div>

          {/* Right / Bottom Sticky Live Summary Column */}
          <div className="sticky bottom-[60px] z-10 lg:col-span-4 lg:bottom-auto lg:top-[118px]">
            <section className="rounded-2xl border border-copper/35 bg-gradient-to-br from-cream-card via-cream-card to-blush/45 p-5 shadow-card dark:border-copper/25 dark:from-surface-darkCard dark:to-surface-darkElevated sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="eyebrow-label">Live Summary</p>
                  <h2 className="font-display text-[20px] font-semibold text-maroon-heading dark:text-cream">
                    {mealType} Batch
                  </h2>
                </div>
                <Badge variant="info">{summary.dishCount} dishes</Badge>
              </div>

              <div className="num-tabular mt-4 grid grid-cols-3 gap-2.5 rounded-xl border border-blush bg-cream p-3 text-center dark:border-copper/20 dark:bg-surface-darkElevated lg:grid-cols-2 lg:gap-3 lg:p-4 lg:text-left">
                <div>
                  <p className="text-[12px] text-ink-muted">Prepared</p>
                  <p className="font-display text-lg font-bold text-ink dark:text-cream lg:text-xl">
                    {summary.totalPrepared.toFixed(1)} kg
                  </p>
                </div>
                <div>
                  <p className="text-[12px] text-ink-muted">Consumed</p>
                  <p className="font-display text-lg font-bold text-ink dark:text-cream lg:text-xl">
                    {summary.totalConsumed.toFixed(1)} kg
                  </p>
                </div>
                <div>
                  <p className="text-[12px] text-ink-muted">Total Leftover</p>
                  <p className="font-display text-lg font-bold text-maroon dark:text-copper lg:text-xl">
                    {summary.totalLeftover.toFixed(1)} kg
                  </p>
                </div>
                {summary.estimatedCost !== null && (
                  <div className="hidden lg:block">
                    <p className="text-[12px] text-ink-muted">Est. Leftover Cost</p>
                    <p className="font-display text-xl font-bold text-status-expired">
                      {formatINR(summary.estimatedCost)}
                    </p>
                  </div>
                )}
              </div>

              {summary.estimatedCost !== null && (
                <div className="num-tabular mt-2.5 flex items-center justify-between text-[13px] text-ink-muted lg:hidden">
                  <span>Est. Leftover Cost</span>
                  <span className="font-semibold text-status-expired">
                    {formatINR(summary.estimatedCost)}
                  </span>
                </div>
              )}

              <div className="mt-4 lg:mt-5">
                <Button
                  type="submit"
                  loading={saving}
                  size="lg"
                  className="w-full"
                >
                  Save Entry
                </Button>
              </div>
            </section>
          </div>
        </div>
      </form>

      {/* 7. Grouped Recent Entries Table */}
      <SectionHeader
        eyebrow="Service History"
        title="Recent Entries"
        subtitle="Grouped by date and meal service. Expand or collapse any meal to inspect, edit, or delete individual dishes."
      />

      {loadingLogs ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <SkeletonBox key={i} className="h-28 w-full" />
          ))}
        </div>
      ) : logsError ? (
        <ErrorCard
          title="Could not load recent entries"
          message={logsError}
          onRetry={loadGroupedLogs}
        />
      ) : groupedLogs.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="No meal logs yet"
          description="Select dishes above and save your first meal batch."
        />
      ) : (
        <div className="space-y-4">
          {groupedLogs.map((group) => {
            const key = `${group.entryDate}__${group.mealType}`;
            const isExpanded = expandedGroups[key] !== false;
            return (
              <Card key={key} padding="p-0" className="overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleGroupExpand(key)}
                  aria-expanded={isExpanded}
                  className="flex min-h-[60px] w-full flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-cream-card to-blush/30 px-5 py-4 text-left transition-colors hover:bg-blush/35 dark:from-surface-darkCard dark:to-surface-darkElevated sm:px-6"
                >
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="num-tabular font-sans text-[16px] font-semibold text-maroon-heading dark:text-cream">
                      {formatDateShort(group.entryDate)}
                    </span>
                    <Badge variant="info">{group.mealType}</Badge>
                    <span className="num-tabular text-[13px] font-medium text-ink-muted">
                      {group.items.length} {group.items.length === 1 ? 'dish' : 'dishes'}
                    </span>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="num-tabular flex items-center gap-3 text-[13px]">
                      <span className="hidden text-ink-muted sm:inline">
                        Prep:{' '}
                        <strong className="text-ink dark:text-cream">
                          {Number(group.totals.prepared).toFixed(1)} kg
                        </strong>
                      </span>
                      <span className="font-semibold text-maroon dark:text-copper">
                        Leftover: {Number(group.totals.leftover).toFixed(1)} kg
                      </span>
                    </div>
                    {isExpanded ? (
                      <ChevronUp className="h-5 w-5 text-copper" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-5 w-5 text-copper" aria-hidden="true" />
                    )}
                  </div>
                </button>

                {isExpanded && (
                  <div className="border-t border-blush dark:border-copper/20">
                    {/* Mobile stacked dish cards */}
                    <div className="divide-y divide-blush/70 md:hidden dark:divide-copper/15">
                      {group.items.map((item) => (
                        <div key={item.id} className="p-4">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="text-[15px] font-semibold text-ink dark:text-cream">
                                {item.dish}
                              </p>
                              <p className="text-[13px] text-ink-muted">
                                Reason: {item.wasteReason}
                              </p>
                            </div>
                            <Badge variant={item.leftover > 0 ? 'warning' : 'success'}>
                              {item.leftover} kg left
                            </Badge>
                          </div>
                          <div className="num-tabular mt-3 grid grid-cols-2 gap-2 rounded-lg border border-blush/60 bg-cream p-2.5 text-center text-[13px] dark:border-copper/20 dark:bg-surface-darkElevated">
                            <div>
                              <span className="text-ink-muted">Prepared: </span>
                              <strong>{item.quantityPrepared} kg</strong>
                            </div>
                            <div>
                              <span className="text-ink-muted">Consumed: </span>
                              <strong>{item.quantityConsumed} kg</strong>
                            </div>
                          </div>
                          <div className="mt-3 flex justify-end gap-2">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => openEditModal(item)}
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Edit
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleDeleteLog(item.id)}
                              className="text-status-expired hover:bg-status-expired/10"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Desktop table per meal group */}
                    <div className="hidden overflow-x-auto md:block">
                      <table className="w-full border-collapse text-left text-[15px]">
                        <thead>
                          <tr className="border-b border-copper/20 bg-cream dark:border-copper/20 dark:bg-surface-darkElevated">
                            <th className="px-6 py-3 text-[12px] font-semibold uppercase tracking-[0.18em] text-copper">
                              Dish
                            </th>
                            <th className="px-4 py-3 text-right text-[12px] font-semibold uppercase tracking-[0.18em] text-copper">
                              Prepared
                            </th>
                            <th className="px-4 py-3 text-right text-[12px] font-semibold uppercase tracking-[0.18em] text-copper">
                              Consumed
                            </th>
                            <th className="px-4 py-3 text-right text-[12px] font-semibold uppercase tracking-[0.18em] text-copper">
                              Leftover
                            </th>
                            <th className="px-4 py-3 text-[12px] font-semibold uppercase tracking-[0.18em] text-copper">
                              Reason
                            </th>
                            <th className="px-6 py-3 text-right text-[12px] font-semibold uppercase tracking-[0.18em] text-copper">
                              Actions
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-blush/70 dark:divide-copper/15">
                          {group.items.map((item) => (
                            <tr
                              key={item.id}
                              className="transition-colors hover:bg-blush/20 dark:hover:bg-surface-darkElevated/60"
                            >
                              <td className="px-6 py-3.5 font-medium text-ink dark:text-cream">
                                {item.dish}
                                {item.specialEvent && (
                                  <span className="ml-2 text-[12px] text-copper">
                                    · Event
                                  </span>
                                )}
                              </td>
                              <td className="num-tabular px-4 py-3.5 text-right">
                                {item.quantityPrepared} kg
                              </td>
                              <td className="num-tabular px-4 py-3.5 text-right">
                                {item.quantityConsumed} kg
                              </td>
                              <td className="num-tabular px-4 py-3.5 text-right font-semibold text-maroon dark:text-copper">
                                {item.leftover} kg
                              </td>
                              <td className="px-4 py-3.5 text-ink-muted dark:text-ink-muted">
                                {item.wasteReason}
                              </td>
                              <td className="px-6 py-3.5 text-right">
                                <div className="flex justify-end gap-1">
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(item)}
                                    aria-label={`Edit ${item.dish} on ${item.entryDate}`}
                                    className="flex h-10 w-10 items-center justify-center rounded-full text-ink-muted hover:bg-blush/50 hover:text-maroon dark:hover:bg-surface-darkElevated"
                                  >
                                    <Edit3 className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteLog(item.id)}
                                    aria-label={`Delete ${item.dish} on ${item.entryDate}`}
                                    className="flex h-10 w-10 items-center justify-center rounded-full text-status-expired hover:bg-status-expired/10"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Confirmation modal when unticking/removing a dish that has numbers typed */}
      <Modal
        isOpen={Boolean(pendingRemoveDish)}
        onClose={() => setPendingRemoveDish(null)}
        title={`Remove ${pendingRemoveDish}?`}
        subtitle="You have already entered quantities for this dish."
        maxWidth="max-w-sm"
      >
        <p className="text-[15px] text-ink dark:text-cream">
          Are you sure you want to remove <strong>{pendingRemoveDish}</strong> from this meal submission?
        </p>
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="secondary"
            onClick={() => setPendingRemoveDish(null)}
          >
            Keep Dish
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={() => removeRowImmediately(pendingRemoveDish)}
          >
            Remove
          </Button>
        </div>
      </Modal>

      {/* Edit single dish record modal */}
      <Modal
        isOpen={Boolean(editRecord)}
        onClose={() => setEditRecord(null)}
        title={editRecord ? `Edit ${editRecord.dish}` : 'Edit Entry'}
        subtitle="Update logged quantities or waste reason for this dish."
      >
        {editRecord && (
          <form onSubmit={handleSaveEdit} noValidate className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Date"
                type="date"
                value={editRecord.entryDate}
                onChange={(e) =>
                  setEditRecord({ ...editRecord, entryDate: e.target.value })
                }
                error={editErrors.date}
                required
              />
              <Select
                label="Meal Type"
                value={editRecord.mealType}
                options={ENTRY_MEAL_TYPES}
                onChange={(e) =>
                  setEditRecord({ ...editRecord, mealType: e.target.value })
                }
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Prepared (kg)"
                type="number"
                inputMode="decimal"
                step="0.1"
                min="0"
                value={editRecord.prepared}
                onChange={(e) =>
                  setEditRecord({ ...editRecord, prepared: e.target.value })
                }
                error={editErrors.prepared}
                required
              />
              <Input
                label="Consumed (kg)"
                type="number"
                inputMode="decimal"
                step="0.1"
                min="0"
                value={editRecord.consumed}
                onChange={(e) =>
                  setEditRecord({ ...editRecord, consumed: e.target.value })
                }
                error={editErrors.consumed}
                required
              />
            </div>

            <Select
              label="Primary Waste Reason"
              value={editRecord.reason}
              options={ENTRY_WASTE_REASONS}
              onChange={(e) =>
                setEditRecord({ ...editRecord, reason: e.target.value })
              }
              error={editErrors.reason}
            />

            <Input
              label="Notes"
              value={editRecord.notes}
              onChange={(e) =>
                setEditRecord({ ...editRecord, notes: e.target.value })
              }
            />

            <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setEditRecord(null)}
              >
                Cancel
              </Button>
              <Button type="submit" loading={savingEdit}>
                Save Changes
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
