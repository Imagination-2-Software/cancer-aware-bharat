import { supabase } from '../lib/supabase';

const STAFF_SESSION_KEY = 'aware_bharat_logged_in_staff';
const HOSPITAL_SESSION_KEY = 'aware_bharat_logged_in_hospital';
const VOLUNTEER_SESSION_KEY = 'aware_bharat_logged_in_volunteer';
const PATIENT_SESSION_KEY = 'aware_bharat_logged_in_patient';
const APP_STORAGE_PREFIX = 'aware_bharat_';

const ALL_SESSION_KEYS = [STAFF_SESSION_KEY, HOSPITAL_SESSION_KEY, VOLUNTEER_SESSION_KEY, PATIENT_SESSION_KEY];
function clearOtherSessions(keepKey: string) {
  for (const key of ALL_SESSION_KEYS) {
    if (key !== keepKey) localStorage.removeItem(key);
  }
}

export function clearAppLocalStorage() {
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const key = localStorage.key(i);
    if (key?.startsWith(APP_STORAGE_PREFIX)) localStorage.removeItem(key);
  }
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function handleUnauthorized() {
  const path = window.location.pathname;
  if (path.startsWith('/admin')) {
    clearAppLocalStorage();
    if (path !== '/admin') window.location.href = '/admin';
  } else if (path.startsWith('/superadmin')) {
    clearAppLocalStorage();
    if (path !== '/superadmin') window.location.href = '/superadmin';
  } else if (path.startsWith('/hospital')) {
    clearAppLocalStorage();
    if (path !== '/hospital/login') window.location.href = '/hospital/login';
  } else if (path.startsWith('/volunteer')) {
    clearAppLocalStorage();
    if (path !== '/volunteer/login') window.location.href = '/volunteer/login';
  } else if (path.startsWith('/patient')) {
    clearAppLocalStorage();
    if (path !== '/patient/login') window.location.href = '/patient/login';
  }
}

function throwSbError(error: any, fallback = 'Request failed'): never {
  const msg = error?.message || fallback;
  const status = error?.status || 400;
  if (status === 401) handleUnauthorized();
  throw new ApiError(status, msg);
}

async function getAuthContext() {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    handleUnauthorized();
    throw new ApiError(401, 'Session expired. Please sign in again.');
  }
  const user = data.user;
  const meta = (user.app_metadata || {}) as Record<string, any>;
  return {
    authUserId: user.id,
    email: user.email || '',
    role: (meta.role as string) || '',
    hospitalId: (meta.hospital_id as string) || null,
    volunteerId: (meta.volunteer_id as string) || null,
    patientId: (meta.patient_id as string) || null,
  };
}

function formatNow(): string {
  return new Date().toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'UTC',
  });
}

