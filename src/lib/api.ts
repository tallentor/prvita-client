export interface SafeUser {
  id: string;
  email: string;
  role: 'PHYSIOTHERAPIST' | 'CONSULTANT' | 'PATIENT';
  status: 'ACTIVE' | 'INVITED' | 'SUSPENDED' | 'DEACTIVATED';
  displayName: string;
}

export interface AuthResponse { user: SafeUser; csrfToken: string }
export interface HealthStatus { status: 'ok' | 'unavailable'; service?: string; timestamp?: string }

export class ApiError extends Error {
  constructor(message: string, public readonly status: number, public readonly fields?: Record<string, string>) { super(message); }
}

const configuredApiBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim();
const apiBaseUrl = (configuredApiBaseUrl || (import.meta.env.PROD ? 'https://api.prvita.com' : '')).replace(/\/+$/, '');

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (!headers.has('Accept')) headers.set('Accept', 'application/json');
  const response = await fetch(`${apiBaseUrl}${path}`, { ...init, credentials: 'include', headers });
  if (!response.ok) {
    const data = await response.json().catch(() => ({})) as { error?: string; fields?: Record<string, string> };
    throw new ApiError(data.error ?? 'The request could not be completed', response.status, data.fields);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export const getMe = () => apiRequest<AuthResponse>('/api/auth/me');
export interface DashboardOverview {
  metrics: { totalPatients: number; activeConsultants: number; activeAssignments: number; pendingReviews: number };
  recentPatients: Array<{ id: string; displayName: string; email: string; status: AccountStatus; careTeam: string | null; lastActivityAt: string }>;
  recentActivity: Array<{ id: string; action: string; occurredAt: string; actor: { displayName: string } | null; subjectPatient: { displayName: string } | null }>;
}
export const getDashboardOverview = () => apiRequest<DashboardOverview>('/api/dashboard/overview');
export type NoteSections = { subjective: string; objective: string; clinicalObservations: string; treatmentPerformed: string; patientResponse: string; additionalNotes: string };
export interface ClinicalNoteInput extends NoteSections { patientId: string; sessionDate: string; title: string | null; category: string | null }
export interface ClinicalNoteItem {
  id: string; patientId: string; authorId: string; title: string | null; body: string; category: string | null;
  sessionDate: string; status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'; createdAt: string; updatedAt: string;
  sections: NoteSections; patient: Pick<PatientListItem, 'id' | 'displayName' | 'email' | 'status'>;
  author: { id: string; displayName: string; email: string };
}
export interface ClinicalNotePage { items: ClinicalNoteItem[]; total: number; page: number; pageSize: number; totalPages: number }
export const getClinicalNotePatients = () => apiRequest<{ patients: Array<Pick<PatientListItem, 'id' | 'displayName' | 'email' | 'status'>> }>('/api/clinical-notes/patients');
export const getClinicalNotes = (filters: { search?: string; patientId?: string; from?: string; to?: string; page?: number; pageSize?: number }) => {
  const query = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => { if (value !== undefined && value !== '') query.set(key, String(value)); });
  return apiRequest<ClinicalNotePage>(`/api/clinical-notes?${query}`);
};
export const getClinicalNote = (id: string) => apiRequest<{ note: ClinicalNoteItem }>(`/api/clinical-notes/${encodeURIComponent(id)}`);
export const createClinicalNote = (input: ClinicalNoteInput, csrfToken: string) => apiRequest<{ note: ClinicalNoteItem }>('/api/clinical-notes', withCsrf(csrfToken, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) }));
export const updateClinicalNote = (id: string, input: Omit<ClinicalNoteInput, 'patientId'>, csrfToken: string) => apiRequest<{ note: ClinicalNoteItem }>(`/api/clinical-notes/${encodeURIComponent(id)}`, withCsrf(csrfToken, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) }));
export type OutcomeMeasureKey = 'VAS_NRS' | 'ODI' | 'NDI' | 'LEFS' | 'DASH';
export interface OutcomeMeasureInput { patientId: string; instrument: OutcomeMeasureKey; assessmentDate: string; answers: Array<number | null>; notes: string | null }
export interface OutcomeMeasureItem {
  id: string; patientId: string; authorId: string; instrument: OutcomeMeasureKey; instrumentVersion: string | null;
  score: string | number; maximumScore: string | number | null; scoreUnit: string | null; scoreDetails: unknown; notes: string | null;
  measuredAt: string; createdAt: string; updatedAt: string;
  patient: Pick<PatientListItem, 'id' | 'displayName' | 'email' | 'status'>;
  author: { id: string; displayName: string; email: string };
}
export interface OutcomeMeasurePage { items: OutcomeMeasureItem[]; total: number; page: number; pageSize: number; totalPages: number }
export interface OutcomeHistoryPoint { id: string; instrument: OutcomeMeasureKey; instrumentVersion: string | null; score: string | number; maximumScore: string | number | null; scoreUnit: string | null; measuredAt: string; scoreDetails: unknown }
export const getOutcomePatients = () => apiRequest<{ patients: Array<Pick<PatientListItem, 'id' | 'displayName' | 'email' | 'status'>> }>('/api/outcome-measures/patients');
export const getOutcomeMeasures = (filters: { search?: string; patientId?: string; instrument?: string; from?: string; to?: string; page?: number; pageSize?: number }) => {
  const query = new URLSearchParams(); Object.entries(filters).forEach(([key, value]) => { if (value !== undefined && value !== '') query.set(key, String(value)); });
  return apiRequest<OutcomeMeasurePage>(`/api/outcome-measures?${query}`);
};
export const getOutcomeMeasure = (id: string) => apiRequest<{ assessment: OutcomeMeasureItem; history: OutcomeHistoryPoint[] }>(`/api/outcome-measures/${encodeURIComponent(id)}`);
export const createOutcomeMeasure = (input: OutcomeMeasureInput, csrfToken: string) => apiRequest<{ assessment: OutcomeMeasureItem }>('/api/outcome-measures', withCsrf(csrfToken, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) }));
export const updateOutcomeMeasure = (id: string, input: Omit<OutcomeMeasureInput, 'patientId'>, csrfToken: string) => apiRequest<{ assessment: OutcomeMeasureItem }>(`/api/outcome-measures/${encodeURIComponent(id)}`, withCsrf(csrfToken, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) }));
export const verifyEmail = (token: string) => apiRequest<{ verified: true }>('/api/auth/verify-email', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) });
export const resendVerification = (email: string) => apiRequest<{ message: string }>('/api/auth/resend-verification', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) });
export const login = (email: string, password: string) => apiRequest<AuthResponse>('/api/auth/login', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }),
});
export const logout = (csrfToken: string) => apiRequest<void>('/api/auth/logout', {
  method: 'POST', headers: { 'X-CSRF-Token': csrfToken },
});
export const validateInvitation = (token: string) => apiRequest<{ valid: true; expiresAt: string }>('/api/auth/validate-invitation', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }),
});
export const acceptInvitation = (token: string, password: string, confirmPassword: string) => apiRequest<{ message: string }>('/api/auth/accept-invitation', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, password, confirmPassword }),
});
export const getHealth = () => apiRequest<HealthStatus>('/api/health');

