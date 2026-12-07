import { FormEvent, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { ApiError, createPatient, deactivatePatient, getPatient, getPatients, resendPatientInvitation, updatePatient, type PatientDetail, type PatientInput, type PatientListItem, type PatientPage } from '../lib/api';
import { Icon } from './Icon';
import styles from './PatientsManagement.module.css';
import assessmentStyles from './PatientAssessmentIntegration.module.css';

type Mode = 'list' | 'create' | 'detail' | 'edit';
type StatusFilter = 'ALL' | 'ACTIVE' | 'INVITED' | 'SUSPENDED' | 'DEACTIVATED';

const emptyPatient: PatientInput = {
  displayName: '', email: '', phone: null, dateOfBirth: null, preferredName: null,
  gender: null, addressLine1: null, addressLine2: null, city: null,
  emergencyContactName: null, emergencyContactPhone: null,
};

const statusLabels: Record<StatusFilter, string> = {
  ALL: 'All statuses', ACTIVE: 'Active', INVITED: 'Invited', SUSPENDED: 'Suspended', DEACTIVATED: 'Deactivated',
};

function formatDate(value: string | null | undefined) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' }).format(date);
}

function formatDateOnly(value: string | null | undefined) {
  if (!value) return '—';
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' }).format(date);
}

function toFormValue(patient: PatientDetail): PatientInput {
  return {
    displayName: patient.displayName,
    email: patient.email,
    phone: patient.phone,
    dateOfBirth: patient.patientProfile?.dateOfBirth ? patient.patientProfile.dateOfBirth.slice(0, 10) : null,
    preferredName: patient.patientProfile?.preferredName ?? null,
    gender: patient.patientProfile?.gender ?? null,
    addressLine1: patient.patientProfile?.addressLine1 ?? null,
    addressLine2: patient.patientProfile?.addressLine2 ?? null,
    city: patient.patientProfile?.city ?? null,
    emergencyContactName: patient.patientProfile?.emergencyContactName ?? null,
    emergencyContactPhone: patient.patientProfile?.emergencyContactPhone ?? null,
  };
}

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || 'P';
}