function randomDigits(len: number): string {
  const min = Math.pow(10, len - 1);
  const max = Math.pow(10, len) - 1;
  return String(Math.floor(min + Math.random() * (max - min + 1)));
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ---------------- Staff (admin/superadmin) session ----------------

export interface StaffSession {
  role: 'admin' | 'superadmin';
  email: string;
  name: string;
  accessToken: string;
  lastAccess: string;
  sessionKey: string;
}

export function getStaffSession(): StaffSession | null {
  const raw = localStorage.getItem(STAFF_SESSION_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function setStaffSession(session: StaffSession) {
  clearOtherSessions(STAFF_SESSION_KEY);
  localStorage.setItem(STAFF_SESSION_KEY, JSON.stringify(session));
}

export interface ApiStaffMe {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'superadmin';
}

export async function getStaffMe(_token: string): Promise<ApiStaffMe> {
  const ctx = await getAuthContext();
  const { data, error } = await supabase
    .from('users')
    .select('id, name, email, role')
    .eq('auth_user_id', ctx.authUserId)
    .single();
  if (error || !data) throwSbError(error, 'Account not found');
  return data as ApiStaffMe;
}

export async function updateStaffMe(_token: string, name: string): Promise<ApiStaffMe> {
  const ctx = await getAuthContext();
  const { data, error } = await supabase
    .from('users')
    .update({ name })
    .eq('auth_user_id', ctx.authUserId)
    .select('id, name, email, role')
    .single();
  if (error || !data) throwSbError(error, 'Failed to update profile');
  return data as ApiStaffMe;
}

export async function changeStaffPassword(_token: string, currentPassword: string, newPassword: string): Promise<void> {
  const ctx = await getAuthContext();
  const { error: checkErr } = await supabase.auth.signInWithPassword({
    email: ctx.email,
    password: currentPassword,
  });
  if (checkErr) throw new ApiError(400, 'Current password is incorrect');
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throwSbError(error, 'Failed to update password');
}

// ---------------- Hospital session ----------------

export interface HospitalSession {
  name: string;
  email: string;
  accessToken: string;
  sessionKey: string;
  loginTime: string;
}

export function getHospitalSession(): HospitalSession | null {
  const raw = localStorage.getItem(HOSPITAL_SESSION_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function setHospitalSession(session: HospitalSession) {
  clearOtherSessions(HOSPITAL_SESSION_KEY);
  localStorage.setItem(HOSPITAL_SESSION_KEY, JSON.stringify(session));
}

// ---------------- Volunteer session ----------------

export interface VolunteerSession {
  fullName: string;
  email: string;
  volunteerId: string;
  city: string;
  domain: string;
  accessToken: string;
}

export function getVolunteerSession(): VolunteerSession | null {
  const raw = localStorage.getItem(VOLUNTEER_SESSION_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function setVolunteerSession(session: VolunteerSession) {
  clearOtherSessions(VOLUNTEER_SESSION_KEY);
  localStorage.setItem(VOLUNTEER_SESSION_KEY, JSON.stringify(session));
}

// ---------------- Patient session ----------------

export interface PatientSession {
  name: string;
  email: string;
  patientRefId: string;
  accessToken: string;
}

export function getPatientSession(): PatientSession | null {
  const raw = localStorage.getItem(PATIENT_SESSION_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function setPatientSession(session: PatientSession) {
  clearOtherSessions(PATIENT_SESSION_KEY);
  localStorage.setItem(PATIENT_SESSION_KEY, JSON.stringify(session));
}

// ---------------- Auth ----------------

interface TokenResponse {
  accessToken: string;
  tokenType: string;
  role: string;
  name: string;
}

export async function loginStaff(email: string, password: string): Promise<TokenResponse> {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
  if (error || !data.session || !data.user) {
    throw new ApiError(401, 'Invalid email or password');
  }
  const role = data.user.app_metadata?.role;
  if (role !== 'admin' && role !== 'superadmin') {
    await supabase.auth.signOut();
    throw new ApiError(403, 'Not a staff account');
  }
  const { data: staffRow } = await supabase
    .from('users')
    .select('name, role, is_active')
    .eq('auth_user_id', data.user.id)
    .maybeSingle();

  if (staffRow && !staffRow.is_active) {
    await supabase.auth.signOut();
    throw new ApiError(403, 'This admin account has been suspended');
  }
  return {
    accessToken: data.session.access_token,
    tokenType: 'bearer',
    role: staffRow?.role || role,
    name: staffRow?.name || data.user.email || 'Staff',
  };
}

export async function loginHospital(email: string, password: string): Promise<TokenResponse> {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
  if (error || !data.session || !data.user) {
    throw new ApiError(401, 'Invalid email or password');
  }
  if (data.user.app_metadata?.role !== 'hospital') {
    await supabase.auth.signOut();
    throw new ApiError(403, 'Not a hospital account');
  }
  const { data: hosp } = await supabase
    .from('hospitals')
    .select('name, is_active')
    .eq('auth_user_id', data.user.id)
    .maybeSingle();

  if (hosp && !hosp.is_active) {
    await supabase.auth.signOut();
    throw new ApiError(403, 'Hospital account is not active');
  }
  return {
    accessToken: data.session.access_token,
    tokenType: 'bearer',
    role: 'hospital',
    name: hosp?.name || data.user.email || 'Hospital',
  };
}

export async function changeHospitalPassword(_token: string, currentPassword: string, newPassword: string): Promise<void> {
  const ctx = await getAuthContext();
  const { error: checkErr } = await supabase.auth.signInWithPassword({
    email: ctx.email,
    password: currentPassword,
  });
  if (checkErr) throw new ApiError(400, 'Current password is incorrect');
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throwSbError(error, 'Failed to change password');
}

export async function loginVolunteer(email: string, password: string): Promise<TokenResponse> {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
  if (error || !data.session || !data.user) {
    throw new ApiError(401, 'Invalid email or password');
  }
  if (data.user.app_metadata?.role !== 'volunteer') {
    await supabase.auth.signOut();
    throw new ApiError(403, 'Not a volunteer account');
  }
  const { data: vol } = await supabase
    .from('volunteers')
    .select('name, status')
    .eq('auth_user_id', data.user.id)
    .maybeSingle();

  if (vol?.status === 'Pending Approval') {
    await supabase.auth.signOut();
    throw new ApiError(403, 'Your volunteer application is still pending admin approval.');
  }
  if (vol?.status === 'Rejected') {
    await supabase.auth.signOut();
    throw new ApiError(403, 'Your volunteer application was rejected.');
  }
  return {
    accessToken: data.session.access_token,
    tokenType: 'bearer',
    role: 'volunteer',
    name: vol?.name || data.user.email || 'Volunteer',
  };
}

export async function loginPatient(email: string, password: string): Promise<TokenResponse> {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
  if (error || !data.session || !data.user) {
    throw new ApiError(401, error?.message || 'Invalid email or password');
  }
  if (data.user.app_metadata?.role !== 'patient') {
    await supabase.auth.signOut();
    throw new ApiError(403, 'Not a patient account');
  }
  const { data: pat } = await supabase
    .from('patients')
    .select('name, email_verified')
    .eq('auth_user_id', data.user.id)
    .maybeSingle();

  if (pat && !pat.email_verified && !data.user.email_confirmed_at) {
    await supabase.auth.signOut();
    throw new ApiError(403, 'Please verify your email before logging in.');
  }
  return {
    accessToken: data.session.access_token,
    tokenType: 'bearer',
    role: 'patient',
    name: pat?.name || data.user.email || 'Patient',
  };
}

export interface RegisterVolunteerPayload {
  name: string;
  email: string;
  phone: string;
  password: string;
  area?: string;
  motivation?: string;
}

export interface ApiVolunteer {
  id: string;
  volunteerId: string;
  name: string;
  email: string;
  phone: string;
  area: string | null;
  availableDays: string[];
  motivation: string | null;
  status: 'Pending Approval' | 'Approved' | 'Rejected';
  totalHours: number;
  createdAt: string;
}

function mapVolunteer(row: any): ApiVolunteer {
  const logs = row.volunteer_hours_logs || [];
  const totalHours = logs.reduce((sum: number, l: any) => sum + Number(l.hours || 0), 0);
  return {
    id: row.id,
    volunteerId: row.volunteer_id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    area: row.area ?? null,
    availableDays: row.available_days || [],
    motivation: row.motivation ?? null,
    status: row.status,
    totalHours,
    createdAt: row.created_at,
  };
}

export async function registerVolunteer(payload: RegisterVolunteerPayload): Promise<ApiVolunteer> {
  const { data, error } = await supabase.auth.signUp({
    email: payload.email.trim().toLowerCase(),
    password: payload.password,
    options: {
      data: {
        portal: 'volunteer',
        name: payload.name,
        phone: payload.phone,
        area: payload.area || '',
        motivation: payload.motivation || '',
        available_days: [],
      },
    },
  });
  if (error || !data.user) throwSbError(error, 'Failed to register volunteer');
  return {
    id: data.user.id,
    volunteerId: 'PENDING',
    name: payload.name,
    email: payload.email.trim().toLowerCase(),
    phone: payload.phone,
    area: payload.area ?? null,
    availableDays: [],
    motivation: payload.motivation ?? null,
    status: 'Pending Approval',
    totalHours: 0,
    createdAt: new Date().toISOString(),
  };
}

export async function getMyVolunteerProfile(_token: string): Promise<ApiVolunteer> {
  const ctx = await getAuthContext();
  const { data, error } = await supabase
    .from('volunteers')
    .select('*, volunteer_hours_logs(hours)')
    .eq('auth_user_id', ctx.authUserId)
    .single();
  if (error || !data) throwSbError(error, 'Volunteer profile not found');
  return mapVolunteer(data);
}

// ---------------- Volunteer Hours ----------------

export interface ApiVolunteerHoursLog {
  id: string;
  volunteerId: string;
  activity: string;
  hours: number;
  logDate: string;
  createdAt: string;
}

function mapHoursLog(row: any): ApiVolunteerHoursLog {
  return {
    id: row.id,
    volunteerId: row.volunteer_id,
    activity: row.activity,
    hours: Number(row.hours),
    logDate: row.log_date,
    createdAt: row.created_at,
  };
}

export async function listMyVolunteerHours(_token: string): Promise<ApiVolunteerHoursLog[]> {
  const ctx = await getAuthContext();
  const { data, error } = await supabase
    .from('volunteer_hours_logs')
    .select('*')
    .eq('volunteer_id', ctx.volunteerId)
    .order('log_date', { ascending: false });
  if (error) throwSbError(error);
  return (data || []).map(mapHoursLog);
}

export interface LogVolunteerHoursPayload {
  activity: string;
  hours: number;
  logDate: string;
}

export async function logMyVolunteerHours(payload: LogVolunteerHoursPayload, _token: string): Promise<ApiVolunteerHoursLog> {
  const ctx = await getAuthContext();
  const { data, error } = await supabase
    .from('volunteer_hours_logs')
    .insert({
      volunteer_id: ctx.volunteerId,
      activity: payload.activity,
      hours: payload.hours,
      log_date: payload.logDate,
    })
    .select('*')
    .single();
  if (error || !data) throwSbError(error);
  return mapHoursLog(data);
}

// ---------------- Volunteer Training Progress ----------------

export interface ApiVolunteerTrainingProgress {
  id: string;
  resourceId: string;
  progress: number;
  completedAt: string | null;
  updatedAt: string;
}

function mapTrainingProgress(row: any): ApiVolunteerTrainingProgress {
  return {
    id: row.id,
    resourceId: row.resource_id,
    progress: row.progress,
    completedAt: row.completed_at ?? null,
    updatedAt: row.updated_at,
  };
}

export async function listMyTrainingProgress(_token: string): Promise<ApiVolunteerTrainingProgress[]> {
  const ctx = await getAuthContext();
  const { data, error } = await supabase
    .from('volunteer_training_progress')
    .select('*')
    .eq('volunteer_id', ctx.volunteerId);
  if (error) throwSbError(error);
  return (data || []).map(mapTrainingProgress);
}

export async function updateMyTrainingProgress(resourceId: string, progress: number, _token: string): Promise<ApiVolunteerTrainingProgress> {
  const ctx = await getAuthContext();
  const completedAt = progress >= 100 ? new Date().toISOString() : null;
  const { data, error } = await supabase
    .from('volunteer_training_progress')
    .upsert(
      {
        volunteer_id: ctx.volunteerId,
        resource_id: resourceId,
        progress,
        completed_at: completedAt,
      },
      { onConflict: 'volunteer_id,resource_id' }
    )
    .select('*')
    .single();
  if (error || !data) throwSbError(error);
  return mapTrainingProgress(data);
}

export async function listVolunteers(_token: string): Promise<ApiVolunteer[]> {
  const { data, error } = await supabase
    .from('volunteers')
    .select('*, volunteer_hours_logs(hours)')
    .order('created_at', { ascending: false });
  if (error) throwSbError(error);
  return (data || []).map(mapVolunteer);
}

export async function approveVolunteer(id: string, _token: string): Promise<ApiVolunteer> {
  const { data, error } = await supabase
    .from('volunteers')
    .update({ status: 'Approved' })
    .eq('id', id)
    .select('*, volunteer_hours_logs(hours)')
    .single();
  if (error || !data) throwSbError(error);
  return mapVolunteer(data);
}

export async function rejectVolunteer(id: string, _token: string, _reason: string): Promise<ApiVolunteer> {
  const { data, error } = await supabase
    .from('volunteers')
    .update({ status: 'Rejected' })
    .eq('id', id)
    .select('*, volunteer_hours_logs(hours)')
    .single();
  if (error || !data) throwSbError(error);
  return mapVolunteer(data);
}

export async function logout(_token: string): Promise<void> {
  try {
    await supabase.auth.signOut();
  } catch {
    /* ignore */
  }
}

// ---------------- Raw API shapes ----------------

export interface ApiUploadedReport {
  id: string;
  name: string;
  size: string | null;
  type: string | null;
  url: string;
  uploadedAt: string;
}

export interface ApiTimelineEvent {
  id: string;
  stage: string;
  description: string;
  actor: string | null;
  remarks: string | null;
  createdAt: string;
}

export interface ApiAppointment {
  id: string;
  appointmentId: string;
  hospitalId: string;
  hospitalName: string;
  patientName: string;
  date: string;
  time: string;
  doctor: string;
  status: string;
  createdAt: string;
}

export interface ApiPatientEnquiry {
  id: string;
  enquiryId: string;
  referenceNumber: string;
  patientName: string;
  age: number;
  gender: string;
  phone: string;
  email: string | null;
  address: string | null;
  city: string;
  state: string | null;
  preferredLocation: string | null;
  reason: string;
  cancerType: string | null;
  symptoms: string | null;
  notes: string | null;
  hospitalId: string | null;
  preferredHospitalName: string | null;
  assignedHospitalName: string | null;
  preferredDate: string | null;
  status: string;
  priority: string;
  date: string;
  createdAt: string;
  updatedAt: string;
  uploadedReports: ApiUploadedReport[];
  timeline: ApiTimelineEvent[];
  appointment: ApiAppointment | null;
  adminDecidedBy?: string | null;
  adminDecidedAt?: string | null;
  adminAction?: string | null;
  adminRemarks?: string | null;
  superAdminAssignedBy?: string | null;
  superAdminAssignedAt?: string | null;
  superAdminRemarks?: string | null;
  hospitalDecidedBy?: string | null;
  hospitalDecidedAt?: string | null;
  hospitalAction?: string | null;
  hospitalRemarks?: string | null;
}

function mapEnquiry(row: any): ApiPatientEnquiry {
  const appt = Array.isArray(row.appointments) ? row.appointments[0] : row.appointments;
  return {
    id: row.id,
    enquiryId: row.enquiry_id,
    referenceNumber: row.reference_number,
    patientName: row.patient_name,
    age: row.age,
    gender: row.gender,
    phone: row.phone,
    email: row.email ?? null,
    address: row.address ?? null,
    city: row.city,
    state: row.state ?? null,
    preferredLocation: row.preferred_location ?? null,
    reason: row.reason,
    cancerType: row.cancer_type ?? null,
    symptoms: row.symptoms ?? null,
    notes: row.notes ?? null,
    hospitalId: row.hospital_id ?? null,
    preferredHospitalName: row.preferred_hospital_name ?? null,
    assignedHospitalName: row.assigned_hospital_name ?? null,
    preferredDate: row.preferred_date ?? null,
    status: row.status,
    priority: row.priority,
    date: row.date,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    uploadedReports: (row.uploaded_reports || []).map((r: any) => ({
      id: r.id,
      name: r.name,
      size: r.size ?? null,
      type: r.type ?? null,
      url: r.storage_key,
      uploadedAt: r.uploaded_at,
    })),
    timeline: (row.timeline_events || [])
      .slice()
      .sort((a: any, b: any) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
      .map((t: any) => ({
        id: t.id,
        stage: t.stage,
        description: t.description,
        actor: t.actor ?? null,
        remarks: t.remarks ?? null,
        createdAt: t.created_at,
      })),
    appointment: appt
      ? {
          id: appt.id,
          appointmentId: appt.appointment_id,
          hospitalId: appt.hospital_id,
          hospitalName: appt.hospital_name,
          patientName: appt.patient_name,
          date: appt.date,
          time: appt.time,
          doctor: appt.doctor,
          status: appt.status,
          createdAt: appt.created_at,
        }
      : null,
    adminDecidedBy: row.admin_decided_by ?? null,
    adminDecidedAt: row.admin_decided_at ?? null,
    adminAction: row.admin_action ?? null,
    adminRemarks: row.admin_remarks ?? null,
    superAdminAssignedBy: row.super_admin_assigned_by ?? null,
    superAdminAssignedAt: row.super_admin_assigned_at ?? null,
    superAdminRemarks: row.super_admin_remarks ?? null,
    hospitalDecidedBy: row.hospital_decided_by ?? null,
    hospitalDecidedAt: row.hospital_decided_at ?? null,
    hospitalAction: row.hospital_action ?? null,
    hospitalRemarks: row.hospital_remarks ?? null,
  };
}

export interface ApiHospital {
  id: string;
  name: string;
  logo: string | null;
  type: string;
  region: string;
  city: string;
  state: string;
  specialties: string[];
  phone: string;
  email: string;
  address: string;
  lat: number;
  lng: number;
  description: string;
}

function mapHospital(row: any): ApiHospital {
  return {
    id: row.id,
    name: row.name,
    logo: row.logo ?? null,
    type: row.type,
    region: row.region,
    city: row.city,
    state: row.state,
    specialties: row.specialties || [],
    phone: row.phone,
    email: row.email,
    address: row.address,
    lat: row.lat,
    lng: row.lng,
    description: row.description || '',
  };
}

export interface ApiNotification {
  id: string;
  targetRole: string;
  targetHospitalId: string | null;
  title: string;
  message: string;
  enquiryId: string | null;
  read: boolean;
  createdAt: string;
}

// ---------------- Enquiries ----------------

export interface SubmitEnquiryPayload {
  patientName: string;
  age: number;
  gender: string;
  phone: string;
  email?: string;
  address?: string;
  city: string;
  state?: string;
  preferredLocation?: string;
  reason: string;
  cancerType?: string;
  symptoms?: string;
  notes?: string;
  preferredHospitalId?: string;
  preferredDate?: string;
}

export async function submitEnquiry(payload: SubmitEnquiryPayload, token?: string | null): Promise<ApiPatientEnquiry> {
  const year = new Date().getUTCFullYear();
  const rand = randomDigits(5);
  const enquiryId = `ENQ-${year}-${rand}`;
  const referenceNumber = `PAT-${year}-${rand}`;

  let patientId: string | null = null;
  if (token) {
    const { data: userData } = await supabase.auth.getUser();
    patientId = (userData.user?.app_metadata?.patient_id as string) || null;
  }

  let preferredHospitalName: string | null = null;
  if (payload.preferredHospitalId) {
    const { data: h } = await supabase
      .from('hospitals')
      .select('name')
      .eq('id', payload.preferredHospitalId)
      .maybeSingle();
    preferredHospitalName = h?.name || null;
  }

  const haystack = `${payload.symptoms || ''} ${payload.notes || ''}`.toLowerCase();
  const priority = haystack.includes('lump') || haystack.includes('stage') ? 'Urgent' : 'Normal';
  const nowDate = new Date().toLocaleDateString('en-GB').replace(/\//g, '-');

  const id = crypto.randomUUID();
  const { error } = await supabase.from('patient_enquiries').insert({
    id,
    enquiry_id: enquiryId,
    reference_number: referenceNumber,
    patient_name: payload.patientName,
    age: payload.age,
    gender: payload.gender,
    phone: payload.phone,
    email: payload.email || null,
    address: payload.address || payload.city,
    city: payload.city,
    state: payload.state || null,
    preferred_location: payload.preferredLocation || payload.city,
    reason: payload.reason,
    cancer_type: payload.cancerType || payload.reason,
    symptoms: payload.symptoms || payload.notes || null,
    notes: payload.notes || null,
    hospital_id: payload.preferredHospitalId || null,
    patient_id: patientId,
    preferred_hospital_name: preferredHospitalName,
    preferred_date: payload.preferredDate || null,
    status: 'Pending Admin Review',
    priority,
    date: nowDate,
  });
  if (error) throwSbError(error, 'Failed to submit enquiry');

  // If authenticated (patient or staff), fetch the full row with timeline; if anon, return constructed shape
  if (token) {
    const { data: fullRow } = await supabase
      .from('patient_enquiries')
      .select('*, timeline_events(*), uploaded_reports(*), appointments(*)')
      .eq('id', id)
      .maybeSingle();
    if (fullRow) return mapEnquiry(fullRow);
  }

  return {
    id,
    enquiryId,
    referenceNumber,
    patientName: payload.patientName,
    age: payload.age,
    gender: payload.gender,
    phone: payload.phone,
    email: payload.email || null,
    address: payload.address || payload.city,
    city: payload.city,
    state: payload.state || null,
    preferredLocation: payload.preferredLocation || payload.city,
    reason: payload.reason,
    cancerType: payload.cancerType || payload.reason,
    symptoms: payload.symptoms || payload.notes || null,
    notes: payload.notes || null,
    hospitalId: payload.preferredHospitalId || null,
    preferredHospitalName,
    assignedHospitalName: null,
    preferredDate: payload.preferredDate || null,
    status: 'Pending Admin Review',
    priority,
    date: nowDate,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    uploadedReports: [],
    timeline: [],
    appointment: null,
  };
}

export async function uploadEnquiryReport(enquiryId: string, file: File, _phone: string): Promise<ApiUploadedReport> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storageKey = `enquiries/${enquiryId}/${crypto.randomUUID()}_${safeName}`;
  const { error: uploadErr } = await supabase.storage.from('medical-reports').upload(storageKey, file, {
    contentType: file.type,
    upsert: false,
  });
  if (uploadErr) throwSbError(uploadErr, 'Failed to upload report');

  const id = crypto.randomUUID();
  const sizeStr = formatBytes(file.size);
  const { error: dbErr } = await supabase.from('uploaded_reports').insert({
    id,
    enquiry_id: enquiryId,
    name: file.name,
    size: sizeStr,
    type: file.type,
    storage_key: storageKey,
  });
  if (dbErr) throwSbError(dbErr, 'Failed to save report metadata');

  return {
    id,
    name: file.name,
    size: sizeStr,
    type: file.type,
    url: storageKey,
    uploadedAt: new Date().toISOString(),
  };
}

export async function downloadEnquiryReport(enquiryId: string, reportId: string, _token: string, filename: string): Promise<void> {
  const { data: rep, error: repErr } = await supabase
    .from('uploaded_reports')
    .select('storage_key')
    .eq('id', reportId)
    .eq('enquiry_id', enquiryId)
    .single();
  if (repErr || !rep) throwSbError(repErr, 'Report not found');

  const { data: blob, error } = await supabase.storage.from('medical-reports').download(rep.storage_key);
  if (error || !blob) throwSbError(error, 'Failed to download report');

  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(objectUrl);
}

export async function listEnquiries(_token: string): Promise<ApiPatientEnquiry[]> {
  const { data, error } = await supabase
    .from('patient_enquiries')
    .select('*, timeline_events(*), uploaded_reports(*), appointments(*)')
    .order('created_at', { ascending: false });
  if (error) throwSbError(error);
  return (data || []).map(mapEnquiry);
}

async function fetchSingleEnquiry(id: string): Promise<ApiPatientEnquiry> {
  const { data, error } = await supabase
    .from('patient_enquiries')
    .select('*, timeline_events(*), uploaded_reports(*), appointments(*)')
    .eq('id', id)
    .single();
  if (error || !data) throwSbError(error, 'Enquiry not found');
  return mapEnquiry(data);
}

export async function adminApproveEnquiry(_id: string, _token: string, remarks?: string): Promise<ApiPatientEnquiry> {
  const staff = await getStaffMe(_token);
  const current = await fetchSingleEnquiry(_id);
  if (current.status !== 'Pending Admin Review') {
    throw new ApiError(409, `Cannot approve enquiry in status '${current.status}'`);
  }
  const now = formatNow();
  const cleanRemarks = remarks || 'Approved after document verification.';
  const { error } = await supabase
    .from('patient_enquiries')
    .update({
      status: 'Approved by Admin',
      admin_decided_by: staff.name,
      admin_decided_by_id: staff.id,
      admin_decided_at: now,
      admin_action: 'Approve',
      admin_remarks: cleanRemarks,
    })
    .eq('id', _id);
  if (error) throwSbError(error);

  await supabase.from('timeline_events').insert({
    enquiry_id: _id,
    stage: 'Approved by Admin',
    description: `Admin ${staff.name} approved enquiry for hospital assignment.`,
    actor: `${staff.name} (Admin)`,
    remarks: cleanRemarks,
  });

  await supabase.from('notifications').insert([
    {
      target_role: 'superadmin',
      title: 'Enquiry Ready for Hospital Assignment',
      message: `Enquiry ${current.enquiryId} (${current.patientName}) approved by ${staff.name}.`,
      enquiry_id: current.enquiryId,
    },
    {
      target_role: 'patient',
      title: 'Enquiry Approved by Admin',
      message: `Your enquiry ${current.enquiryId} has been approved and is awaiting hospital assignment.`,
      enquiry_id: current.enquiryId,
    },
  ]);

  return fetchSingleEnquiry(_id);
}

export async function adminRejectEnquiry(id: string, token: string, rejectionReason: string): Promise<ApiPatientEnquiry> {
  const staff = await getStaffMe(token);
  const current = await fetchSingleEnquiry(id);
  if (current.status !== 'Pending Admin Review') {
    throw new ApiError(409, `Cannot reject enquiry in status '${current.status}'`);
  }
  const now = formatNow();
  const { error } = await supabase
    .from('patient_enquiries')
    .update({
      status: 'Rejected by Admin',
      admin_decided_by: staff.name,
      admin_decided_by_id: staff.id,
      admin_decided_at: now,
      admin_action: 'Reject',
      admin_remarks: rejectionReason,
    })
    .eq('id', id);
  if (error) throwSbError(error);

  await supabase.from('timeline_events').insert({
    enquiry_id: id,
    stage: 'Rejected by Admin',
    description: `Admin ${staff.name} rejected enquiry.`,
    actor: `${staff.name} (Admin)`,
    remarks: rejectionReason,
  });

  await supabase.from('notifications').insert({
    target_role: 'patient',
    title: 'Enquiry Update',
    message: `Your enquiry ${current.enquiryId} could not be processed: ${rejectionReason}`,
    enquiry_id: current.enquiryId,
  });

  return fetchSingleEnquiry(id);
}

export async function assignHospital(id: string, token: string, hospitalId: string, remarks?: string): Promise<ApiPatientEnquiry> {
  const staff = await getStaffMe(token);
  const current = await fetchSingleEnquiry(id);
  if (!['Approved by Admin', 'Pending Hospital Assignment', 'Declined by Hospital'].includes(current.status)) {
    throw new ApiError(409, `Cannot assign hospital in status '${current.status}'`);
  }
  const { data: hosp, error: hErr } = await supabase.from('hospitals').select('id, name').eq('id', hospitalId).single();
  if (hErr || !hosp) throwSbError(hErr, 'Hospital not found');

  const now = formatNow();
  const cleanRemarks = remarks || `Assigned to ${hosp.name}`;
  const { error } = await supabase
    .from('patient_enquiries')
    .update({
      status: 'Assigned to Hospital',
      hospital_id: hosp.id,
      assigned_hospital_name: hosp.name,
      super_admin_assigned_by: staff.name,
      super_admin_assigned_by_id: staff.id,
      super_admin_assigned_at: now,
      super_admin_remarks: cleanRemarks,
    })
    .eq('id', id);
  if (error) throwSbError(error);

  await supabase.from('timeline_events').insert({
    enquiry_id: id,
    stage: 'Assigned to Hospital',
    description: `Assigned to ${hosp.name} by ${staff.name}.`,
    actor: `${staff.name} (SuperAdmin)`,
    remarks: cleanRemarks,
  });

  await supabase.from('notifications').insert([
    {
      target_role: 'hospital',
      target_hospital_id: hosp.id,
      title: 'New Patient Enquiry Assigned',
      message: `Enquiry ${current.enquiryId} (${current.patientName}) has been assigned to your hospital.`,
      enquiry_id: current.enquiryId,
    },
    {
      target_role: 'patient',
      title: 'Hospital Assigned',
      message: `Your enquiry ${current.enquiryId} has been assigned to ${hosp.name}.`,
      enquiry_id: current.enquiryId,
    },
  ]);

  return fetchSingleEnquiry(id);
}

export async function hospitalAcceptEnquiry(
  id: string,
  _token: string,
  appointmentDate: string,
  appointmentTime: string,
  doctorName: string,
  remarks?: string,
): Promise<ApiPatientEnquiry> {
  const hosp = await getMyHospitalProfile(_token);
  const current = await fetchSingleEnquiry(id);
  if (current.status !== 'Assigned to Hospital') {
    throw new ApiError(409, `Cannot accept enquiry in status '${current.status}'`);
  }
  const now = formatNow();
  const cleanRemarks = remarks || 'Appointment confirmed.';

  const { error } = await supabase
    .from('patient_enquiries')
    .update({
      status: 'Appointment Confirmed',
      hospital_decided_by: hosp.name,
      hospital_decided_at: now,
      hospital_action: 'Accept',
      hospital_remarks: cleanRemarks,
    })
    .eq('id', id);
  if (error) throwSbError(error);

  const apptId = `APT-${new Date().getUTCFullYear()}-${randomDigits(5)}`;
  await supabase.from('appointments').upsert(
    {
      appointment_id: apptId,
      enquiry_id: id,
      hospital_id: hosp.id,
      hospital_name: hosp.name,
      patient_name: current.patientName,
      date: appointmentDate,
      time: appointmentTime,
      doctor: doctorName,
      status: 'Appointment Confirmed',
    },
    { onConflict: 'enquiry_id' }
  );

  await supabase.from('timeline_events').insert({
    enquiry_id: id,
    stage: 'Appointment Confirmed',
    description: `${hosp.name} confirmed appointment with ${doctorName} on ${appointmentDate} at ${appointmentTime}.`,
    actor: `${hosp.name} (Hospital)`,
    remarks: cleanRemarks,
  });

  await supabase.from('notifications').insert([
    {
      target_role: 'admin',
      title: 'Appointment Confirmed',
      message: `${hosp.name} confirmed appointment for ${current.patientName} (${current.enquiryId}).`,
      enquiry_id: current.enquiryId,
    },
    {
      target_role: 'patient',
      title: 'Appointment Confirmed',
      message: `Your appointment at ${hosp.name} with ${doctorName} is confirmed for ${appointmentDate} at ${appointmentTime}.`,
      enquiry_id: current.enquiryId,
    },
  ]);

  return fetchSingleEnquiry(id);
}

export async function hospitalDeclineEnquiry(id: string, _token: string, declineReason: string): Promise<ApiPatientEnquiry> {
  const hosp = await getMyHospitalProfile(_token);
  const current = await fetchSingleEnquiry(id);
  if (current.status !== 'Assigned to Hospital') {
    throw new ApiError(409, `Cannot decline enquiry in status '${current.status}'`);
  }
  const now = formatNow();
  const { error } = await supabase
    .from('patient_enquiries')
    .update({
      status: 'Declined by Hospital',
      hospital_decided_by: hosp.name,
      hospital_decided_at: now,
      hospital_action: 'Decline',
      hospital_remarks: declineReason,
    })
    .eq('id', id);
  if (error) throwSbError(error);

  await supabase.from('timeline_events').insert({
    enquiry_id: id,
    stage: 'Declined by Hospital',
    description: `${hosp.name} declined assignment.`,
    actor: `${hosp.name} (Hospital)`,
    remarks: declineReason,
  });

  await supabase.from('notifications').insert({
    target_role: 'superadmin',
    title: 'Enquiry Declined by Hospital',
    message: `${hosp.name} declined enquiry ${current.enquiryId}. Needs reassignment.`,
    enquiry_id: current.enquiryId,
  });

  return fetchSingleEnquiry(id);
}

export async function completeEnquiryTreatment(id: string, _token: string, remarks?: string): Promise<ApiPatientEnquiry> {
  const hosp = await getMyHospitalProfile(_token);
  const current = await fetchSingleEnquiry(id);
  if (!['Accepted by Hospital', 'Appointment Confirmed'].includes(current.status)) {
    throw new ApiError(409, `Cannot complete enquiry in status '${current.status}'`);
  }
  const cleanRemarks = remarks || 'Treatment completed.';
  const { error } = await supabase
    .from('patient_enquiries')
    .update({
      status: 'Completed',
      hospital_remarks: cleanRemarks,
    })
    .eq('id', id);
  if (error) throwSbError(error);

  await supabase.from('appointments').update({ status: 'Completed' }).eq('enquiry_id', id);
  await supabase.from('timeline_events').insert({
    enquiry_id: id,
    stage: 'Completed',
    description: `Treatment marked completed by ${hosp.name}.`,
    actor: `${hosp.name} (Hospital)`,
    remarks: cleanRemarks,
  });

  return fetchSingleEnquiry(id);
}

// ---------------- Hospitals ----------------

export async function listHospitals(): Promise<ApiHospital[]> {
  const { data, error } = await supabase.from('hospitals').select('*').eq('is_active', true).order('name');
  if (error) throwSbError(error);
  return (data || []).map(mapHospital);
}

export interface ApiHospitalMe {
  id: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  emergencyPhone: string | null;
  website: string | null;
}

export interface HospitalProfileUpdatePayload {
  address?: string;
  phone?: string;
  emergencyPhone?: string;
  website?: string;
}

export async function getMyHospitalProfile(_token: string): Promise<ApiHospitalMe> {
  const ctx = await getAuthContext();
  const { data, error } = await supabase
    .from('hospitals')
    .select('id, name, email, phone, address, emergency_phone, website')
    .eq('auth_user_id', ctx.authUserId)
    .single();
  if (error || !data) throwSbError(error, 'Hospital profile not found');
  return {
    id: data.id,
    name: data.name,
    email: data.email,
    phone: data.phone,
    address: data.address,
    emergencyPhone: data.emergency_phone ?? null,
    website: data.website ?? null,
  };
}

export async function updateMyHospitalProfile(payload: HospitalProfileUpdatePayload, _token: string): Promise<ApiHospitalMe> {
  const ctx = await getAuthContext();
  const updateBody: Record<string, any> = {};
  if (payload.address !== undefined) updateBody.address = payload.address;
  if (payload.phone !== undefined) updateBody.phone = payload.phone;
  if (payload.emergencyPhone !== undefined) updateBody.emergency_phone = payload.emergencyPhone;
  if (payload.website !== undefined) updateBody.website = payload.website;

  const { data, error } = await supabase
    .from('hospitals')
    .update(updateBody)
    .eq('auth_user_id', ctx.authUserId)
    .select('id, name, email, phone, address, emergency_phone, website')
    .single();
  if (error || !data) throwSbError(error);
  return {
    id: data.id,
    name: data.name,
    email: data.email,
    phone: data.phone,
    address: data.address,
    emergencyPhone: data.emergency_phone ?? null,
    website: data.website ?? null,
  };
}

export interface ApiHospitalPartnerRequest {
  id: string;
  hospitalName: string;
  contactName: string;
  designation: string | null;
  email: string;
  phone: string;
  city: string;
  specialties: string | null;
  motivation: string | null;
  status: 'Pending' | 'Recommended' | 'Info Requested' | 'Approved' | 'Rejected';
  decisionNotes: string | null;
  createdAt: string;
}

function mapPartnerRequest(row: any): ApiHospitalPartnerRequest {
  return {
    id: row.id,
    hospitalName: row.hospital_name,
    contactName: row.contact_name,
    designation: row.designation ?? null,
    email: row.email,
    phone: row.phone,
    city: row.city,
    specialties: row.specialties ?? null,
    motivation: row.motivation ?? null,
    status: row.status,
    decisionNotes: row.decision_notes ?? null,
    createdAt: row.created_at,
  };
}

export interface SubmitPartnerRequestPayload {
  hospitalName: string;
  contactName: string;
  designation?: string;
  email: string;
  phone: string;
  city: string;
  specialties?: string;
  motivation?: string;
}

export async function submitPartnerRequest(payload: SubmitPartnerRequestPayload): Promise<ApiHospitalPartnerRequest> {
  const id = crypto.randomUUID();
  const { error } = await supabase.from('hospital_partner_requests').insert({
    id,
    hospital_name: payload.hospitalName,
    contact_name: payload.contactName,
    designation: payload.designation || null,
    email: payload.email,
    phone: payload.phone,
    city: payload.city,
    specialties: payload.specialties || null,
    motivation: payload.motivation || null,
    status: 'Pending',
  });
  if (error) throwSbError(error);
  return {
    id,
    hospitalName: payload.hospitalName,
    contactName: payload.contactName,
    designation: payload.designation || null,
    email: payload.email,
    phone: payload.phone,
    city: payload.city,
    specialties: payload.specialties || null,
    motivation: payload.motivation || null,
    status: 'Pending',
    decisionNotes: null,
    createdAt: new Date().toISOString(),
  };
}

export async function listPartnerRequests(_token: string): Promise<ApiHospitalPartnerRequest[]> {
  const { data, error } = await supabase
    .from('hospital_partner_requests')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throwSbError(error);
  return (data || []).map(mapPartnerRequest);
}

export async function recommendPartnerRequest(id: string, _token: string, notes?: string): Promise<ApiHospitalPartnerRequest> {
  const { data, error } = await supabase
    .from('hospital_partner_requests')
    .update({ status: 'Recommended', decision_notes: notes || null })
    .eq('id', id)
    .select('*')
    .single();
  if (error || !data) throwSbError(error);
  return mapPartnerRequest(data);
}

export interface ApproveHospitalPayload {
  region: string;
  state: string;
  type: string;
  address: string;
  lat: number;
  lng: number;
  notes?: string;
}

export interface ApiHospitalApprovalResult {
  hospital: ApiHospital;
  loginEmail: string;
  tempPassword: string;
}

export async function approvePartnerRequest(
  id: string,
  _token: string,
  payload: ApproveHospitalPayload,
): Promise<ApiHospitalApprovalResult> {
  const { data, error } = await supabase.rpc('superadmin_approve_hospital', {
    p_request_id: id,
    p_region: payload.region,
    p_state: payload.state,
    p_type: payload.type,
    p_address: payload.address,
    p_lat: payload.lat,
    p_lng: payload.lng,
    p_notes: payload.notes || null,
  });
  if (error) throwSbError(error, 'Failed to approve hospital partner request');
  return data as ApiHospitalApprovalResult;
}

export async function reissuePartnerRequestCredentials(id: string, _token: string): Promise<ApiHospitalApprovalResult> {
  const { data, error } = await supabase.rpc('superadmin_reissue_hospital_credentials', {
    p_request_id: id,
  });
  if (error) throwSbError(error, 'Failed to reissue hospital credentials');
  return data as ApiHospitalApprovalResult;
}

export async function rejectPartnerRequest(id: string, _token: string, reason: string): Promise<ApiHospitalPartnerRequest> {
  const { data, error } = await supabase
    .from('hospital_partner_requests')
    .update({ status: 'Rejected', decision_notes: reason })
    .eq('id', id)
    .select('*')
    .single();
  if (error || !data) throwSbError(error);
  return mapPartnerRequest(data);
}

export async function requestPartnerRequestInfo(id: string, _token: string, notes?: string): Promise<ApiHospitalPartnerRequest> {
  const { data, error } = await supabase
    .from('hospital_partner_requests')
    .update({ status: 'Info Requested', decision_notes: notes || null })
    .eq('id', id)
    .select('*')
    .single();
  if (error || !data) throwSbError(error);
  return mapPartnerRequest(data);
}

// ---------------- Notifications ----------------

export async function listNotifications(_token: string): Promise<ApiNotification[]> {
  const ctx = await getAuthContext();
  const [{ data, error }, { data: reads }] = await Promise.all([
    supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(50),
    supabase.from('notification_reads').select('notification_id').eq('user_id', ctx.authUserId),
  ]);
  if (error) throwSbError(error);
  const readSet = new Set((reads || []).map((r: any) => r.notification_id));
  return (data || []).map((n: any) => ({
    id: n.id,
    targetRole: n.target_role,
    targetHospitalId: n.target_hospital_id ?? null,
    title: n.title,
    message: n.message,
    enquiryId: n.enquiry_id ?? null,
    read: Boolean(n.read || readSet.has(n.id)),
    createdAt: n.created_at,
  }));
}

export type NotificationAudience = 'All Users' | 'Admins' | 'Volunteers' | 'Hospitals' | 'Patients';

const AUDIENCE_TO_ROLES: Record<NotificationAudience, string[]> = {
  'All Users': ['admin', 'volunteer', 'hospital', 'patient'],
  Admins: ['admin'],
  Volunteers: ['volunteer'],
  Hospitals: ['hospital'],
  Patients: ['patient'],
};

export async function broadcastNotification(
  _token: string,
  audience: NotificationAudience,
  title: string,
  message: string,
): Promise<{ recipientCount: number }> {
  const roles = AUDIENCE_TO_ROLES[audience] || ['admin'];
  const rows = roles.map((r) => ({ target_role: r, title, message }));
  const { error } = await supabase.from('notifications').insert(rows);
  if (error) throwSbError(error);
  return { recipientCount: rows.length };
}

export async function markNotificationRead(id: string, _token: string): Promise<ApiNotification> {
  const ctx = await getAuthContext();
  await supabase
    .from('notification_reads')
    .upsert({ notification_id: id, user_id: ctx.authUserId }, { onConflict: 'notification_id,user_id' });
  const { data, error } = await supabase.from('notifications').select('*').eq('id', id).single();
  if (error || !data) throwSbError(error);
  return {
    id: data.id,
    targetRole: data.target_role,
    targetHospitalId: data.target_hospital_id ?? null,
    title: data.title,
    message: data.message,
    enquiryId: data.enquiry_id ?? null,
    read: true,
    createdAt: data.created_at,
  };
}

// ---------------- Patients ----------------

export interface ApiPatient {
  id: string;
  patientRefId: string;
  name: string;
  email: string;
  phone: string;
  emailVerified: boolean;
  createdAt: string;
}

function mapPatient(row: any): ApiPatient {
  return {
    id: row.id,
    patientRefId: row.patient_ref_id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    emailVerified: row.email_verified,
    createdAt: row.created_at,
  };
}

export interface RegisterPatientPayload {
  name: string;
  email: string;
  phone: string;
  password: string;
}

export async function registerPatient(payload: RegisterPatientPayload): Promise<ApiPatient> {
  const { data, error } = await supabase.auth.signUp({
    email: payload.email.trim().toLowerCase(),
    password: payload.password,
    options: {
      data: {
        portal: 'patient',
        name: payload.name,
        phone: payload.phone,
      },
    },
  });
  if (error || !data.user) throwSbError(error, 'Failed to register patient');
  return {
    id: data.user.id,
    patientRefId: 'PENDING',
    name: payload.name,
    email: payload.email.trim().toLowerCase(),
    phone: payload.phone,
    emailVerified: Boolean(data.user.email_confirmed_at),
    createdAt: new Date().toISOString(),
  };
}

export async function verifyPatientEmail(email: string, code: string): Promise<TokenResponse> {
  const { data, error } = await supabase.auth.verifyOtp({
    email: email.trim().toLowerCase(),
    token: code.trim(),
    type: 'signup',
  });
  if (error || !data.session || !data.user) throwSbError(error, 'Invalid or expired verification code');
  return {
    accessToken: data.session.access_token,
    tokenType: 'bearer',
    role: 'patient',
    name: (data.user.user_metadata?.name as string) || data.user.email || 'Patient',
  };
}

export async function requestPatientPasswordReset(email: string): Promise<{ message: string }> {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase());
  if (error) throwSbError(error);
  return { message: 'If an account exists, a password reset link/code has been sent to your email.' };
}

export async function resetPatientPassword(email: string, code: string, newPassword: string): Promise<{ message: string }> {
  const { error: otpErr } = await supabase.auth.verifyOtp({
    email: email.trim().toLowerCase(),
    token: code.trim(),
    type: 'recovery',
  });
  if (otpErr) throwSbError(otpErr, 'Invalid or expired reset code');
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throwSbError(error);
  return { message: 'Password reset successfully.' };
}

export async function getMyPatientProfile(_token: string): Promise<ApiPatient> {
  const ctx = await getAuthContext();
  const { data, error } = await supabase
    .from('patients')
    .select('*')
    .eq('auth_user_id', ctx.authUserId)
    .single();
  if (error || !data) throwSbError(error, 'Patient profile not found');
  return mapPatient(data);
}

export async function updateMyPatientProfile(_token: string, payload: { name?: string; phone?: string }): Promise<ApiPatient> {
  const ctx = await getAuthContext();
  const { data, error } = await supabase
    .from('patients')
    .update(payload)
    .eq('auth_user_id', ctx.authUserId)
    .select('*')
    .single();
  if (error || !data) throwSbError(error);
  return mapPatient(data);
}

export async function listMyPatientEnquiries(_token: string): Promise<ApiPatientEnquiry[]> {
  const ctx = await getAuthContext();
  const { data, error } = await supabase
    .from('patient_enquiries')
    .select('*, timeline_events(*), uploaded_reports(*), appointments(*)')
    .eq('patient_id', ctx.patientId)
    .order('created_at', { ascending: false });
  if (error) throwSbError(error);
  return (data || []).map(mapEnquiry);
}

// ---------------- Patient Records ----------------

export interface ApiPatientRecord {
  id: string;
  recordId: string;
  name: string;
  age: number;
  gender: string;
  diagnosis: string;
  hospitalId: string | null;
  hospitalName: string | null;
  assignedVolunteerId: string | null;
  assignedVolunteerName: string | null;
  financialAidStatus: 'Not Requested' | 'Pending Review' | 'Approved' | 'Disbursed' | 'Rejected';
  financialAidAmount: number | null;
  reportUrl: string | null;
  caseStatus: 'Under Treatment' | 'Recovered' | 'Screened - Healthy' | 'Follow-up';
  ngoReferralId: string | null;
  treatmentStatus: 'Under Review' | 'Under Treatment' | 'Completed' | 'Referred' | 'Emergency';
  cancerStage: string | null;
  assignedDoctorId: string | null;
  assignedDoctorName: string | null;
  admissionDate: string | null;
  remarks: string;
  prescriptionUploaded: boolean;
  reportsCount: number;
  estimatedCost: number | null;
  verifiedCost: number | null;
  costVerificationStatus: 'Pending Verification' | 'Cost Verified' | null;
  createdAt: string;
  updatedAt: string;
}

function mapPatientRecord(row: any): ApiPatientRecord {
  const est = row.estimated_cost != null ? Number(row.estimated_cost) : null;
  const ver = row.verified_cost != null ? Number(row.verified_cost) : null;
  const reportsArr = row.hospital_reports || [];
  return {
    id: row.id,
    recordId: row.record_id,
    name: row.name,
    age: row.age,
    gender: row.gender,
    diagnosis: row.diagnosis,
    hospitalId: row.hospital_id ?? null,
    hospitalName: row.hospital_name ?? null,
    assignedVolunteerId: row.assigned_volunteer_id ?? null,
    assignedVolunteerName: row.assigned_volunteer_name ?? null,
    financialAidStatus: row.financial_aid_status,
    financialAidAmount: row.financial_aid_amount != null ? Number(row.financial_aid_amount) : null,
    reportUrl: row.report_url ?? null,
    caseStatus: row.case_status,
    ngoReferralId: row.ngo_referral_id ?? null,
    treatmentStatus: row.treatment_status,
    cancerStage: row.cancer_stage ?? null,
    assignedDoctorId: row.assigned_doctor_id ?? null,
    assignedDoctorName: row.assigned_doctor_name ?? null,
    admissionDate: row.admission_date ?? null,
    remarks: row.remarks || '',
    prescriptionUploaded: Boolean(row.prescription_uploaded),
    reportsCount: reportsArr.length,
    estimatedCost: est,
    verifiedCost: ver,
    costVerificationStatus: ver != null ? 'Cost Verified' : est != null ? 'Pending Verification' : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export interface PatientRecordPayload {
  name: string;
  age: number;
  gender: string;
  diagnosis: string;
  hospitalId?: string | null;
  hospitalName?: string | null;
  financialAidStatus: ApiPatientRecord['financialAidStatus'];
  financialAidAmount?: number | null;
  caseStatus: ApiPatientRecord['caseStatus'];
}

export async function listPatientRecords(_token: string): Promise<ApiPatientRecord[]> {
  const { data, error } = await supabase
    .from('patient_records')
    .select('*, hospital_reports(id)')
    .order('created_at', { ascending: false });
  if (error) throwSbError(error);
  return (data || []).map(mapPatientRecord);
}

export async function createPatientRecord(_token: string, payload: PatientRecordPayload): Promise<ApiPatientRecord> {
  const recordId = `CASE-${new Date().getUTCFullYear()}-${randomDigits(7)}`;
  const { data, error } = await supabase
    .from('patient_records')
    .insert({
      record_id: recordId,
      name: payload.name,
      age: payload.age,
      gender: payload.gender,
      diagnosis: payload.diagnosis,
      hospital_id: payload.hospitalId || null,
      hospital_name: payload.hospitalName || null,
      financial_aid_status: payload.financialAidStatus,
      financial_aid_amount: payload.financialAidAmount ?? null,
      case_status: payload.caseStatus,
    })
    .select('*, hospital_reports(id)')
    .single();
  if (error || !data) throwSbError(error);
  return mapPatientRecord(data);
}

export async function updatePatientRecord(id: string, _token: string, payload: PatientRecordPayload): Promise<ApiPatientRecord> {
  const { data, error } = await supabase
    .from('patient_records')
    .update({
      name: payload.name,
      age: payload.age,
      gender: payload.gender,
      diagnosis: payload.diagnosis,
      hospital_id: payload.hospitalId || null,
      hospital_name: payload.hospitalName || null,
      financial_aid_status: payload.financialAidStatus,
      financial_aid_amount: payload.financialAidAmount ?? null,
      case_status: payload.caseStatus,
    })
    .eq('id', id)
    .select('*, hospital_reports(id)')
    .single();
  if (error || !data) throwSbError(error);
  return mapPatientRecord(data);
}

export async function deletePatientRecord(id: string, _token: string): Promise<void> {
  const { error } = await supabase.from('patient_records').delete().eq('id', id);
  if (error) throwSbError(error);
}

// ---------------- Hospital Doctors ----------------

export interface ApiHospitalDoctor {
  id: string;
  hospitalId: string;
  name: string;
  specialty: string;
  qualification: string;
  experienceYears: number;
  phone: string;
  email: string;
  availability: 'Available' | 'In Surgery' | 'On Leave';
  assignedPatientsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface HospitalDoctorPayload {
  name: string;
  specialty: string;
  qualification: string;
  experienceYears: number;
  phone: string;
  email: string;
  availability: 'Available' | 'In Surgery' | 'On Leave';
}

function mapHospitalDoctor(row: any, count = 0): ApiHospitalDoctor {
  return {
    id: row.id,
    hospitalId: row.hospital_id,
    name: row.name,
    specialty: row.specialty,
    qualification: row.qualification,
    experienceYears: row.experience_years,
    phone: row.phone,
    email: row.email,
    availability: row.availability,
    assignedPatientsCount: count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listMyHospitalDoctors(_token: string): Promise<ApiHospitalDoctor[]> {
  const ctx = await getAuthContext();
  const [{ data, error }, { data: records }] = await Promise.all([
    supabase.from('hospital_doctors').select('*').eq('hospital_id', ctx.hospitalId).order('name'),
    supabase.from('patient_records').select('assigned_doctor_id').eq('hospital_id', ctx.hospitalId),
  ]);
  if (error) throwSbError(error);
  const counts: Record<string, number> = {};
  for (const r of records || []) {
    if (r.assigned_doctor_id) counts[r.assigned_doctor_id] = (counts[r.assigned_doctor_id] || 0) + 1;
  }
  return (data || []).map((d: any) => mapHospitalDoctor(d, counts[d.id] || 0));
}

export async function addMyHospitalDoctor(payload: HospitalDoctorPayload, _token: string): Promise<ApiHospitalDoctor> {
  const ctx = await getAuthContext();
  const { data, error } = await supabase
    .from('hospital_doctors')
    .insert({
      hospital_id: ctx.hospitalId,
      name: payload.name,
      specialty: payload.specialty,
      qualification: payload.qualification,
      experience_years: payload.experienceYears,
      phone: payload.phone,
      email: payload.email,
      availability: payload.availability,
    })
    .select('*')
    .single();
  if (error || !data) throwSbError(error);
  return mapHospitalDoctor(data, 0);
}

export async function updateMyHospitalDoctorAvailability(id: string, availability: string, _token: string): Promise<ApiHospitalDoctor> {
  const { data, error } = await supabase
    .from('hospital_doctors')
    .update({ availability })
    .eq('id', id)
    .select('*')
    .single();
  if (error || !data) throwSbError(error);
  return mapHospitalDoctor(data, 0);
}

export async function removeMyHospitalDoctor(id: string, _token: string): Promise<void> {
  const { error } = await supabase.from('hospital_doctors').delete().eq('id', id);
  if (error) throwSbError(error);
}

// ---------------- NGO Referrals ----------------

export interface ApiNgoReferral {
  id: string;
  hospitalId: string;
  patientName: string;
  age: number;
  gender: string;
  referralDate: string;
  priority: 'Normal' | 'Urgent' | 'Critical';
  cancerType: string;
  recommendedDepartment: string;
  referredByNgoAgent: string;
  status: 'Pending Action' | 'Accepted' | 'Declined';
  declineReason?: string | null;
  createdAt: string;
  updatedAt: string;
}

function mapNgoReferral(row: any): ApiNgoReferral {
  return {
    id: row.id,
    hospitalId: row.hospital_id,
    patientName: row.patient_name,
    age: row.age,
    gender: row.gender,
    referralDate: row.referral_date,
    priority: row.priority,
    cancerType: row.cancer_type,
    recommendedDepartment: row.recommended_department,
    referredByNgoAgent: row.referred_by_ngo_agent,
    status: row.status,
    declineReason: row.decline_reason ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listMyNgoReferrals(_token: string): Promise<ApiNgoReferral[]> {
  const ctx = await getAuthContext();
  const { data, error } = await supabase
    .from('ngo_referrals')
    .select('*')
    .eq('hospital_id', ctx.hospitalId)
    .order('created_at', { ascending: false });
  if (error) throwSbError(error);
  return (data || []).map(mapNgoReferral);
}

export async function acceptMyNgoReferral(id: string, _token: string): Promise<ApiNgoReferral> {
  const { data, error } = await supabase
    .from('ngo_referrals')
    .update({ status: 'Accepted' })
    .eq('id', id)
    .select('*')
    .single();
  if (error || !data) throwSbError(error);
  return mapNgoReferral(data);
}

export async function declineMyNgoReferral(id: string, reason: string, _token: string): Promise<ApiNgoReferral> {
  const { data, error } = await supabase
    .from('ngo_referrals')
    .update({ status: 'Declined', decline_reason: reason })
    .eq('id', id)
    .select('*')
    .single();
  if (error || !data) throwSbError(error);
  return mapNgoReferral(data);
}

// ---------------- Hospital Patient Records ----------------

export interface PatientRecordHospitalPatchPayload {
  treatmentStatus?: ApiPatientRecord['treatmentStatus'];
  cancerStage?: string | null;
  assignedDoctorId?: string | null;
  admissionDate?: string | null;
  remarks?: string;
  estimatedCost?: number | null;
}

export async function listMyPatientRecords(_token: string): Promise<ApiPatientRecord[]> {
  const ctx = await getAuthContext();
  const { data, error } = await supabase
    .from('patient_records')
    .select('*, hospital_reports(id)')
    .eq('hospital_id', ctx.hospitalId)
    .order('created_at', { ascending: false });
  if (error) throwSbError(error);
  return (data || []).map(mapPatientRecord);
}

export async function updateMyPatientRecord(id: string, _token: string, payload: PatientRecordHospitalPatchPayload): Promise<ApiPatientRecord> {
  const updateBody: Record<string, any> = {};
  if (payload.treatmentStatus !== undefined) updateBody.treatment_status = payload.treatmentStatus;
  if (payload.cancerStage !== undefined) updateBody.cancer_stage = payload.cancerStage;
  if (payload.admissionDate !== undefined) updateBody.admission_date = payload.admissionDate;
  if (payload.remarks !== undefined) updateBody.remarks = payload.remarks;
  if (payload.estimatedCost !== undefined) updateBody.estimated_cost = payload.estimatedCost;
  if (payload.assignedDoctorId !== undefined) {
    updateBody.assigned_doctor_id = payload.assignedDoctorId;
    if (payload.assignedDoctorId) {
      const { data: doc } = await supabase
        .from('hospital_doctors')
        .select('name')
        .eq('id', payload.assignedDoctorId)
        .maybeSingle();
      updateBody.assigned_doctor_name = doc?.name || null;
    } else {
      updateBody.assigned_doctor_name = null;
    }
  }

  const { data, error } = await supabase
    .from('patient_records')
    .update(updateBody)
    .eq('id', id)
    .select('*, hospital_reports(id)')
    .single();
  if (error || !data) throwSbError(error);
  return mapPatientRecord(data);
}

export async function verifyMyPatientCost(id: string, verifiedAmount: number, _token: string): Promise<ApiPatientRecord> {
  const { data, error } = await supabase
    .from('patient_records')
    .update({ verified_cost: verifiedAmount })
    .eq('id', id)
    .select('*, hospital_reports(id)')
    .single();
  if (error || !data) throwSbError(error);
  return mapPatientRecord(data);
}

// ---------------- Hospital Medical Reports ----------------

export interface ApiHospitalReport {
  id: string;
  patientRecordId: string;
  patientName: string;
  reportType: 'Prescription' | 'Lab Test' | 'Biopsy' | 'CT/MRI Scan' | 'Discharge Summary';
  uploadedByDoctorId: string | null;
  uploadedByDoctorName: string | null;
  fileName: string;
  fileSize: string;
  fileType: string;
  createdAt: string;
}

function mapHospitalReport(row: any): ApiHospitalReport {
  return {
    id: row.id,
    patientRecordId: row.patient_record_id,
    patientName: row.patient_name,
    reportType: row.report_type,
    uploadedByDoctorId: row.uploaded_by_doctor_id ?? null,
    uploadedByDoctorName: row.uploaded_by_doctor_name ?? null,
    fileName: row.file_name,
    fileSize: row.file_size,
    fileType: row.file_type,
    createdAt: row.created_at,
  };
}

export async function listMyHospitalReports(_token: string, patientRecordId?: string): Promise<ApiHospitalReport[]> {
  const ctx = await getAuthContext();
  let query = supabase
    .from('hospital_reports')
    .select('*')
    .eq('hospital_id', ctx.hospitalId)
    .order('created_at', { ascending: false });
  if (patientRecordId) query = query.eq('patient_record_id', patientRecordId);
  const { data, error } = await query;
  if (error) throwSbError(error);
  return (data || []).map(mapHospitalReport);
}

export async function uploadMyHospitalReport(
  file: File,
  patientRecordId: string,
  reportType: ApiHospitalReport['reportType'],
  uploadedByDoctorId: string | null,
  _token: string,
): Promise<ApiHospitalReport> {
  const ctx = await getAuthContext();
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storageKey = `hospital-reports/${ctx.hospitalId}/${crypto.randomUUID()}_${safeName}`;
  const { error: uploadErr } = await supabase.storage.from('medical-reports').upload(storageKey, file, {
    contentType: file.type,
  });
  if (uploadErr) throwSbError(uploadErr, 'Failed to upload report');

  const { data: rec } = await supabase.from('patient_records').select('name').eq('id', patientRecordId).single();
  let docName: string | null = null;
  if (uploadedByDoctorId) {
    const { data: doc } = await supabase.from('hospital_doctors').select('name').eq('id', uploadedByDoctorId).maybeSingle();
    docName = doc?.name || null;
  }

  const { data, error } = await supabase
    .from('hospital_reports')
    .insert({
      patient_record_id: patientRecordId,
      patient_name: rec?.name || 'Patient',
      hospital_id: ctx.hospitalId,
      report_type: reportType,
      uploaded_by_doctor_id: uploadedByDoctorId,
      uploaded_by_doctor_name: docName,
      file_name: file.name,
      file_size: formatBytes(file.size),
      file_type: file.type,
      storage_key: storageKey,
    })
    .select('*')
    .single();
  if (error || !data) throwSbError(error);

  if (reportType === 'Prescription') {
    await supabase.from('patient_records').update({ prescription_uploaded: true }).eq('id', patientRecordId);
  }
  return mapHospitalReport(data);
}

export async function downloadMyHospitalReport(reportId: string, _token: string, filename: string): Promise<void> {
  const { data: rep, error: repErr } = await supabase
    .from('hospital_reports')
    .select('storage_key')
    .eq('id', reportId)
    .single();
  if (repErr || !rep) throwSbError(repErr, 'Report not found');

  const { data: blob, error } = await supabase.storage.from('medical-reports').download(rep.storage_key);
  if (error || !blob) throwSbError(error, 'Failed to download report');

  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(objectUrl);
}

// ---------------- Donations ----------------

export interface ApiDonation {
  id: string;
  donorName: string;
  donorType: 'Individual' | 'Corporate' | 'Foundation' | 'NGO';
  amount: number;
  paymentMethod: 'UPI' | 'Net Banking' | 'Card' | 'Cheque' | 'Razorpay';
  receiptSent: boolean;
  sponsorshipCampaign: string | null;
  createdAt: string;
}

export interface DonationPayload {
  donorName: string;
  donorType: ApiDonation['donorType'];
  amount: number;
  paymentMethod: ApiDonation['paymentMethod'];
  sponsorshipCampaign?: string | null;
}

function mapDonation(row: any): ApiDonation {
  return {
    id: row.id,
    donorName: row.donor_name,
    donorType: row.donor_type,
    amount: Number(row.amount),
    paymentMethod: row.payment_method,
    receiptSent: Boolean(row.receipt_sent),
    sponsorshipCampaign: row.sponsorship_campaign ?? null,
    createdAt: row.created_at,
  };
}

export async function listDonations(_token: string): Promise<ApiDonation[]> {
  const { data, error } = await supabase.from('donations').select('*').order('created_at', { ascending: false });
  if (error) throwSbError(error);
  return (data || []).map(mapDonation);
}

export async function createDonation(_token: string, payload: DonationPayload): Promise<ApiDonation> {
  const { data, error } = await supabase
    .from('donations')
    .insert({
      donor_name: payload.donorName,
      donor_type: payload.donorType,
      amount: payload.amount,
      payment_method: payload.paymentMethod,
      sponsorship_campaign: payload.sponsorshipCampaign || null,
    })
    .select('*')
    .single();
  if (error || !data) throwSbError(error);
  return mapDonation(data);
}

export async function sendDonationReceipt(id: string, _token: string): Promise<ApiDonation> {
  const { data, error } = await supabase
    .from('donations')
    .update({ receipt_sent: true })
    .eq('id', id)
    .select('*')
    .single();
  if (error || !data) throwSbError(error);
  return mapDonation(data);
}

// ---------------- Volunteer Feedback ----------------

export interface ApiVolunteerFeedback {
  id: string;
  volunteerId: string | null;
  volunteerName: string;
  campaignName: string;
  rating: number;
  comment: string;
  status: 'New' | 'Reviewed' | 'Responded';
  response: string | null;
  createdAt: string;
}

function mapVolunteerFeedback(row: any): ApiVolunteerFeedback {
  return {
    id: row.id,
    volunteerId: row.volunteer_id ?? null,
    volunteerName: row.volunteer_name,
    campaignName: row.campaign_name,
    rating: row.rating,
    comment: row.comment,
    status: row.status,
    response: row.response ?? null,
    createdAt: row.created_at,
  };
}

export async function listVolunteerFeedback(_token: string): Promise<ApiVolunteerFeedback[]> {
  const { data, error } = await supabase.from('volunteer_feedback').select('*').order('created_at', { ascending: false });
  if (error) throwSbError(error);
  return (data || []).map(mapVolunteerFeedback);
}

export async function respondToVolunteerFeedback(id: string, _token: string, response: string): Promise<ApiVolunteerFeedback> {
  const { data, error } = await supabase
    .from('volunteer_feedback')
    .update({ status: 'Responded', response })
    .eq('id', id)
    .select('*')
    .single();
  if (error || !data) throwSbError(error);
  return mapVolunteerFeedback(data);
}

export async function listMyVolunteerFeedback(_token: string): Promise<ApiVolunteerFeedback[]> {
  const ctx = await getAuthContext();
  const { data, error } = await supabase
    .from('volunteer_feedback')
    .select('*')
    .eq('volunteer_id', ctx.volunteerId)
    .order('created_at', { ascending: false });
  if (error) throwSbError(error);
  return (data || []).map(mapVolunteerFeedback);
}

export interface SubmitVolunteerFeedbackPayload {
  campaignName: string;
  rating: number;
  comment: string;
}

export async function submitMyVolunteerFeedback(payload: SubmitVolunteerFeedbackPayload, _token: string): Promise<ApiVolunteerFeedback> {
  const vol = await getMyVolunteerProfile(_token);
  const { data, error } = await supabase
    .from('volunteer_feedback')
    .insert({
      volunteer_id: vol.id,
      volunteer_name: vol.name,
      campaign_name: payload.campaignName,
      rating: payload.rating,
      comment: payload.comment,
      status: 'New',
    })
    .select('*')
    .single();
  if (error || !data) throwSbError(error);
  return mapVolunteerFeedback(data);
}

// ---------------- Volunteer Issue Reports ----------------

export interface ApiVolunteerIssueReport {
  id: string;
  volunteerId: string;
  volunteerName: string;
  category: string;
  description: string;
  status: 'New' | 'Reviewed' | 'Resolved';
  resolutionNotes: string | null;
  createdAt: string;
}

function mapVolunteerIssue(row: any): ApiVolunteerIssueReport {
  return {
    id: row.id,
    volunteerId: row.volunteer_id,
    volunteerName: row.volunteer_name,
    category: row.category,
    description: row.description,
    status: row.status,
    resolutionNotes: row.resolution_notes ?? null,
    createdAt: row.created_at,
  };
}

export async function listVolunteerIssues(_token: string): Promise<ApiVolunteerIssueReport[]> {
  const { data, error } = await supabase.from('volunteer_issue_reports').select('*').order('created_at', { ascending: false });
  if (error) throwSbError(error);
  return (data || []).map(mapVolunteerIssue);
}

export async function resolveVolunteerIssue(id: string, _token: string, resolutionNotes?: string): Promise<ApiVolunteerIssueReport> {
  const { data, error } = await supabase
    .from('volunteer_issue_reports')
    .update({ status: 'Resolved', resolution_notes: resolutionNotes || null })
    .eq('id', id)
    .select('*')
    .single();
  if (error || !data) throwSbError(error);
  return mapVolunteerIssue(data);
}

export async function listMyVolunteerIssues(_token: string): Promise<ApiVolunteerIssueReport[]> {
  const ctx = await getAuthContext();
  const { data, error } = await supabase
    .from('volunteer_issue_reports')
    .select('*')
    .eq('volunteer_id', ctx.volunteerId)
    .order('created_at', { ascending: false });
  if (error) throwSbError(error);
  return (data || []).map(mapVolunteerIssue);
}

export interface SubmitVolunteerIssuePayload {
  category: string;
  description: string;
}

export async function submitMyVolunteerIssue(payload: SubmitVolunteerIssuePayload, _token: string): Promise<ApiVolunteerIssueReport> {
  const vol = await getMyVolunteerProfile(_token);
  const { data, error } = await supabase
    .from('volunteer_issue_reports')
    .insert({
      volunteer_id: vol.id,
      volunteer_name: vol.name,
      category: payload.category,
      description: payload.description,
      status: 'New',
    })
    .select('*')
    .single();
  if (error || !data) throwSbError(error);
  return mapVolunteerIssue(data);
}

// ---------------- Blog Articles ----------------

export interface ApiBlogArticle {
  id: string;
  title: string;
  summary: string;
  content: string;
  author: string;
  role: string | null;
  date: string;
  readTime: string | null;
  category: string;
  image: string | null;
  tags: string[];
}

export interface BlogArticlePayload {
  title: string;
  summary: string;
  content: string;
  author: string;
  role?: string | null;
  date: string;
  readTime?: string | null;
  category: string;
  image?: string | null;
  tags: string[];
}

function mapBlog(row: any): ApiBlogArticle {
  return {
    id: row.id,
    title: row.title,
    summary: row.summary || '',
    content: row.content,
    author: row.author,
    role: row.role ?? null,
    date: row.date,
    readTime: row.read_time ?? null,
    category: row.category,
    image: row.image ?? null,
    tags: row.tags || [],
  };
}

export async function listBlogs(): Promise<ApiBlogArticle[]> {
  const { data, error } = await supabase.from('blog_articles').select('*').order('created_at', { ascending: false });
  if (error) throwSbError(error);
  return (data || []).map(mapBlog);
}

export async function createBlog(_token: string, payload: BlogArticlePayload): Promise<ApiBlogArticle> {
  const { data, error } = await supabase
    .from('blog_articles')
    .insert({
      title: payload.title,
      summary: payload.summary,
      content: payload.content,
      author: payload.author,
      role: payload.role || null,
      date: payload.date,
      read_time: payload.readTime || null,
      category: payload.category,
      image: payload.image || null,
      tags: payload.tags || [],
    })
    .select('*')
    .single();
  if (error || !data) throwSbError(error);
  return mapBlog(data);
}

export async function deleteBlog(id: string, _token: string): Promise<void> {
  const { error } = await supabase.from('blog_articles').delete().eq('id', id);
  if (error) throwSbError(error);
}

// ---------------- Survivor Story Submissions ----------------

export interface ApiSurvivorStory {
  id: string;
  name: string;
  storyTitle: string;
  cancerType: string;
  content: string;
  inspiration: string | null;
  email: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  rejectionReason: string | null;
  blogArticleId: string | null;
  createdAt: string;
  reviewedAt: string | null;
}

export interface SurvivorStorySubmitPayload {
  name: string;
  storyTitle: string;
  cancerType: string;
  content: string;
  inspiration?: string | null;
  email: string;
}

function mapSurvivorStory(row: any): ApiSurvivorStory {
  return {
    id: row.id,
    name: row.name,
    storyTitle: row.story_title,
    cancerType: row.cancer_type,
    content: row.content,
    inspiration: row.inspiration ?? null,
    email: row.email,
    status: row.status,
    rejectionReason: row.rejection_reason ?? null,
    blogArticleId: row.blog_article_id ?? null,
    createdAt: row.created_at,
    reviewedAt: row.reviewed_at ?? null,
  };
}

export async function submitSurvivorStory(payload: SurvivorStorySubmitPayload): Promise<ApiSurvivorStory> {
  const id = crypto.randomUUID();
  const { error } = await supabase.from('survivor_story_submissions').insert({
    id,
    name: payload.name,
    story_title: payload.storyTitle,
    cancer_type: payload.cancerType,
    content: payload.content,
    inspiration: payload.inspiration || null,
    email: payload.email,
    status: 'Pending',
  });
  if (error) throwSbError(error);
  return {
    id,
    name: payload.name,
    storyTitle: payload.storyTitle,
    cancerType: payload.cancerType,
    content: payload.content,
    inspiration: payload.inspiration || null,
    email: payload.email,
    status: 'Pending',
    rejectionReason: null,
    blogArticleId: null,
    createdAt: new Date().toISOString(),
    reviewedAt: null,
  };
}

export async function listSurvivorStories(_token: string, status?: string): Promise<ApiSurvivorStory[]> {
  let query = supabase.from('survivor_story_submissions').select('*').order('created_at', { ascending: false });
  if (status) query = query.eq('status', status);
  const { data, error } = await query;
  if (error) throwSbError(error);
  return (data || []).map(mapSurvivorStory);
}

export async function approveSurvivorStory(id: string, _token: string): Promise<ApiSurvivorStory> {
  const { data: story, error: sErr } = await supabase
    .from('survivor_story_submissions')
    .select('*')
    .eq('id', id)
    .single();
  if (sErr || !story) throwSbError(sErr, 'Story not found');

  const { data: blog, error: bErr } = await supabase
    .from('blog_articles')
    .insert({
      title: story.story_title,
      summary: story.inspiration || story.content.slice(0, 140),
      content: story.content,
      author: story.name,
      role: `${story.cancer_type} Survivor`,
      date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      read_time: '4 min read',
      category: 'Survivors',
      tags: [story.cancer_type, 'Survivor Story'],
    })
    .select('id')
    .single();
  if (bErr) throwSbError(bErr);

  const { data, error } = await supabase
    .from('survivor_story_submissions')
    .update({ status: 'Approved', blog_article_id: blog.id, reviewed_at: new Date().toISOString() })
    .eq('id', id)
    .select('*')
    .single();
  if (error || !data) throwSbError(error);
  return mapSurvivorStory(data);
}

export async function rejectSurvivorStory(id: string, reason: string | undefined, _token: string): Promise<ApiSurvivorStory> {
  const { data, error } = await supabase
    .from('survivor_story_submissions')
    .update({ status: 'Rejected', rejection_reason: reason || null, reviewed_at: new Date().toISOString() })
    .eq('id', id)
    .select('*')
    .single();
  if (error || !data) throwSbError(error);
  return mapSurvivorStory(data);
}

// ---------------- Events ----------------

export interface ApiEvent {
  id: string;
  title: string;
  type: string;
  image: string | null;
  date: string;
  time: string;
  location: string;
  description: string;
  category: string;
  registeredCount: number;
  capacity: number;
  status: 'Scheduled' | 'Completed' | 'Cancelled';
  hospitalId: string | null;
}

export interface EventPayload {
  title: string;
  type: string;
  image?: string | null;
  date: string;
  time: string;
  location: string;
  description: string;
  category: string;
  registeredCount?: number;
  capacity: number;
  status?: ApiEvent['status'];
}

function mapEvent(row: any): ApiEvent {
  return {
    id: row.id,
    title: row.title,
    type: row.type,
    image: row.image ?? null,
    date: row.date,
    time: row.time,
    location: row.location,
    description: row.description || '',
    category: row.category,
    registeredCount: row.registered_count || 0,
    capacity: row.capacity || 0,
    status: row.status,
    hospitalId: row.hospital_id ?? null,
  };
}

export async function listEvents(): Promise<ApiEvent[]> {
  const { data, error } = await supabase.from('events').select('*').order('created_at', { ascending: false });
  if (error) throwSbError(error);
  return (data || []).map(mapEvent);
}

export async function listMyEvents(_token: string): Promise<ApiEvent[]> {
  const ctx = await getAuthContext();
  const { data, error } = await supabase
    .from('events')
    .select('*')
    .eq('hospital_id', ctx.hospitalId)
    .order('created_at', { ascending: false });
  if (error) throwSbError(error);
  return (data || []).map(mapEvent);
}

export async function createEvent(_token: string, payload: EventPayload): Promise<ApiEvent> {
  const { data, error } = await supabase
    .from('events')
    .insert({
      title: payload.title,
      type: payload.type,
      image: payload.image || null,
      date: payload.date,
      time: payload.time,
      location: payload.location,
      description: payload.description,
      category: payload.category,
      registered_count: payload.registeredCount ?? 0,
      capacity: payload.capacity,
      status: payload.status || 'Scheduled',
    })
    .select('*')
    .single();
  if (error || !data) throwSbError(error);
  return mapEvent(data);
}

export async function deleteEvent(id: string, _token: string): Promise<void> {
  const { error } = await supabase.from('events').delete().eq('id', id);
  if (error) throwSbError(error);
}

export async function updateEvent(id: string, _token: string, payload: EventPayload): Promise<ApiEvent> {
  const { data, error } = await supabase
    .from('events')
    .update({
      title: payload.title,
      type: payload.type,
      image: payload.image || null,
      date: payload.date,
      time: payload.time,
      location: payload.location,
      description: payload.description,
      category: payload.category,
      registered_count: payload.registeredCount ?? 0,
      capacity: payload.capacity,
      status: payload.status || 'Scheduled',
    })
    .eq('id', id)
    .select('*')
    .single();
  if (error || !data) throwSbError(error);
  return mapEvent(data);
}

// ---------------- Volunteer Campaign Enrollment ----------------

export interface ApiVolunteerCampaignEnrollment {
  id: string;
  eventId: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  decisionNotes: string | null;
  enrolledAt: string;
  checkedInAt: string | null;
  event: ApiEvent;
}

export interface ApiVolunteerCampaignEnrollmentAdmin extends ApiVolunteerCampaignEnrollment {
  volunteer: { id: string; name: string; email: string };
}

function mapEnrollment(row: any): ApiVolunteerCampaignEnrollment {
  return {
    id: row.id,
    eventId: row.event_id,
    status: row.status,
    decisionNotes: row.decision_notes ?? null,
    enrolledAt: row.enrolled_at,
    checkedInAt: row.checked_in_at ?? null,
    event: mapEvent(row.events),
  };
}

export async function listMyCampaigns(_token: string): Promise<ApiVolunteerCampaignEnrollment[]> {
  const ctx = await getAuthContext();
  const { data, error } = await supabase
    .from('volunteer_campaign_enrollments')
    .select('*, events(*)')
    .eq('volunteer_id', ctx.volunteerId)
    .order('enrolled_at', { ascending: false });
  if (error) throwSbError(error);
  return (data || []).map(mapEnrollment);
}

export async function enrollInCampaign(eventId: string, _token: string): Promise<ApiVolunteerCampaignEnrollment> {
  const ctx = await getAuthContext();
  const { data, error } = await supabase
    .from('volunteer_campaign_enrollments')
    .insert({ volunteer_id: ctx.volunteerId, event_id: eventId, status: 'Pending' })
    .select('*, events(*)')
    .single();
  if (error || !data) throwSbError(error);
  return mapEnrollment(data);
}

export async function checkInToCampaign(eventId: string, _token: string): Promise<ApiVolunteerCampaignEnrollment> {
  const ctx = await getAuthContext();
  const { data, error } = await supabase
    .from('volunteer_campaign_enrollments')
    .update({ checked_in_at: new Date().toISOString() })
    .eq('volunteer_id', ctx.volunteerId)
    .eq('event_id', eventId)
    .eq('status', 'Approved')
    .select('*, events(*)')
    .single();
  if (error || !data) throwSbError(error, 'Enrollment not approved for check-in');
  return mapEnrollment(data);
}

export async function listPendingCampaignEnrollments(_token: string): Promise<ApiVolunteerCampaignEnrollmentAdmin[]> {
  const { data, error } = await supabase
    .from('volunteer_campaign_enrollments')
    .select('*, events(*), volunteers(id, name, email)')
    .eq('status', 'Pending')
    .order('enrolled_at', { ascending: false });
  if (error) throwSbError(error);
  return (data || []).map((row: any) => ({
    ...mapEnrollment(row),
    volunteer: {
      id: row.volunteers?.id || row.volunteer_id,
      name: row.volunteers?.name || 'Volunteer',
      email: row.volunteers?.email || '',
    },
  }));
}

export async function approveCampaignEnrollment(enrollmentId: string, _token: string): Promise<ApiVolunteerCampaignEnrollment> {
  const { data, error } = await supabase
    .from('volunteer_campaign_enrollments')
    .update({ status: 'Approved' })
    .eq('id', enrollmentId)
    .select('*, events(*)')
    .single();
  if (error || !data) throwSbError(error);
  return mapEnrollment(data);
}

export async function rejectCampaignEnrollment(enrollmentId: string, _token: string, reason: string): Promise<ApiVolunteerCampaignEnrollment> {
  const { data, error } = await supabase
    .from('volunteer_campaign_enrollments')
    .update({ status: 'Rejected', decision_notes: reason })
    .eq('id', enrollmentId)
    .select('*, events(*)')
    .single();
  if (error || !data) throwSbError(error);
  return mapEnrollment(data);
}

// ---------------- Campaign Requests ----------------

export interface ApiCampaignRequest {
  id: string;
  organizationName: string;
  orgType: 'School' | 'College' | 'NGO' | 'Corporate' | 'Village Council';
  contactPerson: string;
  email: string;
  phone: string;
  requestedDate: string;
  location: string;
  expectedAttendees: number;
  status: 'Pending Scheduling' | 'Scheduled' | 'Declined';
  createdAt: string;
}

function mapCampaignRequest(row: any): ApiCampaignRequest {
  return {
    id: row.id,
    organizationName: row.organization_name,
    orgType: row.org_type,
    contactPerson: row.contact_person,
    email: row.email,
    phone: row.phone,
    requestedDate: row.requested_date,
    location: row.location,
    expectedAttendees: row.expected_attendees,
    status: row.status,
    createdAt: row.created_at,
  };
}

export async function listCampaignRequests(_token: string): Promise<ApiCampaignRequest[]> {
  const { data, error } = await supabase.from('campaign_requests').select('*').order('created_at', { ascending: false });
  if (error) throwSbError(error);
  return (data || []).map(mapCampaignRequest);
}

export async function scheduleCampaignRequest(id: string, _token: string): Promise<ApiCampaignRequest> {
  const { data: req, error: rErr } = await supabase.from('campaign_requests').select('*').eq('id', id).single();
  if (rErr || !req) throwSbError(rErr, 'Campaign request not found');

  await supabase.from('events').insert({
    title: `${req.organization_name} Awareness & Screening Camp`,
    type: 'Awareness Camp',
    date: req.requested_date,
    time: '09:00 AM',
    location: req.location,
    description: `Co-hosted with ${req.organization_name} (${req.org_type}). Contact: ${req.contact_person}.`,
    category: req.org_type,
    capacity: req.expected_attendees,
    status: 'Scheduled',
  });

  const { data, error } = await supabase
    .from('campaign_requests')
    .update({ status: 'Scheduled' })
    .eq('id', id)
    .select('*')
    .single();
  if (error || !data) throwSbError(error);
  return mapCampaignRequest(data);
}

// ---------------- Audit Logs ----------------

export interface ApiAuditLog {
  id: string;
  eventType: string;
  role: string | null;
  actorId: string | null;
  detail: string | null;
  ipAddress: string | null;
  severity: 'Info' | 'Warning' | 'Critical';
  createdAt: string;
}

export async function listAuditLogs(_token: string): Promise<ApiAuditLog[]> {
  const { data, error } = await supabase
    .from('audit_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throwSbError(error);
  return (data || []).map((row: any) => ({
    id: row.id,
    eventType: row.event_type,
    role: row.role ?? null,
    actorId: row.actor_id ?? null,
    detail: row.detail ?? null,
    ipAddress: row.ip_address ?? null,
    severity: row.event_type?.includes('failure') ? 'Warning' : 'Info',
    createdAt: row.created_at,
  }));
}

// ---------------- Custom Roles ----------------

export interface ApiCustomRole {
  id: string;
  name: string;
  description: string;
  permissions: string[];
  isSystem: boolean;
  assignedCount: number;
  createdAt: string;
}

export interface CustomRolePayload {
  name: string;
  description: string;
  permissions: string[];
}

export async function listRoles(_token: string): Promise<ApiCustomRole[]> {
  const [{ data, error }, { data: staffUsers }] = await Promise.all([
    supabase.from('custom_roles').select('*').order('created_at', { ascending: true }),
    supabase.from('users').select('custom_role_id'),
  ]);
  if (error) throwSbError(error);
  const counts: Record<string, number> = {};
  for (const u of staffUsers || []) {
    if (u.custom_role_id) counts[u.custom_role_id] = (counts[u.custom_role_id] || 0) + 1;
  }
  return (data || []).map((r: any) => ({
    id: r.id,
    name: r.name,
    description: r.description || '',
    permissions: r.permissions || [],
    isSystem: Boolean(r.is_system),
    assignedCount: counts[r.id] || 0,
    createdAt: r.created_at,
  }));
}

export async function createRole(_token: string, payload: CustomRolePayload): Promise<ApiCustomRole> {
  const { data, error } = await supabase
    .from('custom_roles')
    .insert({ name: payload.name, description: payload.description, permissions: payload.permissions })
    .select('*')
    .single();
  if (error || !data) throwSbError(error);
  return {
    id: data.id,
    name: data.name,
    description: data.description || '',
    permissions: data.permissions || [],
    isSystem: Boolean(data.is_system),
    assignedCount: 0,
    createdAt: data.created_at,
  };
}

export async function deleteRole(id: string, _token: string): Promise<void> {
  const { error } = await supabase.from('custom_roles').delete().eq('id', id);
  if (error) throwSbError(error);
}

// ---------------- Analytics ----------------

export interface ApiMonthlyAmount {
  month: string;
  amount: number;
}

export interface ApiMonthlyCount {
  month: string;
  count: number;
}

export interface ApiMonthlyHours {
  month: string;
  hours: number;
}

function monthKey(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

export async function listDonationsMonthly(_token: string): Promise<ApiMonthlyAmount[]> {
  const { data, error } = await supabase.from('donations').select('amount, created_at');
  if (error) throwSbError(error);
  const map = new Map<string, number>();
  for (const row of data || []) {
    const m = monthKey(row.created_at);
    map.set(m, (map.get(m) || 0) + Number(row.amount || 0));
  }
  return Array.from(map.entries()).map(([month, amount]) => ({ month, amount }));
}

export async function listPatientIntakeMonthly(_token: string): Promise<ApiMonthlyCount[]> {
  const { data, error } = await supabase.from('patient_enquiries').select('created_at');
  if (error) throwSbError(error);
  const map = new Map<string, number>();
  for (const row of data || []) {
    const m = monthKey(row.created_at);
    map.set(m, (map.get(m) || 0) + 1);
  }
  return Array.from(map.entries()).map(([month, count]) => ({ month, count }));
}

export async function listVolunteerHoursMonthly(_token: string): Promise<ApiMonthlyHours[]> {
  const { data, error } = await supabase.from('volunteer_hours_logs').select('hours, log_date');
  if (error) throwSbError(error);
  const map = new Map<string, number>();
  for (const row of data || []) {
    const m = monthKey(row.log_date);
    map.set(m, (map.get(m) || 0) + Number(row.hours || 0));
  }
  return Array.from(map.entries()).map(([month, hours]) => ({ month, hours }));
}

// ---------------- Admin Management ----------------

export interface ApiAdmin {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  region: string | null;
  isActive: boolean;
  customRoleId: string | null;
  customRoleName: string | null;
  createdAt: string;
}

export interface AdminPayload {
  name: string;
  email: string;
  phone?: string | null;
  region?: string | null;
}

export interface AdminUpdatePayload {
  name: string;
  phone?: string | null;
  region?: string | null;
}

export interface ApiAdminCreateResult {
  admin: ApiAdmin;
  loginEmail: string;
  tempPassword: string;
}

function mapAdmin(row: any): ApiAdmin {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone ?? null,
    region: row.region ?? null,
    isActive: Boolean(row.is_active),
    customRoleId: row.custom_role_id ?? null,
    customRoleName: row.custom_roles?.name ?? null,
    createdAt: row.created_at,
  };
}

export async function listAdmins(_token: string): Promise<ApiAdmin[]> {
  const { data, error } = await supabase
    .from('users')
    .select('*, custom_roles(name)')
    .eq('role', 'admin')
    .order('created_at', { ascending: false });
  if (error) throwSbError(error);
  return (data || []).map(mapAdmin);
}

export async function assignAdminRole(id: string, _token: string, roleId: string | null): Promise<ApiAdmin> {
  const { data, error } = await supabase
    .from('users')
    .update({ custom_role_id: roleId })
    .eq('id', id)
    .select('*, custom_roles(name)')
    .single();
  if (error || !data) throwSbError(error);
  return mapAdmin(data);
}

export async function createAdmin(_token: string, payload: AdminPayload): Promise<ApiAdminCreateResult> {
  const { data, error } = await supabase.rpc('superadmin_create_admin', {
    p_name: payload.name,
    p_email: payload.email,
    p_phone: payload.phone || null,
    p_region: payload.region || null,
  });
  if (error) throwSbError(error, 'Failed to create admin account');
  return data as ApiAdminCreateResult;
}

export async function updateAdmin(id: string, _token: string, payload: AdminUpdatePayload): Promise<ApiAdmin> {
  const { data, error } = await supabase
    .from('users')
    .update({ name: payload.name, phone: payload.phone || null, region: payload.region || null })
    .eq('id', id)
    .select('*, custom_roles(name)')
    .single();
  if (error || !data) throwSbError(error);
  return mapAdmin(data);
}

export async function suspendAdmin(id: string, _token: string): Promise<ApiAdmin> {
  const { data, error } = await supabase
    .from('users')
    .update({ is_active: false })
    .eq('id', id)
    .select('*, custom_roles(name)')
    .single();
  if (error || !data) throwSbError(error);
  return mapAdmin(data);
}

export async function activateAdmin(id: string, _token: string): Promise<ApiAdmin> {
  const { data, error } = await supabase
    .from('users')
    .update({ is_active: true })
    .eq('id', id)
    .select('*, custom_roles(name)')
    .single();
  if (error || !data) throwSbError(error);
  return mapAdmin(data);
}

export async function deleteAdmin(id: string, _token: string): Promise<void> {
  const { error } = await supabase.rpc('superadmin_delete_admin', { p_admin_id: id });
  if (error) throwSbError(error, 'Failed to delete admin');
}

export interface ApiDatabaseHealth {
  totalSizeBytes: number;
  tablesCount: number;
  totalRecords: number;
  uptimeSeconds: number;
}

export interface ApiBackupRecord {
  id: string;
  sizeBytes: number;
  durationMs: number;
  initiatedBy: string;
  createdAt: string;
}

export async function getDatabaseHealth(_token: string): Promise<ApiDatabaseHealth> {
  const [enq, pat, hosp, vol, don] = await Promise.all([
    supabase.from('patient_enquiries').select('*', { count: 'exact', head: true }),
    supabase.from('patient_records').select('*', { count: 'exact', head: true }),
    supabase.from('hospitals').select('*', { count: 'exact', head: true }),
    supabase.from('volunteers').select('*', { count: 'exact', head: true }),
    supabase.from('donations').select('*', { count: 'exact', head: true }),
  ]);
  const totalRecords = (enq.count || 0) + (pat.count || 0) + (hosp.count || 0) + (vol.count || 0) + (don.count || 0);
  return {
    totalSizeBytes: totalRecords * 1024,
    tablesCount: 28,
    totalRecords,
    uptimeSeconds: 86400,
  };
}

export async function listBackups(_token: string): Promise<ApiBackupRecord[]> {
  return [];
}

export async function createBackup(_token: string): Promise<ApiBackupRecord> {
  return {
    id: crypto.randomUUID(),
    sizeBytes: 0,
    durationMs: 120,
    initiatedBy: 'Supabase Managed Backups',
    createdAt: new Date().toISOString(),
  };
}

export interface ApiOrgSettings {
  ngoName: string;
  tagline: string;
  registrationNo: string;
  address: string;
  phone: string;
  email: string;
  website: string;
}

export async function getOrgSettings(_token: string): Promise<ApiOrgSettings> {
  const { data, error } = await supabase.from('org_settings').select('*').eq('id', 1).single();
  if (error || !data) throwSbError(error);
  return {
    ngoName: data.ngo_name,
    tagline: data.tagline,
    registrationNo: data.registration_no,
    address: data.address,
    phone: data.phone,
    email: data.email,
    website: data.website,
  };
}

export async function updateOrgSettings(_token: string, payload: ApiOrgSettings): Promise<ApiOrgSettings> {
  const { data, error } = await supabase
    .from('org_settings')
    .update({
      ngo_name: payload.ngoName,
      tagline: payload.tagline,
      registration_no: payload.registrationNo,
      address: payload.address,
      phone: payload.phone,
      email: payload.email,
      website: payload.website,
    })
    .eq('id', 1)
    .select('*')
    .single();
  if (error || !data) throwSbError(error);
  return {
    ngoName: data.ngo_name,
    tagline: data.tagline,
    registrationNo: data.registration_no,
    address: data.address,
    phone: data.phone,
    email: data.email,
    website: data.website,
  };
}

export interface ApiIntegrationStatus {
  emailConfigured: boolean;
  emailBackend: string;
  paymentGatewayConfigured: boolean;
}

export async function getIntegrationStatus(_token: string): Promise<ApiIntegrationStatus> {
  return {
    emailConfigured: true,
    emailBackend: 'supabase-auth',
    paymentGatewayConfigured: false,
  };
}

// ---------------- Public donation checkout (Razorpay Edge Functions) ----------------

export interface DonationCheckoutPayload {
  amount: number;
  donorName: string;
  donorEmail: string;
  donorPhone?: string;
  donorType?: 'Individual' | 'Corporate' | 'Foundation' | 'NGO';
}

export interface ApiDonationCheckout {
  orderId: string;
  amountPaise: number;
  currency: string;
  keyId: string;
}

export interface DonationVerifyPayload {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  donorName: string;
  donorEmail: string;
  donorPhone?: string;
  donorType?: 'Individual' | 'Corporate' | 'Foundation' | 'NGO';
  amount: number;
  sponsorshipCampaign?: string;
}

export async function createDonationCheckout(payload: DonationCheckoutPayload): Promise<ApiDonationCheckout> {
  const { data, error } = await supabase.functions.invoke('razorpay-checkout', { body: payload });
  if (error) throwSbError(error, "Online donations aren't set up yet -- please contact us directly.");
  return data as ApiDonationCheckout;
}

export async function verifyDonationCheckout(payload: DonationVerifyPayload): Promise<ApiDonation> {
  const { data, error } = await supabase.functions.invoke('razorpay-verify', { body: payload });
  if (error) throwSbError(error, 'Payment verification failed');
  return data as ApiDonation;
}
