import { useEffect, useRef, useState } from 'react';
import { ApiError, getNotificationSummary, markNotificationRead, type NotificationItem } from '../lib/api';
import { Icon } from './Icon';
import styles from './NotificationBell.module.css';

const date = (value: string) => new Intl.DateTimeFormat(undefined, { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value));

export default function NotificationBell({ csrfToken, unreadCount, onUnreadCountChange, onOpenNotifications }: {
  csrfToken: string;
  unreadCount: number;
  onUnreadCountChange: (count: number) => void;
  onOpenNotifications: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [recent, setRecent] = useState<NotificationItem[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let active = true;
    const load = () => getNotificationSummary().then((result) => {
      if (active) { setRecent(result.recent); onUnreadCountChange(result.unreadCount); setError(''); }
    }).catch((caught: unknown) => { if (active) setError(caught instanceof ApiError ? caught.message : 'Notifications are unavailable.'); });
    void load();
    const timer = window.setInterval(() => void load(), 60_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [onUnreadCountChange]);
  useEffect(() => {
    const close = (event: PointerEvent) => { if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false); };
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    window.addEventListener('pointerdown', close); window.addEventListener('keydown', key);
    return () => { window.removeEventListener('pointerdown', close); window.removeEventListener('keydown', key); };
  }, []);

  async function openNotification(item: NotificationItem) {
    if (!item.readAt) {
      setBusy(item.id);
      try {
        const result = await markNotificationRead(item.id, true, csrfToken);
        const readAt = new Date().toISOString();
        setRecent((current) => current.map((row) => row.id === item.id ? { ...row, readAt } : row));
        onUnreadCountChange(result.unreadCount);
      } catch (caught) { setError(caught instanceof ApiError ? caught.message : 'The notification could not be updated.'); }
      finally { setBusy(''); }
    }
    setOpen(false); onOpenNotifications();
  }

  return <div className={styles.wrap} ref={ref}>
    <button className={styles.trigger} type="button" aria-label={'Notifications' + (unreadCount ? ', ' + unreadCount + ' unread' : '')} title="Notifications" aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen((value) => !value)}>
      <Icon name="notifications" size={19}/>{unreadCount > 0 && <span className={styles.count}>{unreadCount > 99 ? '99+' : unreadCount}</span>}
    </button>
    {open && <section className={styles.panel} role="dialog" aria-label="Recent notifications">
      <header><div><strong>Notifications</strong><small>{unreadCount} unread</small></div><button type="button" onClick={() => { setOpen(false); onOpenNotifications(); }}>View all</button></header>
      {error ? <p className={styles.error} role="alert">{error}</p> : recent.length ? <ul>{recent.map((item) => <li key={item.id} data-unread={!item.readAt || undefined}><button type="button" onClick={() => void openNotification(item)} disabled={busy === item.id}><strong>{item.title}</strong><span>{item.body || 'Open notification details'}</span><small>{date(item.createdAt)}{!item.readAt ? ' · Unread' : ''}</small></button></li>)}</ul> : <p className={styles.empty}>You’re all caught up.</p>}
    </section>}
  </div>;
}