export default function PatientsManagement({ csrfToken, initialPatientId = '', onManageAssignments, onViewAssessments, onCreateAssessment, onOpenAssessment, onViewReports, onCreateReport, onOpenReport, onViewExercisePlans, onCreateExercisePlan, onOpenExercisePlan }: { csrfToken: string; initialPatientId?: string; onManageAssignments?: () => void; onViewAssessments?: (patientId: string) => void; onCreateAssessment?: (patientId: string) => void; onOpenAssessment?: (patientId: string, assessmentId: string) => void; onViewReports?: (patientId: string) => void; onCreateReport?: (patientId: string) => void; onOpenReport?: (patientId: string, reportId: string) => void; onViewExercisePlans?: (patientId: string) => void; onCreateExercisePlan?: (patientId: string) => void; onOpenExercisePlan?: (patientId: string, planId: string) => void }) {
  const [mode, setMode] = useState<Mode>(initialPatientId ? 'detail' : 'list');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('ALL');
  const [page, setPage] = useState(1);
  const [pageData, setPageData] = useState<PatientPage | null>(null);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [reloadList, setReloadList] = useState(0);
  const [selectedId, setSelectedId] = useState(initialPatientId);
  const [patient, setPatient] = useState<PatientDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [notice, setNotice] = useState('');
  const [deactivateOpen, setDeactivateOpen] = useState(false);
  const [deactivateBusy, setDeactivateBusy] = useState(false);
  const [deactivateError, setDeactivateError] = useState('');
  const [invitationBusy, setInvitationBusy] = useState(false);
  const [invitationError, setInvitationError] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let active = true;
    setListLoading(true);
    setListError('');
    getPatients({ search: debouncedSearch, status, page, pageSize: 10 })
      .then((result) => { if (active) setPageData(result); })
      .catch((error: unknown) => { if (active) setListError(error instanceof Error ? error.message : 'Unable to load patients.'); })
      .finally(() => { if (active) setListLoading(false); });
    return () => { active = false; };
  }, [debouncedSearch, status, page, reloadList]);

  useEffect(() => {
    if (!selectedId || (mode !== 'detail' && mode !== 'edit')) return;
    let active = true;
    setDetailLoading(true);
    setDetailError('');
    getPatient(selectedId)
      .then(({ patient: result }) => { if (active) setPatient(result); })
      .catch((error: unknown) => { if (active) setDetailError(error instanceof Error ? error.message : 'Unable to load patient details.'); })
      .finally(() => { if (active) setDetailLoading(false); });
    return () => { active = false; };
  }, [selectedId, mode]);

  const visiblePage = useMemo(() => pageData?.totalPages ?? 0, [pageData]);

  function openPatient(id: string) {
    setSelectedId(id);
    setMode('detail');
    setNotice('');
  }

  function refreshList() { setReloadList((value) => value + 1); }

  async function handleSave(input: PatientInput) {
    if (mode === 'create') {
      const result = await createPatient(input, csrfToken);
      setNotice(result.invitationSent
        ? `${result.patient.displayName} was added and an invitation email was sent.`
        : `${result.patient.displayName} was added, but the invitation email could not be sent. Resend it from the patient profile.`);
      setMode('list');
      setPage(1);
      refreshList();
      return;
    }
    if (!selectedId) return;
    await updatePatient(selectedId, input, csrfToken);
    const { patient: updated } = await getPatient(selectedId);
    setPatient(updated);
    setMode('detail');
    setNotice('Patient details saved.');
    refreshList();
  }

  async function handleDeactivate() {
    if (!selectedId) return;
    setDeactivateBusy(true);
    setDeactivateError('');
    try {
      await deactivatePatient(selectedId, csrfToken);
      const { patient: updated } = await getPatient(selectedId);
      setPatient(updated);
      setDeactivateOpen(false);
      setNotice('Patient account deactivated. The record and history were retained.');
      refreshList();
    } catch (error) {
      setDeactivateError(error instanceof Error ? error.message : 'Unable to deactivate patient.');
    } finally { setDeactivateBusy(false); }
  }

  async function handleResendInvitation() {
    if (!selectedId) return;
    setInvitationBusy(true); setInvitationError('');
    try {
      await resendPatientInvitation(selectedId, csrfToken);
      setNotice('A new invitation email was sent. Any previous invitation link is now invalid.');
    } catch (caught) {
      setInvitationError(caught instanceof Error ? caught.message : 'The invitation email could not be sent.');
    } finally { setInvitationBusy(false); }
  }

  if (mode === 'create' || mode === 'edit') {
    if (mode === 'edit' && detailLoading) return <LoadingView label="Loading patient for editing…" />;
    if (mode === 'edit' && (!patient || detailError)) return <ErrorView message={detailError || 'Patient not found.'} onRetry={() => setMode('detail')} />;
    return <PatientForm
      mode={mode}
      initial={mode === 'edit' && patient ? toFormValue(patient) : emptyPatient}
      onCancel={() => setMode(mode === 'edit' ? 'detail' : 'list')}
      onSave={handleSave}
    />;
  }

  if (mode === 'detail') {
    if (detailLoading) return <LoadingView label="Loading patient details…" />;
    if (!patient || detailError) return <ErrorView message={detailError || 'Patient not found.'} onRetry={() => setMode('list')} />;
    return <PatientDetails
      patient={patient}
      notice={notice}
      invitationBusy={invitationBusy}
      invitationError={invitationError}
      onResendInvitation={handleResendInvitation}
      onBack={() => { setMode('list'); setNotice(''); }}
      onEdit={() => setMode('edit')}
      onDeactivate={() => { setDeactivateError(''); setDeactivateOpen(true); }}
      onManageAssignments={onManageAssignments}
      onViewAssessments={onViewAssessments}
      onCreateAssessment={onCreateAssessment}
      onOpenAssessment={onOpenAssessment}
      onViewReports={onViewReports}
      onCreateReport={onCreateReport}
      onOpenReport={onOpenReport}
      onViewExercisePlans={onViewExercisePlans}
      onCreateExercisePlan={onCreateExercisePlan}
      onOpenExercisePlan={onOpenExercisePlan}
      deactivateOpen={deactivateOpen}
      deactivateBusy={deactivateBusy}
      deactivateError={deactivateError}
      onCancelDeactivate={() => setDeactivateOpen(false)}
      onConfirmDeactivate={() => void handleDeactivate()}
    />;
  }

  return <section className={styles.page} aria-labelledby="patients-heading">
    <header className={styles.pageHeader}>
      <div><p className={styles.eyebrow}>WORKSPACE / PATIENTS</p><h1 id="patients-heading">Patients</h1><p className={styles.pageIntro}>Manage patient accounts and profile information.</p></div>
      <button className={styles.primaryButton} type="button" onClick={() => { setNotice(''); setMode('create'); }}><Icon name="plus" size={19} />Add patient</button>
    </header>

    {notice && <p className={styles.notice} role="status"><Icon name="check" size={18} />{notice}<button type="button" aria-label="Dismiss message" onClick={() => setNotice('')}><Icon name="close" size={16} /></button></p>}

    <section className={styles.listPanel} aria-label="Patient directory">
      <div className={styles.listToolbar}>
        <label className={styles.searchField}>
          <Icon name="search" size={20} />
          <span className={styles.srOnly}>Search patients</span>
          <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search by name, email, or phone" />
          {search && <button type="button" aria-label="Clear search" onClick={() => setSearch('')}><Icon name="close" size={17} /></button>}
        </label>
        <label className={styles.statusSelect}><Icon name="filter" size={18} /><span className={styles.srOnly}>Filter by status</span>
          <select value={status} onChange={(event) => { setStatus(event.target.value as StatusFilter); setPage(1); }}>
            {(Object.keys(statusLabels) as StatusFilter[]).map((value) => <option key={value} value={value}>{statusLabels[value]}</option>)}
          </select>
        </label>
        <button className={styles.refreshButton} type="button" aria-label="Refresh patient list" title="Refresh" onClick={refreshList}><Icon name="refresh" size={19} /></button>
      </div>

      {listError ? <ErrorView message={listError} onRetry={refreshList} compact /> : listLoading && !pageData ? <LoadingView label="Loading patients…" /> : pageData?.items.length ? <>
        <div className={styles.tableWrap}>
          <table className={styles.patientTable}>
            <thead><tr><th scope="col">Patient</th><th scope="col">Phone</th><th scope="col">Status</th><th scope="col">Added</th><th scope="col"><span className={styles.srOnly}>Actions</span></th></tr></thead>
            <tbody>{pageData.items.map((item) => <tr key={item.id}>
              <td><button className={styles.patientIdentity} type="button" onClick={() => openPatient(item.id)}><span className={styles.avatar}>{initials(item.displayName)}</span><span><strong>{item.displayName}</strong><small>{item.email}</small></span></button></td>
              <td className={styles.phoneCell}>{item.phone || '—'}</td>
              <td><StatusBadge status={item.status} /></td>
              <td className={styles.dateCell}>{formatDate(item.createdAt)}</td>
              <td><button className={styles.rowAction} type="button" onClick={() => openPatient(item.id)} aria-label={`View ${item.displayName}`}><Icon name="chevron" size={19} /></button></td>
            </tr>)}</tbody>
          </table>
        </div>
        <div className={styles.pagination}>
          <span>{pageData.total === 0 ? 'No patients' : `Showing ${(page - 1) * pageData.pageSize + 1}–${Math.min(page * pageData.pageSize, pageData.total)} of ${pageData.total}`}</span>
          <div><button type="button" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={page <= 1 || listLoading}>Previous</button><span>Page {page} of {visiblePage}</span><button type="button" onClick={() => setPage((value) => value + 1)} disabled={page >= visiblePage || listLoading}>Next</button></div>
        </div>
      </> : listLoading ? <LoadingView label="Loading patients…" /> : <EmptyPatients search={Boolean(debouncedSearch || status !== 'ALL')} onAdd={() => setMode('create')} />}
    </section>
  </section>;
}

