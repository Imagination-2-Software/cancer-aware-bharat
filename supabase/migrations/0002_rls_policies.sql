-- Cancer Aware Bharat — Row Level Security (RLS) Policies
-- Uses app_metadata JWT claims (never user_metadata) and (select auth.uid()) for performance.

-- ---------------------------------------------------------------------------
-- 1. Helper Functions (STABLE, SECURITY INVOKER, pinned search_path)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_app_role()
RETURNS text
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '');
$$;

CREATE OR REPLACE FUNCTION public.is_staff()
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') IN ('admin', 'superadmin');
$$;

CREATE OR REPLACE FUNCTION public.is_superadmin()
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'superadmin';
$$;

CREATE OR REPLACE FUNCTION public.current_hospital_id()
RETURNS uuid
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT NULLIF(auth.jwt() -> 'app_metadata' ->> 'hospital_id', '')::uuid;
$$;

CREATE OR REPLACE FUNCTION public.current_volunteer_id()
RETURNS uuid
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT NULLIF(auth.jwt() -> 'app_metadata' ->> 'volunteer_id', '')::uuid;
$$;

CREATE OR REPLACE FUNCTION public.current_patient_id()
RETURNS uuid
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT NULLIF(auth.jwt() -> 'app_metadata' ->> 'patient_id', '')::uuid;
$$;

-- ---------------------------------------------------------------------------
-- 2. Enable RLS on Every Table
-- ---------------------------------------------------------------------------
ALTER TABLE public.custom_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hospitals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hospital_partner_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hospital_doctors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.volunteers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_enquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.timeline_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.uploaded_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ngo_referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hospital_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.volunteer_campaign_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.volunteer_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.volunteer_hours_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.volunteer_issue_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.volunteer_training_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blog_articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.survivor_story_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaign_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.donations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_reads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.org_settings ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- 3. Policies: Custom Roles & Staff Users
-- ---------------------------------------------------------------------------
CREATE POLICY "Staff can read custom roles"
  ON public.custom_roles FOR SELECT TO authenticated
  USING (public.is_staff());

CREATE POLICY "Superadmin can manage custom roles"
  ON public.custom_roles FOR ALL TO authenticated
  USING (public.is_superadmin())
  WITH CHECK (public.is_superadmin());

CREATE POLICY "Staff can read staff users"
  ON public.users FOR SELECT TO authenticated
  USING (public.is_staff());

CREATE POLICY "Staff can update own profile"
  ON public.users FOR UPDATE TO authenticated
  USING (auth_user_id = (select auth.uid()))
  WITH CHECK (auth_user_id = (select auth.uid()));

CREATE POLICY "Superadmin can manage staff users"
  ON public.users FOR ALL TO authenticated
  USING (public.is_superadmin())
  WITH CHECK (public.is_superadmin());

-- ---------------------------------------------------------------------------
-- 4. Policies: Hospitals, Partner Requests & Doctors
-- ---------------------------------------------------------------------------
CREATE POLICY "Public can read active hospitals"
  ON public.hospitals FOR SELECT TO anon, authenticated
  USING (is_active = true OR public.is_staff() OR auth_user_id = (select auth.uid()));

CREATE POLICY "Staff can manage hospitals"
  ON public.hospitals FOR ALL TO authenticated
  USING (public.is_staff())
  WITH CHECK (public.is_staff());

CREATE POLICY "Anyone can submit hospital partner request"
  ON public.hospital_partner_requests FOR INSERT TO anon, authenticated
  WITH CHECK (status = 'Pending');

CREATE POLICY "Staff can manage hospital partner requests"
  ON public.hospital_partner_requests FOR ALL TO authenticated
  USING (public.is_staff())
  WITH CHECK (public.is_staff());

CREATE POLICY "Hospital and staff can read doctors"
  ON public.hospital_doctors FOR SELECT TO authenticated
  USING (hospital_id = public.current_hospital_id() OR public.is_staff());

CREATE POLICY "Hospital can manage own doctors"
  ON public.hospital_doctors FOR ALL TO authenticated
  USING (hospital_id = public.current_hospital_id())
  WITH CHECK (hospital_id = public.current_hospital_id());

