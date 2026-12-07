import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SafeUser } from '../lib/api';
import PatientsManagement from './PatientsManagement';
import ConsultantsManagement from './ConsultantsManagement';
import AssignmentsManagement from './AssignmentsManagement';
import ClinicalAssessmentsManagement from './ClinicalAssessmentsManagement';
import ProgressReportsManagement from './ProgressReportsManagement';
import ExercisePlansManagement from './ExercisePlansManagement';
import { Icon, type IconName } from './Icon';
import styles from './Dashboard.module.css';
import { getDashboardOverview, type DashboardOverview } from '../lib/api';
import ClinicalNotesManagement from './ClinicalNotesManagement';
import OutcomeMeasuresManagement from './OutcomeMeasuresManagement';
import NotificationsManagement from './NotificationsManagement';
import NotificationBell from './NotificationBell';

type PageId = 'overview' | 'patients' | 'consultants' | 'assignments' | 'assessments' | 'reports' | 'exercise' | 'notes' | 'outcomes' | 'notifications' | 'audit' | 'settings';
type NavItem = { id: PageId; label: string; icon: IconName; section: string };

const navigation: NavItem[] = [
  { id: 'overview', label: 'Overview', icon: 'overview', section: 'Workspace' },
  { id: 'patients', label: 'Patients', icon: 'patients', section: 'Workspace' },
  { id: 'consultants', label: 'Consultants', icon: 'consultants', section: 'Workspace' },
  { id: 'assignments', label: 'Assignments', icon: 'assignments', section: 'Workspace' },
  { id: 'assessments', label: 'Assessments', icon: 'assessments', section: 'Clinical' },
  { id: 'reports', label: 'Progress Reports', icon: 'reports', section: 'Clinical' },
  { id: 'exercise', label: 'Exercise Plans', icon: 'exercise', section: 'Clinical' },
  { id: 'notes', label: 'Clinical Notes', icon: 'notes', section: 'Clinical' },
  { id: 'outcomes', label: 'Outcome Measures', icon: 'outcomes', section: 'Clinical' },
  { id: 'notifications', label: 'Notifications', icon: 'notifications', section: 'Management' },
  { id: 'audit', label: 'Audit Logs', icon: 'audit', section: 'Management' },
  { id: 'settings', label: 'Settings', icon: 'settings', section: 'Management' },
];

const summaryCards: { title: string; icon: IconName; metric: keyof DashboardOverview['metrics']; detail: string }[] = [
  { title: 'Total Patients', icon: 'patients', metric: 'totalPatients', detail: 'Non-deactivated accounts' },
  { title: 'Active Consultants', icon: 'consultants', metric: 'activeConsultants', detail: 'Active care team members' },
  { title: 'Active Assignments', icon: 'assignments', metric: 'activeAssignments', detail: 'Current patient assignments' },
  { title: 'Pending Reviews', icon: 'assessments', metric: 'pendingReviews', detail: 'Draft clinical assessments' },
];

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || 'OP';
}

