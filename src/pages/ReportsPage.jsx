import { useCallback, useEffect, useState } from 'react';
import { Download, FileSpreadsheet, Printer } from 'lucide-react';
import { downloadReportCsv, getReport } from '../api/mockApi';
import { useToast } from '../context/ToastContext';
import { printReport } from '../utils/exportUtils';
import { addDays, formatDateFull, toISODate } from '../utils/formatters';
import Card from '../components/Card';
import Select from '../components/Select';
import Input from '../components/Input';
import Button from '../components/Button';
import Table from '../components/Table';
import SectionHeader from '../components/SectionHeader';
import ErrorCard from '../components/ErrorCard';
import { SkeletonBox } from '../components/Skeleton';

const REPORT_TYPES = [
  { value: 'waste', label: 'Daily Food Waste & Leftover Log' },
  { value: 'inventory', label: 'Inventory & Expiry Risk Report' },
  { value: 'predictions', label: 'Demand Forecast Accuracy Report' },
];

export default function ReportsPage() {
  const today = toISODate(new Date());
  const [reportType, setReportType] = useState('waste');
  const [startDate, setStartDate] = useState(addDays(today, -14));
  const [endDate, setEndDate] = useState(today);
  const [report, setReport] = useState({ columns: [], rows: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [downloading, setDownloading] = useState(false);

  const { showToast } = useToast();

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getReport({
        type: reportType,
        from: startDate,
        to: endDate,
      });
      setReport(res || { columns: [], rows: [] });
    } catch (err) {
      setError(err.message || 'Could not generate report.');
    } finally {
      setLoading(false);
    }
  }, [reportType, startDate, endDate]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleDownloadCSV = async () => {
    if (!report.rows.length) {
      showToast('No rows available to export.', 'warning');
      return;
    }
    setDownloading(true);
    try {
      const blob = await downloadReportCsv({
        type: reportType,
        from: startDate,
        to: endDate,
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute(
        'download',
        `freshplate-${reportType}-${startDate}-to-${endDate}.csv`
      );
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showToast('CSV report downloaded.', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to download CSV report.', 'error');
    } finally {
      setDownloading(false);
    }
  };

  const handlePrint = () => {
    showToast('Opening print / Save as PDF dialog...', 'info');
    setTimeout(() => printReport(), 150);
  };

  const columns = (report.columns || []).map((header, idx) => ({
    key: `col-${idx}`,
    header,
    render: (row) => row.cells[idx],
  }));

  const tableData = (report.rows || []).map((cells, idx) => ({
    id: `r-${idx}`,
    cells,
  }));

  const selectedLabel =
    REPORT_TYPES.find((r) => r.value === reportType)?.label || 'Report Preview';

  return (
    <div className="space-y-10">
      <SectionHeader
        eyebrow="Export Center"
        title="Kitchen Audit Reports"
        subtitle="Preview tabular logs, download CSV spreadsheets, or print formatted PDF summaries."
        className="no-print"
      />

      <Card className="no-print bg-gradient-to-r from-cream-card via-cream-card to-blush/35 dark:from-surface-darkCard dark:to-surface-darkElevated">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-4">
          <div className="md:col-span-2">
            <Select
              label="Report Type"
              value={reportType}
              options={REPORT_TYPES}
              onChange={(e) => setReportType(e.target.value)}
            />
          </div>
          <Input
            label="Start Date"
            type="date"
            value={startDate}
            max={endDate}
            disabled={reportType === 'inventory'}
            onChange={(e) => setStartDate(e.target.value)}
          />
          <Input
            label="End Date"
            type="date"
            value={endDate}
            min={startDate}
            max={today}
            disabled={reportType === 'inventory'}
            onChange={(e) => setEndDate(e.target.value)}
          />
        </div>

        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <Button variant="secondary" onClick={handlePrint}>
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>Print / Save as PDF</span>
          </Button>
          <Button loading={downloading} onClick={handleDownloadCSV}>
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Download CSV</span>
          </Button>
        </div>
      </Card>

      <Card className="print-only-full">
        <div className="mb-5 border-b border-blush pb-4 dark:border-copper/20">
          <p className="eyebrow-label mb-1">Preview</p>
          <h2 className="font-display text-[22px] font-semibold text-maroon-heading dark:text-cream">
            {selectedLabel}
          </h2>
          <p className="num-tabular mt-1 text-[13px] text-ink-muted dark:text-ink-muted">
            {reportType === 'inventory'
              ? `Snapshot as of ${formatDateFull(today)}`
              : `Period: ${formatDateFull(startDate)} — ${formatDateFull(endDate)}`}
            {' · '}
            {report.rows.length} record{report.rows.length === 1 ? '' : 's'}
          </p>
        </div>

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <SkeletonBox key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : error ? (
          <ErrorCard
            title="Could not load report"
            message={error}
            onRetry={loadReport}
          />
        ) : (
          <Table
            columns={columns}
            data={tableData}
            emptyIcon={FileSpreadsheet}
            emptyTitle="No data for selected range"
            emptyDescription="Try expanding the date range to preview rows."
          />
        )}
      </Card>
    </div>
  );
}