-- ---------------------------------------------------------------------------
-- 5. Policies: Patients & Volunteers
-- ---------------------------------------------------------------------------
CREATE POLICY "Patient can read own profile"
  ON public.patients FOR SELECT TO authenticated
  USING (auth_user_id = (select auth.uid()) OR public.is_staff());

CREATE POLICY "Patient can update own profile"
  ON public.patients FOR UPDATE TO authenticated
  USING (auth_user_id = (select auth.uid()))
  WITH CHECK (auth_user_id = (select auth.uid()));

CREATE POLICY "Volunteer can read own profile and staff all"
  ON public.volunteers FOR SELECT TO authenticated
  USING (auth_user_id = (select auth.uid()) OR public.is_staff());

CREATE POLICY "Volunteer can update own profile"
  ON public.volunteers FOR UPDATE TO authenticated
  USING (auth_user_id = (select auth.uid()) OR public.is_staff())
  WITH CHECK (auth_user_id = (select auth.uid()) OR public.is_staff());

-- ---------------------------------------------------------------------------
-- 6. Policies: Patient Enquiries, Timeline, Reports & Appointments
-- ---------------------------------------------------------------------------
CREATE POLICY "Anyone can submit patient enquiry"
  ON public.patient_enquiries FOR INSERT TO anon, authenticated
  WITH CHECK (status = 'Pending Admin Review');

CREATE POLICY "Authorized roles can read enquiries"
  ON public.patient_enquiries FOR SELECT TO authenticated
  USING (
    public.is_staff()
    OR hospital_id = public.current_hospital_id()
    OR patient_id = public.current_patient_id()
  );

CREATE POLICY "Staff and assigned hospital can update enquiries"
  ON public.patient_enquiries FOR UPDATE TO authenticated
  USING (public.is_staff() OR hospital_id = public.current_hospital_id())
  WITH CHECK (public.is_staff() OR hospital_id = public.current_hospital_id());

CREATE POLICY "Authorized roles can read timeline events"
  ON public.timeline_events FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.patient_enquiries e
      WHERE e.id = timeline_events.enquiry_id
        AND (
          public.is_staff()
          OR e.hospital_id = public.current_hospital_id()
          OR e.patient_id = public.current_patient_id()
        )
    )
  );

CREATE POLICY "Staff and hospital can insert timeline events"
  ON public.timeline_events FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.patient_enquiries e
      WHERE e.id = timeline_events.enquiry_id
        AND (public.is_staff() OR e.hospital_id = public.current_hospital_id())
    )
  );

CREATE POLICY "Authorized roles can read uploaded reports"
  ON public.uploaded_reports FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.patient_enquiries e
      WHERE e.id = uploaded_reports.enquiry_id
        AND (
          public.is_staff()
          OR e.hospital_id = public.current_hospital_id()
          OR e.patient_id = public.current_patient_id()
        )
    )
  );

CREATE POLICY "Patient and staff can insert uploaded reports"
  ON public.uploaded_reports FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.patient_enquiries e
      WHERE e.id = uploaded_reports.enquiry_id
        AND (public.is_staff() OR e.patient_id = public.current_patient_id())
    )
  );

CREATE POLICY "Authorized roles can read appointments"
  ON public.appointments FOR SELECT TO authenticated
  USING (
    public.is_staff()
    OR hospital_id = public.current_hospital_id()
    OR EXISTS (
      SELECT 1 FROM public.patient_enquiries e
      WHERE e.id = appointments.enquiry_id AND e.patient_id = public.current_patient_id()
    )
  );

CREATE POLICY "Staff and hospital can manage appointments"
  ON public.appointments FOR ALL TO authenticated
  USING (public.is_staff() OR hospital_id = public.current_hospital_id())
  WITH CHECK (public.is_staff() OR hospital_id = public.current_hospital_id());

-- ---------------------------------------------------------------------------
-- 7. Policies: NGO Referrals, Patient Records & Hospital Reports
-- ---------------------------------------------------------------------------
CREATE POLICY "Staff and assigned hospital can read ngo referrals"
  ON public.ngo_referrals FOR SELECT TO authenticated
  USING (public.is_staff() OR hospital_id = public.current_hospital_id());

