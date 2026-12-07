import { FormEvent, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { ApiError, createProgressReport, getProgressReport, getProgressReports, getReportPatients, updateProgressReport, type ProgressReportInput, type ProgressReportItem, type ProgressReportPage, type ProgressReportSections } from '../lib/api';
import { Icon } from './Icon';
import styles from './PatientsManagement.module.css';
import extra from './ProgressReportsManagement.module.css';

type PatientOption = { id: string; displayName: string; email: string; phone: string | null; status: 'ACTIVE' | 'INVITED' | 'SUSPENDED' | 'DEACTIVATED' };
type HistoryItem = { id: string; action: string; occurredAt: string; actor: { id: string; displayName: string; email: string } | null; details: unknown };
type Props = { csrfToken: string; initialPatientId?: string; initialCreate?: boolean; initialReportId?: string };
const sectionKeys: Array<keyof ProgressReportSections> = ['currentCondition', 'progressSincePrevious', 'painProgress', 'functionalImprovements', 'mobilityChanges', 'strengthImprovements', 'treatmentProgress', 'goalsAchieved', 'goalsInProgress', 'challenges', 'clinicalObservations', 'clinicalImpression', 'recommendations', 'continuedTreatmentPlan', 'additionalNotes'];
const sectionLabels: Record<keyof ProgressReportSections, string> = {
  currentCondition: 'Current condition', progressSincePrevious: 'Progress since previous report', painProgress: 'Pain progress', functionalImprovements: 'Functional improvements', mobilityChanges: 'Mobility or range of motion changes', strengthImprovements: 'Strength improvements', treatmentProgress: 'Treatment progress', goalsAchieved: 'Goals achieved', goalsInProgress: 'Goals in progress', challenges: 'Challenges or setbacks', clinicalObservations: 'Current clinical observations', clinicalImpression: 'Updated clinical impression', recommendations: 'Recommendations', continuedTreatmentPlan: 'Plan for continued treatment', additionalNotes: 'Additional notes',
};
const emptySections = (): ProgressReportSections => Object.fromEntries(sectionKeys.map((key) => [key, ''])) as unknown as ProgressReportSections;
const emptyInput = (patientId: string): ProgressReportInput => ({ patientId, title: '', reportingPeriodStart: null, reportingPeriodEnd: null, sections: emptySections() });
const date = (value: string | null | undefined) => { if (!value) return '—'; const parsed = new Date(value); return Number.isNaN(parsed.getTime()) ? '—' : new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' }).format(parsed); };
const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || 'P';
function decodeSummary(summary: string | null) {
  if (!summary) return { sections: emptySections(), legacy: '' };
  try {
    const parsed = JSON.parse(summary) as { format?: string; sections?: Partial<ProgressReportSections> };
    if (parsed.format === 'onephysio-progress-report-v1' && parsed.sections) return { sections: { ...emptySections(), ...parsed.sections }, legacy: '' };
  } catch { /* Existing reports store a plain narrative summary. */ }
  return { sections: { ...emptySections(), additionalNotes: summary }, legacy: summary };
}

export default function ProgressReportsManagement({ csrfToken, initialPatientId = '', initialCreate = false, initialReportId = '' }: Props) {
  const [mode, setMode] = useState<'list' | 'form' | 'detail'>(initialReportId ? 'detail' : initialCreate ? 'form' : 'list');
  const [search, setSearch] = useState(''); const [patientFilter, setPatientFilter] = useState(initialPatientId); const [status, setStatus] = useState('ALL'); const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [page, setPage] = useState(1);
  const [data, setData] = useState<ProgressReportPage | null>(null); const [patients, setPatients] = useState<PatientOption[]>([]); const [selected, setSelected] = useState<ProgressReportItem | null>(null); const [history, setHistory] = useState<HistoryItem[]>([]);
  const [input, setInput] = useState<ProgressReportInput>(() => emptyInput(initialPatientId)); const [edit, setEdit] = useState(false); const [finalize, setFinalize] = useState(false); const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [reload, setReload] = useState(0);

  useEffect(() => { getReportPatients().then((r) => setPatients(r.patients)).catch((e: unknown) => setError(e instanceof Error ? e.message : 'Unable to load patients.')); }, []);
  useEffect(() => {
    if (initialReportId) void open(initialReportId);
    else if (initialCreate) { setMode('form'); setInput(emptyInput(initialPatientId)); }
  // Initial navigation context is consumed when this page mounts.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (mode !== 'list') return;
    const timer = window.setTimeout(() => { setLoading(true); setError(''); getProgressReports({ search: search.trim(), patientId: patientFilter, status, from, to, page, pageSize: 10 }).then(setData).catch((e: unknown) => setError(e instanceof Error ? e.message : 'Unable to load progress reports.')).finally(() => setLoading(false)); }, 220);
    return () => window.clearTimeout(timer);
  }, [mode, search, patientFilter, status, from, to, page, reload]);
  async function open(id: string) { setMode('detail'); setSelected(null); setHistory([]); setError(''); try { const result = await getProgressReport(id); setSelected(result.report); setHistory(result.history); } catch (e) { setError(e instanceof Error ? e.message : 'Unable to load report.'); } }
  const activePatients = patients.filter((patient) => patient.status === 'ACTIVE');
  function startCreate(patientId = patientFilter) { const available = activePatients.some((patient) => patient.id === patientId) ? patientId : ''; setError(''); setNotice(''); setEdit(false); setFinalize(false); setInput(emptyInput(available)); setMode('form'); }
  function startEdit() { if (!selected) return; const decoded = decodeSummary(selected.summary); setInput({ patientId: selected.patientId, title: selected.title, reportingPeriodStart: selected.reportingPeriodStart?.slice(0, 10) ?? null, reportingPeriodEnd: selected.reportingPeriodEnd?.slice(0, 10) ?? null, status: selected.status === 'FINALIZED' ? 'FINALIZED' : 'DRAFT', sections: decoded.sections }); setEdit(true); setFinalize(false); setError(''); setMode('form'); }
  async function save(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    const payload: ProgressReportInput = { ...input, status: finalize ? 'FINALIZED' : input.status ?? 'DRAFT' };
    try {
      const result = edit && selected ? await updateProgressReport(selected.id, payload, csrfToken) : await createProgressReport(payload, csrfToken);
      setSelected(result.report); setHistory([]); setNotice(edit ? 'Progress report updated.' : result.report.status === 'FINALIZED' ? 'Progress report finalized.' : 'Progress report draft saved.'); setMode('detail'); setReload((n) => n + 1); void open(result.report.id);
    } catch (e) { setError(e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Unable to save progress report.'); }
    finally { setBusy(false); }
  }
  function setSection(key: keyof ProgressReportSections, value: string) { setInput((current) => ({ ...current, sections: { ...current.sections, [key]: value } })); }
  const canEdit = selected?.status !== 'ARCHIVED';
  return <section className={styles.page} aria-labelledby="reports-heading">
    {mode === 'list' && <>
      <header className={styles.pageHeader}><div><p className={styles.eyebrow}>WORKSPACE / CLINICAL</p><h1 id="reports-heading">Progress reports</h1><p className={styles.pageIntro}>Track treatment progress and maintain a clear report history for each patient.</p></div><button className={styles.primaryButton} type="button" onClick={() => startCreate()}><Icon name="plus" size={19}/>New report</button></header>
      {notice && <p className={styles.notice} role="status"><Icon name="check" size={18}/>{notice}<button type="button" aria-label="Dismiss message" onClick={() => setNotice('')}><Icon name="close" size={16}/></button></p>}
      <section className={styles.listPanel} aria-label="Progress reports">
        <div className={styles.listToolbar}>
          <label className={styles.searchField}><Icon name="search" size={20}/><span className={styles.srOnly}>Search reports</span><input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search patient or report title"/>{search && <button type="button" aria-label="Clear search" onClick={() => setSearch('')}><Icon name="close" size={17}/></button>}</label>
          <label className={styles.statusSelect}><Icon name="filter" size={18}/><span className={styles.srOnly}>Filter by status</span><select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="ALL">All statuses</option><option value="DRAFT">Draft</option><option value="FINALIZED">Finalized</option><option value="ARCHIVED">Archived</option></select></label>
          <button className={styles.refreshButton} type="button" aria-label="Refresh reports" title="Refresh" onClick={() => setReload((n) => n + 1)}><Icon name="refresh" size={19}/></button>
          <label className={extra.dateFilter}>From<input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }}/></label><label className={extra.dateFilter}>To<input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }}/></label>
        </div>
        <label className={extra.patientFilter}>Patient<select value={patientFilter} onChange={(e) => { setPatientFilter(e.target.value); setPage(1); }}><option value="">All patients</option>{patients.map((patient) => <option key={patient.id} value={patient.id}>{patient.displayName} · {patient.email}</option>)}</select></label>
        {error ? <div className={`${styles.errorState} ${styles.compactError}`} role="alert"><span className={styles.errorMark}>!</span><div><strong>Unable to load progress reports</strong><p>{error}</p><button className={styles.secondaryButton} onClick={() => { setError(''); setReload((n) => n + 1); }}>Try again</button></div></div> : loading && !data ? <div className={styles.stateView} role="status"><span className={styles.spinner}/><p>Loading progress reports…</p></div> : data?.items.length ? <>
          <div className={styles.tableWrap}><table className={extra.reportTable}><thead><tr><th>Report</th><th>Patient</th><th>Reporting period</th><th>Created</th><th>Updated</th><th>Status</th><th/></tr></thead><tbody>{data.items.map((report) => <tr key={report.id}><td><button type="button" className={extra.reportLink} onClick={() => void open(report.id)}><strong>{report.title}</strong><small>{report.id.slice(0, 8)}</small></button></td><td><button type="button" className={styles.patientIdentity} onClick={() => { setPatientFilter(report.patientId); setPage(1); }}><span className={styles.avatar}>{initials(report.patient.displayName)}</span><span><strong>{report.patient.displayName}</strong><small>{report.patient.email}</small></span></button></td><td>{report.reportingPeriodStart || report.reportingPeriodEnd ? `${date(report.reportingPeriodStart)} – ${date(report.reportingPeriodEnd)}` : '—'}</td><td>{date(report.createdAt)}</td><td>{date(report.updatedAt)}</td><td><span className={`${styles.statusBadge} ${extra.reportStatus}`} data-report-status={report.status}>{report.status.toLowerCase()}</span></td><td><button className={styles.rowAction} type="button" onClick={() => void open(report.id)} aria-label={`Open ${report.title}`}><Icon name="chevron" size={18}/></button></td></tr>)}</tbody></table></div>
          <div className={styles.pagination}><span>Showing {(page - 1) * 10 + 1}–{Math.min(page * 10, data.total)} of {data.total}</span><div><button disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page} of {Math.max(1, data.totalPages)}</span><button disabled={page >= data.totalPages} onClick={() => setPage(page + 1)}>Next</button></div></div>
        </> : <div className={styles.emptyState}><span className={styles.emptyIcon}><Icon name="reports" size={23}/></span><h2>{search || patientFilter || from || to || status !== 'ALL' ? 'No matching reports' : 'No progress reports yet'}</h2><p>{search || patientFilter || from || to || status !== 'ALL' ? 'Try changing your search or filters.' : 'Create a progress report to start tracking a patient’s treatment journey.'}</p><button className={styles.secondaryButton} type="button" onClick={() => startCreate()}>Create report</button></div>}
      </section>
    </>}
    {mode === 'form' && <>
      <div className={styles.subHeader}><button className={styles.backButton} type="button" onClick={() => setMode(selected ? 'detail' : 'list')}><Icon name="back" size={18}/>{selected ? 'Report' : 'Progress reports'}</button></div>
      <header className={styles.formHeading}><p className={styles.eyebrow}>CLINICAL / PROGRESS REPORTS</p><h1>{edit ? 'Edit progress report' : 'New progress report'}</h1><p>Record relevant changes in the patient’s condition and plan. Leave sections blank when they do not apply.</p></header>
      {error && <p className={styles.formError} role="alert">{error}</p>}
      <form className={styles.formCard} onSubmit={(e) => void save(e)}>
        <section className={styles.formSection}><div className={styles.formSectionHeading}><span className={styles.sectionIcon}><Icon name="patients" size={19}/></span><div><h2>Report details</h2><p>Patient, report title, and period covered</p></div></div><div className={styles.formGrid}>
          <label className={styles.field}><span>Patient <b>*</b></span><select className={extra.selectControl} value={input.patientId} onChange={(e) => setInput((v) => ({ ...v, patientId: e.target.value }))} required disabled={edit}><option value="">Select active patient</option>{activePatients.map((patient) => <option key={patient.id} value={patient.id}>{patient.displayName} · {patient.email}</option>)}</select></label>
          <label className={styles.field}><span>Report title <b>*</b></span><input value={input.title} onChange={(e) => setInput((v) => ({ ...v, title: e.target.value }))} maxLength={191} required placeholder="e.g. Physiotherapy progress review"/></label>
          <label className={styles.field}><span>Reporting period start</span><input type="date" value={input.reportingPeriodStart ?? ''} onChange={(e) => setInput((v) => ({ ...v, reportingPeriodStart: e.target.value || null }))}/></label>
          <label className={styles.field}><span>Reporting period end</span><input type="date" value={input.reportingPeriodEnd ?? ''} onChange={(e) => setInput((v) => ({ ...v, reportingPeriodEnd: e.target.value || null }))}/></label>
        </div></section>
        <ReportSection title="Patient and treatment progress" description="Changes since the previous report" icon="activity" fields={['currentCondition', 'progressSincePrevious', 'painProgress', 'functionalImprovements', 'mobilityChanges', 'strengthImprovements', 'treatmentProgress']} input={input} setSection={setSection}/>
        <ReportSection title="Goals and clinical review" description="Outcomes, observations, and updated impression" icon="assessments" fields={['goalsAchieved', 'goalsInProgress', 'challenges', 'clinicalObservations', 'clinicalImpression']} input={input} setSection={setSection}/>
        <ReportSection title="Recommendations and next steps" description="Plan for continued care" icon="notes" fields={['recommendations', 'continuedTreatmentPlan', 'additionalNotes']} input={input} setSection={setSection}/>
        <div className={styles.inviteNote}><Icon name="shield" size={18}/>Progress reports are private to the Physiotherapist workspace. Patient publication, consultant sharing, and file attachments are unavailable until secure workflows are implemented.</div>
        <footer className={styles.formFooter}><button className={styles.secondaryButton} type="button" onClick={() => setMode(selected ? 'detail' : 'list')} disabled={busy}>Cancel</button><button className={styles.secondaryButton} type="submit" onClick={() => setFinalize(false)} disabled={busy}>{busy ? 'Saving…' : edit && selected?.status === 'FINALIZED' ? 'Save changes' : 'Save draft'}</button><button className={styles.primaryButton} type="submit" onClick={() => setFinalize(true)} disabled={busy}>{busy ? 'Saving…' : edit && selected?.status === 'FINALIZED' ? 'Save finalized changes' : 'Finalize report'}</button></footer>
      </form>
    </>}
    {mode === 'detail' && <>
      {!selected ? <div className={styles.errorState} role={error ? 'alert' : 'status'}><span className={styles.errorMark}>{error ? '!' : '…'}</span><div><strong>{error ? 'Unable to open progress report' : 'Loading progress report…'}</strong>{error && <><p>{error}</p><button className={styles.secondaryButton} onClick={() => { setError(''); setMode('list'); }}>Back to reports</button></>}</div></div> : <>
        <div className={styles.detailTop}><button className={styles.backButton} type="button" onClick={() => { setSelected(null); setMode('list'); setError(''); }}><Icon name="back" size={18}/>Progress reports</button><div className={styles.detailActions}>{canEdit && <button className={styles.primaryButton} type="button" onClick={startEdit}><Icon name="edit" size={17}/>Edit report</button>}</div></div>
        {notice && <p className={styles.notice} role="status"><Icon name="check" size={18}/>{notice}</p>}
        <header className={styles.detailHeading}><span className={styles.largeAvatar}>{initials(selected.patient.displayName)}</span><div><p className={styles.eyebrow}>PROGRESS REPORT</p><h1>{selected.title}</h1><p>{selected.patient.displayName} · {selected.patient.email}</p></div><span className={`${styles.statusBadge} ${extra.reportStatus}`} data-report-status={selected.status}>{selected.status.toLowerCase()}</span></header>
        <div className={styles.detailGrid}>
          <section className={styles.detailCard}><div className={styles.detailCardHeader}><span className={styles.sectionIcon}><Icon name="patients" size={19}/></span><div><h2>Report details</h2><p>Patient, reporting period, and authorship</p></div></div><Info label="Patient" value={selected.patient.displayName}/><Info label="Created" value={date(selected.createdAt)}/><Info label="Last updated" value={date(selected.updatedAt)}/><Info label="Reporting period" value={selected.reportingPeriodStart || selected.reportingPeriodEnd ? `${date(selected.reportingPeriodStart)} – ${date(selected.reportingPeriodEnd)}` : 'Not specified'}/><Info label="Author" value={selected.author.displayName}/></section>
          {(() => { const decoded = decodeSummary(selected.summary); return <>
            {decoded.legacy && <section className={styles.detailCard}><div className={styles.detailCardHeader}><span className={styles.sectionIcon}><Icon name="reports" size={19}/></span><div><h2>Report summary</h2></div></div><p className={extra.reportText}>{decoded.legacy}</p></section>}
            {sectionKeys.filter((key) => decoded.sections[key]?.trim()).map((key) => <section className={styles.detailCard} key={key}><div className={styles.detailCardHeader}><span className={styles.sectionIcon}><Icon name="reports" size={19}/></span><div><h2>{sectionLabels[key]}</h2></div></div><p className={extra.reportText}>{decoded.sections[key]}</p></section>)}
          </>; })()}
          <section className={styles.detailCard}><div className={styles.detailCardHeader}><span className={styles.sectionIcon}><Icon name="audit" size={19}/></span><div><h2>Report history</h2><p>Changes recorded in the audit log</p></div></div>{history.length ? <div className={extra.history}>{history.map((item) => <div key={item.id}><strong>{item.action.replaceAll('_', ' ').toLowerCase()}</strong><small>{date(item.occurredAt)} · {item.actor?.displayName ?? 'System'}</small></div>)}</div> : <p className={styles.muted}>No audit history is available for this report.</p>}</section>
        </div>
      </>}
    </>}
  </section>;
}

function ReportSection({ title, description, icon, fields, input, setSection }: { title: string; description: string; icon: 'activity' | 'assessments' | 'notes'; fields: Array<keyof ProgressReportSections>; input: ProgressReportInput; setSection: (key: keyof ProgressReportSections, value: string) => void }) {
  return <section className={styles.formSection}><div className={styles.formSectionHeading}><span className={styles.sectionIcon}><Icon name={icon} size={19}/></span><div><h2>{title}</h2><p>{description}</p></div></div><div className={styles.formGrid}>{fields.map((field) => <label className={`${styles.field} ${extra.reportField}`} key={field}><span>{sectionLabels[field]}</span><textarea rows={field === 'additionalNotes' ? 4 : 3} value={input.sections[field]} onChange={(e) => setSection(field, e.target.value)}/></label>)}</div></section>;
}
function Info({ label, value, children }: { label: string; value?: string | null; children?: ReactNode }) { return <div className={styles.infoRow}><span>{label}</span><strong>{children ?? value ?? '—'}</strong></div>; }