export default function Dashboard({ user, csrfToken, onLogout, logoutBusy, logoutError }: {
  user: SafeUser;
  csrfToken: string;
  onLogout: () => Promise<void>;
  logoutBusy: boolean;
  logoutError: string;
}) {
  const [page, setPage] = useState<PageId>('overview');
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);
  const [assessmentPatientId, setAssessmentPatientId] = useState('');
  const [assessmentCreate, setAssessmentCreate] = useState(false);
  const [assessmentId, setAssessmentId] = useState('');
  const [reportPatientId, setReportPatientId] = useState('');
  const [reportCreate, setReportCreate] = useState(false);
  const [reportId, setReportId] = useState('');
  const [exercisePatientId, setExercisePatientId] = useState('');
  const [exerciseCreate, setExerciseCreate] = useState(false);
  const [exercisePlanId, setExercisePlanId] = useState('');
  const [profilePatientId, setProfilePatientId] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const selected = navigation.find((item) => item.id === page) ?? navigation[0];
  const updateUnreadCount = useCallback((count: number) => setUnreadCount(count), []);

  const searchResults = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return normalized ? navigation.filter((item) => item.label.toLowerCase().includes(normalized)) : navigation.slice(0, 5);
  }, [query]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchRef.current?.focus();
        setSearchOpen(true);
      }
      if (event.key === 'Escape') {
        setSearchOpen(false);
        setProfileOpen(false);
        setMobileOpen(false);
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) setProfileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, []);

  function navigate(id: PageId, assessmentContext?: { patientId?: string; create?: boolean; assessmentId?: string }, reportContext?: { patientId?: string; create?: boolean; reportId?: string }, exerciseContext?: { patientId?: string; create?: boolean; planId?: string }, profileContext?: { patientId?: string }) {
    setPage(id);
    if (id === 'assessments') { setAssessmentPatientId(assessmentContext?.patientId ?? ''); setAssessmentCreate(assessmentContext?.create ?? false); setAssessmentId(assessmentContext?.assessmentId ?? ''); }
    else { setAssessmentPatientId(''); setAssessmentCreate(false); setAssessmentId(''); }
    if (id === 'reports') { setReportPatientId(reportContext?.patientId ?? ''); setReportCreate(reportContext?.create ?? false); setReportId(reportContext?.reportId ?? ''); }
    else { setReportPatientId(''); setReportCreate(false); setReportId(''); }
    if (id === 'exercise') { setExercisePatientId(exerciseContext?.patientId ?? ''); setExerciseCreate(exerciseContext?.create ?? false); setExercisePlanId(exerciseContext?.planId ?? ''); }
    else { setExercisePatientId(''); setExerciseCreate(false); setExercisePlanId(''); }
    setProfilePatientId(id === 'patients' ? profileContext?.patientId ?? '' : '');
    setMobileOpen(false);
    setProfileOpen(false);
    setSearchOpen(false);
    setQuery('');
  }

  return (
    <div className={styles.shell}>
      {mobileOpen && <button className={styles.scrim} type="button" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
      <aside className={styles.sidebar} data-collapsed={collapsed} data-open={mobileOpen} aria-label="Main navigation">
        <div className={styles.brandRow}>
          <a href="/" className={styles.brand} aria-label="Prvita overview" onClick={(event) => { event.preventDefault(); navigate('overview'); }}>
            <span className={styles.brandMark}>P</span>
            <span className={styles.brandName}>prvita<span>.</span></span>
          </a>
          <button className={styles.mobileClose} type="button" aria-label="Close navigation" onClick={() => setMobileOpen(false)}><Icon name="close" /></button>
        </div>

        <nav className={styles.navigation}>
          {['Workspace', 'Clinical', 'Management'].map((section) => (
            <div className={styles.navGroup} key={section}>
              <p className={styles.navHeading}>{section}</p>
              {navigation.filter((item) => item.section === section).map((item) => (
                <button key={item.id} type="button" className={styles.navItem} data-active={page === item.id} title={collapsed ? item.label : undefined} aria-current={page === item.id ? 'page' : undefined} onClick={() => navigate(item.id)}>
                  <Icon name={item.icon} size={19} />
                  <span>{item.label}</span>
                  {item.id === 'notifications' && unreadCount > 0 && <i className={styles.notificationDot} aria-label={unreadCount + ' unread notifications'} title={unreadCount + ' unread'}>{unreadCount > 99 ? '99+' : unreadCount}</i>}
                </button>
              ))}
            </div>
          ))}
        </nav>

        <div className={styles.sidebarBottom}>
          <button className={styles.collapseButton} type="button" onClick={() => setCollapsed((value) => !value)} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
            <Icon name="panel" size={18} /><span>{collapsed ? 'Expand menu' : 'Collapse menu'}</span>
          </button>
          <div className={styles.sideProfile} title={collapsed ? user.displayName : undefined}>
            <span className={styles.avatar}>{initials(user.displayName)}</span>
            <span className={styles.sideProfileText}><strong>{user.displayName}</strong><small>Physiotherapist</small></span>
            <span className={styles.onlineDot} aria-label="Signed in" />
          </div>
        </div>
      </aside>

      <div className={`${styles.mainColumn} ${collapsed ? styles.mainCollapsed : ''}`}>
        <header className={styles.topbar}>
          <div className={styles.breadcrumbs}>
            <button className={styles.mobileMenu} type="button" aria-label="Open navigation" onClick={() => setMobileOpen(true)}><Icon name="menu" /></button>
            <button className={styles.tabletMenu} type="button" aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'} onClick={() => setCollapsed((value) => !value)}><Icon name="panel" /></button>
            <span className={styles.breadcrumbRoot}>{selected.section}</span>
            <Icon name="chevron" size={15} className={styles.breadcrumbChevron} />
            <span className={styles.breadcrumbCurrent}>{selected.label}</span>
          </div>

          <div className={styles.headerActions}>
            <div className={styles.searchWrap} onClick={() => searchRef.current?.focus()}>
              <Icon name="search" size={18} />
              <input ref={searchRef} type="search" value={query} onChange={(event) => { setQuery(event.target.value); setSearchOpen(true); }} onFocus={() => setSearchOpen(true)} onKeyDown={(event) => { if (event.key === 'Escape') setSearchOpen(false); if (event.key === 'Enter' && searchResults[0]) navigate(searchResults[0].id); }} placeholder="Search workspace" aria-label="Search workspace" aria-expanded={searchOpen} aria-controls="workspace-search-results" />
              <kbd>Ctrl K</kbd>
              {searchOpen && <div className={styles.searchPopover} id="workspace-search-results" role="listbox" aria-label="Workspace pages">
                <span className={styles.popoverLabel}>{query ? 'PAGES' : 'QUICK NAVIGATION'}</span>
                {searchResults.length ? searchResults.map((item) => <button type="button" role="option" aria-selected={page === item.id} key={item.id} onClick={() => navigate(item.id)}><Icon name={item.icon} size={17} /><span>{item.label}</span><small>{item.section}</small></button>) : <p className={styles.noResults}>No matching pages</p>}
              </div>}
            </div>
            <NotificationBell csrfToken={csrfToken} unreadCount={unreadCount} onUnreadCountChange={updateUnreadCount} onOpenNotifications={() => navigate('notifications')} />
            <div className={styles.profileWrap} ref={profileRef}>
              <button className={styles.profileButton} type="button" aria-haspopup="menu" aria-expanded={profileOpen} onClick={() => setProfileOpen((value) => !value)}>
                <span className={styles.avatar}>{initials(user.displayName)}</span><span className={styles.profileName}>{user.displayName}</span><Icon name="chevron" size={15} className={styles.profileChevron} />
              </button>
              {profileOpen && <div className={styles.profileMenu} role="menu">
                <div className={styles.menuIdentity}><strong>{user.displayName}</strong><span>{user.email}</span></div>
                <button type="button" role="menuitem" onClick={() => navigate('settings')}><Icon name="user" size={17} />Account settings</button>
                <button type="button" role="menuitem" onClick={() => void onLogout()} disabled={logoutBusy}><Icon name="logout" size={17} />{logoutBusy ? 'Signing out…' : 'Sign out'}</button>
                {logoutError && <p className={styles.menuError} role="alert">{logoutError}</p>}
              </div>}
            </div>
          </div>
        </header>

        <main className={styles.workspace} onClick={() => { if (searchOpen) setSearchOpen(false); }}>
          {page === 'overview' ? <Overview onNavigate={navigate} /> : page === 'patients' ? <PatientsManagement key={profilePatientId} csrfToken={csrfToken} initialPatientId={profilePatientId} onManageAssignments={() => navigate('assignments')} onViewAssessments={(patientId) => navigate('assessments', { patientId })} onCreateAssessment={(patientId) => navigate('assessments', { patientId, create: true })} onOpenAssessment={(patientId, assessmentId) => navigate('assessments', { patientId, assessmentId })} onViewReports={(patientId) => navigate('reports', undefined, { patientId })} onCreateReport={(patientId) => navigate('reports', undefined, { patientId, create: true })} onOpenReport={(patientId, reportId) => navigate('reports', undefined, { patientId, reportId })} onViewExercisePlans={(patientId) => navigate('exercise', undefined, undefined, { patientId })} onCreateExercisePlan={(patientId) => navigate('exercise', undefined, undefined, { patientId, create: true })} onOpenExercisePlan={(patientId, planId) => navigate('exercise', undefined, undefined, { patientId, planId })} /> : page === 'consultants' ? <ConsultantsManagement csrfToken={csrfToken} onManageAssignments={() => navigate('assignments')} /> : page === 'assignments' ? <AssignmentsManagement csrfToken={csrfToken} /> : page === 'assessments' ? <ClinicalAssessmentsManagement key={`${assessmentPatientId}:${assessmentCreate}:${assessmentId}`} csrfToken={csrfToken} initialPatientId={assessmentPatientId} initialCreate={assessmentCreate} initialAssessmentId={assessmentId} /> : page === 'reports' ? <ProgressReportsManagement key={`${reportPatientId}:${reportCreate}:${reportId}`} csrfToken={csrfToken} initialPatientId={reportPatientId} initialCreate={reportCreate} initialReportId={reportId} /> : page === 'exercise' ? <ExercisePlansManagement key={`${exercisePatientId}:${exerciseCreate}:${exercisePlanId}`} csrfToken={csrfToken} initialPatientId={exercisePatientId} initialCreate={exerciseCreate} initialPlanId={exercisePlanId} onOpenPatient={(patientId) => navigate('patients', undefined, undefined, undefined, { patientId })} /> : page === 'notes' ? <ClinicalNotesManagement csrfToken={csrfToken} /> : page === 'outcomes' ? <OutcomeMeasuresManagement csrfToken={csrfToken} /> : page === 'notifications' ? <NotificationsManagement csrfToken={csrfToken} onUnreadCountChange={updateUnreadCount} onOpenPatient={(patientId, resourceType, resourceId) => {
            if (resourceType === 'ASSESSMENT' && resourceId) navigate('assessments', { patientId, assessmentId: resourceId });
            else if (resourceType === 'PROGRESS_REPORT' && resourceId) navigate('reports', { patientId }, { patientId, reportId: resourceId });
            else if (resourceType === 'EXERCISE_PLAN' && resourceId) navigate('exercise', undefined, undefined, { patientId, planId: resourceId });
            else navigate('patients', undefined, undefined, undefined, { patientId });
          }} /> : <ComingSoon item={selected} />}
          <footer className={styles.workspaceFooter}><span>Prvita Care Workspace</span><span>Secure clinic administration</span></footer>
        </main>
      </div>
    </div>
  );
}

