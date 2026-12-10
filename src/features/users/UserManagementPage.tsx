import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Check, RefreshCw, ShieldCheck, UserCog, Users, X } from 'lucide-react';
import { useI18n } from '@/i18n/useI18n';
import type { Database } from '@/lib/database.types';
import { useAuth, type AppRole } from '@/auth/AuthContext';
import { listUsers, MANAGEABLE_ROLES, updateUserActive, updateUserRole } from './data/users';

type AppUser = Database['public']['Tables']['users']['Row'];

export default function UserManagementPage() {
  const { t } = useI18n();
  const { user: currentUser, permissions } = useAuth();
  const [users, setUsers] = useState<AppUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [editing, setEditing] = useState<AppUser | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setUsers(await listUsers());
    } catch {
      setError(t('unableToLoadUsers'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => { void loadUsers(); }, [loadUsers]);

  const canWrite = permissions.canManageUsers;
  const stats = useMemo(() => ({
    total: users.length,
    admins: users.filter((entry) => entry.role === 'admin').length,
    supervisors: users.filter((entry) => entry.role === 'supervisor').length,
    viewers: users.filter((entry) => entry.role === 'viewer').length,
  }), [users]);

  const handleRoleChange = async (entry: AppUser, role: AppRole) => {
    setError('');
    setStatusMessage('');
    try {
      await updateUserRole(entry.id, role);
      setStatusMessage(t('userSaved'));
      await loadUsers();
    } catch {
      setError(t('operationFailed'));
    }
  };

  const handleActiveToggle = async (entry: AppUser) => {
    setError('');
    setStatusMessage('');
    try {
      await updateUserActive(entry.id, !entry.is_active);
      setStatusMessage(t('userSaved'));
      await loadUsers();
    } catch {
      setError(t('operationFailed'));
    }
  };

  return <section className="user-management-page">
    <div className="user-management-heading"><div><span className="section-eyebrow">{t('userManagementEyebrow')}</span><h1>{t('userManagement')}</h1><p>{t('userManagementDescription')}</p></div><button className="secondary-action" onClick={() => void loadUsers()} disabled={loading}><RefreshCw size={15} /> {t('tryAgain')}</button></div>
    {statusMessage && <div className="inline-status">{statusMessage}</div>}
    {error && <div className="inline-error"><AlertCircle size={17} /> <span>{error}</span><button onClick={() => void loadUsers()}>{t('tryAgain')}</button></div>}
    <div className="user-stats">
      <div className="user-stat"><Users size={18} /><strong>{stats.total}</strong><span>{t('userStatTotal')}</span></div>
      <div className="user-stat"><ShieldCheck size={18} /><strong>{stats.admins}</strong><span>{t('roleMasterAdmin')}</span></div>
      <div className="user-stat"><UserCog size={18} /><strong>{stats.supervisors}</strong><span>{t('roleSupervisor')}</span></div>
      <div className="user-stat"><Users size={18} /><strong>{stats.viewers}</strong><span>{t('roleViewer')}</span></div>
    </div>
    <div className="parts-table-card"><div className="parts-table-scroll"><table className="parts-table"><thead><tr><th>{t('authFullName')}</th><th>{t('authEmail')}</th><th>{t('role')}</th><th>{t('userActiveStatus')}</th><th>{t('actions')}</th></tr></thead><tbody>{loading ? <LoadingRows /> : users.length ? users.map((entry) => <tr key={entry.id}>
      <td><div className="table-part-name"><strong>{entry.full_name_en}</strong>{entry.id === currentUser?.id && <span>{t('userYou')}</span>}</div></td>
      <td>{entry.email}</td>
      <td>{canWrite && entry.id !== currentUser?.id ? <select className="parts-select" value={MANAGEABLE_ROLES.includes(entry.role as typeof MANAGEABLE_ROLES[number]) ? entry.role : 'viewer'} onChange={(event) => void handleRoleChange(entry, event.target.value as AppRole)} aria-label={t('role')}>{MANAGEABLE_ROLES.map((role) => <option key={role} value={role}>{roleLabel(role, t)}</option>)}{!MANAGEABLE_ROLES.includes(entry.role as typeof MANAGEABLE_ROLES[number]) && <option value={entry.role}>{roleLabel(entry.role, t)}</option>}</select> : <span className={`role-pill role-${entry.role}`}>{roleLabel(entry.role, t)}</span>}</td>
      <td>{canWrite && entry.id !== currentUser?.id ? <button className={`user-active-toggle ${entry.is_active ? 'is-on' : ''}`} onClick={() => void handleActiveToggle(entry)} aria-label={t('userActiveStatus')}>{entry.is_active ? <Check size={14} /> : <X size={14} />} {entry.is_active ? t('userActive') : t('userInactive')}</button> : <span className={`role-pill ${entry.is_active ? 'role-active' : 'role-inactive'}`}>{entry.is_active ? t('userActive') : t('userInactive')}</span>}</td>
      <td><div className="row-actions">{entry.id !== currentUser?.id && <button onClick={() => { setEditing(entry); }} aria-label={t('editUser')} title={t('editUser')} disabled={!canWrite}><UserCog size={16} /></button>}</div></td>
    </tr>) : <tr><td colSpan={5}><div className="table-empty"><Users size={31} /><strong>{t('noUsersFound')}</strong><span>{t('noUsersFoundDescription')}</span></div></td></tr>}</tbody></table></div></div>
    {editing && canWrite ? <EditUserModal user={editing} t={t} onClose={() => setEditing(null)} onSaved={(role, isActive) => { void applyEdit(editing, role, isActive); }} /> : null}
  </section>;

  async function applyEdit(entry: AppUser, role: AppRole, isActive: boolean) {
    setError('');
    try {
      await updateUserRole(entry.id, role);
      await updateUserActive(entry.id, isActive);
      setEditing(null);
      setStatusMessage(t('userSaved'));
      await loadUsers();
    } catch {
      setError(t('operationFailed'));
    }
  }
}

function roleLabel(role: AppRole, t: ReturnType<typeof useI18n>['t']) {
  if (role === 'admin') return t('roleMasterAdmin');
  if (role === 'supervisor') return t('roleSupervisor');
  if (role === 'viewer') return t('roleViewer');
  return role;
}

function LoadingRows() { return <>{Array.from({ length: 4 }, (_, index) => <tr className="loading-row" key={index}>{Array.from({ length: 5 }, (_, cell) => <td key={cell}><span /></td>)}</tr>)}</>; }

type EditUserModalProps = { user: AppUser; t: ReturnType<typeof useI18n>['t']; onClose: () => void; onSaved: (role: AppRole, isActive: boolean) => void };
function EditUserModal({ user, t, onClose, onSaved }: EditUserModalProps) {
  const [role, setRole] = useState<AppRole>(MANAGEABLE_ROLES.includes(user.role as typeof MANAGEABLE_ROLES[number]) ? user.role as typeof MANAGEABLE_ROLES[number] : 'viewer');
  const [isActive, setIsActive] = useState(user.is_active);
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="modal-card" role="dialog" aria-modal="true" aria-label={t('editUser')}>
      <div className="modal-header"><h2>{t('editUser')}</h2><button onClick={onClose} aria-label={t('cancel')}><X size={18} /></button></div>
      <div className="part-form">
        <div className="edit-user-summary"><strong>{user.full_name_en}</strong><span>{user.email}</span></div>
        <div className="form-grid">
          <div className="form-field"><span>{t('role')}</span><select value={role} onChange={(event) => setRole(event.target.value as AppRole)}>{MANAGEABLE_ROLES.map((value) => <option key={value} value={value}>{roleLabel(value, t)}</option>)}</select></div>
          <div className="form-field"><span>{t('userActiveStatus')}</span><button type="button" className={`user-active-toggle is-form ${isActive ? 'is-on' : ''}`} onClick={() => setIsActive((current) => !current)}>{isActive ? <Check size={14} /> : <X size={14} />} {isActive ? t('userActive') : t('userInactive')}</button></div>
        </div>
      </div>
      <div className="modal-actions"><button className="secondary-action" onClick={onClose}>{t('cancel')}</button><button className="primary-action" onClick={() => onSaved(role, isActive)}>{t('saveUser')}</button></div>
    </div>
  </div>;
}
