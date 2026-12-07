import { useEffect, useState } from 'react';
import { ApiError, getNotifications, markAllNotificationsRead, markNotificationRead, type NotificationItem, type NotificationType } from '../lib/api';
import { Icon } from './Icon';
import styles from './PatientsManagement.module.css';
import localStyles from './NotificationsManagement.module.css';

const typeLabels: Record<NotificationType, string> = {
  GENERAL: 'General', EXERCISE_PLAN_PUBLISHED: 'Exercise plan', CLINICAL_UPDATE: 'Clinical update',
  ASSIGNMENT_CHANGED: 'Assignment', ACCOUNT_UPDATE: 'Account update',
};
const time = (value: string) => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));

export default function NotificationsManagement({ csrfToken = '', onUnreadCountChange, onOpenPatient }: {
  csrfToken?: string;
  onUnreadCountChange?: (count: number) => void;
  onOpenPatient?: (patientId: string, resourceType?: string | null, resourceId?: string | null) => void;
}) {
  const [search, setSearch] = useState('');
  const [type, setType] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: NotificationItem[]; total: number; totalPages: number; unreadCount: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selected, setSelected] = useState<NotificationItem | null>(null);
  const [busyId, setBusyId] = useState('');
  const [markingAll, setMarkingAll] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => setReload((value) => value + 1), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    getNotifications({ search, type, status, page, pageSize: 10 }).then((result) => {
      if (!active) return;
      setData(result); onUnreadCountChange?.(result.unreadCount);
      setSelected((current) => current ? result.items.find((item) => item.id === current.id) ?? current : null);
    }).catch((caught: unknown) => {
      if (active) setError(caught instanceof ApiError ? caught.message : 'Notifications could not be loaded.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [search, type, status, page, reload, onUnreadCountChange]);

  async function toggleRead(item: NotificationItem) {
    setBusyId(item.id); setError(''); setNotice('');
    try {
      const result = await markNotificationRead(item.id, !item.readAt, csrfToken);
      setData((current) => current ? { ...current, unreadCount: result.unreadCount, items: current.items.map((row) => row.id === item.id ? { ...row, readAt: item.readAt ? null : new Date().toISOString() } : row) } : current);
      setSelected((current) => current?.id === item.id ? { ...current, readAt: item.readAt ? null : new Date().toISOString() } : current);
      onUnreadCountChange?.(result.unreadCount); setNotice(item.readAt ? 'Notification marked unread.' : 'Notification marked as read.'); setReload((value) => value + 1);
    } catch (caught) { setError(caught instanceof ApiError ? caught.message : 'The notification could not be updated.'); }
    finally { setBusyId(''); }
  }

  async function markAllRead() {
    setMarkingAll(true); setError(''); setNotice('');
    try {
      const result = await markAllNotificationsRead(csrfToken);
      const now = new Date().toISOString();
      setData((current) => current ? { ...current, unreadCount: result.unreadCount, items: current.items.map((item) => item.readAt ? item : { ...item, readAt: now }) } : current);
      setSelected((current) => current && !current.readAt ? { ...current, readAt: now } : current);
      onUnreadCountChange?.(result.unreadCount); setNotice(`${result.updated} notification${result.updated === 1 ? '' : 's'} marked as read.`); setReload((value) => value + 1);
    } catch (caught) { setError(caught instanceof ApiError ? caught.message : 'Notifications could not be marked as read.'); }
    finally { setMarkingAll(false); }
  }

  const totalPages = Math.max(1, data?.totalPages ?? 1);
  return <section className={styles.page} aria-labelledby="notifications-heading">
    <header className={styles.pageHeader}><div><p className={styles.eyebrow}>WORKSPACE / MANAGEMENT</p><h1 id="notifications-heading">Notifications</h1><p className={styles.pageIntro}>Updates for your Prvita workspace.</p></div><div className={localStyles.headerActions}><span className={localStyles.unreadTotal} aria-live="polite"><Icon name="notifications" size={17}/>{data?.unreadCount ?? 0} unread</span><button className={styles.secondaryButton} type="button" onClick={() => void markAllRead()} disabled={markingAll || !data?.unreadCount}>{markingAll ? 'Updating…' : 'Mark all as read'}</button></div></header>
    {notice && <p className={styles.notice} role="status"><Icon name="check" size={18}/>{notice}</p>}
    <section className={styles.listPanel} aria-label="Notification list">
      <div className={`${styles.listToolbar} ${localStyles.toolbar}`}>
        <label className={styles.searchField}><Icon name="search" size={20}/><span className={styles.srOnly}>Search notifications</span><input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search notifications" /></label>
        <label className={styles.statusSelect}><Icon name="filter" size={18}/><span className={styles.srOnly}>Filter notification type</span><select value={type} onChange={(event) => { setType(event.target.value); setPage(1); }}><option value="ALL">All types</option>{Object.entries(typeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label className={styles.statusSelect}><Icon name="filter" size={18}/><span className={styles.srOnly}>Filter read status</span><select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}><option value="ALL">All notifications</option><option value="UNREAD">Unread</option><option value="READ">Read</option></select></label>
        <button className={styles.refreshButton} type="button" aria-label="Refresh notifications" onClick={() => setReload((value) => value + 1)}><Icon name="refresh" size={19}/></button>
      </div>
      {error ? <div className={styles.errorState} role="alert">{error}<button className={styles.secondaryButton} type="button" onClick={() => setReload((value) => value + 1)}>Try again</button></div>
        : loading && !data ? <div className={styles.stateView}><span className={styles.spinner}/><p>Loading notifications…</p></div>
        : data?.items.length ? <>
          <div className={styles.tableWrap}><table className={styles.patientTable}><thead><tr><th>Notification</th><th>Type</th><th>Related patient</th><th>Created</th><th>Status</th><th><span className={styles.srOnly}>Actions</span></th></tr></thead><tbody>{data.items.map((item) => <tr key={item.id} data-unread={!item.readAt || undefined}>
            <td><button type="button" className={localStyles.titleButton} onClick={() => setSelected((current) => current?.id === item.id ? null : item)}><strong>{item.title}</strong><small>{item.body || 'No additional details.'}</small></button></td>
            <td><span className={localStyles.typeBadge}>{typeLabels[item.type]}</span></td>
            <td>{item.patient ? onOpenPatient ? <button className={localStyles.patientLink} type="button" onClick={() => onOpenPatient(item.patient!.id, item.resourceType, item.resourceId)}>{item.patient.displayName}</button> : item.patient.displayName : '—'}</td>
            <td className={styles.dateCell}>{time(item.createdAt)}</td><td><span className={item.readAt ? localStyles.readBadge : localStyles.unreadBadge}>{item.readAt ? 'Read' : 'Unread'}</span></td>
            <td><button type="button" className={styles.rowAction} disabled={busyId === item.id} onClick={() => void toggleRead(item)} aria-label={item.readAt ? `Mark ${item.title} unread` : `Mark ${item.title} as read`} title={item.readAt ? 'Mark unread' : 'Mark as read'}><Icon name={item.readAt ? 'notifications' : 'check'} size={17}/></button></td>
          </tr>)}</tbody></table></div>
          {selected && <article className={localStyles.detail} aria-live="polite"><div><p className={styles.eyebrow}>NOTIFICATION DETAILS</p><h2>{selected.title}</h2><p>{selected.body || 'No additional details.'}</p><small>{typeLabels[selected.type]} · {time(selected.createdAt)}</small></div><button className={styles.secondaryButton} type="button" onClick={() => void toggleRead(selected)} disabled={busyId === selected.id}>{selected.readAt ? 'Mark unread' : 'Mark as read'}</button></article>}
          <div className={styles.pagination}><span>Showing {Math.min((page - 1) * 10 + 1, data.total)}–{Math.min(page * 10, data.total)} of {data.total}</span><div><button type="button" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={page <= 1 || loading}>Previous</button><span>Page {page} of {totalPages}</span><button type="button" onClick={() => setPage((value) => value + 1)} disabled={page >= totalPages || loading}>Next</button></div></div>
        </> : <div className={styles.emptyState}><span className={styles.emptyIcon}><Icon name="notifications" size={24}/></span><h2>{search || type !== 'ALL' || status !== 'ALL' ? 'No matching notifications' : 'You’re all caught up'}</h2><p>{search || type !== 'ALL' || status !== 'ALL' ? 'Try changing your search or filters.' : 'New updates for your workspace will appear here.'}</p></div>}
    </section>
  </section>;
}