function Overview({ onNavigate }: { onNavigate: (id: PageId) => void }) {
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    getDashboardOverview().then(setOverview).catch((caught: unknown) => {
      setError(caught instanceof Error ? caught.message : 'Dashboard data could not be loaded.');
    }).finally(() => setLoading(false));
  }, []);

  return (
    <div className={styles.pageContent}>
      <div className={styles.pageHeading}>
        <div><p className={styles.eyebrow}>WORKSPACE OVERVIEW</p><h1>Dashboard</h1><p className={styles.pageDescription}>A clear view of your clinic workspace and what needs attention.</p></div>
        <div className={styles.dataBadge} data-live={!!overview}><span />{error ? 'Data unavailable' : loading ? 'Loading live data' : 'Live data'}</div>
      </div>

      <section className={styles.metrics} aria-label="Clinic summary">
        {summaryCards.map((card) => <article className={styles.metricCard} key={card.title}>
          <div className={styles.metricTop}><span>{card.title}</span><span className={styles.metricIcon}><Icon name={card.icon} size={19} /></span></div>
          <div className={styles.metricValue}>{overview ? overview.metrics[card.metric].toLocaleString() : '—'}</div>
          <p>{error ? 'Unable to load this metric' : loading ? 'Loading…' : card.detail}</p>
        </article>)}
      </section>

      <div className={styles.dashboardGrid}>
        <section className={`${styles.panel} ${styles.activityPanel}`} aria-labelledby="activity-title">
          <div className={styles.panelHeader}><div><h2 id="activity-title">Recent activity</h2><p>Updates across your clinic workspace</p></div><button className={styles.textButton} type="button" onClick={() => onNavigate('audit')}>View audit logs <Icon name="arrow" size={15} /></button></div>
          {error ? <div className={styles.emptyActivity} role="alert"><strong>Recent activity unavailable</strong><p>{error}</p></div> : loading ? <div className={styles.emptyActivity} role="status">Loading recent activity…</div> : overview?.recentActivity.length ? <ul className={styles.activityList}>{overview.recentActivity.map((item) => <li className={styles.activityItem} key={item.id}><span><strong>{item.action.toLowerCase().replaceAll('_', ' ')}</strong><small>{item.actor?.displayName ?? 'System'}{item.subjectPatient ? ` · ${item.subjectPatient.displayName}` : ''}</small></span><time dateTime={item.occurredAt}>{new Date(item.occurredAt).toLocaleString()}</time></li>)}</ul> : <div className={styles.emptyActivity}><span className={styles.emptyIcon}><Icon name="activity" size={22} /></span><strong>No activity yet</strong><p>Clinic updates will appear here.</p></div>}
        </section>

        <section className={`${styles.panel} ${styles.quickPanel}`} aria-labelledby="quick-title">
          <div className={styles.panelHeader}><div><h2 id="quick-title">Quick actions</h2><p>Common tasks for your workspace</p></div></div>
          <div className={styles.quickActions}>
            <QuickAction icon="patients" title="Add patient" detail="Patient workspace" onClick={() => onNavigate('patients')} />
            <QuickAction icon="consultants" title="Add consultant" detail="Care team" onClick={() => onNavigate('consultants')} />
            <QuickAction icon="exercise" title="Create exercise plan" detail="Clinical tools" onClick={() => onNavigate('exercise')} />
          </div>
          <p className={styles.quickNote}>Choose an action to open its workspace.</p>
        </section>

        <section className={`${styles.panel} ${styles.patientsPanel}`} aria-labelledby="patients-title">
          <div className={styles.panelHeader}><div><h2 id="patients-title">Recent patients</h2><p>Latest patient records in your care</p></div><button className={styles.textButton} type="button" onClick={() => onNavigate('patients')}>View patients <Icon name="arrow" size={15} /></button></div>
          <div className={styles.tableScroll}>
            <table className={styles.patientTable}>
              <thead><tr><th scope="col">Patient</th><th scope="col">Care team</th><th scope="col">Status</th><th scope="col">Last activity</th></tr></thead>
              <tbody>{error ? <tr><td colSpan={4}><div className={styles.emptyTable} role="alert"><strong>Patient data unavailable</strong><p>{error}</p></div></td></tr> : loading ? <tr><td colSpan={4}><div className={styles.emptyTable} role="status">Loading recent patients…</div></td></tr> : overview?.recentPatients.length ? overview.recentPatients.map((patient) => <tr key={patient.id}><td><strong>{patient.displayName}</strong><br /><small>{patient.email}</small></td><td>{patient.careTeam ?? 'Unassigned'}</td><td>{patient.status.toLowerCase()}</td><td>{new Date(patient.lastActivityAt).toLocaleDateString()}</td></tr>) : <tr><td colSpan={4}><div className={styles.emptyTable}><span className={styles.emptyIcon}><Icon name="patients" size={21} /></span><strong>No patient records yet</strong><p>New patient records will appear here.</p></div></td></tr>}</tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}

function QuickAction({ icon, title, detail, onClick }: { icon: IconName; title: string; detail: string; onClick: () => void }) {
  return <button className={styles.quickAction} type="button" onClick={onClick}><span className={styles.quickIcon}><Icon name={icon} size={19} /></span><span className={styles.quickCopy}><strong>{title}</strong><small>{detail}</small></span><Icon name="chevron" size={16} className={styles.quickChevron} /></button>;
}

function ComingSoon({ item }: { item: NavItem }) {
  return <div className={styles.pageContent}>
    <div className={styles.pageHeading}><div><p className={styles.eyebrow}>{item.section.toUpperCase()}</p><h1>{item.label}</h1><p className={styles.pageDescription}>Your Prvita {item.label.toLowerCase()} workspace.</p></div></div>
    <section className={styles.comingCard}>
      <span className={styles.comingIcon}><Icon name={item.icon} size={23} /></span>
      <span className={styles.comingTag}>IN DEVELOPMENT</span>
      <h2>{item.label} are coming soon</h2>
      <p>This area is part of the Prvita workspace foundation. It will be available when the feature and its connected data are ready.</p>
    </section>
  </div>;
}