function StatusBadge({ status }: { status: PatientListItem['status'] }) {
  return <span className={styles.statusBadge} data-status={status}>{statusLabels[status]}</span>;
}

function EmptyPatients({ search, onAdd }: { search: boolean; onAdd: () => void }) {
  return <div className={styles.emptyState}>
    <span className={styles.emptyIcon}><Icon name={search ? 'search' : 'patients'} size={24} /></span>
    <h2>{search ? 'No matching patients' : 'No patients yet'}</h2>
    <p>{search ? 'Try another name, email, phone number, or status filter.' : 'Patient records will appear here after you add the first patient.'}</p>
    {!search && <button className={styles.secondaryButton} type="button" onClick={onAdd}><Icon name="plus" size={17} />Add patient</button>}
  </div>;
}

function LoadingView({ label }: { label: string }) {
  return <div className={styles.stateView} role="status"><span className={styles.spinner} /><p>{label}</p></div>;
}

function ErrorView({ message, onRetry, compact = false }: { message: string; onRetry: () => void; compact?: boolean }) {
  return <div className={`${styles.errorState} ${compact ? styles.compactError : ''}`} role="alert"><span className={styles.errorMark}>!</span><div><strong>Something went wrong</strong><p>{message}</p><button className={styles.secondaryButton} type="button" onClick={onRetry}><Icon name="refresh" size={16} />Try again</button></div></div>;
}

