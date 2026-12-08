import { FormEvent, useEffect, useMemo, useState } from 'react';
import { createPatientCheckIn, getNotificationSummary, getPatientCheckInHistory, getPatientExercisePlans, type NotificationItem, type PatientExercisePlan, type PatientHistoryCheckIn, type SafeUser } from '../lib/api';
import { Icon } from './Icon';
import styles from './PatientWorkspace.module.css';

type Page = 'home' | 'plans' | 'progress';
type Props = { user: SafeUser; csrfToken: string; onLogout: () => Promise<void>; logoutBusy: boolean; logoutError: string };
const dateLabel = (value?: string | null) => value ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value)) : 'No end date';
const relativeDate = (value: string) => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value));
const isInDateRange = (plan: PatientExercisePlan) => {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const start = plan.startsOn ? new Date(`${plan.startsOn.slice(0, 10)}T00:00:00`) : null;
  const end = plan.endsOn ? new Date(`${plan.endsOn.slice(0, 10)}T23:59:59`) : null;
  return (!start || start <= today) && (!end || end >= today);
};

export default function PatientWorkspace({ user, csrfToken, onLogout, logoutBusy, logoutError }: Props) {
  const [page, setPage] = useState<Page>('home');
  const [plans, setPlans] = useState<PatientExercisePlan[]>([]);
  const [checkIns, setCheckIns] = useState<PatientHistoryCheckIn[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [checkInExerciseId, setCheckInExerciseId] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  async function refresh() {
    setLoading(true); setError('');
    try {
      const [result, historyResult, notificationResult] = await Promise.all([getPatientExercisePlans(), getPatientCheckInHistory(), getNotificationSummary()]);
      setPlans(result.plans); setCheckIns(historyResult.checkIns); setNotifications(notificationResult.recent.slice(0, 3));
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Your care information could not be loaded.'); }
    finally { setLoading(false); }
  }
  useEffect(() => { void refresh(); }, []);

  const activePlans = useMemo(() => plans.filter(isInDateRange), [plans]);
  const selectedPlan = plans.find(plan => plan.id === selectedPlanId) ?? null;

  async function submitCheckIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const exerciseId = String(form.get('exerciseId') ?? '');
    if (!selectedPlan || !exerciseId) return;
    setSaving(true); setError(''); setNotice('');
    try {
      await createPatientCheckIn(selectedPlan.id, {
        exerciseId,
        completedSets: form.get('completedSets') ? Number(form.get('completedSets')) : null,
        completedRepetitions: form.get('completedRepetitions') ? Number(form.get('completedRepetitions')) : null,
        painScore: form.get('painScore') ? Number(form.get('painScore')) : null,
        patientComment: String(form.get('patientComment') ?? '').trim() || null,
      }, csrfToken);
      setCheckInExerciseId(''); setNotice('Your check-in has been saved.');
      await refresh();
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Your check-in could not be saved.'); }
    finally { setSaving(false); }
  }

  const openPlan = (id: string) => { setSelectedPlanId(id); setCheckInExerciseId(''); setNotice(''); };
  const closePlan = () => { setSelectedPlanId(''); setCheckInExerciseId(''); };

  return <main className={styles.patientApp}>
    <header className={styles.topbar}>
      <a className={styles.brand} href="#home" onClick={event => { event.preventDefault(); closePlan(); setPage('home'); }} aria-label="Pr Vita home">
        <span className={styles.brandMark}>P</span><span>prvita<span className={styles.brandDot}>.</span></span>
      </a>
      <nav className={styles.desktopNav} aria-label="Patient navigation">
        <NavButton page="home" current={page} onSelect={setPage}>Home</NavButton>
        <NavButton page="plans" current={page} onSelect={setPage}>My plans</NavButton>
        <NavButton page="progress" current={page} onSelect={setPage}>My progress</NavButton>
      </nav>
      <div className={styles.userArea}><span className={styles.avatar}>{user.displayName.trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase()).join('')}</span><span className={styles.userName}>{user.displayName}</span><button className={styles.logout} type="button" onClick={() => void onLogout()} disabled={logoutBusy} aria-label="Sign out"><Icon name="logout" size={18}/></button></div>
    </header>
    {logoutError && <div className={`${styles.errorBanner} ${styles.logoutError}`} role="alert">{logoutError}</div>}

    <section className={styles.mainContent}>
      {error && <div className={styles.errorBanner} role="alert"><span>{error}</span><button type="button" onClick={() => void refresh()}>Try again</button></div>}
      {loading && !plans.length ? <div className={styles.loading} role="status"><span className={styles.spinner}/><p>Loading your recovery space…</p></div> : selectedPlan ? <PlanDetail plan={selectedPlan} checkInExerciseId={checkInExerciseId} setCheckInExerciseId={setCheckInExerciseId} onBack={closePlan} onCheckIn={submitCheckIn} saving={saving} notice={notice} /> : page === 'home' ? <HomePage user={user} plans={plans} activePlans={activePlans} checkIns={checkIns} notifications={notifications} onOpenPlan={openPlan} onViewPlans={() => setPage('plans')} loading={loading}/> : page === 'plans' ? <PlansPage plans={plans} onOpenPlan={openPlan} loading={loading}/> : <ProgressPage checkIns={checkIns} plans={plans} loading={loading}/>}
    </section>

    <nav className={styles.mobileNav} aria-label="Patient navigation">
      <NavButton page="home" current={page} onSelect={next => { closePlan(); setPage(next); }} icon="overview">Home</NavButton>
      <NavButton page="plans" current={page} onSelect={next => { closePlan(); setPage(next); }} icon="exercise">My plans</NavButton>
      <NavButton page="progress" current={page} onSelect={next => { closePlan(); setPage(next); }} icon="activity">Progress</NavButton>
    </nav>
  </main>;
}

function NavButton({ page, current, onSelect, children, icon }: { page: Page; current: Page; onSelect: (page: Page) => void; children: string; icon?: 'overview' | 'exercise' | 'activity' }) {
  return <button type="button" className={styles.navButton} data-active={current === page} onClick={() => onSelect(page)}>{icon && <Icon name={icon} size={19}/>}<span>{children}</span></button>;
}

function HomePage({ user, plans, activePlans, checkIns, notifications, onOpenPlan, onViewPlans, loading }: { user: SafeUser; plans: PatientExercisePlan[]; activePlans: PatientExercisePlan[]; checkIns: PatientHistoryCheckIn[]; notifications: NotificationItem[]; onOpenPlan: (id: string) => void; onViewPlans: () => void; loading: boolean }) {
  const todayExerciseItems = activePlans.flatMap(plan => plan.exercises.map(exercise => ({ plan, exercise }))).slice(0, 3);
  return <>
    <section className={styles.welcomeHero}>
      <div><span className={styles.greetingCaption}>YOUR RECOVERY SPACE</span><h1>Hello, {user.displayName.split(' ')[0]} <span aria-hidden="true">✦</span></h1><p>Every small step is progress. Let’s keep moving forward.</p></div>
      <div className={styles.heroArtwork} aria-hidden="true"><span className={styles.artCircle}/><span className={styles.artPerson}><Icon name="activity" size={38}/></span><span className={styles.artLeaf}>✦</span></div>
    </section>
    <section className={styles.overviewStrip} aria-label="Your progress overview">
      <div className={styles.overviewStat}><span className={styles.statIcon}><Icon name="exercise" size={19}/></span><span><strong>{activePlans.length}</strong><small>Active plans</small></span></div>
      <div className={styles.overviewDivider}/>
      <div className={styles.overviewStat}><span className={`${styles.statIcon} ${styles.statIconWarm}`}><Icon name="check" size={19}/></span><span><strong>{checkIns.length}</strong><small>Check-ins logged</small></span></div>
      <div className={styles.overviewDivider}/>
      <div className={styles.overviewStat}><span className={`${styles.statIcon} ${styles.statIconSoft}`}><Icon name="calendar" size={19}/></span><span><strong>{checkIns.filter(item => new Date(item.completedAt).toDateString() === new Date().toDateString()).length}</strong><small>Completed today</small></span></div>
    </section>

    <div className={styles.homeGrid}>
      <section className={styles.sectionBlock}><div className={styles.sectionHeading}><div><span className={styles.greetingCaption}>YOUR ROUTINE</span><h2>Today's exercises</h2></div>{activePlans.length > 0 && <button className={styles.linkButton} onClick={onViewPlans}>See all plans <Icon name="chevron" size={16}/></button>}</div>
        {loading ? <div className={styles.skeleton}/>: todayExerciseItems.length ? <div className={styles.todayList}>{todayExerciseItems.map(({plan, exercise}, index) => <button className={styles.todayItem} key={exercise.id} onClick={() => onOpenPlan(plan.id)}><span className={styles.exerciseThumb} data-tone={index % 3}><Icon name="exercise" size={21}/></span><span className={styles.todayCopy}><strong>{exercise.name}</strong><small>{plan.title} · {exercise.sets ? `${exercise.sets} sets` : exercise.frequencyDescription || 'Your exercise'}</small></span><span className={styles.roundArrow}><Icon name="chevron" size={17}/></span></button>)}</div> : <EmptyState icon="exercise" title="Your exercises will appear here" copy="When your care team shares an exercise plan, you’ll find it here."/>}
      </section>
      <aside className={styles.sideColumn}>
        <section className={styles.sectionBlock}><div className={styles.sectionHeading}><div><span className={styles.greetingCaption}>KEEP GOING</span><h2>My plans</h2></div><button className={styles.linkButton} onClick={onViewPlans}>View all <Icon name="chevron" size={16}/></button></div>
          {plans.length ? <div className={styles.miniPlans}>{plans.slice(0, 2).map(plan => <button className={styles.miniPlan} key={plan.id} onClick={() => onOpenPlan(plan.id)}><span className={styles.planMark}><Icon name="exercise" size={20}/></span><span><strong>{plan.title}</strong><small>{plan.exercises.length} {plan.exercises.length === 1 ? 'exercise' : 'exercises'} · {plan.endsOn ? `Until ${dateLabel(plan.endsOn)}` : 'Ongoing'}</small></span><Icon name="chevron" size={17}/></button>)}</div> : <p className={styles.emptyMini}>No plans shared yet.</p>}
        </section>
        <section className={styles.sectionBlock}><div className={styles.sectionHeading}><div><span className={styles.greetingCaption}>FROM YOUR CARE TEAM</span><h2>Updates</h2></div><span className={styles.bellBadge}><Icon name="notifications" size={17}/></span></div>
          {notifications.length ? <div className={styles.updates}>{notifications.map(item => <article className={styles.updateItem} key={item.id}><span className={styles.updateDot}/><div><strong>{item.title}</strong><p>{item.body || 'There’s a new update in your care.'}</p><small>{relativeDate(item.createdAt)}</small></div></article>)}</div> : <p className={styles.emptyMini}>You’re all caught up. New updates will show here.</p>}
        </section>
      </aside>
    </div>
    {plans.length === 0 && !loading && <p className={styles.reassurance}><Icon name="shield" size={17}/> Your exercise plans will appear here when shared by your care team.</p>}
  </>;
}

function PlansPage({ plans, onOpenPlan, loading }: { plans: PatientExercisePlan[]; onOpenPlan: (id: string) => void; loading: boolean }) {
  return <>
    <PageHeading eyebrow="YOUR CARE ROUTINE" title="My exercise plans" copy="Your care team’s guidance, ready when you are."/>
    {loading && !plans.length ? <div className={styles.skeleton}/> : plans.length ? <div className={styles.planGrid}>{plans.map((plan, index) => <button className={styles.planCard} key={plan.id} onClick={() => onOpenPlan(plan.id)}>
      <span className={styles.planIllustration} data-tone={index % 3}><span className={styles.planIllustrationCircle}/><Icon name={index % 2 ? 'activity' : 'exercise'} size={31}/><span className={styles.planIllustrationSpark}>✦</span></span>
      <span className={styles.planCardBody}><span className={styles.planCardTop}><span className={styles.activePill}><i/> Shared with you</span><span className={styles.roundArrow}><Icon name="chevron" size={17}/></span></span><strong className={styles.planTitle}>{plan.title}</strong><span className={styles.planDescription}>{plan.description || 'Your personalized exercise routine.'}</span><span className={styles.planMeta}><span><Icon name="exercise" size={15}/>{plan.exercises.length} {plan.exercises.length === 1 ? 'exercise' : 'exercises'}</span><span><Icon name="calendar" size={15}/>{plan.endsOn ? `Until ${dateLabel(plan.endsOn)}` : 'Ongoing plan'}</span></span></span>
    </button>)}</div> : <EmptyState icon="exercise" title="No exercise plans yet" copy="When your care team publishes a plan for you, it will appear here."/>}
  </>;
}

function PlanDetail({ plan, checkInExerciseId, setCheckInExerciseId, onBack, onCheckIn, saving, notice }: { plan: PatientExercisePlan; checkInExerciseId: string; setCheckInExerciseId: (id: string) => void; onBack: () => void; onCheckIn: (event: FormEvent<HTMLFormElement>) => void; saving: boolean; notice: string }) {
  return <>
    <button className={styles.backLink} onClick={onBack}><Icon name="back" size={18}/>All exercise plans</button>
    <section className={styles.planDetailHero}><span className={styles.greetingCaption}>YOUR EXERCISE PLAN</span><div className={styles.detailTopLine}><div><h1>{plan.title}</h1><p>{plan.description || 'A personalized routine created for your recovery.'}</p></div><span className={styles.activePill}><i/> Shared with you</span></div><div className={styles.detailMeta}><span><Icon name="exercise" size={16}/>{plan.exercises.length} {plan.exercises.length === 1 ? 'exercise' : 'exercises'}</span><span><Icon name="calendar" size={16}/>{plan.startsOn ? `Started ${dateLabel(plan.startsOn)}` : 'Flexible start'}</span><span><Icon name="clock" size={16}/>{plan.endsOn ? `Until ${dateLabel(plan.endsOn)}` : 'Ongoing plan'}</span></div>{plan.instructions && <div className={styles.planNote}><Icon name="sparkle" size={18}/><span>{plan.instructions}</span></div>}</section>
    {notice && <p className={styles.successBanner} role="status"><Icon name="check" size={18}/>{notice}</p>}
    <div className={styles.sectionHeading}><div><span className={styles.greetingCaption}>TAKE IT AT YOUR PACE</span><h2>Your exercises</h2></div><span className={styles.exerciseCount}>{plan.exercises.length} total</span></div>
    {plan.exercises.length ? <div className={styles.detailExerciseList}>{plan.exercises.map((exercise, index) => <article className={styles.detailExercise} key={exercise.id}>
      <div className={styles.detailExerciseTop}><span className={styles.exerciseNumber}>{String(index + 1).padStart(2, '0')}</span><div><h3>{exercise.name}</h3><p>{exercise.description || exercise.frequencyDescription || 'Move gently and follow the guidance below.'}</p></div><span className={styles.exerciseArt}><Icon name="activity" size={22}/></span></div>
      <div className={styles.dosageGrid}>{exercise.sets !== null && <Dosage label="Sets" value={`${exercise.sets} ${exercise.sets === 1 ? 'set' : 'sets'}`}/ >}{exercise.repetitions && <Dosage label="Repetitions" value={exercise.repetitions}/ >}{exercise.durationSeconds !== null && <Dosage label="Duration" value={`${exercise.durationSeconds} sec`}/ >}{exercise.holdSeconds !== null && <Dosage label="Hold" value={`${exercise.holdSeconds} sec`}/ >}{exercise.restSeconds !== null && <Dosage label="Rest" value={`${exercise.restSeconds} sec`}/ >}{exercise.frequencyPerWeek !== null && <Dosage label="Weekly" value={`${exercise.frequencyPerWeek}× per week`}/ >}</div>
      <div className={styles.instructionBlock}><span>HOW TO DO IT</span><p>{exercise.instructions || 'Follow the steps shown to you by your care team.'}</p></div>
      {exercise.precautions && <div className={styles.precaution}><Icon name="shield" size={17}/><span><strong>Take care</strong>{exercise.precautions}</span></div>}
      <div className={styles.exerciseFooter}><span className={styles.completedCount}><Icon name="check" size={16}/>{exercise.checkIns.length} {exercise.checkIns.length === 1 ? 'check-in' : 'check-ins'}</span><button className={styles.checkInButton} onClick={() => setCheckInExerciseId(checkInExerciseId === exercise.id ? '' : exercise.id)}>{checkInExerciseId === exercise.id ? 'Close check-in' : 'Log exercise'}</button></div>
      {checkInExerciseId === exercise.id && <form className={styles.checkInForm} onSubmit={onCheckIn}><input type="hidden" name="exerciseId" value={exercise.id}/><div className={styles.checkInIntro}><span className={styles.greetingCaption}>EXERCISE CHECK-IN</span><strong>How did it go?</strong><small>Share as much or as little as you like.</small></div><div className={styles.formFields}><label>Sets completed <input name="completedSets" type="number" min="0" max="65535" inputMode="numeric" placeholder={exercise.sets === null ? 'Optional' : `Planned: ${exercise.sets}`} /></label><label>Repetitions completed <input name="completedRepetitions" type="number" min="0" max="65535" inputMode="numeric" placeholder="Optional" /></label></div><fieldset className={styles.painField}><legend>Pain level <span>(optional)</span></legend><div className={styles.painChoices}>{Array.from({length: 11}, (_, value) => <label key={value}><input type="radio" name="painScore" value={value}/><span>{value}</span></label>)}</div><div className={styles.painLegend}><span>No pain</span><span>Most pain</span></div></fieldset><label className={styles.commentField}>A note for your care team <span>(optional)</span><textarea name="patientComment" rows={3} maxLength={5000} placeholder="How did the exercise feel?"/></label><button className={styles.submitButton} type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save check-in'}<Icon name="arrow" size={17}/></button></form>}
    </article>)}</div> : <EmptyState icon="exercise" title="Exercises are being prepared" copy="Your care team will add exercises to this plan soon."/>}
  </>;
}

function ProgressPage({ checkIns, plans, loading }: { checkIns: PatientHistoryCheckIn[]; plans: PatientExercisePlan[]; loading: boolean }) {
  const totalExercises = plans.reduce((sum, plan) => sum + plan.exercises.length, 0);
  const exercisesTried = new Set(checkIns.map(item => item.exerciseId)).size;
  const progress = totalExercises ? Math.min(100, Math.round(exercisesTried / totalExercises * 100)) : 0;
  return <>
    <PageHeading eyebrow="YOUR JOURNEY SO FAR" title="My progress" copy="Every check-in is a step forward. Take a moment to see how far you’ve come."/>
    <section className={styles.progressCard}><div className={styles.progressCopy}><span className={styles.greetingCaption}>YOUR EXERCISE CHECK-INS</span><strong>{checkIns.length}</strong><p>{checkIns.length === 1 ? 'check-in recorded' : 'check-ins recorded'}</p><span className={styles.progressNote}><Icon name="sparkle" size={16}/> {totalExercises ? `${exercisesTried} of ${totalExercises} exercises tried` : 'Keep showing up for yourself.'}</span></div><div className={styles.progressVisual} aria-label={`${progress}% of plan exercises checked in`}><div className={styles.progressRing} style={{ '--progress': `${progress}%` } as React.CSSProperties}><div><strong>{progress}%</strong><small>tried so far</small></div></div></div></section>
    <div className={styles.sectionHeading}><div><span className={styles.greetingCaption}>YOUR RECENT ACTIVITY</span><h2>Check-in history</h2></div><span className={styles.exerciseCount}>{checkIns.length} logged</span></div>
    {loading && !plans.length ? <div className={styles.skeleton}/> : checkIns.length ? <div className={styles.historyList}>{checkIns.map((item, index) => <article className={styles.historyItem} key={item.id}><span className={styles.historyRail}><i data-first={index === 0}/></span><span className={styles.historyIcon}><Icon name="check" size={18}/></span><div className={styles.historyCopy}><strong>{item.exercise.name}</strong><span>{item.exercise.plan.title}</span>{item.patientComment && <p>“{item.patientComment}”</p>}<small>{relativeDate(item.completedAt)}{item.painScore !== null && item.painScore !== undefined ? ` · Pain ${item.painScore}/10` : ''}</small></div></article>)}</div> : <EmptyState icon="activity" title="Your progress starts here" copy="After your first exercise check-in, you’ll see your history here."/>}
  </>;
}

function PageHeading({ eyebrow, title, copy }: { eyebrow: string; title: string; copy: string }) { return <header className={styles.pageHeading}><span className={styles.greetingCaption}>{eyebrow}</span><h1>{title}</h1><p>{copy}</p></header>; }
function Dosage({ label, value }: { label: string; value: string }) { return <span className={styles.dosage}><small>{label}</small><strong>{value}</strong></span>; }
function EmptyState({ icon, title, copy }: { icon: 'exercise' | 'activity'; title: string; copy: string }) { return <div className={styles.emptyState}><span><Icon name={icon} size={25}/></span><strong>{title}</strong><p>{copy}</p></div>; }
