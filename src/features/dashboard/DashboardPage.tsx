import { useEffect, useState } from 'react';
import { AlertCircle, ArrowDownAZ, Boxes, CalendarPlus, CircleDollarSign, PackageX, TrendingUp, TriangleAlert } from 'lucide-react';
import { useI18n } from '@/i18n/useI18n';
import {
  fetchDashboardSummary,
  fetchMonthlyConsumption,
  fetchStockByCriticality,
  fetchTopConsumedParts,
  fetchValueByManufacturer,
  TOP_CONSUMED_LIMIT,
  type DashboardConsumptionPoint,
  type DashboardCriticalitySlice,
  type DashboardSummary,
  type DashboardValueSlice,
  type TopConsumedPart,
} from './data/dashboard';

type Translate = ReturnType<typeof useI18n>['t'];

type DashboardData = {
  summary: DashboardSummary;
  criticality: DashboardCriticalitySlice[];
  valueByManufacturer: DashboardValueSlice[];
  monthly: DashboardConsumptionPoint[];
  topParts: TopConsumedPart[];
};

const CRITICALITY_ORDER = ['low', 'normal', 'high', 'critical'] as const;

function criticalityLabel(value: DashboardCriticalitySlice['criticality'], t: Translate): string {
  const keys = { low: 'criticalityLow', normal: 'criticalityNormal', high: 'criticalityHigh', critical: 'criticalityCritical' } as const;
  return t(keys[value]);
}

