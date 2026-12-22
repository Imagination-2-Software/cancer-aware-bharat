-- Cancer Aware Bharat — Initial Supabase Postgres Schema
-- Mirrors all domain tables from backend/app/models/* adapted for Supabase Auth (auth.users).

-- ---------------------------------------------------------------------------
-- Extensions & Trigger Helpers
-- ---------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 1. Custom Roles & Staff Users
-- ---------------------------------------------------------------------------
CREATE TABLE public.custom_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(200) NOT NULL,
  description varchar(1000) NOT NULL DEFAULT '',
  permissions text[] NOT NULL DEFAULT '{}',
  is_system boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  name varchar(200) NOT NULL,
  email varchar(255) NOT NULL UNIQUE,
  role varchar(20) NOT NULL CHECK (role IN ('admin', 'superadmin')),
  phone varchar(30),
  region varchar(120),
  is_active boolean NOT NULL DEFAULT true,
  custom_role_id uuid REFERENCES public.custom_roles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_users_custom_role_id ON public.users(custom_role_id);

-- ---------------------------------------------------------------------------
-- 2. Hospitals, Partner Requests & Doctors
-- ---------------------------------------------------------------------------
CREATE TABLE public.hospitals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  name varchar(255) NOT NULL,
  logo varchar(1000),
  type varchar(50) NOT NULL,
  region varchar(20) NOT NULL,
  city varchar(120) NOT NULL,
  state varchar(120) NOT NULL,
  specialties text[] NOT NULL DEFAULT '{}',
  phone varchar(30) NOT NULL,
  email varchar(255) NOT NULL,
  address varchar(500) NOT NULL,
  emergency_phone varchar(30),
  website varchar(255),
  lat double precision NOT NULL,
  lng double precision NOT NULL,
  description text NOT NULL DEFAULT '',
  login_email varchar(255) UNIQUE,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.hospital_partner_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_name varchar(255) NOT NULL,
  contact_name varchar(200) NOT NULL,
  designation varchar(120),
  email varchar(255) NOT NULL,
  phone varchar(30) NOT NULL,
  city varchar(120) NOT NULL,
  specialties text,
  motivation text,
  status varchar(20) NOT NULL DEFAULT 'Pending'
    CHECK (status IN ('Pending', 'Recommended', 'Info Requested', 'Approved', 'Rejected')),
  decision_notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.hospital_doctors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  name varchar(200) NOT NULL,
  specialty varchar(200) NOT NULL,
  qualification varchar(200) NOT NULL,
  experience_years integer NOT NULL DEFAULT 0,
  phone varchar(30) NOT NULL,
  email varchar(255) NOT NULL,
  availability varchar(20) NOT NULL DEFAULT 'Available'
    CHECK (availability IN ('Available', 'In Surgery', 'On Leave')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_hospital_doctors_hospital_id ON public.hospital_doctors(hospital_id);

CREATE TRIGGER trg_hospital_doctors_updated_at
  BEFORE UPDATE ON public.hospital_doctors
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 3. Patients & Volunteers
-- ---------------------------------------------------------------------------
CREATE TABLE public.patients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  patient_ref_id varchar(50) NOT NULL UNIQUE,
  name varchar(200) NOT NULL,
  email varchar(255) NOT NULL UNIQUE,
  phone varchar(30) NOT NULL,
  email_verified boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_patients_phone ON public.patients(phone);

CREATE TABLE public.volunteers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  volunteer_id varchar(50) NOT NULL UNIQUE,
  name varchar(200) NOT NULL,
  email varchar(255) NOT NULL UNIQUE,
  phone varchar(30) NOT NULL,
  area varchar(200),
  available_days text[] NOT NULL DEFAULT '{}',
  motivation text,
  status varchar(30) NOT NULL DEFAULT 'Pending Approval',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- 4. Patient Enquiries, Timeline, Uploaded Reports & Appointments
-- ---------------------------------------------------------------------------
CREATE TABLE public.patient_enquiries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  enquiry_id varchar(50) NOT NULL UNIQUE,
  reference_number varchar(50) NOT NULL UNIQUE,
  patient_name varchar(200) NOT NULL,
  age integer NOT NULL,
  gender varchar(20) NOT NULL,
  phone varchar(30) NOT NULL,
  email varchar(255),
  address varchar(500),
  city varchar(120) NOT NULL,
  state varchar(120),
  preferred_location varchar(120),
  reason varchar(255) NOT NULL,
  cancer_type varchar(255),
  symptoms text,
  notes text,
  hospital_id uuid REFERENCES public.hospitals(id) ON DELETE SET NULL,
  patient_id uuid REFERENCES public.patients(id) ON DELETE SET NULL,
  preferred_hospital_name varchar(255),
  assigned_hospital_name varchar(255),
  preferred_date varchar(30),
  status varchar(50) NOT NULL DEFAULT 'Pending Admin Review'
    CHECK (status IN (
      'Pending Admin Review',
      'Rejected by Admin',
      'Approved by Admin',
      'Pending Hospital Assignment',
      'Assigned to Hospital',
      'Declined by Hospital',
      'Accepted by Hospital',
      'Appointment Confirmed',
      'Completed'
    )),
  priority varchar(20) NOT NULL DEFAULT 'Normal'
    CHECK (priority IN ('Normal', 'Urgent', 'Critical')),
  admin_decided_by varchar(200),
  admin_decided_by_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  admin_decided_at varchar(50),
  admin_action varchar(20),
  admin_remarks text,
  super_admin_assigned_by varchar(200),
  super_admin_assigned_by_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  super_admin_assigned_at varchar(50),
  super_admin_remarks text,
  hospital_decided_by varchar(200),
  hospital_decided_at varchar(50),
  hospital_action varchar(20),
  hospital_remarks text,
  date varchar(30) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_patient_enquiries_phone ON public.patient_enquiries(phone);
CREATE INDEX idx_patient_enquiries_hospital_id ON public.patient_enquiries(hospital_id);
CREATE INDEX idx_patient_enquiries_patient_id ON public.patient_enquiries(patient_id);
CREATE INDEX idx_patient_enquiries_status ON public.patient_enquiries(status);
CREATE INDEX idx_patient_enquiries_admin_by_id ON public.patient_enquiries(admin_decided_by_id);
CREATE INDEX idx_patient_enquiries_super_admin_by_id ON public.patient_enquiries(super_admin_assigned_by_id);

CREATE TRIGGER trg_patient_enquiries_updated_at
  BEFORE UPDATE ON public.patient_enquiries
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.timeline_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  enquiry_id uuid NOT NULL REFERENCES public.patient_enquiries(id) ON DELETE CASCADE,
  stage varchar(100) NOT NULL,
  description text NOT NULL,
  actor varchar(200),
  remarks text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_timeline_events_enquiry_id ON public.timeline_events(enquiry_id);

CREATE TABLE public.uploaded_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  enquiry_id uuid NOT NULL REFERENCES public.patient_enquiries(id) ON DELETE CASCADE,
  name varchar(255) NOT NULL,
  size varchar(30),
  type varchar(100),
  storage_key varchar(1000) NOT NULL,
  uploaded_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_uploaded_reports_enquiry_id ON public.uploaded_reports(enquiry_id);

CREATE TABLE public.appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id varchar(50) NOT NULL UNIQUE,
  enquiry_id uuid NOT NULL UNIQUE REFERENCES public.patient_enquiries(id) ON DELETE CASCADE,
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  hospital_name varchar(255) NOT NULL,
  patient_name varchar(200) NOT NULL,
  date varchar(30) NOT NULL,
  time varchar(30) NOT NULL,
  doctor varchar(200) NOT NULL,
  status varchar(30) NOT NULL DEFAULT 'Appointment Confirmed',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_appointments_hospital_id ON public.appointments(hospital_id);

-- ---------------------------------------------------------------------------
-- 5. NGO Referrals, Patient Records & Hospital Medical Reports
-- ---------------------------------------------------------------------------
CREATE TABLE public.ngo_referrals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  patient_name varchar(200) NOT NULL,
  age integer NOT NULL,
  gender varchar(20) NOT NULL,
  referral_date date NOT NULL,
  priority varchar(20) NOT NULL DEFAULT 'Normal'
    CHECK (priority IN ('Normal', 'Urgent', 'Critical')),
  cancer_type varchar(200) NOT NULL,
  recommended_department varchar(200) NOT NULL,
  referred_by_ngo_agent varchar(200) NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'Pending Action'
    CHECK (status IN ('Pending Action', 'Accepted', 'Declined')),
  decline_reason varchar(1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_ngo_referrals_hospital_id ON public.ngo_referrals(hospital_id);

CREATE TRIGGER trg_ngo_referrals_updated_at
  BEFORE UPDATE ON public.ngo_referrals
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.patient_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  record_id varchar(50) NOT NULL UNIQUE,
  name varchar(200) NOT NULL,
  age integer NOT NULL,
  gender varchar(20) NOT NULL,
  diagnosis varchar(500) NOT NULL,
  hospital_id uuid REFERENCES public.hospitals(id) ON DELETE SET NULL,
  hospital_name varchar(255),
  assigned_volunteer_id uuid REFERENCES public.volunteers(id) ON DELETE SET NULL,
  assigned_volunteer_name varchar(200),
  financial_aid_status varchar(30) NOT NULL DEFAULT 'Not Requested'
    CHECK (financial_aid_status IN ('Not Requested', 'Pending Review', 'Approved', 'Disbursed', 'Rejected')),
  financial_aid_amount numeric(12, 2),
  report_url varchar(1000),
  case_status varchar(30) NOT NULL DEFAULT 'Under Treatment'
    CHECK (case_status IN ('Under Treatment', 'Recovered', 'Screened - Healthy', 'Follow-up')),
  ngo_referral_id uuid REFERENCES public.ngo_referrals(id) ON DELETE SET NULL,
  treatment_status varchar(30) NOT NULL DEFAULT 'Under Review'
    CHECK (treatment_status IN ('Under Review', 'Under Treatment', 'Completed', 'Referred', 'Emergency')),
  cancer_stage varchar(50),
  assigned_doctor_id uuid REFERENCES public.hospital_doctors(id) ON DELETE SET NULL,
  assigned_doctor_name varchar(200),
  admission_date date,
  remarks varchar(2000) NOT NULL DEFAULT '',
  prescription_uploaded boolean NOT NULL DEFAULT false,
  estimated_cost numeric(12, 2),
  verified_cost numeric(12, 2),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_patient_records_hospital_id ON public.patient_records(hospital_id);
CREATE INDEX idx_patient_records_assigned_volunteer_id ON public.patient_records(assigned_volunteer_id);
CREATE INDEX idx_patient_records_ngo_referral_id ON public.patient_records(ngo_referral_id);
CREATE INDEX idx_patient_records_assigned_doctor_id ON public.patient_records(assigned_doctor_id);

CREATE TRIGGER trg_patient_records_updated_at
  BEFORE UPDATE ON public.patient_records
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.hospital_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_record_id uuid NOT NULL REFERENCES public.patient_records(id) ON DELETE CASCADE,
  patient_name varchar(200) NOT NULL,
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  report_type varchar(30) NOT NULL
    CHECK (report_type IN ('Prescription', 'Lab Test', 'Biopsy', 'CT/MRI Scan', 'Discharge Summary')),
  uploaded_by_doctor_id uuid REFERENCES public.hospital_doctors(id) ON DELETE SET NULL,
  uploaded_by_doctor_name varchar(200),
  file_name varchar(255) NOT NULL,
  file_size varchar(30) NOT NULL,
  file_type varchar(100) NOT NULL,
  storage_key varchar(1000) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_hospital_reports_patient_record_id ON public.hospital_reports(patient_record_id);
CREATE INDEX idx_hospital_reports_hospital_id ON public.hospital_reports(hospital_id);
CREATE INDEX idx_hospital_reports_doctor_id ON public.hospital_reports(uploaded_by_doctor_id);

-- ---------------------------------------------------------------------------
-- 6. Events, Campaigns & Volunteer Activity
-- ---------------------------------------------------------------------------
CREATE TABLE public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title varchar(255) NOT NULL,
  type varchar(50) NOT NULL,
  image varchar(500),
  date varchar(50) NOT NULL,
  time varchar(50) NOT NULL,
  location varchar(255) NOT NULL,
  description text NOT NULL DEFAULT '',
  category varchar(100) NOT NULL,
  registered_count integer NOT NULL DEFAULT 0,
  capacity integer NOT NULL DEFAULT 0,
  status varchar(20) NOT NULL DEFAULT 'Scheduled'
    CHECK (status IN ('Scheduled', 'Completed', 'Cancelled')),
  hospital_id uuid REFERENCES public.hospitals(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_events_hospital_id ON public.events(hospital_id);

CREATE TABLE public.volunteer_campaign_enrollments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  volunteer_id uuid NOT NULL REFERENCES public.volunteers(id) ON DELETE CASCADE,
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  status varchar(20) NOT NULL DEFAULT 'Pending'
    CHECK (status IN ('Pending', 'Approved', 'Rejected')),
  decision_notes text,
  enrolled_at timestamptz NOT NULL DEFAULT now(),
  checked_in_at timestamptz,
  CONSTRAINT uq_volunteer_campaign_enrollments UNIQUE (volunteer_id, event_id)
);

CREATE INDEX idx_vce_volunteer_id ON public.volunteer_campaign_enrollments(volunteer_id);
CREATE INDEX idx_vce_event_id ON public.volunteer_campaign_enrollments(event_id);

CREATE TABLE public.volunteer_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  volunteer_id uuid REFERENCES public.volunteers(id) ON DELETE SET NULL,
  volunteer_name varchar(200) NOT NULL,
  campaign_name varchar(255) NOT NULL,
  rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'New'
    CHECK (status IN ('New', 'Reviewed', 'Responded')),
  response text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_volunteer_feedback_volunteer_id ON public.volunteer_feedback(volunteer_id);

CREATE TABLE public.volunteer_hours_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  volunteer_id uuid NOT NULL REFERENCES public.volunteers(id) ON DELETE CASCADE,
  activity varchar(255) NOT NULL,
  hours numeric(5, 2) NOT NULL CHECK (hours > 0),
  log_date date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_volunteer_hours_logs_volunteer_id ON public.volunteer_hours_logs(volunteer_id);

CREATE TABLE public.volunteer_issue_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  volunteer_id uuid NOT NULL REFERENCES public.volunteers(id) ON DELETE CASCADE,
  volunteer_name varchar(200) NOT NULL,
  category varchar(100) NOT NULL,
  description text NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'New'
    CHECK (status IN ('New', 'Reviewed', 'Resolved')),
  resolution_notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_volunteer_issue_reports_volunteer_id ON public.volunteer_issue_reports(volunteer_id);

CREATE TABLE public.volunteer_training_progress (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  volunteer_id uuid NOT NULL REFERENCES public.volunteers(id) ON DELETE CASCADE,
  resource_id varchar(50) NOT NULL,
  progress integer NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  completed_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_volunteer_training_progress UNIQUE (volunteer_id, resource_id)
);

CREATE INDEX idx_vtp_volunteer_id ON public.volunteer_training_progress(volunteer_id);

CREATE TRIGGER trg_volunteer_training_progress_updated_at
  BEFORE UPDATE ON public.volunteer_training_progress
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 7. Blogs, Survivor Stories, Campaign Requests & Donations
-- ---------------------------------------------------------------------------
CREATE TABLE public.blog_articles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title varchar(255) NOT NULL,
  summary text NOT NULL DEFAULT '',
  content text NOT NULL,
  author varchar(200) NOT NULL,
  role varchar(200),
  date varchar(50) NOT NULL,
  read_time varchar(30),
  category varchar(50) NOT NULL,
  image varchar(500),
  tags text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.survivor_story_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(200) NOT NULL,
  story_title varchar(255) NOT NULL,
  cancer_type varchar(100) NOT NULL,
  content text NOT NULL,
  inspiration text,
  email varchar(255) NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'Pending'
    CHECK (status IN ('Pending', 'Approved', 'Rejected')),
  rejection_reason text,
  blog_article_id uuid REFERENCES public.blog_articles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz
);

CREATE INDEX idx_survivor_stories_status ON public.survivor_story_submissions(status);
CREATE INDEX idx_survivor_stories_blog_article_id ON public.survivor_story_submissions(blog_article_id);

CREATE TABLE public.campaign_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_name varchar(255) NOT NULL,
  org_type varchar(30) NOT NULL
    CHECK (org_type IN ('School', 'College', 'NGO', 'Corporate', 'Village Council')),
  contact_person varchar(200) NOT NULL,
  email varchar(255) NOT NULL,
  phone varchar(30) NOT NULL,
  requested_date varchar(50) NOT NULL,
  location varchar(255) NOT NULL,
  expected_attendees integer NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'Pending Scheduling'
    CHECK (status IN ('Pending Scheduling', 'Scheduled', 'Declined')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.donations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  donor_name varchar(200) NOT NULL,
  donor_type varchar(20) NOT NULL
    CHECK (donor_type IN ('Individual', 'Corporate', 'Foundation', 'NGO')),
  amount numeric(12, 2) NOT NULL CHECK (amount > 0),
  payment_method varchar(20) NOT NULL
    CHECK (payment_method IN ('UPI', 'Net Banking', 'Card', 'Cheque', 'Razorpay')),
  receipt_sent boolean NOT NULL DEFAULT false,
  sponsorship_campaign varchar(255),
  donor_email varchar(255),
  donor_phone varchar(30),
  razorpay_order_id varchar(64),
  razorpay_payment_id varchar(64) UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- 8. Notifications, Audit Logs & Org Settings
-- ---------------------------------------------------------------------------
CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_role varchar(20) NOT NULL,
  target_hospital_id uuid REFERENCES public.hospitals(id) ON DELETE CASCADE,
  title varchar(255) NOT NULL,
  message text NOT NULL,
  enquiry_id varchar(50),
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_notifications_target_role ON public.notifications(target_role);
CREATE INDEX idx_notifications_target_hospital_id ON public.notifications(target_hospital_id);

CREATE TABLE public.notification_reads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id uuid NOT NULL REFERENCES public.notifications(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  read_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_notification_reads UNIQUE (notification_id, user_id)
);

CREATE INDEX idx_notification_reads_notification_id ON public.notification_reads(notification_id);
CREATE INDEX idx_notification_reads_user_id ON public.notification_reads(user_id);

CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type varchar(50) NOT NULL,
  role varchar(20),
  actor_id uuid,
  detail varchar(255),
  ip_address varchar(45),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_logs_event_type ON public.audit_logs(event_type);
CREATE INDEX idx_audit_logs_actor_id ON public.audit_logs(actor_id);
CREATE INDEX idx_audit_logs_created_at ON public.audit_logs(created_at);

CREATE TABLE public.org_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  ngo_name varchar(200) NOT NULL DEFAULT 'Cancer Aware Bharat Trust',
  tagline varchar(200) NOT NULL DEFAULT 'Early Detection Saves Lives',
  registration_no varchar(100) NOT NULL DEFAULT 'NGO-DL-2024-0892',
  address varchar(500) NOT NULL DEFAULT 'B-42, Sector 12, Dwarka, New Delhi — 110078',
  phone varchar(30) NOT NULL DEFAULT '+91 11 4567 8901',
  email varchar(255) NOT NULL DEFAULT 'info@awarebharat.org',
  website varchar(255) NOT NULL DEFAULT 'www.cancerawarebharat.org'
);
