import { FormEvent, useEffect, useState } from 'react';
import { ApiError, createOutcomeMeasure, getOutcomeMeasure, getOutcomeMeasures, getOutcomePatients, updateOutcomeMeasure, type OutcomeHistoryPoint, type OutcomeMeasureInput, type OutcomeMeasureItem, type OutcomeMeasureKey, type PatientListItem } from '../lib/api';
import { Icon } from './Icon';
import styles from './PatientsManagement.module.css';
import localStyles from './OutcomeMeasuresManagement.module.css';

type Mode = 'list' | 'create' | 'detail' | 'edit';
type Filters = { search: string; patientId: string; instrument: string; from: string; to: string };
const instruments: Array<{ key: OutcomeMeasureKey; name: string; description: string; direction: 'lower-is-better' | 'higher-is-better'; count: number; min: number; max: number }> = [
  { key: 'VAS_NRS', name: 'VAS / NRS', description: 'Pain intensity, 0 to 10. Lower scores indicate less pain.', direction: 'lower-is-better', count: 1, min: 0, max: 10 },
  { key: 'ODI', name: 'Oswestry Disability Index (ODI)', description: 'Low-back-related disability. Record item scores from the authorized questionnaire.', direction: 'lower-is-better', count: 10, min: 0, max: 5 },
  { key: 'NDI', name: 'Neck Disability Index (NDI)', description: 'Neck-related disability. Record item scores from the authorized questionnaire.', direction: 'lower-is-better', count: 10, min: 0, max: 5 },
  { key: 'LEFS', name: 'Lower Extremity Functional Scale (LEFS)', description: 'Lower-limb function. Record item scores from the authorized questionnaire.', direction: 'higher-is-better', count: 20, min: 0, max: 4 },
  { key: 'DASH', name: 'DASH', description: 'Upper-limb disability. Record item scores from the authorized questionnaire.', direction: 'lower-is-better', count: 30, min: 1, max: 5 },
];
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const emptyForm = (): OutcomeMeasureInput => ({ patientId: '', instrument: 'VAS_NRS', assessmentDate: today(), answers: [0], notes: '' });
const numeric = (value: string | number | null | undefined) => value == null ? 0 : Number(value);
const formatDate = (value: string) => new Date(`${value.slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
function measure(key: string) { return instruments.find((item) => item.key === key) ?? instruments[0]; }
function answersFor(form: OutcomeMeasureInput): number[] { return form.answers.filter((answer): answer is number => answer !== null); }
function scorePreview(form: OutcomeMeasureInput): number | null {
  const definition = measure(form.instrument), answers = answersFor(form);
  if (!answers.length) return null;
  if (form.instrument === 'VAS_NRS') return answers[0];
  if (form.instrument === 'LEFS') return answers.reduce((total, value) => total + value, 0);
  if (form.instrument === 'DASH') return answers.length >= 27 ? ((answers.reduce((total, value) => total + value, 0) / answers.length) - 1) * 25 : null;
  return (answers.reduce((total, value) => total + value, 0) / (answers.length * definition.max)) * 100;
}
function interpretation(item: OutcomeMeasureItem) {
  const details = item.scoreDetails as { interpretation?: unknown; rawScore?: unknown; completedItems?: unknown; totalItems?: unknown; percentOfMaximum?: unknown } | null;
  return {
    label: typeof details?.interpretation === 'string' ? details.interpretation : measure(item.instrument).description,
    raw: typeof details?.rawScore === 'number' ? details.rawScore : null,
    completed: typeof details?.completedItems === 'number' ? details.completedItems : null,
    total: typeof details?.totalItems === 'number' ? details.totalItems : null,
    percentage: typeof details?.percentOfMaximum === 'number' ? details.percentOfMaximum : null,
  };
}
function displayScore(item: Pick<OutcomeMeasureItem, 'score' | 'scoreUnit'>) { return `${numeric(item.score).toFixed(item.scoreUnit?.includes('%') ? 1 : 0)}${item.scoreUnit?.includes('%') ? '%' : ''}`; }

export default function OutcomeMeasuresManagement({ csrfToken = '', readOnly = false, initialPatientId = '' }: { csrfToken?: string; readOnly?: boolean; initialPatientId?: string }) {
  const [mode, setMode] = useState<Mode>('list');
  const [filters, setFilters] = useState<Filters>({ search: '', patientId: initialPatientId, instrument: '', from: '', to: '' });
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<{ items: OutcomeMeasureItem[]; total: number; totalPages: number } | null>(null);
  const [patients, setPatients] = useState<Array<Pick<PatientListItem, 'id' | 'displayName' | 'email'>>>([]);
  const [loading, setLoading] = useState(true);
  const [patientsError, setPatientsError] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selected, setSelected] = useState<OutcomeMeasureItem | null>(null);
  const [history, setHistory] = useState<OutcomeHistoryPoint[]>([]);
  const [form, setForm] = useState<OutcomeMeasureInput>(emptyForm);
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const totalPages = Math.max(1, rows?.totalPages ?? 1);
  const visiblePage = Math.min(page, totalPages);
  const currentMeasure = measure(form.instrument);
  const preview = scorePreview(form);

  useEffect(() => {
    let active = true;
    getOutcomePatients().then(({ patients: result }) => { if (active) { setPatients(result); setPatientsError(''); } })
      .catch((caught: unknown) => { if (active) setPatientsError(caught instanceof Error ? caught.message : 'Unable to load patients.'); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    let active = true; setLoading(true); setError('');
    getOutcomeMeasures({ ...filters, page: visiblePage, pageSize: 10 }).then((result) => {
      if (active) setRows({ items: result.items, total: result.total, totalPages: result.totalPages });
    }).catch((caught: unknown) => { if (active) setError(caught instanceof Error ? caught.message : 'Unable to load outcome measures.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [filters, visiblePage, reload]);

  function setFilter(key: keyof Filters, value: string) { setPage(1); setFilters((current) => ({ ...current, [key]: value })); }
  function setInstrument(key: OutcomeMeasureKey) {
    const definition = measure(key);
    setForm((current) => ({ ...current, instrument: key, answers: Array(definition.count).fill(key === 'VAS_NRS' ? 0 : null) }));
  }
  function setAnswer(index: number, value: number | null) { setForm((current) => ({ ...current, answers: current.answers.map((answer, i) => i === index ? value : answer) })); }
  function startCreate() { setForm(emptyForm()); setSelected(null); setError(''); setNotice(''); setMode('create'); }
  async function openAssessment(id: string, edit = false) {
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await getOutcomeMeasure(id); setSelected(result.assessment); setHistory(result.history);
      const details = result.assessment.scoreDetails as { answers?: unknown } | null;
      const storedAnswers = Array.isArray(details?.answers) ? details.answers.map((answer) => typeof answer === 'number' ? answer : null) : [];
      setForm({ patientId: result.assessment.patientId, instrument: result.assessment.instrument, assessmentDate: result.assessment.measuredAt.slice(0, 10), answers: storedAnswers, notes: result.assessment.notes ?? '' });
      setMode(edit && !readOnly ? 'edit' : 'detail');
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Unable to open this outcome assessment.'); }
    finally { setBusy(false); }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setNotice('');
    const scoredAnswers = answersFor(form), minimum = form.instrument === 'DASH' ? 27 : form.instrument === 'ODI' || form.instrument === 'NDI' ? 1 : currentMeasure.count;
    if (!readOnly && mode === 'create' && !form.patientId) { setError('Choose a patient.'); return; }
    if (!form.assessmentDate) { setError('Choose an assessment date.'); return; }
    if (scoredAnswers.length < minimum) { setError(form.instrument === 'DASH' ? 'Answer at least 27 items to calculate the DASH score.' : 'Complete all required item scores.'); return; }
    setBusy(true);
    try {
      if (mode === 'create') { await createOutcomeMeasure(form, csrfToken); setNotice('Outcome assessment recorded successfully.'); }
      else if (mode === 'edit' && selected) {
        const { patientId: _patientId, ...editable } = form;
        await updateOutcomeMeasure(selected.id, editable, csrfToken); setNotice('Outcome assessment updated successfully.');
      }
      setMode('list'); setPage(1); setReload((value) => value + 1);
    } catch (caught) { setError(caught instanceof ApiError ? caught.message : caught instanceof Error ? caught.message : 'Unable to save outcome assessment.'); }
    finally { setBusy(false); }
  }

  return <div className={styles.page}>
    {mode === 'list' && <>
      <header className={styles.pageHeader}><div><p className={styles.eyebrow}>CLINICAL WORKSPACE</p><h1>Outcome Measures</h1><p className={styles.pageIntro}>{readOnly ? 'Read-only assessments for your currently assigned patients.' : 'Record and compare patient-reported outcomes over time.'}</p></div>{!readOnly && <button className={styles.primaryButton} type="button" onClick={startCreate}><Icon name="plus" size={17}/>New assessment</button>}</header>
      {notice && <div className={styles.notice} role="status"><Icon name="check" size={17}/>{notice}</div>}
      <section className={styles.listPanel} aria-label="Outcome measures list"><div className={`${styles.listToolbar} ${localStyles.toolbar}`}>
        <label className={styles.searchField}><Icon name="search" size={18}/><input type="search" value={filters.search} onChange={(event) => setFilter('search', event.target.value)} placeholder="Search patient or measure" aria-label="Search patient or measure"/></label>
        <label className={`${styles.statusSelect} ${localStyles.filterSelect}`}><span>Measure</span><select value={filters.instrument} onChange={(event) => setFilter('instrument', event.target.value)} aria-label="Filter by measure"><option value="">All measures</option>{instruments.map((item) => <option value={item.key} key={item.key}>{item.name}</option>)}</select></label>
        {!readOnly && <label className={`${styles.statusSelect} ${localStyles.filterSelect}`}><span>Patient</span><select value={filters.patientId} onChange={(event) => setFilter('patientId', event.target.value)} aria-label="Filter by patient"><option value="">All patients</option>{patients.map((patient) => <option value={patient.id} key={patient.id}>{patient.displayName}</option>)}</select></label>}
        <label className={`${styles.statusSelect} ${localStyles.dateFilter}`}><span>From</span><input type="date" value={filters.from} onChange={(event) => setFilter('from', event.target.value)} aria-label="Assessment date from"/></label>
        <label className={`${styles.statusSelect} ${localStyles.dateFilter}`}><span>To</span><input type="date" value={filters.to} onChange={(event) => setFilter('to', event.target.value)} aria-label="Assessment date to"/></label>
        {(filters.search || filters.patientId || filters.instrument || filters.from || filters.to) && <button className={styles.secondaryButton} type="button" onClick={() => { setPage(1); setFilters({ search: '', patientId: '', instrument: '', from: '', to: '' }); }}>Clear filters</button>}
        <button className={styles.refreshButton} type="button" onClick={() => setReload((value) => value + 1)} disabled={loading} aria-label="Refresh outcome measures"><Icon name="refresh" size={17}/></button>
      </div>
      {patientsError && <p className={styles.formError} role="alert">Patient list unavailable: {patientsError}</p>}
      {error ? <div className={`${styles.errorState} ${styles.compactError}`} role="alert"><span className={styles.errorMark}>!</span><div><strong>Unable to load outcome measures</strong><p>{error}</p><button className={styles.secondaryButton} type="button" onClick={() => setReload((value) => value + 1)}>Try again</button></div></div>
        : loading && !rows ? <div className={styles.stateView}><span className={styles.spinner}/><p>Loading outcome assessments…</p></div>
          : rows?.items.length ? <><div className={styles.tableWrap}><table className={styles.patientTable}><thead><tr><th>Patient</th><th>Outcome measure</th><th>Assessment date</th><th>Score</th><th>Recorded by</th><th>Created</th><th><span className={styles.srOnly}>Actions</span></th></tr></thead><tbody>{rows.items.map((item) => <tr key={item.id}><td><span className={styles.patientIdentity}><span className={styles.avatar}>{item.patient.displayName.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('')}</span><span><strong>{item.patient.displayName}</strong><small>{item.patient.email}</small></span></span></td><td>{measure(item.instrument).name}</td><td>{formatDate(item.measuredAt)}</td><td><strong>{displayScore(item)}</strong>{item.maximumScore != null && <small> / {numeric(item.maximumScore)} {item.scoreUnit?.includes('%') ? '' : 'points'}</small>}</td><td>{item.author.displayName}</td><td>{formatDate(item.createdAt)}</td><td><div className={styles.detailActions}><button className={styles.rowAction} type="button" onClick={() => void openAssessment(item.id)} aria-label={`View ${measure(item.instrument).name} assessment for ${item.patient.displayName}`}><Icon name="chevron" size={18}/></button>{!readOnly && <button className={styles.rowAction} type="button" onClick={() => void openAssessment(item.id, true)} aria-label={`Edit assessment for ${item.patient.displayName}`}><Icon name="edit" size={16}/></button>}</div></td></tr>)}</tbody></table></div><div className={styles.pagination}><span>Showing {(visiblePage - 1) * 10 + 1}–{Math.min(visiblePage * 10, rows.total)} of {rows.total}</span><div><button type="button" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={visiblePage <= 1 || loading}>Previous</button><span>Page {visiblePage} of {totalPages}</span><button type="button" onClick={() => setPage((value) => value + 1)} disabled={visiblePage >= totalPages || loading}>Next</button></div></div></>
            : <div className={styles.emptyState}><span className={styles.emptyIcon}><Icon name="outcomes" size={23}/></span><h2>{filters.search || filters.patientId || filters.instrument || filters.from || filters.to ? 'No matching assessments' : 'No outcome assessments yet'}</h2><p>{filters.search || filters.patientId || filters.instrument || filters.from || filters.to ? 'Clear or adjust filters to see more assessments.' : readOnly ? 'Assessments for assigned patients will appear here.' : 'Record an outcome measure to start tracking patient progress.'}</p>{!readOnly && !rows?.total && <button className={styles.primaryButton} type="button" onClick={startCreate}>Record an assessment</button>}</div>}
      </section>
    </>}

    {(mode === 'create' || mode === 'edit') && <>
      <div className={styles.subHeader}><button className={styles.backButton} type="button" onClick={() => setMode('list')}><Icon name="back" size={17}/>Back to outcome measures</button><span className={styles.eyebrow}>OUTCOME ASSESSMENT</span></div>
      <header className={styles.formHeading}><h1>{mode === 'create' ? 'Record an outcome assessment' : 'Edit outcome assessment'}</h1><p>Record item scores from the authorized measure form. The application calculates the score.</p></header>
      <form className={styles.formCard} onSubmit={submit} noValidate>
        {error && <p className={styles.formError} role="alert">{error}</p>}
        <section className={styles.formSection}><div className={styles.formSectionHeading}><span className={styles.sectionIcon}><Icon name="patients" size={19}/></span><div><h2>Assessment details</h2><p>Select the patient, measure, and assessment date.</p></div></div><div className={styles.formGrid}>
          <label className={styles.field}><span>Patient <b>*</b></span><span className={`${styles.statusSelect} ${localStyles.patientSelect}`}><select value={form.patientId} onChange={(event) => setForm((current) => ({ ...current, patientId: event.target.value }))} required disabled={mode === 'edit' || busy}><option value="">Select a patient</option>{patients.map((patient) => <option value={patient.id} key={patient.id}>{patient.displayName} · {patient.email}</option>)}</select></span></label>
          <label className={styles.field}><span>Outcome measure <b>*</b></span><span className={`${styles.statusSelect} ${localStyles.patientSelect}`}><select value={form.instrument} onChange={(event) => setInstrument(event.target.value as OutcomeMeasureKey)} disabled={busy}>{instruments.map((item) => <option value={item.key} key={item.key}>{item.name}</option>)}</select></span></label>
          <label className={styles.field}><span>Assessment date <b>*</b></span><input type="date" value={form.assessmentDate} onChange={(event) => setForm((current) => ({ ...current, assessmentDate: event.target.value }))} required disabled={busy}/></label>
          <label className={styles.field}><span>Additional notes</span><textarea className={localStyles.notes} rows={3} maxLength={5000} value={form.notes ?? ''} onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))} disabled={busy}/></label>
        </div></section>
        <section className={styles.formSection}><div className={styles.formSectionHeading}><span className={styles.sectionIcon}><Icon name="outcomes" size={19}/></span><div><h2>{currentMeasure.name}</h2><p>{currentMeasure.description}</p></div></div>
          {form.instrument !== 'VAS_NRS' && <p className={`${styles.inviteNote} ${localStyles.permissionNote}`}><Icon name="shield" size={17}/>Question wording is not reproduced here. Administer the authorized questionnaire version separately and enter its item scores. Confirm your organization has the rights required to use the measure electronically.</p>}
          {form.instrument === 'VAS_NRS' ? <div className={localStyles.painInput}><label htmlFor="pain-score">Pain intensity <strong>{form.answers[0] ?? 0} / 10</strong></label><input id="pain-score" type="range" min={0} max={10} step={1} value={form.answers[0] ?? 0} onChange={(event) => setAnswer(0, Number(event.target.value))} disabled={busy}/><div><span>0 · No pain</span><span>10 · Worst pain</span></div></div>
            : <><p className={localStyles.responseHelp}>Enter numeric response scores from the official form; original question text and wording are intentionally not embedded.</p><div className={localStyles.answerGrid}>{form.answers.map((answer, index) => <label className={localStyles.answerField} key={`${form.instrument}-${index}`}><span>Item {index + 1}{form.instrument === 'DASH' && index >= 27 ? ' (optional)' : ''}</span><select value={answer ?? ''} onChange={(event) => setAnswer(index, event.target.value === '' ? null : Number(event.target.value))} disabled={busy}><option value="">{form.instrument === 'LEFS' ? 'Select a score' : 'Not answered'}</option>{Array.from({ length: currentMeasure.max - currentMeasure.min + 1 }, (_, optionIndex) => optionIndex + currentMeasure.min).map((value) => <option value={value} key={value}>Score {value}</option>)}</select></label>)}</div>{form.instrument === 'LEFS' && <p className={localStyles.responseHelp}>LEFS requires all 20 item scores. A higher total indicates better function.</p>}</>}
          <div className={localStyles.scorePreview} aria-live="polite"><span>Calculated score</span><strong>{preview === null ? 'Complete required item scores' : `${preview.toFixed(form.instrument === 'LEFS' || form.instrument === 'VAS_NRS' ? 0 : 1)}${form.instrument === 'ODI' || form.instrument === 'NDI' || form.instrument === 'DASH' ? '%' : ` / ${form.instrument === 'LEFS' ? '80' : '10'}`}`}</strong><small>{currentMeasure.direction === 'higher-is-better' ? 'Higher scores indicate better function.' : form.instrument === 'VAS_NRS' ? 'Lower scores indicate less pain.' : 'Lower scores indicate less disability.'}</small></div>
        </section>
        <footer className={styles.formFooter}><button className={styles.secondaryButton} type="button" onClick={() => setMode('list')} disabled={busy}>Cancel</button><button className={styles.primaryButton} type="submit" disabled={busy}>{busy ? 'Saving…' : mode === 'create' ? 'Save assessment' : 'Save changes'}</button></footer>
      </form>
    </>}

    {mode === 'detail' && selected && <>
      <div className={styles.detailTop}><button className={styles.backButton} type="button" onClick={() => setMode('list')}><Icon name="back" size={17}/>Outcome measures</button>{!readOnly && <div className={styles.detailActions}><button className={styles.secondaryButton} type="button" onClick={() => setMode('edit')}><Icon name="edit" size={16}/>Edit assessment</button></div>}</div>
      <header className={styles.detailHeading}><span className={styles.largeAvatar}>{selected.patient.displayName.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('')}</span><div><p className={styles.eyebrow}>OUTCOME MEASURE · {selected.instrument}</p><h1>{measure(selected.instrument).name}</h1><p>{selected.patient.displayName} · {selected.patient.email}</p></div></header>
      <div className={styles.detailGrid}><section className={styles.detailCard}><div className={styles.detailCardHeader}><div><h2>Assessment result</h2><p>Recorded outcome score</p></div></div><Info label="Assessment date" value={formatDate(selected.measuredAt)}/><Info label="Score" value={`${numeric(selected.score).toFixed(selected.scoreUnit?.includes('%') ? 1 : 0)} / ${numeric(selected.maximumScore)} ${selected.scoreUnit ?? ''}`}/><Info label="Recorded by" value={selected.author.displayName}/><Info label="Instrument version" value={selected.instrumentVersion ?? '—'}/><Info label="Interpretation" value={interpretation(selected).label}/>{interpretation(selected).raw !== null && <Info label="Raw item total" value={`${interpretation(selected).raw} (${interpretation(selected).completed}/${interpretation(selected).total} answered)`}/ >}{interpretation(selected).percentage !== null && <Info label="Percent of maximum function" value={`${interpretation(selected).percentage}%`}/>}</section>
        <section className={styles.detailCard}><div className={styles.detailCardHeader}><div><h2>Item responses</h2><p>Recorded numeric scores; use the authorized questionnaire for item wording.</p></div></div><div className={localStyles.answerSummary}>{((selected.scoreDetails as { answers?: Array<number | null> } | null)?.answers ?? []).map((answer, index) => <span key={index}><small>Item {index + 1}</small><strong>{answer ?? '—'}</strong></span>)}</div>{selected.notes && <div className={styles.infoRow}><span>Additional notes</span><strong className={styles.addressValue}>{selected.notes}</strong></div>}</section>
      </div>
      <section className={`${styles.detailCard} ${localStyles.historyCard}`}><div className={styles.detailCardHeader}><div><h2>Patient progress</h2><p>{measure(selected.instrument).name} only · {history.length} compatible assessment{history.length === 1 ? '' : 's'}</p></div></div><HistoryChart history={history}/>{history.length > 1 && <div className={styles.tableWrap}><table className={styles.patientTable}><thead><tr><th>Assessment date</th><th>Score</th><th>Change</th></tr></thead><tbody>{history.map((point, index) => { const value = numeric(point.score), previous = index ? numeric(history[index - 1].score) : null; const difference = previous === null ? null : Math.round((value - previous) * 10) / 10; const improved = difference === null ? null : measure(selected.instrument).direction === 'higher-is-better' ? difference > 0 : difference < 0; return <tr key={point.id}><td>{formatDate(point.measuredAt)}</td><td>{value.toFixed(1)} {point.scoreUnit}</td><td>{difference === null ? 'Baseline' : difference === 0 ? 'No change' : `${difference > 0 ? '+' : ''}${difference} · ${improved ? 'Improved' : 'Worsened'}`}</td></tr>; })}</tbody></table></div>}</section>
    </>}
  </div>;
}

function Info({ label, value }: { label: string; value: string }) { return <div className={styles.infoRow}><span>{label}</span><strong className={styles.addressValue}>{value}</strong></div>; }

function HistoryChart({ history }: { history: OutcomeHistoryPoint[] }) {
  if (!history.length) return <p className={localStyles.emptyHistory}>No progress history is available for this measure.</p>;
  if (history.length === 1) return <p className={localStyles.emptyHistory}>Record another assessment of this same measure to compare progress.</p>;
  const values = history.map((point) => numeric(point.score)), min = Math.min(...values), max = Math.max(...values), spread = max - min || 1;
  const points = values.map((value, index) => ({ x: 40 + index * (520 / (values.length - 1)), y: 150 - ((value - min) / spread) * 110 }));
  return <div className={localStyles.chartWrap}><svg viewBox="0 0 600 195" role="img" aria-label={`${measure(history[0].instrument).name} scores over time`}><line x1="40" y1="40" x2="40" y2="150"/><line x1="40" y1="150" x2="560" y2="150"/><polyline points={points.map((point) => `${point.x},${point.y}`).join(' ')} fill="none"/>{points.map((point, index) => <g key={history[index].id}><circle cx={point.x} cy={point.y} r="5"><title>{formatDate(history[index].measuredAt)}: {values[index].toFixed(1)}</title></circle><text x={point.x} y="174" textAnchor="middle">{formatDate(history[index].measuredAt)}</text></g>)}</svg><div className={localStyles.chartDirection}>{measure(history[0].instrument).direction === 'higher-is-better' ? 'Higher scores indicate better function.' : 'Lower scores indicate improvement.'}</div></div>;
}
