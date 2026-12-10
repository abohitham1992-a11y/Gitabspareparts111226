/*
# Add change-password support and admin user-creation function

1. Purpose
- Lets the signed-in admin create workspace accounts for specific emails with a role,
  and lets any signed-in user change their own password. Both operations touch
  auth.users, which is not reachable through the normal Data API, so they run inside
  SECURITY DEFINER functions that verify the caller first.

2. New functions
- `create_workspace_account(p_email text, p_password text, p_role text, p_full_name text)`
  - Caller must be an active admin (checked from public.users via auth.uid()).
  - Creates an email/password account in auth.users (email pre-confirmed — confirmation
    is off for this workspace) and the matching public.users row with the chosen role.
  - Errors if the email already exists.
  - Returns the new account's uuid.
- `change_own_password(p_new_password text)`
  - Any authenticated user may change their OWN password; the caller identity comes from
    auth.uid(), never from a parameter.
  - Password must be at least 6 characters (matches the app's validation).

3. Security
- Both functions are SECURITY DEFINER with a fixed search_path.
- EXECUTE granted to authenticated only; revoked from PUBLIC and anon.
- create_workspace_account validates role against the app's role list and password
  length server-side.
- No destructive operations; no existing rows change.

4. Notes
- Idempotent: CREATE OR REPLACE + drop-first grants/revokes.
- Passwords are stored as bcrypt via crypt(..., gen_salt('bf')) — never in plain text.
*/

CREATE OR REPLACE FUNCTION public.create_workspace_account(
  p_email text,
  p_password text,
  p_role text,
  p_full_name text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_id uuid;
  normalized_email text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.users
    WHERE id = auth.uid() AND is_active = true AND role = 'admin'
  ) THEN
    RAISE EXCEPTION 'not-authorized';
  END IF;

  normalized_email := lower(trim(p_email));
  IF normalized_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
    RAISE EXCEPTION 'invalid-email';
  END IF;
  IF p_password IS NULL OR length(p_password) < 6 THEN
    RAISE EXCEPTION 'weak-password';
  END IF;
  IF p_role NOT IN ('admin', 'supervisor', 'inventory_manager', 'purchasing', 'viewer') THEN
    RAISE EXCEPTION 'invalid-role';
  END IF;

  IF EXISTS (SELECT 1 FROM auth.users WHERE lower(email) = normalized_email) THEN
    RAISE EXCEPTION 'email-taken';
  END IF;

  new_id := gen_random_uuid();
  INSERT INTO auth.users (
    instance_id, id, aud, role, email, encrypted_password,
    email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    created_at, updated_at
  ) VALUES (
    '00000000-0000-0000-0000-000000000000', new_id, 'authenticated', 'authenticated',
    normalized_email, crypt(p_password, gen_salt('bf')),
    now(), '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('full_name', coalesce(nullif(trim(p_full_name), ''), normalized_email)),
    '', '', '', '',
    now(), now()
  );

  INSERT INTO public.users (id, email, full_name_en, full_name_ar, role, is_active)
  VALUES (
    new_id,
    normalized_email,
    coalesce(nullif(trim(p_full_name), ''), normalized_email),
    null,
    p_role,
    true
  );

  RETURN new_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.change_own_password(p_new_password text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not-authenticated';
  END IF;
  IF p_new_password IS NULL OR length(p_new_password) < 6 THEN
    RAISE EXCEPTION 'weak-password';
  END IF;
  UPDATE auth.users
  SET encrypted_password = crypt(p_new_password, gen_salt('bf')),
      updated_at = now()
  WHERE id = auth.uid();
END;
$$;

REVOKE EXECUTE ON FUNCTION public.create_workspace_account(text, text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.change_own_password(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_workspace_account(text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.change_own_password(text) TO authenticated;