CREATE POLICY "Assigned hospital can respond to ngo referrals"
  ON public.ngo_referrals FOR UPDATE TO authenticated
  USING (public.is_staff() OR hospital_id = public.current_hospital_id())
  WITH CHECK (public.is_staff() OR hospital_id = public.current_hospital_id());

CREATE POLICY "Staff can insert ngo referrals"
  ON public.ngo_referrals FOR INSERT TO authenticated
  WITH CHECK (public.is_staff());

CREATE POLICY "Authorized roles can read patient records"
  ON public.patient_records FOR SELECT TO authenticated
  USING (
    public.is_staff()
    OR hospital_id = public.current_hospital_id()
    OR assigned_volunteer_id = public.current_volunteer_id()
  );

CREATE POLICY "Staff and assigned hospital can update patient records"
  ON public.patient_records FOR UPDATE TO authenticated
  USING (public.is_staff() OR hospital_id = public.current_hospital_id())
  WITH CHECK (public.is_staff() OR hospital_id = public.current_hospital_id());

CREATE POLICY "Staff can insert and delete patient records"
  ON public.patient_records FOR INSERT TO authenticated
  WITH CHECK (public.is_staff());

CREATE POLICY "Staff can delete patient records"
  ON public.patient_records FOR DELETE TO authenticated
  USING (public.is_staff());

CREATE POLICY "Hospital and staff can read hospital reports"
  ON public.hospital_reports FOR SELECT TO authenticated
  USING (public.is_staff() OR hospital_id = public.current_hospital_id());

CREATE POLICY "Hospital can insert own reports"
  ON public.hospital_reports FOR INSERT TO authenticated
  WITH CHECK (hospital_id = public.current_hospital_id() OR public.is_staff());

-- ---------------------------------------------------------------------------
-- 8. Policies: Events & Volunteer Activity
-- ---------------------------------------------------------------------------
CREATE POLICY "Public can read events"
  ON public.events FOR SELECT TO anon, authenticated
  USING (true);

CREATE POLICY "Staff can manage events"
  ON public.events FOR ALL TO authenticated
  USING (public.is_staff())
  WITH CHECK (public.is_staff());

CREATE POLICY "Volunteer and staff can read enrollments"
  ON public.volunteer_campaign_enrollments FOR SELECT TO authenticated
  USING (volunteer_id = public.current_volunteer_id() OR public.is_staff());

CREATE POLICY "Volunteer can enroll self"
  ON public.volunteer_campaign_enrollments FOR INSERT TO authenticated
  WITH CHECK (volunteer_id = public.current_volunteer_id() AND status = 'Pending');

CREATE POLICY "Volunteer check-in and staff approval on enrollments"
  ON public.volunteer_campaign_enrollments FOR UPDATE TO authenticated
  USING (volunteer_id = public.current_volunteer_id() OR public.is_staff())
  WITH CHECK (volunteer_id = public.current_volunteer_id() OR public.is_staff());

CREATE POLICY "Volunteer and staff can read feedback"
  ON public.volunteer_feedback FOR SELECT TO authenticated
  USING (volunteer_id = public.current_volunteer_id() OR public.is_staff());

CREATE POLICY "Volunteer and staff can insert feedback"
  ON public.volunteer_feedback FOR INSERT TO authenticated
  WITH CHECK (volunteer_id = public.current_volunteer_id() OR public.is_staff());

CREATE POLICY "Staff can update feedback"
  ON public.volunteer_feedback FOR UPDATE TO authenticated
  USING (public.is_staff())
  WITH CHECK (public.is_staff());

CREATE POLICY "Volunteer and staff can read hours logs"
  ON public.volunteer_hours_logs FOR SELECT TO authenticated
  USING (volunteer_id = public.current_volunteer_id() OR public.is_staff());

CREATE POLICY "Volunteer can log own hours"
  ON public.volunteer_hours_logs FOR INSERT TO authenticated
  WITH CHECK (volunteer_id = public.current_volunteer_id());