export type ExercisePlanStatus = 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'COMPLETED' | 'PUBLISHED' | 'ARCHIVED';
export interface ExerciseInput { id?: string; name: string; description: string | null; instructions: string; sets: number | null; repetitions: string | null; durationSeconds: number | null; holdSeconds: number | null; restSeconds: number | null; frequencyDescription: string; frequencyPerWeek: number | null; precautions: string | null; position?: number }
export interface ExercisePlanInput { patientId?: string; title: string; description: string | null; instructions?: string | null; startsOn: string | null; endsOn: string | null; status?: ExercisePlanStatus; exercises: ExerciseInput[] }
export interface ExercisePlan { id: string; patientId: string; title: string; description: string | null; instructions: string | null; status: ExercisePlanStatus; startsOn: string | null; endsOn: string | null; publishedAt: string | null; createdAt: string; updatedAt: string; patient: Pick<PatientListItem,'id'|'displayName'|'email'|'status'>; exercises: Array<ExerciseInput & {id:string; createdAt:string; updatedAt:string}>; _count?: { exercises:number } }
export interface ExercisePlanPage { items: ExercisePlan[]; total: number; page: number; pageSize: number; totalPages: number }
export const getExercisePlanPatients = () => apiRequest<{patients:Array<Pick<PatientListItem,'id'|'displayName'|'email'|'status'>>}>('/api/exercise-plans/patients');
export const getExercisePlans = (filters: {search?:string;patientId?:string;status?:string;from?:string;to?:string;page?:number;pageSize?:number}) => { const query=new URLSearchParams(); Object.entries(filters).forEach(([key,value])=>{if(value!==undefined&&value!=='')query.set(key,String(value));}); return apiRequest<ExercisePlanPage>(`/api/exercise-plans?${query}`); };
export const getExercisePlan = (id:string) => apiRequest<{plan:ExercisePlan;history:Array<{id:string;action:string;details:unknown;occurredAt:string;actor:{displayName:string}|null}>}>(`/api/exercise-plans/${encodeURIComponent(id)}`);
export const createExercisePlan = (input:ExercisePlanInput,csrfToken:string) => apiRequest<{plan:ExercisePlan}>('/api/exercise-plans',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':csrfToken},body:JSON.stringify(input)});
export const updateExercisePlan = (id:string,input:Partial<ExercisePlanInput>,csrfToken:string) => apiRequest<{plan:ExercisePlan}>(`/api/exercise-plans/${encodeURIComponent(id)}`,{method:'PATCH',headers:{'Content-Type':'application/json','X-CSRF-Token':csrfToken},body:JSON.stringify(input)});

export interface PatientExerciseCheckIn {
  id: string; patientId: string; planId: string; exerciseId: string; completedAt: string;
  completedSets: number | null; completedRepetitions: number | null; painScore: number | null; patientComment: string | null;
  exercise: { id: string; name: string };
}
export interface PatientExercisePlan extends Omit<ExercisePlan, 'patient' | 'exercises'> {
  exercises: Array<ExerciseInput & { id: string; createdAt: string; updatedAt: string; checkIns: Array<Omit<PatientExerciseCheckIn, 'exercise'>> }>;
}
export interface PatientCheckInInput { exerciseId: string; completedSets: number | null; completedRepetitions: number | null; painScore: number | null; patientComment: string | null }
export interface PatientHistoryCheckIn extends PatientExerciseCheckIn { exercise: PatientExerciseCheckIn['exercise'] & { plan: { title: string } } }
export const getPatientExercisePlans = () => apiRequest<{ plans: PatientExercisePlan[] }>('/api/patient/exercise-plans');
export const getPatientCheckInHistory = () => apiRequest<{ checkIns: PatientHistoryCheckIn[] }>('/api/patient/check-ins');
export const createPatientCheckIn = (planId: string, input: PatientCheckInInput, csrfToken: string) => apiRequest<{ checkIn: PatientExerciseCheckIn }>(`/api/patient/exercise-plans/${encodeURIComponent(planId)}/check-ins`, withCsrf(csrfToken, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) }));

