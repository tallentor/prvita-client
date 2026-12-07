import { FormEvent, useEffect, useMemo, useState } from 'react';
import { ApiError, createClinicalNote, getClinicalNote, getClinicalNotePatients, getClinicalNotes, updateClinicalNote, type ClinicalNoteInput, type ClinicalNoteItem, type NoteSections, type PatientListItem } from '../lib/api';
import { Icon } from './Icon';
import styles from './PatientsManagement.module.css';
import noteStyles from './ClinicalNotesManagement.module.css';

type Mode = 'list' | 'create' | 'detail' | 'edit';
type Filters = { search: string; patientId: string; from: string; to: string };
const emptySections: NoteSections = { subjective: '', objective: '', clinicalObservations: '', treatmentPerformed: '', patientResponse: '', additionalNotes: '' };
const sectionLabels: Array<[keyof NoteSections, string]> = [
  ['subjective', 'Subjective findings'], ['objective', 'Objective findings'], ['clinicalObservations', 'Clinical observations'],
  ['treatmentPerformed', 'Treatment performed'], ['patientResponse', 'Patient response'], ['additionalNotes', 'Additional notes'],
];
const today = () => { const date = new Date(); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; };
const blankInput = (): ClinicalNoteInput => ({ patientId: '', sessionDate: today(), title: '', category: '', ...emptySections });
const displayDate = (value: string) => new Date(`${value.slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

function summary(note: ClinicalNoteItem) {
  const text = note.title || note.sections.clinicalObservations || note.sections.subjective || note.sections.objective || note.sections.treatmentPerformed || note.sections.additionalNotes;
  return text ? text.replace(/\s+/g, ' ').slice(0, 150) : 'Clinical note';
}

export default function ClinicalNotesManagement({ csrfToken = '', readOnly = false, initialPatientId = '' }: { csrfToken?: string; readOnly?: boolean; initialPatientId?: string }) {
  const [mode, setMode] = useState<Mode>('list');
  const [filters, setFilters] = useState<Filters>({ search: '', patientId: initialPatientId, from: '', to: '' });
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: ClinicalNoteItem[]; total: number; totalPages: number } | null>(null);
  const [patients, setPatients] = useState<Array<Pick<PatientListItem, 'id' | 'displayName' | 'email'>>>([]);
  const [listLoading, setListLoading] = useState(true);
  const [patientError, setPatientError] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selected, setSelected] = useState<ClinicalNoteItem | null>(null);
  const [form, setForm] = useState<ClinicalNoteInput>(blankInput);
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const totalPages = Math.max(1, data?.totalPages ?? 1);
  const visiblePage = useMemo(() => Math.min(page, totalPages), [page, totalPages]);

  useEffect(() => {
    if (readOnly) return;
    getClinicalNotePatients().then((result) => { setPatients(result.patients); setPatientError(''); })
      .catch((caught: unknown) => setPatientError(caught instanceof Error ? caught.message : 'Unable to load patients.'));
  }, [readOnly]);

  useEffect(() => {
    let active = true;
    setListLoading(true); setError('');
    getClinicalNotes({ ...filters, page: visiblePage, pageSize: 10 }).then((result) => {
      if (active) setData({ items: result.items, total: result.total, totalPages: result.totalPages });
    }).catch((caught: unknown) => { if (active) setError(caught instanceof Error ? caught.message : 'Unable to load clinical notes.'); })
      .finally(() => { if (active) setListLoading(false); });
    return () => { active = false; };
  }, [filters, visiblePage, reload]);

  function updateFilter(key: keyof Filters, value: string) { setPage(1); setFilters((current) => ({ ...current, [key]: value })); }
  function startCreate() { setForm(blankInput()); setSelected(null); setError(''); setNotice(''); setMode('create'); }
  async function openNote(id: string, edit = false) {
    setBusy(true); setError(''); setNotice('');
    try {
      const { note } = await getClinicalNote(id); setSelected(note);
      setForm({ patientId: note.patientId, sessionDate: note.sessionDate.slice(0, 10), title: note.title ?? '', category: note.category ?? '', ...note.sections });
      setMode(edit && !readOnly ? 'edit' : 'detail');
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Unable to open this clinical note.'); }
    finally { setBusy(false); }
  }
  function setField<K extends keyof ClinicalNoteInput>(key: K, value: ClinicalNoteInput[K]) { setForm((current) => ({ ...current, [key]: value })); }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setNotice('');
    if (!readOnly && mode === 'create' && !form.patientId) { setError('Choose a patient.'); return; }
    if (!form.sessionDate) { setError('Choose the session date.'); return; }
    if (!sectionLabels.some(([key]) => form[key].trim())) { setError('Enter at least one clinical finding or note.'); return; }
    setBusy(true);
    try {
      if (mode === 'create') {
        await createClinicalNote(form, csrfToken); setNotice('Clinical note created successfully.');
      } else if (mode === 'edit' && selected) {
        const { patientId: _patientId, ...editable } = form;
        await updateClinicalNote(selected.id, editable, csrfToken); setNotice('Clinical note updated successfully.');
      }
      setMode('list'); setPage(1); setReload((value) => value + 1);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : caught instanceof Error ? caught.message : 'Unable to save the clinical note.');
    } finally { setBusy(false); }
  }

  return <div className={styles.page}>
    {mode === 'list' && <>
      <header className={styles.pageHeader}><div><p className={styles.eyebrow}>CLINICAL WORKSPACE</p><h1>Clinical Notes</h1><p className={styles.pageIntro}>{readOnly ? 'Read-only notes for your currently assigned patients.' : 'Record and review patient session notes.'}</p></div>{!readOnly && <button className={styles.primaryButton} type="button" onClick={startCreate}><Icon name="plus" size={17}/>New clinical note</button>}</header>
      {notice && <div className={styles.notice} role="status"><Icon name="check" size={17}/>{notice}</div>}
      <section className={styles.listPanel} aria-label="Clinical notes list">
        <div className={styles.listToolbar}>
          <label className={styles.searchField}><Icon name="search" size={18}/><input type="search" value={filters.search} onChange={(event) => updateFilter('search', event.target.value)} placeholder="Search patient or note" aria-label="Search patient or note"/><span className={styles.srOnly}>Search patient or note</span></label>
          {!readOnly && <label className={styles.statusSelect}><span>Patient</span><select value={filters.patientId} onChange={(event) => updateFilter('patientId', event.target.value)} aria-label="Filter by patient"><option value="">All patients</option>{patients.map((patient) => <option key={patient.id} value={patient.id}>{patient.displayName}</option>)}</select></label>}
          <label className={`${styles.statusSelect} ${noteStyles.noteDateFilter}`}><span>From</span><input type="date" value={filters.from} onChange={(event) => updateFilter('from', event.target.value)} aria-label="Session date from"/></label>
          <label className={`${styles.statusSelect} ${noteStyles.noteDateFilter}`}><span>To</span><input type="date" value={filters.to} onChange={(event) => updateFilter('to', event.target.value)} aria-label="Session date to"/></label>
          {(filters.search || filters.patientId || filters.from || filters.to) && <button className={styles.secondaryButton} type="button" onClick={() => { setPage(1); setFilters({ search: '', patientId: '', from: '', to: '' }); }}>Clear filters</button>}
          <button className={styles.refreshButton} type="button" onClick={() => setReload((value) => value + 1)} disabled={listLoading} aria-label="Refresh clinical notes"><Icon name="refresh" size={17}/></button>
        </div>
        {patientError && !readOnly && <p className={styles.formError} role="alert">Patient dropdown unavailable: {patientError}</p>}
        {error ? <div className={`${styles.errorState} ${styles.compactError}`} role="alert"><span className={styles.errorMark}>!</span><div><strong>Unable to load clinical notes</strong><p>{error}</p><button className={styles.secondaryButton} type="button" onClick={() => setReload((value) => value + 1)}>Try again</button></div></div>
          : listLoading && !data ? <div className={styles.stateView}><span className={styles.spinner}/><p>Loading clinical notes…</p></div>
            : data?.items.length ? <><div className={styles.tableWrap}><table className={styles.patientTable}><thead><tr><th>Patient</th><th>Session date</th><th>Summary</th><th>Created by</th><th>Created</th><th>Updated</th><th><span className={styles.srOnly}>Actions</span></th></tr></thead><tbody>{data.items.map((note) => <tr key={note.id}><td><span className={styles.patientIdentity}><span className={styles.avatar}>{note.patient.displayName.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('')}</span><span><strong>{note.patient.displayName}</strong><small>{note.patient.email}</small></span></span></td><td>{displayDate(note.sessionDate)}</td><td title={summary(note)}>{summary(note)}</td><td>{note.author.displayName}</td><td>{displayDate(note.createdAt)}</td><td>{displayDate(note.updatedAt)}</td><td><div className={styles.detailActions}><button className={styles.rowAction} type="button" onClick={() => void openNote(note.id)} aria-label={`View note for ${note.patient.displayName}`}><Icon name="chevron" size={18}/></button>{!readOnly && note.status !== 'ARCHIVED' && <button className={styles.rowAction} type="button" onClick={() => void openNote(note.id, true)} aria-label={`Edit note for ${note.patient.displayName}`}><Icon name="edit" size={16}/></button>}</div></td></tr>)}</tbody></table></div><div className={styles.pagination}><span>Showing {(visiblePage - 1) * 10 + 1}–{Math.min(visiblePage * 10, data.total)} of {data.total}</span><div><button type="button" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={visiblePage <= 1 || listLoading}>Previous</button><span>Page {visiblePage} of {totalPages}</span><button type="button" onClick={() => setPage((value) => value + 1)} disabled={visiblePage >= totalPages || listLoading}>Next</button></div></div></>
              : <div className={styles.emptyState}><span className={styles.emptyIcon}><Icon name="notes" size={23}/></span><h2>{filters.search || filters.patientId || filters.from || filters.to ? 'No matching clinical notes' : 'No clinical notes yet'}</h2><p>{filters.search || filters.patientId || filters.from || filters.to ? 'Clear or adjust filters to see more notes.' : readOnly ? 'Notes for your assigned patients will appear here.' : 'Create a clinical note to record a patient session.'}</p>{!readOnly && !data?.total && <button className={styles.primaryButton} type="button" onClick={startCreate}>Create clinical note</button>}</div>}
      </section>
    </>}

    {(mode === 'create' || mode === 'edit') && <>
      <div className={styles.subHeader}><button className={styles.backButton} type="button" onClick={() => setMode('list')}><Icon name="back" size={17}/>Back to clinical notes</button><span className={styles.eyebrow}>CLINICAL NOTE</span></div>
      <header className={styles.formHeading}><h1>{mode === 'create' ? 'New clinical note' : 'Edit clinical note'}</h1><p>Document the session findings and treatment for the selected patient.</p></header>
      <form className={styles.formCard} onSubmit={submit} noValidate>
        {error && <p className={styles.formError} role="alert">{error}</p>}
        <section className={styles.formSection}><div className={styles.formSectionHeading}><span className={styles.sectionIcon}><Icon name="notes" size={19}/></span><div><h2>Session details</h2><p>Choose the patient and session date.</p></div></div><div className={styles.formGrid}>
          <label className={styles.field}><span>Patient <b>*</b></span><span className={`${styles.statusSelect} ${noteStyles.patientSelect}`}><select value={form.patientId} onChange={(event) => setField('patientId', event.target.value)} required disabled={mode === 'edit' || busy}><option value="">Select a patient</option>{patients.map((patient) => <option value={patient.id} key={patient.id}>{patient.displayName} · {patient.email}</option>)}</select></span></label>
          <label className={styles.field}><span>Session date <b>*</b></span><input type="date" value={form.sessionDate} onChange={(event) => setField('sessionDate', event.target.value)} required disabled={busy}/></label>
          <label className={styles.field}><span>Title / summary</span><input type="text" maxLength={191} value={form.title ?? ''} onChange={(event) => setField('title', event.target.value)} placeholder="Optional short summary" disabled={busy}/></label>
          <label className={styles.field}><span>Category</span><input type="text" maxLength={80} value={form.category ?? ''} onChange={(event) => setField('category', event.target.value)} placeholder="Optional category" disabled={busy}/></label>
        </div></section>
        <section className={styles.formSection}><div className={styles.formSectionHeading}><span className={styles.sectionIcon}><Icon name="assessments" size={19}/></span><div><h2>Clinical note</h2><p>Complete at least one section. Leave other sections blank when not applicable.</p></div></div><div className={styles.formGrid}>{sectionLabels.map(([key, label]) => <label className={`${styles.field} ${noteStyles.noteField}`} key={key}><span>{label}</span><textarea rows={key === 'additionalNotes' ? 4 : 3} maxLength={15000} value={form[key]} onChange={(event) => setField(key, event.target.value)} disabled={busy}/></label>)}</div></section>
        <footer className={styles.formFooter}><button className={styles.secondaryButton} type="button" onClick={() => setMode('list')} disabled={busy}>Cancel</button><button className={styles.primaryButton} type="submit" disabled={busy}>{busy ? 'Saving…' : mode === 'create' ? 'Create clinical note' : 'Save changes'}</button></footer>
      </form>
    </>}

    {mode === 'detail' && selected && <>
      <div className={styles.detailTop}><button className={styles.backButton} type="button" onClick={() => setMode('list')}><Icon name="back" size={17}/>Clinical notes</button>{!readOnly && selected.status !== 'ARCHIVED' && <div className={styles.detailActions}><button className={styles.secondaryButton} type="button" onClick={() => setMode('edit')}><Icon name="edit" size={16}/>Edit note</button></div>}</div>
      {notice && <div className={styles.notice} role="status">{notice}</div>}{error && <p className={styles.formError} role="alert">{error}</p>}
      <header className={styles.detailHeading}><span className={styles.largeAvatar}>{selected.patient.displayName.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('')}</span><div><p className={styles.eyebrow}>CLINICAL NOTE · {selected.category || 'GENERAL'}</p><h1>{selected.title || summary(selected)}</h1><p>{selected.patient.displayName} · {selected.patient.email}</p></div></header>
      <div className={styles.detailGrid}><section className={styles.detailCard}><div className={styles.detailCardHeader}><div><h2>Session details</h2><p>Recorded clinical session</p></div></div><Info label="Session date" value={displayDate(selected.sessionDate)}/><Info label="Created by" value={selected.author.displayName}/><Info label="Created" value={displayDate(selected.createdAt)}/><Info label="Last updated" value={displayDate(selected.updatedAt)}/></section>
        <section className={styles.detailCard}><div className={styles.detailCardHeader}><div><h2>Clinical findings and treatment</h2><p>Session documentation</p></div></div>{sectionLabels.map(([key, label]) => <Info key={key} label={label} value={selected.sections[key] || '—'} multiline/>)}</section></div>
    </>}
  </div>;
}

function Info({ label, value, multiline = false }: { label: string; value: string; multiline?: boolean }) {
  return <div className={styles.infoRow}><span>{label}</span><strong className={multiline ? styles.addressValue : undefined}>{value}</strong></div>;
}