function PatientForm({ mode, initial, onCancel, onSave }: { mode: 'create' | 'edit'; initial: PatientInput; onCancel: () => void; onSave: (input: PatientInput) => Promise<void> }) {
  const [form, setForm] = useState<PatientInput>(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  function update<K extends keyof PatientInput>(key: K, value: PatientInput[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setFieldErrors((current) => ({ ...current, [key]: '' }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(''); setFieldErrors({});
    const normalized = { ...form, displayName: form.displayName.trim(), email: form.email.trim().toLowerCase() };
    const errors: Record<string, string> = {};
    if (!normalized.displayName || normalized.displayName.length > 160) errors.displayName = 'Enter a name of up to 160 characters.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized.email) || normalized.email.length > 191) errors.email = 'Enter a valid email address.';
    if (Object.keys(errors).length) { setFieldErrors(errors); return; }
    setSaving(true);
    try { await onSave(normalized); }
    catch (caught) {
      if (caught instanceof ApiError && caught.fields) setFieldErrors(caught.fields);
      setError(caught instanceof Error ? caught.message : 'Unable to save patient details.');
    } finally { setSaving(false); }
  }

  return <section className={styles.page} aria-labelledby="patient-form-title">
    <div className={styles.subHeader}><button className={styles.backButton} type="button" onClick={onCancel}><Icon name="back" size={18} />Back to patients</button><span className={styles.eyebrow}>PATIENT MANAGEMENT</span></div>
    <div className={styles.formHeading}><div><h1 id="patient-form-title">{mode === 'create' ? 'Add patient' : 'Edit patient'}</h1><p>{mode === 'create' ? 'Create a patient account and complete their profile.' : 'Update patient contact and profile information.'}</p></div></div>
    <form className={styles.formCard} onSubmit={submit} noValidate>
      {error && <p className={styles.formError} role="alert">{error}</p>}
      <section className={styles.formSection}>
        <div className={styles.formSectionHeading}><span className={styles.sectionIcon}><Icon name="user" size={19} /></span><div><h2>Basic information</h2><p>Patient account and primary contact</p></div></div>
        <div className={styles.formGrid}>
          <TextField label="Full name" required value={form.displayName} onChange={(value) => update('displayName', value)} error={fieldErrors.displayName} maxLength={160} autoComplete="name" />
          <TextField label="Email address" required type="email" value={form.email} onChange={(value) => update('email', value)} error={fieldErrors.email} maxLength={191} autoComplete="email" />
          <TextField label="Phone number" type="tel" value={form.phone ?? ''} onChange={(value) => update('phone', value || null)} error={fieldErrors.phone} maxLength={32} autoComplete="tel" />
          <TextField label="Preferred name" value={form.preferredName ?? ''} onChange={(value) => update('preferredName', value || null)} error={fieldErrors.preferredName} maxLength={120} />
          <TextField label="Date of birth" type="date" value={form.dateOfBirth ?? ''} onChange={(value) => update('dateOfBirth', value || null)} error={fieldErrors.dateOfBirth} />
          <TextField label="Gender" value={form.gender ?? ''} onChange={(value) => update('gender', value || null)} error={fieldErrors.gender} maxLength={80} />
        </div>
      </section>
      <section className={styles.formSection}>
        <div className={styles.formSectionHeading}><span className={styles.sectionIcon}><Icon name="location" size={19} /></span><div><h2>Address</h2><p>Optional patient location details</p></div></div>
        <div className={styles.formGrid}>
          <TextField label="Address line 1" value={form.addressLine1 ?? ''} onChange={(value) => update('addressLine1', value || null)} error={fieldErrors.addressLine1} maxLength={191} />
          <TextField label="Address line 2" value={form.addressLine2 ?? ''} onChange={(value) => update('addressLine2', value || null)} error={fieldErrors.addressLine2} maxLength={191} />
          <TextField label="City" value={form.city ?? ''} onChange={(value) => update('city', value || null)} error={fieldErrors.city} maxLength={120} />
        </div>
      </section>
      <section className={styles.formSection}>
        <div className={styles.formSectionHeading}><span className={styles.sectionIcon}><Icon name="phone" size={19} /></span><div><h2>Emergency contact</h2><p>Optional contact in case of emergency</p></div></div>
        <div className={styles.formGrid}>
          <TextField label="Contact name" value={form.emergencyContactName ?? ''} onChange={(value) => update('emergencyContactName', value || null)} error={fieldErrors.emergencyContactName} maxLength={160} />
          <TextField label="Contact phone" type="tel" value={form.emergencyContactPhone ?? ''} onChange={(value) => update('emergencyContactPhone', value || null)} error={fieldErrors.emergencyContactPhone} maxLength={32} />
        </div>
      </section>
      {mode === 'create' && <p className={styles.inviteNote}><Icon name="shield" size={18} />New patient accounts start as invited. Sign-in credentials are not set by this form.</p>}
      <footer className={styles.formFooter}><button className={styles.secondaryButton} type="button" onClick={onCancel} disabled={saving}>Cancel</button><button className={styles.primaryButton} type="submit" disabled={saving}>{saving ? 'Saving…' : mode === 'create' ? 'Create patient' : 'Save changes'}</button></footer>
    </form>
  </section>;
}

function TextField({ label, value, onChange, type = 'text', required = false, error, maxLength, autoComplete }: {
  label: string; value: string; onChange: (value: string) => void; type?: string; required?: boolean; error?: string; maxLength?: number; autoComplete?: string;
}) {
  const id = useMemo(() => `patient-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, [label]);
  return <label className={styles.field} htmlFor={id}><span>{label}{required && <b aria-hidden="true"> *</b>}</span><input id={id} type={type} value={value} onChange={(event) => onChange(event.target.value)} required={required} maxLength={maxLength} autoComplete={autoComplete} aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined} />{error && <small className={styles.fieldError} id={`${id}-error`}>{error}</small>}</label>;
}

function PatientDetails({ patient, notice, invitationBusy, invitationError, onResendInvitation, onBack, onEdit, onDeactivate, onManageAssignments, onViewAssessments, onCreateAssessment, onOpenAssessment, onViewReports, onCreateReport, onOpenReport, onViewExercisePlans, onCreateExercisePlan, onOpenExercisePlan, deactivateOpen, deactivateBusy, deactivateError, onCancelDeactivate, onConfirmDeactivate }: {
  patient: PatientDetail; notice: string; onBack: () => void; onEdit: () => void; onDeactivate: () => void;
  onManageAssignments?: () => void;
  onViewAssessments?: (patientId: string) => void; onCreateAssessment?: (patientId: string) => void; onOpenAssessment?: (patientId: string, assessmentId: string) => void;
  onViewReports?: (patientId: string) => void; onCreateReport?: (patientId: string) => void; onOpenReport?: (patientId: string, reportId: string) => void;
  onViewExercisePlans?: (patientId: string) => void; onCreateExercisePlan?: (patientId: string) => void; onOpenExercisePlan?: (patientId: string, planId: string) => void;
  invitationBusy: boolean; invitationError: string; onResendInvitation: () => void;
  deactivateOpen: boolean; deactivateBusy: boolean; deactivateError: string; onCancelDeactivate: () => void; onConfirmDeactivate: () => void;
}) {
  const profile = patient.patientProfile;
  const address = [profile?.addressLine1, profile?.addressLine2, profile?.city].filter(Boolean).join(', ');
  return <section className={styles.page} aria-labelledby="patient-detail-title">
    <div className={styles.detailTop}><button className={styles.backButton} type="button" onClick={onBack}><Icon name="back" size={18} />Patients</button><div className={styles.detailActions}>{patient.status === 'INVITED' && <button className={styles.secondaryButton} type="button" onClick={onResendInvitation} disabled={invitationBusy}>{invitationBusy ? 'Sending…' : 'Resend invitation'}</button>}{patient.status !== 'DEACTIVATED' && <button className={styles.dangerButton} type="button" onClick={onDeactivate}><Icon name="archive" size={17} />Deactivate</button>}<button className={styles.primaryButton} type="button" onClick={onEdit} disabled={patient.status === 'DEACTIVATED'}><Icon name="edit" size={17} />Edit patient</button></div></div>
    {notice && <p className={styles.notice} role="status"><Icon name="check" size={18} />{notice}</p>}
    {invitationError && <p className={styles.formError} role="alert">{invitationError}</p>}
    <header className={styles.detailHeading}><span className={styles.largeAvatar}>{initials(patient.displayName)}</span><div><p className={styles.eyebrow}>PATIENT PROFILE</p><h1 id="patient-detail-title">{patient.displayName}</h1><p>{patient.email}</p></div><StatusBadge status={patient.status} /></header>
    {patient.status === 'INVITED' && <p className={styles.inviteNote}><Icon name="shield" size={18} />This account is invited and does not have sign-in credentials yet.</p>}
    <div className={styles.detailGrid}>
      <section className={styles.detailCard}>
        <div className={styles.detailCardHeader}><span className={styles.sectionIcon}><Icon name="user" size={19} /></span><div><h2>Patient overview</h2><p>Account and profile details</p></div></div>
        <InfoRow label="Account status"><StatusBadge status={patient.status} /></InfoRow>
        <InfoRow label="Preferred name">{profile?.preferredName || '—'}</InfoRow>
        <InfoRow label="Date of birth">{formatDateOnly(profile?.dateOfBirth)}</InfoRow>
        <InfoRow label="Gender">{profile?.gender || '—'}</InfoRow>
        <InfoRow label="Patient since">{formatDate(patient.createdAt)}</InfoRow>
        {patient.deactivatedAt && <InfoRow label="Deactivated">{formatDate(patient.deactivatedAt)}</InfoRow>}
      </section>
      <section className={styles.detailCard}>
        <div className={styles.detailCardHeader}><span className={styles.sectionIcon}><Icon name="phone" size={19} /></span><div><h2>Contact information</h2><p>Patient and emergency contact</p></div></div>
        <InfoRow label="Email"><span className={styles.iconValue}><Icon name="mail" size={16} />{patient.email}</span></InfoRow>
        <InfoRow label="Phone"><span className={styles.iconValue}><Icon name="phone" size={16} />{patient.phone || '—'}</span></InfoRow>
        <InfoRow label="Address"><span className={styles.addressValue}>{address || '—'}</span></InfoRow>
        <InfoRow label="Emergency contact">{profile?.emergencyContactName || '—'}</InfoRow>
        <InfoRow label="Emergency phone">{profile?.emergencyContactPhone || '—'}</InfoRow>
      </section>
      <section className={`${styles.detailCard} ${styles.consultantCard}`}>
        <div className={styles.detailCardHeader}><span className={styles.sectionIcon}><Icon name="exercise" size={19} /></span><div><h2>Exercise plans</h2><p>Plan history for this patient</p></div><span className={styles.assignmentCount}>{patient.exercisePlansForPatient.length}</span>{onViewExercisePlans && <button type="button" className={styles.secondaryButton} onClick={() => onViewExercisePlans(patient.id)}>View all</button>}{patient.status === 'ACTIVE' && onCreateExercisePlan && <button type="button" className={styles.primaryButton} onClick={() => onCreateExercisePlan(patient.id)}><Icon name="plus" size={16}/>New plan</button>}</div>
        {patient.exercisePlansForPatient.length ? <div className={styles.consultantList}>{patient.exercisePlansForPatient.map((exercisePlan) => <button type="button" className={assessmentStyles.assessmentPatientRow} key={exercisePlan.id} onClick={() => onOpenExercisePlan?.(patient.id, exercisePlan.id)}><span><strong>{exercisePlan.title}</strong><small>{formatDate(exercisePlan.startsOn)}{exercisePlan.endsOn ? `–${formatDate(exercisePlan.endsOn)}` : ''} · {exercisePlan.status.toLowerCase()} · {exercisePlan._count.exercises} exercises</small></span><Icon name="chevron" size={17}/></button>)}</div> : <div className={styles.noAssignments}><Icon name="exercise" size={21} /><span>No exercise plans recorded yet.</span></div>}
      </section>
      <section className={`${styles.detailCard} ${styles.consultantCard}`}>
        <div className={styles.detailCardHeader}><span className={styles.sectionIcon}><Icon name="consultants" size={19} /></span><div><h2>Assigned consultants</h2><p>Current care team assignments</p></div><span className={styles.assignmentCount}>{patient.assignmentsAsPatient.length}</span>{onManageAssignments && <button type="button" className={styles.secondaryButton} onClick={onManageAssignments}>Manage</button>}</div>
        {patient.assignmentsAsPatient.length ? <div className={styles.consultantList}>{patient.assignmentsAsPatient.map((assignment) => <div className={styles.consultantRow} key={assignment.id}><span className={styles.avatar}>{initials(assignment.consultant.displayName)}</span><span><strong>{assignment.consultant.displayName}</strong><small>{[assignment.consultant.consultantProfile?.professionalTitle, assignment.consultant.consultantProfile?.specialty].filter(Boolean).join(' · ') || assignment.consultant.email}</small></span><small className={styles.assignmentDate}>Assigned {formatDate(assignment.assignedAt)}</small></div>)}</div> : <div className={styles.noAssignments}><Icon name="consultants" size={21} /><span>No active consultant assignments.</span></div>}
      </section>
      <section className={`${styles.detailCard} ${styles.consultantCard}`}>
        <div className={styles.detailCardHeader}><span className={styles.sectionIcon}><Icon name="reports" size={19} /></span><div><h2>Progress reports</h2><p>Recent report history for this patient</p></div><span className={styles.assignmentCount}>{patient.progressReportsForPatient.length}</span>{onViewReports && <button type="button" className={styles.secondaryButton} onClick={() => onViewReports(patient.id)}>View all</button>}{patient.status === 'ACTIVE' && onCreateReport && <button type="button" className={styles.primaryButton} onClick={() => onCreateReport(patient.id)}><Icon name="plus" size={16}/>New report</button>}</div>
        {patient.progressReportsForPatient.length ? <div className={styles.consultantList}>{patient.progressReportsForPatient.map((report) => <button type="button" className={assessmentStyles.assessmentPatientRow} key={report.id} onClick={() => onOpenReport?.(patient.id, report.id)}><span><strong>{report.title}</strong><small>Created {formatDate(report.createdAt)} · {report.status.toLowerCase()}{report.reportingPeriodStart || report.reportingPeriodEnd ? ` · Period ${formatDate(report.reportingPeriodStart)}–${formatDate(report.reportingPeriodEnd)}` : ''}</small></span><Icon name="chevron" size={17}/></button>)}</div> : <div className={styles.noAssignments}><Icon name="reports" size={21} /><span>No progress reports recorded yet.</span></div>}
      </section>
      <section className={`${styles.detailCard} ${styles.consultantCard}`}>
        <div className={styles.detailCardHeader}><span className={styles.sectionIcon}><Icon name="assessments" size={19} /></span><div><h2>Clinical assessments</h2><p>Recent assessment history for this patient</p></div><span className={styles.assignmentCount}>{patient.assessmentsForPatient.length}</span>{onViewAssessments && <button type="button" className={styles.secondaryButton} onClick={() => onViewAssessments(patient.id)}>View all</button>}{patient.status === 'ACTIVE' && onCreateAssessment && <button type="button" className={styles.primaryButton} onClick={() => onCreateAssessment(patient.id)}><Icon name="plus" size={16}/>New assessment</button>}</div>
        {patient.assessmentsForPatient.length ? <div className={styles.consultantList}>{patient.assessmentsForPatient.map((assessment) => <button type="button" className={assessmentStyles.assessmentPatientRow} key={assessment.id} onClick={() => onOpenAssessment?.(patient.id, assessment.id)}><span><strong>{assessment.title}</strong><small>{formatDate(assessment.assessmentDate)} · {assessment.status.toLowerCase()}{assessment.painScore === null ? '' : ` · Pain ${assessment.painScore}/10`}</small></span><Icon name="chevron" size={17}/></button>)}</div> : <div className={styles.noAssignments}><Icon name="assessments" size={21} /><span>No assessments recorded yet.</span></div>}
      </section>
    </div>
    {deactivateOpen && <div className={styles.dialogBackdrop} onMouseDown={(event) => { if (event.target === event.currentTarget && !deactivateBusy) onCancelDeactivate(); }}>
      <section className={styles.confirmDialog} role="alertdialog" aria-modal="true" aria-labelledby="deactivate-title" aria-describedby="deactivate-description" tabIndex={-1}>
        <span className={styles.dialogIcon}><Icon name="archive" size={21} /></span><h2 id="deactivate-title">Deactivate patient account?</h2>
        <p id="deactivate-description">{patient.displayName} will no longer be able to sign in. The patient record, assignments, and clinical history will be retained.</p>
        {deactivateError && <p className={styles.formError} role="alert">{deactivateError}</p>}
        <div className={styles.dialogActions}><button type="button" className={styles.secondaryButton} onClick={onCancelDeactivate} disabled={deactivateBusy}>Cancel</button><button type="button" className={styles.dangerButton} onClick={onConfirmDeactivate} disabled={deactivateBusy}>{deactivateBusy ? 'Deactivating…' : 'Deactivate account'}</button></div>
      </section>
    </div>}
  </section>;
}

function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return <div className={styles.infoRow}><span>{label}</span><strong>{children}</strong></div>;
}
