import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, getConsultantDashboard, getConsultantPatientDetail, type ConsultantDashboardData, type ConsultantPatientDetail, type SafeUser } from '../lib/api';
import ClinicalNotesManagement from './ClinicalNotesManagement';
import OutcomeMeasuresManagement from './OutcomeMeasuresManagement';
import NotificationsManagement from './NotificationsManagement';
import NotificationBell from './NotificationBell';
import { Icon } from './Icon';
import dashboard from './Dashboard.module.css';
import patients from './PatientsManagement.module.css';
import styles from './ConsultantDashboard.module.css';

type Page = 'overview' | 'patients' | 'notes' | 'outcomes' | 'notifications';
const date = (value: string) => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value));
const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('');

export default function ConsultantDashboard({ user, csrfToken, onLogout, logoutBusy, logoutError }: { user: SafeUser; csrfToken: string; onLogout: () => Promise<void>; logoutBusy: boolean; logoutError: string }) {
  const [page, setPage] = useState<Page>('overview');
  const [search, setSearch] = useState('');
  const [pageNo, setPageNo] = useState(1);
  const [data, setData] = useState<ConsultantDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [unread, setUnread] = useState(0);
  const [patientId, setPatientId] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [patientDetail, setPatientDetail] = useState<ConsultantPatientDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const patientRequest = useRef(0);
  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    getConsultantDashboard({ search, page: pageNo, pageSize: 10 }).then((result) => {
      if (active) { setData(result); setUnread(result.metrics.unreadNotifications); setError(''); }
    }).catch((caught: unknown) => { if (active) setError(caught instanceof ApiError ? caught.message : 'Dashboard data could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [search, pageNo, reload]);
  const onUnreadChange = useCallback((count: number) => {
    setUnread(count);
    setData((current) => current ? { ...current, metrics: { ...current.metrics, unreadNotifications: count } } : current);
  }, []);
  const navigate = (target: Page, id = '') => { setPage(target); setPatientId(id); setMobileOpen(false); };
  const openPatient = async (id: string) => {
    const requestId = ++patientRequest.current;
    setPatientId(id); setPatientDetail(null); setDetailError(''); setDetailLoading(true);
    try { const result = await getConsultantPatientDetail(id); if (requestId === patientRequest.current) setPatientDetail(result); }
    catch (caught) { if (requestId === patientRequest.current) setDetailError(caught instanceof ApiError ? caught.message : 'Patient details could not be loaded.'); }
    finally { if (requestId === patientRequest.current) setDetailLoading(false); }
  };
  const items = data?.patients ?? [];
  return <div className={dashboard.shell}>
    {mobileOpen && <button className={dashboard.scrim} type="button" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
    <aside className={dashboard.sidebar} data-open={mobileOpen} aria-label="Consultant navigation">
      <div className={dashboard.brandRow}><span className={dashboard.brand}><span className={dashboard.brandMark}>P</span><span className={dashboard.brandName}>prvita<span>.</span></span></span><button className={dashboard.mobileClose} type="button" aria-label="Close navigation" onClick={() => setMobileOpen(false)}><Icon name="close" /></button></div>
      <nav className={dashboard.navigation}><p className={dashboard.navHeading + ' ' + styles.consultantNavHeading}>CONSULTANT WORKSPACE</p>{[['overview','Overview','overview'],['patients','Assigned Patients','patients'],['notes','Clinical Notes','notes'],['outcomes','Outcome Measures','outcomes'],['notifications','Notifications','notifications']].map(([id,label,icon])=><button key={id} className={dashboard.navItem} data-active={page===id} type="button" onClick={()=>navigate(id as Page)}><Icon name={icon as 'overview'} size={19}/><span>{label}</span>{id==='notifications'&&unread>0&&<i className={dashboard.notificationDot}>{unread}</i>}</button>)}</nav>
      <div className={dashboard.sidebarBottom}><div className={dashboard.sideProfile}><span className={dashboard.avatar}>{initials(user.displayName)}</span><span className={dashboard.sideProfileText}><strong>{user.displayName}</strong><small>Consultant</small></span></div></div>
    </aside>
    <div className={dashboard.mainColumn}>
      <header className={dashboard.topbar}><div className={dashboard.breadcrumbs}><button className={dashboard.mobileMenu} type="button" aria-label="Open navigation" onClick={() => setMobileOpen(true)}><Icon name="menu" /></button><span>Consultant workspace</span><Icon name="chevron" size={15}/><strong>{page}</strong></div><div className={dashboard.headerActions}><NotificationBell csrfToken={csrfToken} unreadCount={unread} onUnreadCountChange={onUnreadChange} onOpenNotifications={()=>navigate('notifications')}/><button className={dashboard.iconButton} type="button" onClick={()=>void onLogout()} disabled={logoutBusy} aria-label="Sign out"><Icon name="logout" size={18}/></button></div></header>
      <main className={dashboard.workspace}>
        {page==='overview'&&<div className={dashboard.pageContent}><div className={dashboard.pageHeading}><div><p className={dashboard.eyebrow + ' ' + styles.consultantLabel}>CONSULTANT WORKSPACE</p><h1>Dashboard</h1><p className={dashboard.pageDescription}>Your assigned patients and recent clinical updates.</p></div></div>
          {error&&<div className={patients.errorState} role="alert">{error}<button onClick={()=>setReload((n)=>n+1)}>Try again</button></div>}
          <section className={dashboard.metrics} aria-label="Consultant summary">{[
            { title: 'Assigned patients', value: data?.metrics.totalAssignedPatients, detail: 'Current patient assignments', icon: 'patients' as const },
            { title: 'Active patients', value: data?.metrics.activeAssignedPatients, detail: 'Available in your workspace', icon: 'activity' as const },
            { title: 'Recent updates', value: data?.metrics.recentClinicalUpdates, detail: 'Notes and outcomes · last 30 days', icon: 'notes' as const },
            { title: 'Unread notifications', value: unread, detail: 'Notifications for your account', icon: 'notifications' as const },
          ].map((card) => <article className={dashboard.metricCard} key={card.title}><div className={dashboard.metricTop}><span>{card.title}</span><span className={dashboard.metricIcon}><Icon name={card.icon} size={18}/></span></div><div className={dashboard.metricValue}>{card.value ?? (loading ? '…' : '—')}</div><p>{card.detail}</p></article>)}</section>
          <div className={styles.overviewSections}>
            <section className={patients.listPanel}><div className={dashboard.panelHeader}><div><h2>Recent clinical updates</h2><p>Notes and outcome measures for assigned patients</p></div><button className={dashboard.textButton} onClick={()=>navigate('notes')}>View notes</button></div>{error?<div className={dashboard.emptyActivity} role="alert">Recent clinical updates could not be loaded.</div>:loading&&!data?<div className={dashboard.emptyActivity} role="status">Loading updates…</div>:data?.recentUpdates.length?<ul className={dashboard.activityList}>{data.recentUpdates.map((item)=><li className={dashboard.activityItem} key={item.id}><span><strong>{item.type}: {item.summary}</strong><small>{item.patientName} · {date(item.occurredAt)}</small></span><button className={dashboard.textButton} onClick={()=>void openPatient(item.patientId)}>Details</button></li>)}</ul>:<div className={dashboard.emptyActivity}><span className={dashboard.emptyIcon}><Icon name="notes" size={22}/></span><strong>No recent clinical updates</strong><p>Clinical notes and outcome measures will appear here.</p></div>}</section>
            <section className={patients.listPanel}><div className={dashboard.panelHeader}><div><h2>Assigned patients</h2><p>Patients currently assigned to you</p></div><button className={dashboard.textButton} onClick={()=>navigate('patients')}>View all</button></div><PatientTable rows={items.slice(0,5)} onOpen={(id)=>void openPatient(id)} loading={loading} error={error}/></section>
          </div>
        </div>}
        {page==='patients'&&<section className={patients.page}><header className={patients.pageHeader}><div><p className={patients.eyebrow}>CONSULTANT WORKSPACE</p><h1>Assigned Patients</h1><p className={patients.pageIntro}>Active patient accounts currently assigned to you.</p></div></header><section className={patients.listPanel}><div className={patients.listToolbar}><label className={patients.searchField}><Icon name="search" size={18}/><input value={search} onChange={(event)=>{setSearch(event.target.value);setPageNo(1)}} placeholder="Search assigned patients" aria-label="Search assigned patients"/></label><button className={patients.refreshButton} onClick={()=>setReload((n)=>n+1)} aria-label="Refresh"><Icon name="refresh" size={18}/></button></div><PatientTable rows={items} onOpen={(id)=>void openPatient(id)} loading={loading} error={error}/>{!error&&data?.patientTotal? <div className={patients.pagination}><span>{data.patientTotal} assigned</span><div><button onClick={()=>setPageNo((n)=>Math.max(1,n-1))} disabled={pageNo<=1}>Previous</button><span>Page {pageNo} of {data.totalPages}</span><button onClick={()=>setPageNo((n)=>n+1)} disabled={pageNo>=data.totalPages}>Next</button></div></div>:null}</section></section>}
        {page==='notes'&&<ClinicalNotesManagement key={'notes:'+patientId} readOnly initialPatientId={patientId}/>}
        {page==='outcomes'&&<OutcomeMeasuresManagement key={'outcomes:'+patientId} readOnly initialPatientId={patientId}/>}
        {page==='notifications'&&<NotificationsManagement csrfToken={csrfToken} onUnreadCountChange={onUnreadChange} onOpenPatient={(id)=>{navigate('patients');void openPatient(id);}}/>}
        <footer className={dashboard.workspaceFooter}><span>Prvita Consultant Workspace</span><span>Read-only assigned patient access</span></footer>
      </main>
    </div>
    {(detailLoading || detailError || patientDetail) && <PatientDialog detail={patientDetail} loading={detailLoading} error={detailError} onRetry={() => patientId && void openPatient(patientId)} onClose={() => { patientRequest.current++; setPatientDetail(null); setDetailError(''); setDetailLoading(false); }} onOpen={(target) => { if (patientDetail) { patientRequest.current++; navigate(target, patientDetail.patient.id); setPatientDetail(null); } }} />}
    {logoutError&&<p className={styles.logoutError} role="alert">{logoutError}</p>}
  </div>;
}

function PatientTable({rows,onOpen,loading,error}:{rows:ConsultantDashboardData['patients'];onOpen:(id:string)=>void;loading:boolean;error:string}) {
  return <div className={patients.tableWrap}><table className={patients.patientTable}><thead><tr><th>Patient</th><th>Assigned date</th><th>Latest update</th><th></th></tr></thead><tbody>{error?<tr><td colSpan={4} role="alert">Assigned patient data could not be loaded.</td></tr>:loading&&!rows.length?<tr><td colSpan={4}>Loading patients…</td></tr>:rows.length?rows.map((row)=><tr key={row.id}><td><strong>{row.displayName}</strong><small className={styles.tableSubline}>{row.email}<br/>ID · {row.id}</small></td><td>{date(row.assignedAt)}</td><td>{row.latestClinicalUpdate?row.latestClinicalUpdate.type+' · '+date(row.latestClinicalUpdate.date):'No updates'}</td><td><button className={patients.rowAction} type="button" onClick={()=>onOpen(row.id)} aria-label={'View details for '+row.displayName}><Icon name="chevron" size={18}/></button></td></tr>):<tr><td colSpan={4}><div className={dashboard.emptyTable}><span className={dashboard.emptyIcon}><Icon name="patients" size={21}/></span><strong>No assigned patients</strong><p>Patients assigned to your account will appear here.</p></div></td></tr>}</tbody></table></div>;
}

function PatientDialog({detail,loading,error,onRetry,onClose,onOpen}:{detail:ConsultantPatientDetail|null;loading:boolean;error:string;onRetry:()=>void;onClose:()=>void;onOpen:(page:'notes'|'outcomes')=>void}) {
  return <div className={styles.backdrop} role="presentation" onMouseDown={(event)=>{if(event.target===event.currentTarget)onClose();}}><section className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="consultant-patient-detail">
    <button type="button" className={styles.close} aria-label="Close patient details" onClick={onClose}>×</button>
    {loading?<div className={patients.stateView} role="status"><span className={patients.spinner}/><p>Loading patient details…</p></div>:error?<div className={patients.errorState} role="alert">{error}<button className={patients.secondaryButton} onClick={onRetry}>Try again</button></div>:detail&&<>
      <p className={patients.eyebrow}>ASSIGNED PATIENT</p><h2 id="consultant-patient-detail">{detail.patient.displayName}</h2>
      <dl className={styles.facts}><div><dt>Patient ID</dt><dd>{detail.patient.id}</dd></div><div><dt>Email</dt><dd>{detail.patient.email}</dd></div><div><dt>Assigned date</dt><dd>{date(detail.assignedAt)}</dd></div><div><dt>Latest clinical update</dt><dd>{detail.latestClinicalUpdate?detail.latestClinicalUpdate.type+' · '+date(detail.latestClinicalUpdate.date):'No recorded updates'}</dd></div></dl>
      {detail.latestClinicalUpdate&&<p className={styles.detailSummary}>{detail.latestClinicalUpdate.summary}</p>}
      <div className={styles.dialogActions}><button className={patients.secondaryButton} onClick={()=>onOpen('notes')}>View clinical notes</button><button className={patients.primaryButton} onClick={()=>onOpen('outcomes')}>View outcome measures</button></div>
    </>}
  </section></div>;
}
