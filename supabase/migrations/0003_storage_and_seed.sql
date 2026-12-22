-- Cancer Aware Bharat — Storage Bucket & Default Seed

-- 1. Private bucket for patient & hospital medical reports (10 MB, PDF/JPG/PNG)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'medical-reports',
  'medical-reports',
  false,
  10485760,
  ARRAY['application/pdf', 'image/jpeg', 'image/png']
)
ON CONFLICT (id) DO NOTHING;

-- Storage RLS policies on storage.objects
CREATE POLICY "Staff full access to medical-reports"
  ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'medical-reports' AND public.is_staff())
  WITH CHECK (bucket_id = 'medical-reports' AND public.is_staff());

CREATE POLICY "Hospital can manage own hospital-reports"
  ON storage.objects FOR ALL TO authenticated
  USING (
    bucket_id = 'medical-reports'
    AND (storage.foldername(name))[1] = 'hospital-reports'
    AND (storage.foldername(name))[2] = public.current_hospital_id()::text
  )
  WITH CHECK (
    bucket_id = 'medical-reports'
    AND (storage.foldername(name))[1] = 'hospital-reports'
    AND (storage.foldername(name))[2] = public.current_hospital_id()::text
  );

CREATE POLICY "Patient can manage own enquiry reports"
  ON storage.objects FOR ALL TO authenticated
  USING (
    bucket_id = 'medical-reports'
    AND (storage.foldername(name))[1] = 'enquiries'
    AND EXISTS (
      SELECT 1 FROM public.patient_enquiries e
      WHERE e.id::text = (storage.foldername(name))[2]
        AND (e.patient_id = public.current_patient_id() OR e.hospital_id = public.current_hospital_id())
    )
  )
  WITH CHECK (
    bucket_id = 'medical-reports'
    AND (storage.foldername(name))[1] = 'enquiries'
    AND EXISTS (
      SELECT 1 FROM public.patient_enquiries e
      WHERE e.id::text = (storage.foldername(name))[2]
        AND e.patient_id = public.current_patient_id()
    )
  );

-- 2. Default Organization Settings row
INSERT INTO public.org_settings (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;