export type AccountStatus = SafeUser['status'];

export interface PatientListItem {
  id: string;
  displayName: string;
  email: string;
  phone: string | null;
  status: AccountStatus;
  createdAt: string;
  patientProfile: { preferredName: string | null } | null;
}

export interface PatientAssignment {
  id: string;
  assignedAt: string;
  consultant: {
    id: string;
    displayName: string;
    email: string;
    status: AccountStatus;
    consultantProfile: { professionalTitle: string | null; specialty: string | null } | null;
  };
}

export interface PatientDetail extends PatientListItem {
  updatedAt: string;
  deactivatedAt: string | null;
  patientProfile: {
    dateOfBirth: string | null;
    preferredName: string | null;
    gender: string | null;
    addressLine1: string | null;
    addressLine2: string | null;
    city: string | null;
    emergencyContactName: string | null;
    emergencyContactPhone: string | null;
    createdAt: string;
  } | null;
  assignmentsAsPatient: PatientAssignment[];
  assessmentsForPatient: Array<{ id: string; title: string; assessmentDate: string; status: 'DRAFT' | 'FINALIZED' | 'ARCHIVED'; painScore: number | null; updatedAt: string }>;
  progressReportsForPatient: Array<{ id: string; title: string; reportingPeriodStart: string | null; reportingPeriodEnd: string | null; status: 'DRAFT' | 'FINALIZED' | 'ARCHIVED'; createdAt: string; updatedAt: string }>;
  exercisePlansForPatient: Array<{ id: string; title: string; status: ExercisePlanStatus; startsOn: string | null; endsOn: string | null; createdAt: string; _count: { exercises: number } }>;
}

export interface PatientInput {
  displayName: string;
  email: string;
  phone: string | null;
  dateOfBirth: string | null;
  preferredName: string | null;
  gender: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
}

