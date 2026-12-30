BEGIN;

-- 1. User management functions: admin only.
-- The old checks read user_metadata and used "!=", so a missing role (NULL)
-- passed. app_metadata can't be edited by users, and IS DISTINCT FROM treats
-- a missing role as "not admin".
CREATE OR REPLACE FUNCTION public.delete_user(user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF (auth.jwt() -> 'app_metadata' ->> 'role') IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION 'Access denied: User must be an admin to delete a user.';
  END IF;

  DELETE FROM auth.users WHERE id = user_id;
END;
$function$;

-- crypt and gen_salt live in the extensions schema
CREATE OR REPLACE FUNCTION public.reset_user_password(user_id uuid, new_password text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF (auth.jwt() -> 'app_metadata' ->> 'role') IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION 'Access denied: User must be an admin to reset a password.';
  END IF;

  UPDATE auth.users
  SET encrypted_password = extensions.crypt(new_password, extensions.gen_salt('bf'))
  WHERE id = user_id;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.delete_user(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.reset_user_password(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_user(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reset_user_password(uuid, text) TO authenticated;

-- 2. Guest ID scans: admin and staff only.
DROP POLICY IF EXISTS "Staff full access to guest-ids" ON storage.objects;
DROP POLICY IF EXISTS "Admin full access to guest-ids" ON storage.objects;
DROP POLICY IF EXISTS "Guests can view their own ID" ON storage.objects;

CREATE POLICY "Admin and staff manage guest-ids"
ON storage.objects FOR ALL TO authenticated
USING (
  bucket_id = 'guest-ids'
  AND (auth.jwt() -> 'app_metadata' ->> 'role') IN ('admin', 'staff')
)
WITH CHECK (
  bucket_id = 'guest-ids'
  AND (auth.jwt() -> 'app_metadata' ->> 'role') IN ('admin', 'staff')
);

-- 3. Room, cabin and menu images: admin and staff manage them.
-- The public read policies stay as they are.
DROP POLICY IF EXISTS "Manage Images" ON storage.objects;
DROP POLICY IF EXISTS "allow all operations qy2d3w_1" ON storage.objects;
DROP POLICY IF EXISTS "allow all operations qy2d3w_2" ON storage.objects;
DROP POLICY IF EXISTS "allow all operations qy2d3w_3" ON storage.objects;
DROP POLICY IF EXISTS "allow all operations 1ied7ze_1" ON storage.objects;
DROP POLICY IF EXISTS "allow all operations 1ied7ze_2" ON storage.objects;
DROP POLICY IF EXISTS "allow all operations 1ied7ze_3" ON storage.objects;

CREATE POLICY "Admin and staff manage property images"
ON storage.objects FOR ALL TO authenticated
USING (
  bucket_id IN ('room-images', 'cabin-images', 'menu-images')
  AND (auth.jwt() -> 'app_metadata' ->> 'role') IN ('admin', 'staff')
)
WITH CHECK (
  bucket_id IN ('room-images', 'cabin-images', 'menu-images')
  AND (auth.jwt() -> 'app_metadata' ->> 'role') IN ('admin', 'staff')
);

COMMIT;
