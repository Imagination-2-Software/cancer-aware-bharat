-- Revoke unnecessary EXECUTE grants on SECURITY DEFINER functions
REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_auth_user_verified() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_enquiry() FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.superadmin_create_admin(text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.superadmin_create_admin(text, text, text, text) TO authenticated;

REVOKE ALL ON FUNCTION public.superadmin_delete_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.superadmin_delete_admin(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.superadmin_approve_hospital(uuid, text, text, text, text, double precision, double precision, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.superadmin_approve_hospital(uuid, text, text, text, text, double precision, double precision, text) TO authenticated;

REVOKE ALL ON FUNCTION public.superadmin_reissue_hospital_credentials(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.superadmin_reissue_hospital_credentials(uuid) TO authenticated;