export interface PatientPage {
  items: PatientListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

const withCsrf = (csrfToken: string, init: RequestInit): RequestInit => {
  const headers = new Headers(init.headers);
  headers.set('X-CSRF-Token', csrfToken);
  return { ...init, headers };
};

export function getPatients(options: { search: string; status: string; page: number; pageSize: number }) {
  const query = new URLSearchParams({ search: options.search, status: options.status, page: String(options.page), pageSize: String(options.pageSize) });
  return apiRequest<PatientPage>(`/api/patients?${query.toString()}`);
}

export function getPatient(id: string) {
  return apiRequest<{ patient: PatientDetail }>(`/api/patients/${encodeURIComponent(id)}`);
}

export function createPatient(input: PatientInput, csrfToken: string) {
  return apiRequest<{ patient: PatientListItem; invitationSent: boolean }>('/api/patients', withCsrf(csrfToken, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input),
  }));
}

export function resendPatientInvitation(id: string, csrfToken: string) {
  return apiRequest<{ invitationSent: boolean }>(`/api/patients/${encodeURIComponent(id)}/invitation`, withCsrf(csrfToken, { method: 'POST' }));
}

export function updatePatient(id: string, input: Partial<PatientInput>, csrfToken: string) {
  return apiRequest<{ patient: PatientListItem }>(`/api/patients/${encodeURIComponent(id)}`, withCsrf(csrfToken, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input),
  }));
}

export function deactivatePatient(id: string, csrfToken: string) {
  return apiRequest<{ status: AccountStatus }>(`/api/patients/${encodeURIComponent(id)}/deactivate`, withCsrf(csrfToken, { method: 'POST' }));
}

export interface ConsultantInput { displayName: string; email: string; phone: string | null; professionalTitle: string | null; specialty: string | null; registrationNumber: string | null; organization: string | null; workPhone: string | null }
export interface ConsultantItem extends ConsultantInput { id: string; status: AccountStatus; createdAt: string; _count: { assignmentsAsConsultant: number }; consultantProfile: Omit<ConsultantInput, 'displayName' | 'email' | 'phone'> | null }
export interface ConsultantDetail extends ConsultantItem { updatedAt: string; deactivatedAt: string | null; assignmentsAsConsultant: Array<{ id: string; status: 'ACTIVE' | 'REVOKED'; assignedAt: string; revokedAt: string | null; patient: { id: string; displayName: string; email: string; status: AccountStatus } }> }
export interface ConsultantPage { items: ConsultantItem[]; total: number; page: number; pageSize: number; totalPages: number }
const consultantRequest = (id: string, action: string, csrf: string) => apiRequest<{ status: AccountStatus; invitationSent?: boolean }>(`/api/consultants/${encodeURIComponent(id)}/${action}`, withCsrf(csrf, { method: 'POST' }));
export function getConsultants(options: { search: string; status: string; page: number; pageSize: number }) { const query = new URLSearchParams({ search: options.search, status: options.status, page: String(options.page), pageSize: String(options.pageSize) }); return apiRequest<ConsultantPage>(`/api/consultants?${query}`); }
export const getConsultant = (id: string) => apiRequest<{ consultant: ConsultantDetail; assignmentCounts: { active: number; total: number } }>(`/api/consultants/${encodeURIComponent(id)}`);
export const createConsultant = (input: ConsultantInput, csrf: string) => apiRequest<{ consultant: ConsultantItem; invitationSent: boolean }>('/api/consultants', withCsrf(csrf, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) }));
export const updateConsultant = (id: string, input: Partial<ConsultantInput>, csrf: string) => apiRequest<{ consultant: ConsultantItem }>(`/api/consultants/${encodeURIComponent(id)}`, withCsrf(csrf, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) }));
export const deactivateConsultant = (id: string, csrf: string) => consultantRequest(id, 'deactivate', csrf);
export const reactivateConsultant = (id: string, csrf: string) => consultantRequest(id, 'reactivate', csrf);
export const resendConsultantInvitation = (id: string, csrf: string) => apiRequest<{ invitationSent: boolean }>(`/api/consultants/${encodeURIComponent(id)}/invitation`, withCsrf(csrf, { method: 'POST' }));

