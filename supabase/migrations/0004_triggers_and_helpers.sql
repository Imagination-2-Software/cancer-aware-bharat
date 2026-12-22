-- Cancer Aware Bharat — Auth Signup & Enquiry Triggers + Guest Report Upload RLS

-- ---------------------------------------------------------------------------
-- 1. Auth User Signup Trigger (Volunteer & Patient self-registration)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_portal text := COALESCE(NEW.raw_user_meta_data ->> 'portal', '');
  v_name text := COALESCE(NEW.raw_user_meta_data ->> 'name', split_part(COALESCE(NEW.email, ''), '@', 1));
  v_phone text := COALESCE(NEW.raw_user_meta_data ->> 'phone', '');
  v_year text := to_char(now(), 'YYYY');
  v_rand text := lpad(floor(random() * 90000 + 10000)::text, 5, '0');
  v_row_id uuid;
BEGIN
  IF v_portal = 'volunteer' THEN
    INSERT INTO public.volunteers (
      auth_user_id, volunteer_id, name, email, phone, area, available_days, motivation, status
    ) VALUES (
      NEW.id,
      'V-' || v_year || '-' || v_rand,
      v_name,
      lower(NEW.email),
      v_phone,
      NULLIF(NEW.raw_user_meta_data ->> 'area', ''),
      COALESCE(
        ARRAY(SELECT jsonb_array_elements_text(NEW.raw_user_meta_data -> 'available_days')),
        '{}'::text[]
      ),
      NULLIF(NEW.raw_user_meta_data ->> 'motivation', ''),
      'Pending Approval'
    )
    RETURNING id INTO v_row_id;

    UPDATE auth.users
    SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object(
      'role', 'volunteer',
      'volunteer_id', v_row_id::text
    )
    WHERE id = NEW.id;

    INSERT INTO public.notifications (target_role, title, message)
    VALUES (
      'admin',
      'New Volunteer Registration',
      v_name || ' (' || lower(NEW.email) || ') registered as a volunteer and is pending approval.'
    );

  ELSIF v_portal = 'patient' THEN
    INSERT INTO public.patients (
      auth_user_id, patient_ref_id, name, email, phone, email_verified
    ) VALUES (
      NEW.id,
      'PT-' || v_year || '-' || lpad(floor(random() * 9000000 + 1000000)::text, 7, '0'),
      v_name,
      lower(NEW.email),
      v_phone,
      COALESCE(NEW.email_confirmed_at IS NOT NULL, false)
    )
    RETURNING id INTO v_row_id;

    UPDATE auth.users
    SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object(
      'role', 'patient',
      'patient_id', v_row_id::text
    )
    WHERE id = NEW.id;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- ---------------------------------------------------------------------------
-- 2. Sync patient email_verified when auth.users confirms email
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_auth_user_verified()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.email_confirmed_at IS NOT NULL AND OLD.email_confirmed_at IS NULL THEN
    UPDATE public.patients
    SET email_verified = true
    WHERE auth_user_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_verified ON auth.users;
CREATE TRIGGER on_auth_user_verified
  AFTER UPDATE OF email_confirmed_at ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_auth_user_verified();

-- ---------------------------------------------------------------------------
-- 3. Enquiry Creation Trigger (initial timeline + notifications)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_enquiry()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.timeline_events (enquiry_id, stage, description, actor)
  VALUES (
    NEW.id,
    'Patient Submitted',
    'Patient ' || NEW.patient_name || ' submitted enquiry form for ' || NEW.reason || '.',
    NEW.patient_name || ' (Patient)'
  );

  INSERT INTO public.notifications (target_role, title, message, enquiry_id)
  VALUES
    (
      'admin',
      'New Patient Enquiry Received',
      'Enquiry ' || NEW.enquiry_id || ' for ' || NEW.patient_name || ' (' || NEW.city || ') submitted. Status: Pending Admin Review.',
      NEW.enquiry_id
    ),
    (
      'patient',
      'Enquiry Received',
      'Your enquiry ' || NEW.enquiry_id || ' (Ref: ' || NEW.reference_number || ') has been submitted and is pending admin review.',
      NEW.enquiry_id
    );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_patient_enquiry_created ON public.patient_enquiries;
CREATE TRIGGER on_patient_enquiry_created
  AFTER INSERT ON public.patient_enquiries
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_enquiry();

-- ---------------------------------------------------------------------------
-- 4. Allow guest (anon) report upload for newly submitted Pending enquiries
-- ---------------------------------------------------------------------------
CREATE POLICY "Anon can insert uploaded reports for pending enquiries"
  ON public.uploaded_reports FOR INSERT TO anon
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.patient_enquiries e
      WHERE e.id = uploaded_reports.enquiry_id
        AND e.status = 'Pending Admin Review'
    )
  );

CREATE POLICY "Anon can upload enquiry reports for pending enquiries"
  ON storage.objects FOR INSERT TO anon
  WITH CHECK (
    bucket_id = 'medical-reports'
    AND (storage.foldername(name))[1] = 'enquiries'
    AND EXISTS (
      SELECT 1 FROM public.patient_enquiries e
      WHERE e.id::text = (storage.foldername(name))[2]
        AND e.status = 'Pending Admin Review'
    )
  );
