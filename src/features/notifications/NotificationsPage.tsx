import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Bell, BellRing, CheckCircle2, Info, LogIn, Package, RefreshCw, ShoppingCart, Trash2, TriangleAlert } from 'lucide-react';
import { useI18n } from '@/i18n/useI18n';
import { listActivity, type ActivityEntry } from './data/activityLog';

type IconComponent = typeof Bell;

const ACTION_ICONS: Record<string, IconComponent> = {
  create: CheckCircle2,
  update: Info,
  delete: Trash2,
  login: LogIn,
  logout: LogIn,
};

const ENTITY_ICONS: Record<string, IconComponent> = {
  spare_part: Package,
  purchase_order: ShoppingCart,
  auth: LogIn,
};

function formatAge(iso: string, lang: 'en' | 'ar'): string {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return lang === 'ar' ? 'الآن' : 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return lang === 'ar' ? `قبل ${minutes} د` : `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return lang === 'ar' ? `قبل ${hours} س` : `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return lang === 'ar' ? `قبل ${days} ي` : `${days}d ago`;
  return new Date(iso).toLocaleDateString(lang === 'ar' ? 'ar' : 'en', { month: 'short', day: 'numeric' });
}

export default function NotificationsPage() {
  const { t, language } = useI18n();
  const [entries, setEntries] = useState<ActivityEntry[]>([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const pageSize = 50;

  const load = useCallback(async (targetPage: number) => {
    setLoading(true);
    setError('');
    try {
      const result = await listActivity(targetPage, pageSize);
      setEntries(result.data);
      setCount(result.count);
      setPage(targetPage);
    } catch (cause) {
      console.error('activity load failed', cause);
      setError(t('unableToLoadNotifications'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => { void load(0); }, [load]);

  const totalPages = Math.max(1, Math.ceil(count / pageSize));

  const actionLabel = (entry: ActivityEntry) => {
    if (entry.action === 'create') return t('activityCreated');
    if (entry.action === 'delete') return t('activityDeleted');
    return t('activityUpdated');
  };

  const entityLabel = (entry: ActivityEntry) => {
    if (entry.entity_type === 'spare_part') return t('activityPart');
    if (entry.entity_type === 'purchase_order') return t('activityPurchaseOrder');
    return t('activitySession');
  };

  return <section className="notifications-page">
    <div className="notifications-heading">
      <div>
        <span className="section-eyebrow">{t('notificationsEyebrow')}</span>
        <h1>{t('notifications')}</h1>
        <p>{t('notificationsDescription')}</p>
      </div>
      <button className="secondary-action" onClick={() => void load(page)} disabled={loading}><RefreshCw size={16} className={loading ? 'spin' : ''} /> {t('refresh')}</button>
    </div>

    {error && <div className="inline-error"><AlertCircle size={17} /> <span>{error}</span></div>}

    {loading && entries.length === 0 ? <div className="notifications-empty">
      <BellRing size={30} />
      <strong>{t('notificationsLoading')}</strong>
    </div> : null}

    {!loading && entries.length === 0 && !error ? <div className="notifications-empty">
      <Bell size={30} />
      <strong>{t('noNotificationsActivity')}</strong>
      <p>{t('noNotificationsActivityDescription')}</p>
    </div> : null}

    {entries.length > 0 ? <div className="notifications-list">
      {entries.map((entry) => {
        const EntityIcon = ENTITY_ICONS[entry.entity_type] ?? Info;
        const ActionIcon = ACTION_ICONS[entry.action] ?? Info;
        const detail = language === 'ar' ? (entry.detail_ar ?? entry.detail_en) : (entry.detail_en ?? entry.detail_ar);
        const isError = entry.action === 'delete';
        return <article key={entry.id} className={`notification-row ${isError ? 'is-alert' : ''}`}>
          <span className="notification-icon"><EntityIcon size={17} /></span>
          <div className="notification-copy">
            <strong><ActionIcon size={13} /> {actionLabel(entry)} {entityLabel(entry)}{entry.entity_label ? <span className="notification-target"> {entry.entity_label}</span> : null}</strong>
            {detail ? <p>{detail}</p> : null}
          </div>
          <time dateTime={entry.created_at}>{formatAge(entry.created_at, language)}</time>
        </article>;
      })}
      {totalPages > 1 ? <div className="notifications-pagination">
        <button className="secondary-action" onClick={() => void load(page - 1)} disabled={page === 0 || loading}>{t('previousPage')}</button>
        <span>{page + 1} / {totalPages}</span>
        <button className="secondary-action" onClick={() => void load(page + 1)} disabled={page >= totalPages - 1 || loading}>{t('nextPage')}</button>
      </div> : null}
    </div> : null}
  </section>;
}
