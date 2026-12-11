import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Edit3,
  PackageCheck,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  addInventoryItem,
  deleteInventoryItem,
  getInventory,
  updateInventoryItem,
} from '../api/mockApi';
import { useAppData } from '../context/AppDataContext';
import { useToast } from '../context/ToastContext';
import {
  addDays,
  formatDateShort,
  getStatusBadgeFromKey,
  toISODate,
} from '../utils/formatters';
import Card from '../components/Card';
import Button from '../components/Button';
import Badge from '../components/Badge';
import Input from '../components/Input';
import Select from '../components/Select';
import Modal from '../components/Modal';
import Table from '../components/Table';
import SectionHeader from '../components/SectionHeader';
import ErrorCard from '../components/ErrorCard';
import { SkeletonBox } from '../components/Skeleton';

const UNITS = ['kg', 'liters', 'packets', 'boxes'];

const EMPTY_ITEM = {
  itemName: '',
  quantity: '',
  unit: 'kg',
  dateAdded: toISODate(new Date()),
  expiryDate: addDays(toISODate(new Date()), 3),
};

export default function InventoryPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('expiry_asc');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [form, setForm] = useState(EMPTY_ITEM);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const { settings, refreshAlerts } = useAppData();
  const { showToast } = useToast();

  const loadInventory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getInventory({
        search: search.trim() || undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        sort: sortBy,
      });
      setItems(data || []);
    } catch (err) {
      setError(err.message || 'Could not load inventory.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, sortBy]);

  useEffect(() => {
    loadInventory();
  }, [loadInventory]);

  const urgentItems = useMemo(
    () => items.filter((i) => i.status === 'expired' || i.status === 'useSoon'),
    [items]
  );

  const openAddModal = () => {
    setEditingItem(null);
    setForm({
      ...EMPTY_ITEM,
      dateAdded: toISODate(new Date()),
      expiryDate: addDays(toISODate(new Date()), 3),
    });
    setErrors({});
    setModalOpen(true);
  };

  const openEditModal = (row) => {
    setEditingItem(row);
    setForm({
      itemName: row.itemName,
      quantity: String(row.quantity),
      unit: row.unit,
      dateAdded: row.dateAdded,
      expiryDate: row.expiryDate,
    });
    setErrors({});
    setModalOpen(true);
  };

  const validateForm = () => {
    const next = {};
    if (!form.itemName.trim()) next.itemName = 'Ingredient name is required.';
    const qty = Number(form.quantity);
    if (form.quantity === '' || Number.isNaN(qty) || qty < 0) {
      next.quantity = 'Enter a valid non-negative quantity.';
    }
    if (!form.dateAdded) next.dateAdded = 'Date added is required.';
    if (!form.expiryDate) next.expiryDate = 'Expiry date is required.';
    if (form.dateAdded && form.expiryDate && form.expiryDate < form.dateAdded) {
      next.expiryDate = 'Expiry date must not be before date added.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    setSaving(true);
    try {
      if (editingItem) {
        await updateInventoryItem(editingItem.id, form);
        showToast('Inventory item updated.', 'success');
      } else {
        await addInventoryItem(form);
        showToast('Ingredient added to stock.', 'success');
      }
      await Promise.all([loadInventory(), refreshAlerts()]);
      setModalOpen(false);
    } catch (err) {
      const msg = err.message || 'Failed to save inventory item.';
      if (err.field) {
        setErrors({ [err.field]: msg });
      }
      showToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (row) => {
    try {
      await deleteInventoryItem(row.id);
      setItems((prev) => prev.filter((i) => i.id !== row.id));
      await refreshAlerts();
      showToast(`Removed ${row.itemName} from stock.`, 'info');
    } catch (err) {
      showToast(err.message || 'Could not delete item.', 'error');
    }
  };

  const renderDaysLeftText = (daysLeft) => {
    if (daysLeft < 0) return `${Math.abs(daysLeft)}d overdue`;
    if (daysLeft === 0) return 'Today';
    if (daysLeft === 1) return '1 day';
    return `${daysLeft} days`;
  };

  const columns = [
    {
      key: 'itemName',
      header: 'Ingredient',
      render: (row) => (
        <p className="font-medium text-ink dark:text-cream">{row.itemName}</p>
      ),
    },
    {
      key: 'quantity',
      header: 'Quantity',
      render: (row) => (
        <span className="font-medium">
          {row.quantity} {row.unit}
        </span>
      ),
    },
    {
      key: 'dateAdded',
      header: 'Date Added',
      render: (row) => formatDateShort(row.dateAdded),
    },
    {
      key: 'expiryDate',
      header: 'Expiry Date',
      render: (row) => formatDateShort(row.expiryDate),
    },
    {
      key: 'daysLeft',
      header: 'Days Left',
      render: (row) => (
        <span className="font-medium">{renderDaysLeftText(row.daysLeft)}</span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => {
        const badge = getStatusBadgeFromKey(row.status, row.daysLeft);
        return <Badge variant={badge.variant}>{badge.label}</Badge>;
      },
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (row) => (
        <div className="flex justify-end gap-1">
          <button
            type="button"
            onClick={() => openEditModal(row)}
            aria-label={`Edit ${row.itemName}`}
            className="flex h-11 w-11 items-center justify-center rounded-full text-ink-muted hover:bg-blush/50 hover:text-maroon dark:text-ink-muted dark:hover:bg-surface-darkElevated"
          >
            <Edit3 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => handleDelete(row)}
            aria-label={`Delete ${row.itemName}`}
            className="flex h-11 w-11 items-center justify-center rounded-full text-status-expired hover:bg-status-expired/10"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-10">
      <SectionHeader
        eyebrow="Pantry Ledger"
        title="Ingredient Stock & Expiry Tracker"
        subtitle="Sorted by nearest expiry date by default so perishable stock is prioritized first."
        action={
          <Button onClick={openAddModal}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add Item</span>
          </Button>
        }
      />

      {!loading && !error && urgentItems.length > 0 && (
        <div
          role="alert"
          className="animate-fade-up flex flex-col justify-between gap-4 rounded-2xl border border-status-soon/40 bg-gradient-to-r from-[#D9942B]/12 via-cream-card to-blush/35 p-5 text-ink shadow-soft dark:border-status-soon/40 dark:bg-surface-darkCard dark:text-cream sm:flex-row sm:items-center sm:px-6"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-status-soon" />
            <div>
              <p className="num-tabular font-display text-[20px] font-semibold text-maroon-heading dark:text-cream">
                {urgentItems.length} stock item{urgentItems.length > 1 ? 's' : ''} need immediate attention
              </p>
              <p className="text-[13px] text-ink-muted dark:text-ink-muted">
                Prioritize expired/today and &ldquo;Use soon&rdquo; ingredients (within{' '}
                {settings.alertThresholdDays} days) in today&apos;s menu prep.
              </p>
            </div>
          </div>
          <Button
            variant="warm"
            size="sm"
            onClick={() => setStatusFilter(statusFilter === 'all' ? 'useSoon' : 'all')}
            className="shrink-0"
          >
            {statusFilter === 'all' ? 'Show Use Soon' : 'Show All'}
          </Button>
        </div>
      )}

      <Card>
        <div className="mb-6 grid grid-cols-1 gap-6 md:grid-cols-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-copper"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search ingredients"
              placeholder="Search ingredient..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-copper/30 bg-cream pl-10 pr-4 text-[15px] text-ink placeholder:text-ink-muted/70 transition-all focus:border-maroon focus:outline-none focus:ring-4 focus:ring-blush/70 dark:border-copper/25 dark:bg-surface-darkElevated dark:text-cream"
            />
          </div>

          <Select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: 'all', label: 'All Statuses' },
              { value: 'expired', label: 'Expired / Expires Today' },
              { value: 'useSoon', label: 'Use Soon (Amber)' },
              { value: 'fresh', label: 'Fresh' },
            ]}
          />

          <Select
            aria-label="Sort inventory"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            options={[
              { value: 'expiry_asc', label: 'Sort: Nearest Expiry First' },
              { value: 'expiry_desc', label: 'Sort: Furthest Expiry First' },
              { value: 'name_asc', label: 'Sort: Item Name (A–Z)' },
            ]}
          />
        </div>

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <SkeletonBox key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : error ? (
          <ErrorCard
            title="Could not load inventory"
            message={error}
            onRetry={loadInventory}
          />
        ) : (
          <Table
            columns={columns}
            data={items}
            emptyIcon={PackageCheck}
            emptyTitle="No matching ingredients"
            emptyDescription="Adjust your search or add a new stock item."
            renderMobileCard={(row) => {
              const badge = getStatusBadgeFromKey(row.status, row.daysLeft);
              return (
                <div className="rounded-xl border border-copper/25 bg-cream p-4 dark:border-copper/20 dark:bg-surface-darkElevated">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[15px] font-medium text-ink dark:text-cream">
                        {row.itemName}
                      </p>
                      <p className="num-tabular text-[13px] text-ink-muted dark:text-ink-muted">
                        {row.quantity} {row.unit}
                      </p>
                    </div>
                    <Badge variant={badge.variant}>{badge.label}</Badge>
                  </div>

                  <div className="num-tabular mt-3 grid grid-cols-3 gap-2 rounded-lg border border-blush/60 bg-cream-card p-2.5 text-center text-[13px] dark:border-copper/20 dark:bg-surface-darkCard">
                    <div>
                      <p className="text-ink-muted">Added</p>
                      <p className="font-semibold">{formatDateShort(row.dateAdded)}</p>
                    </div>
                    <div>
                      <p className="text-ink-muted">Expires</p>
                      <p className="font-semibold">{formatDateShort(row.expiryDate)}</p>
                    </div>
                    <div>
                      <p className="text-ink-muted">Time Left</p>
                      <p className="font-semibold">{renderDaysLeftText(row.daysLeft)}</p>
                    </div>
                  </div>

                  <div className="mt-3 flex justify-end gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => openEditModal(row)}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDelete(row)}
                      className="text-status-expired hover:bg-status-expired/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </Button>
                  </div>
                </div>
              );
            }}
          />
        )}
      </Card>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingItem ? 'Edit Stock Item' : 'Add Ingredient to Stock'}
        subtitle="Track quantity and expiry date to prevent spoilage waste."
      >
        <form onSubmit={handleSave} noValidate className="space-y-4">
          <Input
            label="Ingredient Name"
            placeholder="e.g. Fresh Paneer"
            value={form.itemName}
            onChange={(e) => setForm({ ...form, itemName: e.target.value })}
            error={errors.itemName}
            required
          />

          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Quantity"
              type="number"
              inputMode="decimal"
              step="0.1"
              min="0"
              placeholder="e.g. 10"
              value={form.quantity}
              onChange={(e) => setForm({ ...form, quantity: e.target.value })}
              error={errors.quantity}
              required
            />
            <Select
              label="Unit"
              value={form.unit}
              options={UNITS}
              onChange={(e) => setForm({ ...form, unit: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Date Added"
              type="date"
              value={form.dateAdded}
              onChange={(e) => setForm({ ...form, dateAdded: e.target.value })}
              error={errors.dateAdded}
              required
            />
            <Input
              label="Expiry Date"
              type="date"
              value={form.expiryDate}
              onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
              error={errors.expiryDate}
              required
            />
          </div>

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editingItem ? 'Save Changes' : 'Add to Inventory'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