export interface AssignmentItem {
  id: string; status: 'ACTIVE' | 'REVOKED'; assignedAt: string; revokedAt: string | null;
  patient: { id: string; displayName: string; email: string; phone: string | null; status: AccountStatus };
  consultant: { id: string; displayName: string; email: string; phone: string | null; status: AccountStatus; consultantProfile: { professionalTitle: string | null; specialty: string | null } | null };
  assignedBy: { id: string; displayName: string; email: string };
}
export interface AssignmentPage { items: AssignmentItem[]; total: number; page: number; pageSize: number; totalPages: number }
export interface AssignmentOptions { patients: Array<{ id: string; displayName: string; email: string }>; consultants: Array<{ id: string; displayName: string; email: string; consultantProfile: { professionalTitle: string | null; specialty: string | null } | null }> }
const assignmentMutation = (path: string, csrf: string, body?: unknown) => apiRequest<{ assignment: AssignmentItem }>(path, withCsrf(csrf, { method: 'POST', ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) }));
export function getAssignments(options: { search: string; status: string; page: number; pageSize: number }) { const query = new URLSearchParams({ search: options.search, status: options.status, page: String(options.page), pageSize: String(options.pageSize) }); return apiRequest<AssignmentPage>(`/api/assignments?${query}`); }
export const getAssignmentOptions = () => apiRequest<AssignmentOptions>('/api/assignments/options');
export const createAssignment = (patientId: string, consultantId: string, csrf: string) => assignmentMutation('/api/assignments', csrf, { patientId, consultantId });
export const revokeAssignment = (id: string, csrf: string) => assignmentMutation(`/api/assignments/${encodeURIComponent(id)}/revoke`, csrf, {});
export const reactivateAssignment = (id: string, csrf: string) => assignmentMutation(`/api/assignments/${encodeURIComponent(id)}/reactivate`, csrf, {});
export const getAssignment = (id: string) => apiRequest<{ assignment: AssignmentItem; history: Array<{ id: string; action: string; occurredAt: string; actor: { id: string; displayName: string; email: string } | null; details: unknown }> }>(`/api/assignments/${encodeURIComponent(id)}`);

export type NotificationType = 'GENERAL' | 'EXERCISE_PLAN_PUBLISHED' | 'CLINICAL_UPDATE' | 'ASSIGNMENT_CHANGED' | 'ACCOUNT_UPDATE';
export interface NotificationItem { id: string; type: NotificationType; title: string; body: string | null; readAt: string | null; createdAt: string; resourceType: string | null; resourceId: string | null; patient: { id: string; displayName: string } | null }
export interface NotificationSummary { unreadCount: number; recent: NotificationItem[] }
export interface NotificationPage { items: NotificationItem[]; total: number; page: number; pageSize: number; totalPages: number; unreadCount: number }
export const getNotificationSummary = () => apiRequest<NotificationSummary>('/api/notifications/summary');
export function getNotifications(options: { search?: string; type?: string; status?: string; page?: number; pageSize?: number }) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(options)) if (value !== undefined && value !== '') query.set(key, String(value));
  return apiRequest<NotificationPage>(`/api/notifications?${query}`);
}
export const markNotificationRead = (id: string, read: boolean, csrf: string) => apiRequest<{ unreadCount: number }>(`/api/notifications/${encodeURIComponent(id)}/${read ? 'read' : 'unread'}`, withCsrf(csrf, { method: 'PATCH' }));
export const markAllNotificationsRead = (csrf: string) => apiRequest<{ updated: number; unreadCount: number }>('/api/notifications/read-all', withCsrf(csrf, { method: 'POST' }));

export interface ConsultantDashboardData {
  metrics: { totalAssignedPatients: number; activeAssignedPatients: number; recentClinicalUpdates: number; unreadNotifications: number };
  patients: Array<{ id: string; displayName: string; email: string; status: AccountStatus; assignmentId: string; assignedAt: string; latestClinicalUpdate: { type: string; date: string } | null }>;
  patientTotal: number; page: number; pageSize: number; totalPages: number;
  recentUpdates: Array<{ id: string; patientId: string; patientName: string; type: string; summary: string; occurredAt: string }>;
}
export function getConsultantDashboard(options: { search?: string; page?: number; pageSize?: number } = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(options)) if (value !== undefined && value !== '') query.set(key, String(value));
  return apiRequest<ConsultantDashboardData>(`/api/consultant-dashboard?${query}`);
}
export type ConsultantPatientDetail = { patient: { id: string; displayName: string; email: string; status: AccountStatus }; assignmentId: string; assignedAt: string; latestClinicalUpdate: { type: string; date: string; summary: string } | null };
export const getConsultantPatientDetail = (patientId: string) => apiRequest<ConsultantPatientDetail>(`/api/consultant-dashboard/patients/${encodeURIComponent(patientId)}`);

