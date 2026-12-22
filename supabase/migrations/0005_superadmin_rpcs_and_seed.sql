-- Cancer Aware Bharat — SuperAdmin User Management RPCs & Initial Seed
-- Security: Every SECURITY DEFINER RPC checks auth.uid() and public.is_superadmin().

CREATE OR REPLACE FUNCTION public._gen_temp_password()
RETURNS text
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  res text := 'Cab!';
  i int;
BEGIN
  FOR i IN 1..10 LOOP
    res := res || substr(chars, floor(random() * length(chars) + 1)::int, 1);
  END LOOP;
  RETURN res;
END;
$$;

CREATE OR REPLACE FUNCTION public.superadmin_create_admin(
  p_name text,
  p_email text,
  p_phone text DEFAULT NULL,
  p_region text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_email text := lower(trim(p_email));
  v_pw text := public._gen_temp_password();
  v_auth_id uuid := gen_random_uuid();
  v_user public.users%ROWTYPE;
BEGIN
  IF v_caller IS NULL OR NOT public.is_superadmin() THEN
    RAISE EXCEPTION 'Forbidden: Super Admin access required' USING ERRCODE = '42501';
  END IF;

  IF EXISTS (SELECT 1 FROM auth.users WHERE lower(email) = v_email) THEN
    RAISE EXCEPTION 'An account with this email already exists' USING ERRCODE = '23505';
  END IF;

  INSERT INTO auth.users (
    instance_id, id, aud, role, email, encrypted_password,
    email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change
  ) VALUES (
    '00000000-0000-0000-0000-000000000000',
    v_auth_id,
    'authenticated',
    'authenticated',
    v_email,
    extensions.crypt(v_pw, extensions.gen_salt('bf')),
    now(),
    jsonb_build_object('provider', 'email', 'providers', ARRAY['email'], 'role', 'admin'),
    jsonb_build_object('name', trim(p_name)),
    now(), now(), '', '', '', ''
  );

  INSERT INTO auth.identities (
    id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
  ) VALUES (
    gen_random_uuid(),
    v_auth_id,
    jsonb_build_object('sub', v_auth_id::text, 'email', v_email),
    'email',
    v_auth_id::text,
    now(), now(), now()
  );

  INSERT INTO public.users (auth_user_id, name, email, role, phone, region, is_active)
  VALUES (v_auth_id, trim(p_name), v_email, 'admin', NULLIF(trim(p_phone), ''), NULLIF(trim(p_region), ''), true)
  RETURNING * INTO v_user;

  INSERT INTO public.audit_logs (event_type, role, actor_id, detail)
  VALUES ('admin_created', 'superadmin', v_caller, 'Created regional admin ' || v_email);

  RETURN jsonb_build_object(
    'admin', jsonb_build_object(
      'id', v_user.id,
      'name', v_user.name,
      'email', v_user.email,
      'phone', v_user.phone,
      'region', v_user.region,
      'isActive', v_user.is_active,
      'customRoleId', v_user.custom_role_id,
      'customRoleName', NULL,
      'createdAt', v_user.created_at
    ),
    'loginEmail', v_email,
    'tempPassword', v_pw
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.superadmin_delete_admin(p_admin_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_target public.users%ROWTYPE;
BEGIN
  IF v_caller IS NULL OR NOT public.is_superadmin() THEN
    RAISE EXCEPTION 'Forbidden: Super Admin access required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_target FROM public.users WHERE id = p_admin_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Admin not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_target.role <> 'admin' THEN
    RAISE EXCEPTION 'Cannot delete Super Admin account' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.users WHERE id = p_admin_id;
  IF v_target.auth_user_id IS NOT NULL THEN
    DELETE FROM auth.users WHERE id = v_target.auth_user_id;
  END IF;

  INSERT INTO public.audit_logs (event_type, role, actor_id, detail)
  VALUES ('admin_deleted', 'superadmin', v_caller, 'Deleted admin ' || v_target.email);
END;
$$;

CREATE OR REPLACE FUNCTION public.superadmin_approve_hospital(
  p_request_id uuid,
  p_region text,
  p_state text,
  p_type text,
  p_address text,
  p_lat double precision,
  p_lng double precision,
  p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_req public.hospital_partner_requests%ROWTYPE;
  v_email text;
  v_pw text := public._gen_temp_password();
  v_auth_id uuid := gen_random_uuid();
  v_hosp public.hospitals%ROWTYPE;
  v_specs text[];
BEGIN
  IF v_caller IS NULL OR NOT public.is_superadmin() THEN
    RAISE EXCEPTION 'Forbidden: Super Admin access required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_req FROM public.hospital_partner_requests WHERE id = p_request_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Partner request not found' USING ERRCODE = 'P0002';
  END IF;

  v_email := lower(trim(v_req.email));
  IF EXISTS (SELECT 1 FROM auth.users WHERE lower(email) = v_email) THEN
    RAISE EXCEPTION 'A login account with this email already exists' USING ERRCODE = '23505';
  END IF;

  v_specs := CASE
    WHEN COALESCE(trim(v_req.specialties), '') = '' THEN '{}'::text[]
    ELSE ARRAY(SELECT trim(x) FROM unnest(string_to_array(v_req.specialties, ',')) AS x WHERE trim(x) <> '')
  END;

  INSERT INTO auth.users (
    instance_id, id, aud, role, email, encrypted_password,
    email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change
  ) VALUES (
    '00000000-0000-0000-0000-000000000000',
    v_auth_id,
    'authenticated',
    'authenticated',
    v_email,
    extensions.crypt(v_pw, extensions.gen_salt('bf')),
    now(),
    jsonb_build_object('provider', 'email', 'providers', ARRAY['email'], 'role', 'hospital'),
    jsonb_build_object('name', v_req.hospital_name),
    now(), now(), '', '', '', ''
  );

  INSERT INTO auth.identities (
    id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
  ) VALUES (
    gen_random_uuid(),
    v_auth_id,
    jsonb_build_object('sub', v_auth_id::text, 'email', v_email),
    'email',
    v_auth_id::text,
    now(), now(), now()
  );

  INSERT INTO public.hospitals (
    auth_user_id, name, type, region, city, state, specialties,
    phone, email, address, lat, lng, description, login_email, is_active
  ) VALUES (
    v_auth_id, v_req.hospital_name, COALESCE(NULLIF(p_type, ''), 'Community Partner'),
    COALESCE(NULLIF(p_region, ''), 'north'), v_req.city, COALESCE(p_state, ''),
    v_specs, v_req.phone, v_email, COALESCE(NULLIF(p_address, ''), v_req.city),
    COALESCE(p_lat, 28.6139), COALESCE(p_lng, 77.2090),
    COALESCE(v_req.motivation, ''), v_email, true
  )
  RETURNING * INTO v_hosp;

  UPDATE auth.users
  SET raw_app_meta_data = raw_app_meta_data || jsonb_build_object('hospital_id', v_hosp.id::text)
  WHERE id = v_auth_id;

  UPDATE public.hospital_partner_requests
  SET status = 'Approved', decision_notes = COALESCE(NULLIF(p_notes, ''), 'Approved by Super Admin')
  WHERE id = p_request_id;

  INSERT INTO public.audit_logs (event_type, role, actor_id, detail)
  VALUES ('hospital_approved', 'superadmin', v_caller, 'Approved hospital ' || v_hosp.name);

  RETURN jsonb_build_object(
    'hospital', jsonb_build_object(
      'id', v_hosp.id,
      'name', v_hosp.name,
      'logo', v_hosp.logo,
      'type', v_hosp.type,
      'region', v_hosp.region,
      'city', v_hosp.city,
      'state', v_hosp.state,
      'specialties', v_hosp.specialties,
      'phone', v_hosp.phone,
      'email', v_hosp.email,
      'address', v_hosp.address,
      'lat', v_hosp.lat,
      'lng', v_hosp.lng,
      'description', v_hosp.description
    ),
    'loginEmail', v_email,
    'tempPassword', v_pw
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.superadmin_reissue_hospital_credentials(p_request_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_req public.hospital_partner_requests%ROWTYPE;
  v_hosp public.hospitals%ROWTYPE;
  v_email text;
  v_pw text := public._gen_temp_password();
BEGIN
  IF v_caller IS NULL OR NOT public.is_superadmin() THEN
    RAISE EXCEPTION 'Forbidden: Super Admin access required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_req FROM public.hospital_partner_requests WHERE id = p_request_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Partner request not found' USING ERRCODE = 'P0002';
  END IF;

  v_email := lower(trim(v_req.email));
  SELECT * INTO v_hosp FROM public.hospitals WHERE login_email = v_email OR lower(email) = v_email LIMIT 1;
  IF NOT FOUND OR v_hosp.auth_user_id IS NULL THEN
    RAISE EXCEPTION 'Hospital auth account not found' USING ERRCODE = 'P0002';
  END IF;

  UPDATE auth.users
  SET encrypted_password = extensions.crypt(v_pw, extensions.gen_salt('bf')),
      updated_at = now()
  WHERE id = v_hosp.auth_user_id;

  RETURN jsonb_build_object(
    'hospital', jsonb_build_object(
      'id', v_hosp.id,
      'name', v_hosp.name,
      'logo', v_hosp.logo,
      'type', v_hosp.type,
      'region', v_hosp.region,
      'city', v_hosp.city,
      'state', v_hosp.state,
      'specialties', v_hosp.specialties,
      'phone', v_hosp.phone,
      'email', v_hosp.email,
      'address', v_hosp.address,
      'lat', v_hosp.lat,
      'lng', v_hosp.lng,
      'description', v_hosp.description
    ),
    'loginEmail', v_email,
    'tempPassword', v_pw
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- Initial Seed: SuperAdmin, Admin, Custom Roles, Sample Hospitals & Content
-- Default password for seeded accounts: ChangeMe123!
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_sa_id uuid := gen_random_uuid();
  v_adm_id uuid := gen_random_uuid();
  v_h1_auth uuid := gen_random_uuid();
  v_h2_auth uuid := gen_random_uuid();
  v_h1_id uuid := gen_random_uuid();
  v_h2_id uuid := gen_random_uuid();
  v_pw_hash text := extensions.crypt('ChangeMe123!', extensions.gen_salt('bf'));
BEGIN
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE email = 'superadmin@awarebharat.local') THEN
    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change
    ) VALUES (
      '00000000-0000-0000-0000-000000000000', v_sa_id, 'authenticated', 'authenticated',
      'superadmin@awarebharat.local', v_pw_hash, now(),
      '{"provider":"email","providers":["email"],"role":"superadmin"}'::jsonb,
      '{"name":"Super Admin"}'::jsonb,
      now(), now(), '', '', '', ''
    );
    INSERT INTO auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
    VALUES (gen_random_uuid(), v_sa_id, jsonb_build_object('sub', v_sa_id::text, 'email', 'superadmin@awarebharat.local'), 'email', v_sa_id::text, now(), now(), now());
    INSERT INTO public.users (auth_user_id, name, email, role, region, is_active)
    VALUES (v_sa_id, 'Super Admin', 'superadmin@awarebharat.local', 'superadmin', 'National HQ', true);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE email = 'admin@awarebharat.local') THEN
    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change
    ) VALUES (
      '00000000-0000-0000-0000-000000000000', v_adm_id, 'authenticated', 'authenticated',
      'admin@awarebharat.local', v_pw_hash, now(),
      '{"provider":"email","providers":["email"],"role":"admin"}'::jsonb,
      '{"name":"Regional Admin"}'::jsonb,
      now(), now(), '', '', '', ''
    );
    INSERT INTO auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
    VALUES (gen_random_uuid(), v_adm_id, jsonb_build_object('sub', v_adm_id::text, 'email', 'admin@awarebharat.local'), 'email', v_adm_id::text, now(), now(), now());
    INSERT INTO public.users (auth_user_id, name, email, role, region, is_active)
    VALUES (v_adm_id, 'Regional Admin', 'admin@awarebharat.local', 'admin', 'North India', true);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.hospitals WHERE login_email = 'hospital1@awarebharat.local') THEN
    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change
    ) VALUES (
      '00000000-0000-0000-0000-000000000000', v_h1_auth, 'authenticated', 'authenticated',
      'hospital1@awarebharat.local', v_pw_hash, now(),
      jsonb_build_object('provider', 'email', 'providers', ARRAY['email'], 'role', 'hospital', 'hospital_id', v_h1_id::text),
      '{"name":"AIIMS Oncology Centre"}'::jsonb,
      now(), now(), '', '', '', ''
    );
    INSERT INTO auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
    VALUES (gen_random_uuid(), v_h1_auth, jsonb_build_object('sub', v_h1_auth::text, 'email', 'hospital1@awarebharat.local'), 'email', v_h1_auth::text, now(), now(), now());
    INSERT INTO public.hospitals (
      id, auth_user_id, name, type, region, city, state, specialties, phone, email, address, lat, lng, description, login_email, is_active
    ) VALUES (
      v_h1_id, v_h1_auth, 'AIIMS Oncology Centre', 'Center of Excellence', 'north', 'New Delhi', 'Delhi',
      ARRAY['Surgical Oncology', 'Radiation Oncology', 'Breast Cancer'],
      '+91 11 2658 8500', 'hospital1@awarebharat.local', 'Ansari Nagar, New Delhi 110029',
      28.5672, 77.2100, 'Premier public tertiary cancer care center.', 'hospital1@awarebharat.local', true
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.hospitals WHERE login_email = 'hospital2@awarebharat.local') THEN
    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change
    ) VALUES (
      '00000000-0000-0000-0000-000000000000', v_h2_auth, 'authenticated', 'authenticated',
      'hospital2@awarebharat.local', v_pw_hash, now(),
      jsonb_build_object('provider', 'email', 'providers', ARRAY['email'], 'role', 'hospital', 'hospital_id', v_h2_id::text),
      '{"name":"Tata Memorial Partner Wing"}'::jsonb,
      now(), now(), '', '', '', ''
    );
    INSERT INTO auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
    VALUES (gen_random_uuid(), v_h2_auth, jsonb_build_object('sub', v_h2_auth::text, 'email', 'hospital2@awarebharat.local'), 'email', v_h2_auth::text, now(), now(), now());
    INSERT INTO public.hospitals (
      id, auth_user_id, name, type, region, city, state, specialties, phone, email, address, lat, lng, description, login_email, is_active
    ) VALUES (
      v_h2_id, v_h2_auth, 'Tata Memorial Partner Wing', 'Center of Excellence', 'west', 'Mumbai', 'Maharashtra',
      ARRAY['Medical Oncology', 'Pediatric Oncology', 'Cervical Cancer'],
      '+91 22 2417 7000', 'hospital2@awarebharat.local', 'Parel, Mumbai 400012',
      19.0048, 72.8432, 'Leading oncology research and treatment partner.', 'hospital2@awarebharat.local', true
    );
  END IF;
END $$;

INSERT INTO public.custom_roles (name, description, permissions, is_system)
SELECT 'Regional Coordinator', 'Manages regional enquiries, camps, and volunteer onboarding', ARRAY['enquiries.read', 'enquiries.approve', 'volunteers.manage', 'events.manage'], true
WHERE NOT EXISTS (SELECT 1 FROM public.custom_roles WHERE name = 'Regional Coordinator');

INSERT INTO public.custom_roles (name, description, permissions, is_system)
SELECT 'Content & Outreach Manager', 'Publishes awareness blogs, survivor stories, and events', ARRAY['blogs.manage', 'stories.moderate', 'events.manage'], true
WHERE NOT EXISTS (SELECT 1 FROM public.custom_roles WHERE name = 'Content & Outreach Manager');