export default function DashboardPage() {
  const { t, language } = useI18n();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = async () => {
    setLoading(true);
    setError('');
    try {
      const [summary, criticality, valueByManufacturer, monthly, topParts] = await Promise.all([
        fetchDashboardSummary(),
        fetchStockByCriticality(),
        fetchValueByManufacturer(),
        fetchMonthlyConsumption(),
        fetchTopConsumedParts(TOP_CONSUMED_LIMIT),
      ]);
      setData({ summary, criticality, valueByManufacturer, monthly, topParts });
    } catch {
      setError(t('unableToLoadParts'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void loadDashboard(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) {
    return <section className="dashboard-page"><div className="dashboard-loading"><Boxes size={32} /><span>{t('loadingDashboard')}</span></div></section>;
  }

  if (error || !data) {
    return <section className="dashboard-page"><div className="inline-error"><AlertCircle size={17} /> <span>{error || t('unableToLoadParts')}</span><button onClick={() => void loadDashboard()}>{t('tryAgain')}</button></div></section>;
  }

  const { summary, criticality, valueByManufacturer, monthly, topParts } = data;
  const locale = language === 'ar' ? 'ar' : 'en';
  const money = (value: number) => value.toLocaleString(locale, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  const number = (value: number) => value.toLocaleString(locale);

  return <section className="dashboard-page">
    <div className="dashboard-heading">
      <div>
        <span className="section-eyebrow">{t('dashboardEyebrow')}</span>
        <h1>{t('dashboardTitle')}</h1>
        <p>{t('dashboardDescription')}</p>
      </div>
    </div>

    <div className="kpi-grid">
      <KpiCard icon={Boxes} label={t('kpiTotalParts')} value={number(summary.total_parts)} tone="blue" />
      <KpiCard icon={PackageX} label={t('kpiLowStock')} value={number(summary.low_stock_parts)} tone="amber" />
      <KpiCard icon={TriangleAlert} label={t('kpiCriticalParts')} value={number(summary.critical_parts)} tone="red" />
      <KpiCard icon={CircleDollarSign} label={t('kpiInventoryValue')} value={money(summary.inventory_value_usd)} tone="green" />
      <KpiCard icon={CalendarPlus} label={t('kpiNewParts')} value={number(summary.new_parts_30d)} tone="blue" />
    </div>

    <div className="dashboard-charts">
      <div className="chart-card">
        <div className="chart-card-header"><h2>{t('chartStockByCriticality')}</h2></div>
        <CriticalityBarChart slices={criticality} t={t} />
      </div>
      <div className="chart-card">
        <div className="chart-card-header"><h2>{t('chartValueByCategory')}</h2></div>
        <ValueBarList slices={valueByManufacturer} money={money} emptyLabel={t('chartNoData')} />
      </div>
      <div className="chart-card chart-card-wide">
        <div className="chart-card-header"><h2>{t('chartMonthlyConsumption')}</h2></div>
        <MonthlyLineChart points={monthly} locale={locale} emptyLabel={t('chartNoData')} />
      </div>
    </div>

    <div className="chart-card">
      <div className="chart-card-header"><h2>{t('topConsumedParts')}</h2><span className="chart-hint"><TrendingUp size={14} /> {t('topConsumedHint')}</span></div>
      {topParts.length === 0 ? <EmptyChart label={t('chartNoData')} /> : <ol className="top-parts-list">
        {topParts.map((part, index) => <li key={part.id}>
          <span className="top-part-rank">{index + 1}</span>
          <div className="top-part-copy"><strong>{part.part_name_en}</strong><span>{part.manufacturer ?? '—'}</span></div>
          <span className={`criticality-pill criticality-${part.criticality}`}>{criticalityLabel(part.criticality, t)}</span>
          <div className="top-part-figures"><strong>{number(part.three_year_average_consumption)}</strong><span><ArrowDownAZ size={12} /> {t('averageConsumption')}</span></div>
        </li>)}
      </ol>}
    </div>
  </section>;
}

type KpiCardProps = { icon: typeof Boxes; label: string; value: string; tone: 'blue' | 'amber' | 'red' | 'green' };
function KpiCard({ icon: Icon, label, value, tone }: KpiCardProps) {
  return <div className={`kpi-card kpi-${tone}`}><span className="kpi-icon"><Icon size={20} /></span><div className="kpi-copy"><strong>{value}</strong><span>{label}</span></div></div>;
}

function EmptyChart({ label }: { label: string }) {
  return <div className="chart-empty"><Boxes size={24} /><span>{label}</span></div>;
}

function CriticalityBarChart({ slices, t }: { slices: DashboardCriticalitySlice[]; t: Translate }) {
  if (slices.length === 0) return <EmptyChart label={t('chartNoData')} />;
  const byLevel = new Map(slices.map((slice) => [slice.criticality, slice]));
  const max = Math.max(...slices.map((slice) => slice.total_quantity), 1);
  return <div className="criticality-chart">
    {CRITICALITY_ORDER.map((level) => {
      const slice = byLevel.get(level);
      const quantity = slice?.total_quantity ?? 0;
      return <div key={level} className="criticality-chart-row">
        <span className="criticality-chart-label">{criticalityLabel(level, t)}</span>
        <div className="criticality-chart-track"><div className={`criticality-chart-fill fill-${level}`} style={{ width: `${Math.round((quantity / max) * 100)}%` }} /></div>
        <strong className="criticality-chart-value">{quantity.toLocaleString()}</strong>
      </div>;
    })}
  </div>;
}

function ValueBarList({ slices, money, emptyLabel }: { slices: DashboardValueSlice[]; money: (value: number) => string; emptyLabel: string }) {
  if (slices.length === 0) return <EmptyChart label={emptyLabel} />;
  const max = Math.max(...slices.map((slice) => slice.inventory_value_usd), 1);
  return <div className="value-chart">
    {slices.map((slice) => <div key={slice.manufacturer} className="value-chart-row">
      <div className="value-chart-copy"><strong>{slice.manufacturer}</strong><span>{slice.parts_count.toLocaleString()}</span></div>
      <div className="value-chart-track"><div className="value-chart-fill" style={{ width: `${Math.round((slice.inventory_value_usd / max) * 100)}%` }} /></div>
      <strong className="value-chart-value">{money(slice.inventory_value_usd)}</strong>
    </div>)}
  </div>;
}

function MonthlyLineChart({ points, locale, emptyLabel }: { points: DashboardConsumptionPoint[]; locale: string; emptyLabel: string }) {
  if (points.length === 0) return <EmptyChart label={emptyLabel} />;
  const width = 640;
  const height = 190;
  const padding = { top: 14, right: 14, bottom: 26, left: 40 };
  const max = Math.max(...points.map((point) => point.requested_quantity), 1);
  const stepX = points.length > 1 ? (width - padding.left - padding.right) / (points.length - 1) : 0;
  const scaleY = (value: number) => padding.top + (1 - value / max) * (height - padding.top - padding.bottom);
  const coordinates = points.map((point, index) => ({
    x: padding.left + index * stepX,
    y: scaleY(point.requested_quantity),
    point,
  }));
  const linePath = coordinates.map((coordinate, index) => `${index === 0 ? 'M' : 'L'}${coordinate.x.toFixed(1)},${coordinate.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L${coordinates[coordinates.length - 1].x.toFixed(1)},${height - padding.bottom} L${coordinates[0].x.toFixed(1)},${height - padding.bottom} Z`;
  const gridValues = [0, max / 2, max];

  return <svg className="monthly-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={emptyLabel ? 'monthly consumption chart' : undefined}>
    {gridValues.map((value) => {
      const y = scaleY(value);
      return <g key={value}>
        <line x1={padding.left} x2={width - padding.right} y1={y} y2={y} className="monthly-grid" />
        <text x={padding.left - 7} y={y + 3} textAnchor="end" className="monthly-axis">{Math.round(value).toLocaleString(locale)}</text>
      </g>;
    })}
    <path d={areaPath} className="monthly-area" />
    <path d={linePath} className="monthly-line" />
    {coordinates.map(({ x, y, point }) => <g key={point.month}>
      <circle cx={x} cy={y} r={3.5} className="monthly-dot" />
      <text x={x} y={height - 8} textAnchor="middle" className="monthly-axis">{new Date(`${point.month}T00:00:00`).toLocaleDateString(locale, { month: 'short' })}</text>
    </g>)}
  </svg>;
}