export type AssessmentStatus = 'DRAFT' | 'FINALIZED' | 'ARCHIVED';
export interface AssessmentInput { patientId: string; title: string; assessmentDate: string; status?: 'DRAFT' | 'FINALIZED'; subjective: string | null; objective: string | null; clinicalImpression: string | null; goals: string | null; treatmentPlan: string | null; painScore: number | null }
export interface AssessmentItem extends Omit<AssessmentInput, 'status'> { id: string; status: AssessmentStatus; patientPublicationStatus: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'; publishedAt: string | null; createdAt: string; updatedAt: string; patient: { id: string; displayName: string; email: string; phone: string | null; status: AccountStatus }; author: { id: string; displayName: string; email: string } }
export interface AssessmentPage { items: AssessmentItem[]; total: number; page: number; pageSize: number; totalPages: number }
export const getAssessmentPatients = () => apiRequest<{ patients: Array<{ id: string; displayName: string; email: string; phone: string | null; status: AccountStatus }> }>('/api/assessments/patients');
export function getAssessments(options: { search?: string; patientId?: string; status?: string; from?: string; to?: string; page?: number; pageSize?: number }) { const query = new URLSearchParams(); for (const [key, value] of Object.entries(options)) if (value !== undefined && value !== '') query.set(key, String(value)); return apiRequest<AssessmentPage>(`/api/assessments?${query}`); }
export const getAssessment = (id: string) => apiRequest<{ assessment: AssessmentItem; history: Array<{ id: string; action: string; occurredAt: string; actor: { id: string; displayName: string; email: string } | null; details: unknown }> }>(`/api/assessments/${encodeURIComponent(id)}`);
export const createAssessment = (input: AssessmentInput, csrf: string) => apiRequest<{ assessment: AssessmentItem }>('/api/assessments', withCsrf(csrf, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) }));
export const updateAssessment = (id: string, input: Partial<AssessmentInput>, csrf: string) => apiRequest<{ assessment: AssessmentItem }>(`/api/assessments/${encodeURIComponent(id)}`, withCsrf(csrf, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) }));

export type ReportStatus = 'DRAFT' | 'FINALIZED' | 'ARCHIVED';
export interface ProgressReportSections {
  currentCondition: string; progressSincePrevious: string; painProgress: string; functionalImprovements: string; mobilityChanges: string;
  strengthImprovements: string; treatmentProgress: string; goalsAchieved: string; goalsInProgress: string; challenges: string;
  clinicalObservations: string; clinicalImpression: string; recommendations: string; continuedTreatmentPlan: string; additionalNotes: string;
}
export interface ProgressReportInput { patientId: string; title: string; reportingPeriodStart: string | null; reportingPeriodEnd: string | null; status?: 'DRAFT' | 'FINALIZED'; sections: ProgressReportSections }
export interface ProgressReportItem { id: string; patientId: string; authorId: string; title: string; summary: string | null; reportingPeriodStart: string | null; reportingPeriodEnd: string | null; status: ReportStatus; patientPublicationStatus: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'; publishedAt: string | null; createdAt: string; updatedAt: string; patient: { id: string; displayName: string; email: string; phone: string | null; status: AccountStatus }; author: { id: string; displayName: string; email: string } }
export interface ProgressReportPage { items: ProgressReportItem[]; total: number; page: number; pageSize: number; totalPages: number }
export const getReportPatients = () => apiRequest<{ patients: Array<{ id: string; displayName: string; email: string; phone: string | null; status: AccountStatus }> }>('/api/reports/patients');
export function getProgressReports(options: { search?: string; patientId?: string; status?: string; from?: string; to?: string; page?: number; pageSize?: number }) { const query = new URLSearchParams(); for (const [key, value] of Object.entries(options)) if (value !== undefined && value !== '') query.set(key, String(value)); return apiRequest<ProgressReportPage>(`/api/reports?${query}`); }
export const getProgressReport = (id: string) => apiRequest<{ report: ProgressReportItem; history: Array<{ id: string; action: string; occurredAt: string; actor: { id: string; displayName: string; email: string } | null; details: unknown }> }>(`/api/reports/${encodeURIComponent(id)}`);
export const createProgressReport = (input: ProgressReportInput, csrf: string) => apiRequest<{ report: ProgressReportItem }>('/api/reports', withCsrf(csrf, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) }));
export const updateProgressReport = (id: string, input: Partial<ProgressReportInput>, csrf: string) => apiRequest<{ report: ProgressReportItem }>(`/api/reports/${encodeURIComponent(id)}`, withCsrf(csrf, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) }));