CREATE POLICY "Volunteer and staff can read issue reports"
  ON public.volunteer_issue_reports FOR SELECT TO authenticated
  USING (volunteer_id = public.current_volunteer_id() OR public.is_staff());

CREATE POLICY "Volunteer can submit own issue report"
  ON public.volunteer_issue_reports FOR INSERT TO authenticated
  WITH CHECK (volunteer_id = public.current_volunteer_id() AND status = 'New');

CREATE POLICY "Staff can update issue reports"
  ON public.volunteer_issue_reports FOR UPDATE TO authenticated
  USING (public.is_staff())
  WITH CHECK (public.is_staff());

CREATE POLICY "Volunteer and staff can read training progress"
  ON public.volunteer_training_progress FOR SELECT TO authenticated
  USING (volunteer_id = public.current_volunteer_id() OR public.is_staff());

CREATE POLICY "Volunteer can upsert own training progress"
  ON public.volunteer_training_progress FOR INSERT TO authenticated
  WITH CHECK (volunteer_id = public.current_volunteer_id());

CREATE POLICY "Volunteer can update own training progress"
  ON public.volunteer_training_progress FOR UPDATE TO authenticated
  USING (volunteer_id = public.current_volunteer_id())
  WITH CHECK (volunteer_id = public.current_volunteer_id());

-- ---------------------------------------------------------------------------
-- 9. Policies: Blogs, Survivor Stories, Campaign Requests & Donations
-- ---------------------------------------------------------------------------
CREATE POLICY "Public can read blogs"
  ON public.blog_articles FOR SELECT TO anon, authenticated
  USING (true);

CREATE POLICY "Staff can manage blogs"
  ON public.blog_articles FOR ALL TO authenticated
  USING (public.is_staff())
  WITH CHECK (public.is_staff());

CREATE POLICY "Anyone can submit survivor story"
  ON public.survivor_story_submissions FOR INSERT TO anon, authenticated
  WITH CHECK (status = 'Pending');

CREATE POLICY "Staff can manage survivor stories"
  ON public.survivor_story_submissions FOR ALL TO authenticated
  USING (public.is_staff())
  WITH CHECK (public.is_staff());

CREATE POLICY "Anyone can submit campaign request"
  ON public.campaign_requests FOR INSERT TO anon, authenticated
  WITH CHECK (status = 'Pending Scheduling');

CREATE POLICY "Staff can manage campaign requests"
  ON public.campaign_requests FOR ALL TO authenticated
  USING (public.is_staff())
  WITH CHECK (public.is_staff());

CREATE POLICY "Staff can manage donations"
  ON public.donations FOR ALL TO authenticated
  USING (public.is_staff())
  WITH CHECK (public.is_staff());

-- ---------------------------------------------------------------------------
-- 10. Policies: Notifications, Audit Logs & Org Settings
-- ---------------------------------------------------------------------------
CREATE POLICY "Users can read targeted notifications"
  ON public.notifications FOR SELECT TO authenticated
  USING (
    public.is_staff()
    OR (
      target_role = public.current_app_role()
      AND (target_hospital_id IS NULL OR target_hospital_id = public.current_hospital_id())
    )
  );

CREATE POLICY "Staff can manage notifications"
  ON public.notifications FOR ALL TO authenticated
  USING (public.is_staff())
  WITH CHECK (public.is_staff());

CREATE POLICY "Users can manage own notification reads"
  ON public.notification_reads FOR ALL TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

CREATE POLICY "Staff can read audit logs"
  ON public.audit_logs FOR SELECT TO authenticated
  USING (public.is_staff());

CREATE POLICY "Authenticated can insert own audit logs"
  ON public.audit_logs FOR INSERT TO authenticated
  WITH CHECK (actor_id = (select auth.uid()));

CREATE POLICY "Public can read org settings"
  ON public.org_settings FOR SELECT TO anon, authenticated
  USING (true);

CREATE POLICY "Superadmin can update org settings"
  ON public.org_settings FOR UPDATE TO authenticated
  USING (public.is_superadmin())
  WITH CHECK (public.is_superadmin());
