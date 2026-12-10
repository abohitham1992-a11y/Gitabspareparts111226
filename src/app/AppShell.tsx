import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bell, BellRing, CheckCircle2, ChevronDown, ChevronRight, CircleHelp, Factory, Globe2, Info, LayoutDashboard, LogIn, Menu, Moon, Package, PackageSearch, PanelLeftClose, PanelLeftOpen, Search, Settings, ShoppingCart, Sun, Trash2, Upload, Users, Zap } from 'lucide-react';
import SparePartsPage from '@/features/inventory/SparePartsPage';
import DashboardPage from '@/features/dashboard/DashboardPage';
import ImportExportPage from '@/features/importExport/ImportExportPage';
import SmartSearchPage from '@/features/smartSearch/SmartSearchPage';
import PurchaseTrackingPage from '@/features/purchaseTracking/PurchaseTrackingPage';
import UserManagementPage from '@/features/users/UserManagementPage';
import SapIntegrationPage from '@/features/sapIntegration/SapIntegrationPage';
import NotificationsPage from '@/features/notifications/NotificationsPage';
import { listActivity } from '@/features/notifications/data/activityLog';
import { useAuth, permissionsForRole } from '@/auth/AuthContext';
import { useI18n } from '@/i18n/useI18n';
import type { TranslationKey } from '@/i18n/translations';
import { WorkspacePreview } from './WorkspacePreview';

export type ShellPermissions = ReturnType<typeof permissionsForRole>;

type NavItem = { key: TranslationKey; icon: typeof LayoutDashboard; section: 'workspace' | 'operations' | 'administration' };
type Theme = 'light' | 'dark';

const navItems: NavItem[] = [
  { key: 'dashboard', icon: LayoutDashboard, section: 'workspace' },
  { key: 'spareParts', icon: Zap, section: 'workspace' },
  { key: 'smartSearch', icon: PackageSearch, section: 'workspace' },
  { key: 'purchaseTracking', icon: ShoppingCart, section: 'operations' },
  { key: 'sapIntegration', icon: Factory, section: 'operations' },
  { key: 'importExport', icon: Upload, section: 'operations' },
  { key: 'userManagement', icon: Users, section: 'administration' },
  { key: 'notifications', icon: Bell, section: 'administration' },
  { key: 'settings', icon: Settings, section: 'administration' },
];

