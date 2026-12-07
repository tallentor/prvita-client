import { FormEvent, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { ApiError, createAssessment, getAssessment, getAssessmentPatients, getAssessments, updateAssessment, type AssessmentInput, type AssessmentItem, type AssessmentPage } from '../lib/api';
import { Icon } from './Icon';
import styles from './PatientsManagement.module.css';
import extra from './ClinicalAssessmentsManagement.module.css';

type PatientOption = { id: string; displayName: string; email: string; phone: string | null; status: 'ACTIVE' | 'INVITED' | 'SUSPENDED' | 'DEACTIVATED' };
type HistoryItem = { id: string; action: string; occurredAt: string; actor: { id: string; displayName: string; email: string } | null; details: unknown };
type Props = { csrfToken: string; initialPatientId?: string; initialCreate?: boolean; initialAssessmentId?: string };
const emptyInput = (patientId: string): AssessmentInput => ({ patientId, title: '', assessmentDate: new Date().toISOString().slice(0, 10), subjective: null, objective: null, clinicalImpression: null, goals: null, treatmentPlan: null, painScore: null });
const date = (value: string | null | undefined) => { if (!value) return '—'; const parsed = new Date(value); return Number.isNaN(parsed.getTime()) ? '—' : new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' }).format(parsed); };
const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || 'P';

export default function ClinicalAssessmentsManagement({ csrfToken, initialPatientId = '', initialCreate = false, initialAssessmentId = '' }: Props) {
  const [mode, setMode] = useState<'list' | 'form' | 'detail'>(initialAssessmentId ? 'detail' : initialCreate ? 'form' : 'list');
  const [search, setSearch] = useState(''); const [patientFilter, setPatientFilter] = useState(initialPatientId); const [status, setStatus] = useState('ALL'); const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [page, setPage] = useState(1);
  const [data, setData] = useState<AssessmentPage | null>(null); const [patients, setPatients] = useState<PatientOption[]>([]); const [selected, setSelected] = useState<AssessmentItem | null>(null); const [history, setHistory] = useState<HistoryItem[]>([]);
  const [input, setInput] = useState<AssessmentInput>(() => emptyInput(initialPatientId)); const [edit, setEdit] = useState(false); const [finalize, setFinalize] = useState(false); const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [reload, setReload] = useState(0);

  useEffect(() => { getAssessmentPatients().then((r) => setPatients(r.patients)).catch((e: unknown) => setError(e instanceof Error ? e.message : 'Unable to load patients.')); }, []);
  useEffect(() => {
    if (initialAssessmentId) { setMode('detail'); void open(initialAssessmentId); }
    else if (initialCreate) { setMode('form'); setInput(emptyInput(initialPatientId)); }
  // Initial navigation context is consumed when this page mounts.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (mode !== 'list') return;
    const timer = window.setTimeout(() => { setLoading(true); setError(''); getAssessments({ search: search.trim(), patientId: patientFilter, status, from, to, page, pageSize: 10 }).then(setData).catch((e: unknown) => setError(e instanceof Error ? e.message : 'Unable to load assessments.')).finally(() => setLoading(false)); }, 220);
    return () => window.clearTimeout(timer);
  }, [mode, search, patientFilter, status, from, to, page, reload]);

  async function open(id: string) { setMode('detail'); setSelected(null); setHistory([]); setError(''); try { const result = await getAssessment(id); setSelected(result.assessment); setHistory(result.history); } catch (e) { setError(e instanceof Error ? e.message : 'Unable to load assessment.'); } }
  function startCreate(patientId = patientFilter) { const availablePatientId = activePatients.some((patient) => patient.id === patientId) ? patientId : ''; setError(''); setNotice(''); setEdit(false); setFinalize(false); setInput(emptyInput(availablePatientId)); setMode('form'); }
  function startEdit() { if (!selected) return; setInput({ patientId: selected.patientId, title: selected.title, assessmentDate: selected.assessmentDate.slice(0, 10), status: selected.status === 'FINALIZED' ? 'FINALIZED' : 'DRAFT', subjective: selected.subjective, objective: selected.objective, clinicalImpression: selected.clinicalImpression, goals: selected.goals, treatmentPlan: selected.treatmentPlan, painScore: selected.painScore }); setEdit(true); setFinalize(false); setError(''); setMode('form'); }
  async function save(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    const payload: AssessmentInput = { ...input, status: finalize ? 'FINALIZED' : input.status ?? 'DRAFT' };
    try {
      const result = edit && selected ? await updateAssessment(selected.id, payload, csrfToken) : await createAssessment(payload, csrfToken);
      setSelected(result.assessment); setHistory([]); setNotice(edit ? 'Assessment updated.' : result.assessment.status === 'FINALIZED' ? 'Assessment finalized.' : 'Assessment draft saved.'); setMode('detail'); setReload((n) => n + 1); void open(result.assessment.id);
    } catch (e) { setError(e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Unable to save assessment.'); }
    finally { setBusy(false); }
  }
  const setText = (key: keyof AssessmentInput, value: string) => setInput((current) => ({ ...current, [key]: value || null }));
  const activePatients = patients.filter((patient) => patient.status === 'ACTIVE');
  const canEdit = selected?.status !== 'ARCHIVED';

  return <section className={styles.page} aria-labelledby="assessments-heading">
    {mode === 'list' && <>
      <header className={styles.pageHeader}><div><p className={styles.eyebrow}>WORKSPACE / CLINICAL</p><h1 id="assessments-heading">Clinical assessments</h1><p className={styles.pageIntro}>Document, review, and maintain patient assessment history.</p></div><button className={styles.primaryButton} type="button" onClick={() => startCreate()}><Icon name="plus" size={19}/>New assessment</button></header>
      {notice && <p className={styles.notice} role="status"><Icon name="check" size={18}/>{notice}<button type="button" aria-label="Dismiss message" onClick={() => setNotice('')}><Icon name="close" size={16}/></button></p>}
      <section className={styles.listPanel} aria-label="Clinical assessments">
        <div className={styles.listToolbar}>
          <label className={styles.searchField}><Icon name="search" size={20}/><span className={styles.srOnly}>Search assessments</span><input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search patient or assessment title" />{search && <button type="button" aria-label="Clear search" onClick={() => setSearch('')}><Icon name="close" size={17}/></button>}</label>
          <label className={styles.statusSelect}><Icon name="filter" size={18}/><span className={styles.srOnly}>Filter by status</span><select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="ALL">All statuses</option><option value="DRAFT">Draft</option><option value="FINALIZED">Finalized</option><option value="ARCHIVED">Archived</option></select></label>
          <button className={styles.refreshButton} type="button" aria-label="Refresh assessments" title="Refresh" onClick={() => setReload((n) => n + 1)}><Icon name="refresh" size={19}/></button>
          <label className={extra.dateFilter}>From<input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }}/></label><label className={extra.dateFilter}>To<input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }}/></label>
        </div>
        <label className={extra.patientFilter}>Patient<select value={patientFilter} onChange={(e) => { setPatientFilter(e.target.value); setPage(1); }}><option value="">All patients</option>{patients.map((patient) => <option key={patient.id} value={patient.id}>{patient.displayName} · {patient.email}</option>)}</select></label>
        {error ? <div className={`${styles.errorState} ${styles.compactError}`} role="alert"><span className={styles.errorMark}>!</span><div><strong>Unable to load assessments</strong><p>{error}</p><button className={styles.secondaryButton} onClick={() => { setError(''); setReload((n) => n + 1); }}>Try again</button></div></div> : loading && !data ? <div className={styles.stateView} role="status"><span className={styles.spinner}/><p>Loading assessments…</p></div> : data?.items.length ? <>
          <div className={styles.tableWrap}><table className={styles.assessmentTable}><thead><tr><th>Assessment</th><th>Patient</th><th>Date</th><th>Pain</th><th>Status</th><th>Author</th><th/></tr></thead><tbody>{data.items.map((item) => <tr key={item.id}><td><button type="button" className={extra.assessmentLink} onClick={() => void open(item.id)}><strong>{item.title}</strong><small>{item.id.slice(0, 8)}</small></button></td><td><button type="button" className={styles.patientIdentity} onClick={() => { setPatientFilter(item.patientId); setPage(1); }}><span className={styles.avatar}>{initials(item.patient.displayName)}</span><span><strong>{item.patient.displayName}</strong><small>{item.patient.email}</small></span></button></td><td>{date(item.assessmentDate)}</td><td>{item.painScore === null ? '—' : `${item.painScore}/10`}</td><td><span className={`${styles.statusBadge} ${extra.assessmentStatus}`} data-assessment-status={item.status}>{item.status.toLowerCase()}</span></td><td>{item.author.displayName}</td><td><button className={styles.rowAction} type="button" onClick={() => void open(item.id)} aria-label={`Open ${item.title}`}><Icon name="chevron" size={18}/></button></td></tr>)}</tbody></table></div>
          <div className={styles.pagination}><span>Showing {(page - 1) * 10 + 1}–{Math.min(page * 10, data.total)} of {data.total}</span><div><button disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page} of {Math.max(1, data.totalPages)}</span><button disabled={page >= data.totalPages} onClick={() => setPage(page + 1)}>Next</button></div></div>
        </> : <div className={styles.emptyState}><span className={styles.emptyIcon}><Icon name="assessments" size={23}/></span><h2>{search || patientFilter || from || to || status !== 'ALL' ? 'No matching assessments' : 'No assessments yet'}</h2><p>{search || patientFilter || from || to || status !== 'ALL' ? 'Try changing your search or filters.' : 'Create an assessment to start a patient’s clinical history.'}</p><button className={styles.secondaryButton} type="button" onClick={() => startCreate()}>Create assessment</button></div>}
      </section>
    </>}

    {mode === 'form' && <>
      <div className={styles.subHeader}><button className={styles.backButton} type="button" onClick={() => { setMode(selected ? 'detail' : 'list'); setError(''); }}><Icon name="back" size={18}/>{selected ? 'Assessment' : 'Assessments'}</button></div>
      <header className={styles.formHeading}><p className={styles.eyebrow}>CLINICAL / ASSESSMENTS</p><h1>{edit ? 'Edit assessment' : 'New clinical assessment'}</h1><p>Complete the relevant sections for this visit. Save a draft or finalize the record when ready.</p></header>
      {error && <p className={styles.formError} role="alert">{error}</p>}
      <form className={styles.formCard} onSubmit={(e) => void save(e)}>
        <section className={styles.formSection}><div className={styles.formSectionHeading}><span className={styles.sectionIcon}><Icon name="patients" size={19}/></span><div><h2>Assessment details</h2><p>Patient and visit information</p></div></div><div className={styles.formGrid}>
          <label className={styles.field}><span>Patient <b>*</b></span><select className={extra.selectControl} value={input.patientId} onChange={(e) => setInput((v) => ({ ...v, patientId: e.target.value }))} required disabled={edit}><option value="">Select active patient</option>{activePatients.map((p) => <option key={p.id} value={p.id}>{p.displayName} · {p.email}</option>)}</select></label>
          <label className={styles.field}><span>Assessment title <b>*</b></span><input value={input.title} onChange={(e) => setInput((v) => ({ ...v, title: e.target.value }))} maxLength={191} required placeholder="e.g. Initial physiotherapy assessment"/></label>
          <label className={styles.field}><span>Assessment date <b>*</b></span><input type="date" value={input.assessmentDate.slice(0, 10)} onChange={(e) => setInput((v) => ({ ...v, assessmentDate: e.target.value }))} required/></label>
          <label className={styles.field}><span>Pain score (0–10)</span><select className={extra.selectControl} value={input.painScore ?? ''} onChange={(e) => setInput((v) => ({ ...v, painScore: e.target.value ? Number(e.target.value) : null }))}><option value="">Not recorded</option>{Array.from({ length: 11 }, (_, score) => <option key={score} value={score}>{score}{score === 0 ? ' · no pain' : score === 10 ? ' · worst pain' : ''}</option>)}</select></label>
        </div></section>
        <section className={styles.formSection}><div className={styles.formSectionHeading}><span className={styles.sectionIcon}><Icon name="notes" size={19}/></span><div><h2>Subjective assessment</h2><p>Patient reported information</p></div></div><div className={styles.formGrid}><TextArea label="Chief complaint, symptoms, relevant medical history, and pain location/details" value={input.subjective ?? ''} onChange={(v) => setText('subjective', v)} rows={5}/></div></section>
        <section className={styles.formSection}><div className={styles.formSectionHeading}><span className={styles.sectionIcon}><Icon name="assessments" size={19}/></span><div><h2>Objective assessment</h2><p>Examination and clinical observations</p></div></div><div className={styles.formGrid}><TextArea label="Functional limitations, physical examination findings, range of motion, strength, special tests, and observations" value={input.objective ?? ''} onChange={(v) => setText('objective', v)} rows={6}/></div></section>
        <section className={styles.formSection}><div className={styles.formSectionHeading}><span className={styles.sectionIcon}><Icon name="activity" size={19}/></span><div><h2>Clinical impression and plan</h2><p>Assessment, goals, and recommendations</p></div></div><div className={styles.formGrid}><TextArea label="Clinical impression" value={input.clinicalImpression ?? ''} onChange={(v) => setText('clinicalImpression', v)} rows={4}/><TextArea label="Functional goals" value={input.goals ?? ''} onChange={(v) => setText('goals', v)} rows={4}/><TextArea label="Treatment recommendations and additional notes" value={input.treatmentPlan ?? ''} onChange={(v) => setText('treatmentPlan', v)} rows={5}/></div></section>
        <div className={styles.inviteNote}><Icon name="shield" size={18}/>This record is private to the Physiotherapist workspace. Consultant sharing, patient publication, and file attachments are unavailable until their secure workflows are implemented.</div>
        <footer className={styles.formFooter}><button className={styles.secondaryButton} type="button" onClick={() => setMode(selected ? 'detail' : 'list')} disabled={busy}>Cancel</button><button className={styles.secondaryButton} type="submit" onClick={() => setFinalize(false)} disabled={busy}>{busy ? 'Saving…' : edit && selected?.status === 'FINALIZED' ? 'Save changes' : 'Save draft'}</button><button className={styles.primaryButton} type="submit" onClick={() => setFinalize(true)} disabled={busy}>{busy ? 'Saving…' : edit && selected?.status === 'FINALIZED' ? 'Save finalized changes' : 'Finalize assessment'}</button></footer>
      </form>
    </>}

    {mode === 'detail' && <>
      {!selected ? <div className={styles.errorState} role={error ? 'alert' : 'status'}><span className={styles.errorMark}>{error ? '!' : '…'}</span><div><strong>{error ? 'Unable to open assessment' : 'Loading assessment…'}</strong>{error && <><p>{error}</p><button className={styles.secondaryButton} onClick={() => { setError(''); setMode('list'); }}>Back to assessments</button></>}</div></div> : <>
        <div className={styles.detailTop}><button className={styles.backButton} type="button" onClick={() => { setSelected(null); setMode('list'); setError(''); }}><Icon name="back" size={18}/>Assessments</button><div className={styles.detailActions}>{canEdit && <button className={styles.primaryButton} type="button" onClick={startEdit}><Icon name="edit" size={17}/>Edit assessment</button>}</div></div>
        {notice && <p className={styles.notice} role="status"><Icon name="check" size={18}/>{notice}</p>}
        <header className={styles.detailHeading}><span className={styles.largeAvatar}>{initials(selected.patient.displayName)}</span><div><p className={styles.eyebrow}>CLINICAL ASSESSMENT</p><h1>{selected.title}</h1><p>{selected.patient.displayName} · {selected.patient.email}</p></div><span className={`${styles.statusBadge} ${extra.assessmentStatus}`} data-assessment-status={selected.status}>{selected.status.toLowerCase()}</span></header>
        <div className={styles.detailGrid}>
          <section className={styles.detailCard}><div className={styles.detailCardHeader}><span className={styles.sectionIcon}><Icon name="patients" size={19}/></span><div><h2>Visit information</h2><p>Assessment and authorship</p></div></div><Info label="Patient" value={selected.patient.displayName}/><Info label="Assessment date" value={date(selected.assessmentDate)}/><Info label="Pain score">{selected.painScore === null ? 'Not recorded' : `${selected.painScore} / 10`}</Info><Info label="Status"><span className={`${styles.statusBadge} ${extra.assessmentStatus}`} data-assessment-status={selected.status}>{selected.status.toLowerCase()}</span></Info><Info label="Author" value={selected.author.displayName}/><Info label="Last updated" value={date(selected.updatedAt)}/></section>
          <section className={styles.detailCard}><div className={styles.detailCardHeader}><span className={styles.sectionIcon}><Icon name="notes" size={19}/></span><div><h2>Subjective assessment</h2><p>Patient reported information</p></div></div><ClinicalText value={selected.subjective}/></section>
          <section className={styles.detailCard}><div className={styles.detailCardHeader}><span className={styles.sectionIcon}><Icon name="assessments" size={19}/></span><div><h2>Objective assessment</h2><p>Examination and observations</p></div></div><ClinicalText value={selected.objective}/></section>
          <section className={styles.detailCard}><div className={styles.detailCardHeader}><span className={styles.sectionIcon}><Icon name="activity" size={19}/></span><div><h2>Clinical impression</h2></div></div><ClinicalText value={selected.clinicalImpression}/></section>
          <section className={styles.detailCard}><div className={styles.detailCardHeader}><span className={styles.sectionIcon}><Icon name="overview" size={19}/></span><div><h2>Functional goals</h2></div></div><ClinicalText value={selected.goals}/></section>
          <section className={styles.detailCard}><div className={styles.detailCardHeader}><span className={styles.sectionIcon}><Icon name="exercise" size={19}/></span><div><h2>Treatment recommendations and notes</h2></div></div><ClinicalText value={selected.treatmentPlan}/></section>
          <section className={styles.detailCard}><div className={styles.detailCardHeader}><span className={styles.sectionIcon}><Icon name="audit" size={19}/></span><div><h2>Assessment history</h2><p>Changes recorded in the audit log</p></div></div>{history.length ? <div className={extra.history}>{history.map((entry) => <div key={entry.id}><strong>{entry.action.replaceAll('_', ' ').toLowerCase()}</strong><small>{date(entry.occurredAt)} · {entry.actor?.displayName ?? 'System'}</small></div>)}</div> : <p className={styles.muted}>No audit history is available for this assessment.</p>}</section>
        </div>
      </>}
    </>}
  </section>;
}

function TextArea({ label, value, onChange, rows }: { label: string; value: string; onChange: (value: string) => void; rows: number }) { return <label className={`${styles.field} ${extra.fullField}`}><span>{label}</span><textarea rows={rows} value={value} onChange={(e) => onChange(e.target.value)} /></label>; }
function Info({ label, value, children }: { label: string; value?: string | null; children?: ReactNode }) { return <div className={styles.infoRow}><span>{label}</span><strong>{children ?? value ?? '—'}</strong></div>; }
function ClinicalText({ value }: { value: string | null }) { return <p className={extra.clinicalText}>{value || 'Not recorded.'}</p>; }