export default function AppShell() {
  const { language, setLanguage, t } = useI18n();
  const { user, permissions } = useAuth();
  const visibleNavItems = useMemo(() => navItems.filter((item) => item.key !== 'userManagement'), []);
  const [activeKey, setActiveKey] = useState<TranslationKey>('dashboard');
  const [theme, setTheme] = useState<Theme>('light');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [recentActivity, setRecentActivity] = useState<Awaited<ReturnType<typeof listActivity>>['data']>([]);
  const [unreadTotal, setUnreadTotal] = useState(0);

  const loadRecent = useCallback(async () => {
    try {
      const result = await listActivity(0, 8);
      setRecentActivity(result.data);
      setUnreadTotal(result.count);
    } catch (cause) {
      console.error('recent activity load failed', cause);
    }
  }, []);

  useEffect(() => { void loadRecent(); }, [loadRecent]);

  useEffect(() => { document.documentElement.classList.toggle('dark', theme === 'dark'); }, [theme]);

  const activeItem = useMemo(() => navItems.find((item) => item.key === activeKey) ?? navItems[0], [activeKey]);
  const groupedItems = (section: NavItem['section']) => visibleNavItems.filter((item) => item.section === section);
  const selectPage = (key: TranslationKey) => { setActiveKey(key); setMobileNavOpen(false); };
  const toggleLanguage = () => setLanguage(language === 'en' ? 'ar' : 'en');
  const currentThemeLabel = theme === 'light' ? t('darkMode') : t('lightMode');

  return <div className={`shell ${sidebarCollapsed ? 'sidebar-is-collapsed' : ''}`}>
    <aside className={`sidebar ${mobileNavOpen ? 'mobile-is-open' : ''}`}>
      <div className="sidebar-header"><button className="sidebar-brand" onClick={() => selectPage('dashboard')}><span className="sidebar-logo"><Zap size={21} /></span><span className="sidebar-brand-copy"><strong>{t('brand')}</strong><small>{t('brandSubtitle')}</small></span></button><button className="sidebar-collapse" onClick={() => setSidebarCollapsed((collapsed) => !collapsed)} aria-label={t('toggleSidebar')}>{sidebarCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}</button></div>
      <div className="sidebar-nav"><NavGroup label={t('workspace')} items={groupedItems('workspace')} activeKey={activeKey} collapsed={sidebarCollapsed} onSelect={selectPage} unreadTotal={unreadTotal} /><NavGroup label={t('operations')} items={groupedItems('operations')} activeKey={activeKey} collapsed={sidebarCollapsed} onSelect={selectPage} unreadTotal={unreadTotal} /><NavGroup label={t('administration')} items={groupedItems('administration')} activeKey={activeKey} collapsed={sidebarCollapsed} onSelect={selectPage} unreadTotal={unreadTotal} /></div>
      <div className="sidebar-footer"><button className="sidebar-support" onClick={() => selectPage('settings')}><CircleHelp size={18} /><span>{t('support')}</span><ChevronRight size={15} /></button><div className="sidebar-user"><span className="avatar">SA</span><span className="sidebar-user-copy"><strong>{t('administrator')}</strong><small><i /> {t('online')}</small></span><button className="sidebar-user-menu" aria-label={t('accountMenu')}><ChevronDown size={16} /></button></div></div>
    </aside>
    {mobileNavOpen && <button className="nav-backdrop" onClick={() => setMobileNavOpen(false)} aria-label={t('closeMenu')} />}
    <div className="main-shell"><header className="topbar"><div className="topbar-start"><button className="mobile-menu-button" onClick={() => setMobileNavOpen(true)} aria-label={t('openMenu')}><Menu size={22} /></button><div className="breadcrumb"><span>{t(activeItem.section)}</span><ChevronRight size={14} /><strong>{t(activeItem.key)}</strong></div></div><div className="topbar-actions"><label className="global-search"><Search size={17} /><input placeholder={t('searchPlaceholder')} aria-label={t('search')} /></label><button className="topbar-icon-button" onClick={toggleLanguage} aria-label={t('language')}><Globe2 size={18} /><span>{language === 'en' ? 'AR' : 'EN'}</span></button><button className="topbar-icon-button" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} aria-label={currentThemeLabel}>{theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}</button><button className="notification-button" aria-label={t('notifications')} onClick={() => { setNotifOpen((open) => !open); setAccountOpen(false); void loadRecent(); }}><Bell size={18} /><i /></button>
{notifOpen && <div className="notification-popover">
  <div className="notification-popover-head"><strong>{t('notifications')}</strong><span>{unreadTotal} {t('activityTotal')}</span></div>
  {recentActivity.length === 0 ? <p className="notification-popover-empty">{t('noNotificationsActivity')}</p> : recentActivity.map((entry) => {
    const EntityIcon = entry.entity_type === 'purchase_order' ? ShoppingCart : entry.entity_type === 'auth' ? LogIn : Package;
    const ActionIcon = entry.action === 'create' ? CheckCircle2 : entry.action === 'delete' ? Trash2 : Info;
    const detail = language === 'ar' ? (entry.detail_ar ?? entry.detail_en) : (entry.detail_en ?? entry.detail_ar);
    return <div key={entry.id} className="notification-popover-row">
      <span className="notification-popover-icon"><EntityIcon size={14} /></span>
      <div>
        <strong><ActionIcon size={11} /> {entry.action === 'create' ? t('activityCreated') : entry.action === 'delete' ? t('activityDeleted') : t('activityUpdated')} {entry.entity_type === 'spare_part' ? t('activityPart') : entry.entity_type === 'purchase_order' ? t('activityPurchaseOrder') : t('activitySession')}{entry.entity_label ? ` ${entry.entity_label}` : ''}</strong>
        {detail ? <p>{detail}</p> : null}
      </div>
    </div>;
  })}
  <button className="notification-popover-all" onClick={() => { setNotifOpen(false); selectPage('notifications'); }}>{t('viewAllNotifications')}</button>
</div>}<button className="topbar-avatar" onClick={() => setAccountOpen((open) => !open)} aria-label={t('accountMenu')}>{(user?.fullName ?? 'SA').slice(0, 2).toUpperCase()}</button>{accountOpen && <div className="account-popover"><strong>{user?.fullName}</strong><span>{user?.email}</span></div>}</div></header><main className="main-content">{activeKey === 'spareParts' ? <SparePartsPage /> : activeKey === 'dashboard' ? <DashboardPage /> : activeKey === 'smartSearch' ? <SmartSearchPage /> : activeKey === 'purchaseTracking' ? <PurchaseTrackingPage /> : activeKey === 'importExport' ? <ImportExportPage /> : activeKey === 'sapIntegration' ? <SapIntegrationPage /> : activeKey === 'userManagement' && permissions.canManageUsers ? <UserManagementPage /> : activeKey === 'notifications' ? <NotificationsPage /> : <WorkspacePreview titleKey={activeKey} eyebrowKey="modulePreview" />}</main></div>
  </div>;
}

type NavGroupProps = { label: string; items: NavItem[]; activeKey: TranslationKey; collapsed: boolean; onSelect: (key: TranslationKey) => void; unreadTotal: number };
function NavGroup({ label, items, activeKey, collapsed, onSelect, unreadTotal }: NavGroupProps) { const { t } = useI18n(); return <div className="nav-group"><span className="nav-group-label">{label}</span>{items.map(({ key, icon: Icon }) => <button key={key} className={`nav-item ${activeKey === key ? 'is-active' : ''}`} onClick={() => onSelect(key)} title={collapsed ? t(key) : undefined}><Icon size={18} /><span>{t(key)}</span>{key === 'notifications' && unreadTotal > 0 && <b>{unreadTotal > 99 ? '99+' : unreadTotal}</b>}</button>)}</div>; }
