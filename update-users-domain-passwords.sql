-- ============================================================
-- UPDATE USERS: Domain change (.co.uk → .co.in) + new names/passwords
-- Run in Supabase SQL Editor
-- ============================================================

-- 1. Update profiles table (email, full_name)
-- ---------------------------------------------------------

-- Admin: aron@capacityconnect.co.uk → abhishek.bachan@capacityconnect.co.in
UPDATE public.profiles
SET email = 'abhishek.bachan@capacityconnect.co.in',
    full_name = 'Abhishek Bachan'
WHERE email = 'aron@capacityconnect.co.uk';

-- Trainer: priya@capacityconnect.co.uk → priya.nair@capacityconnect.co.in
UPDATE public.profiles
SET email = 'priya.nair@capacityconnect.co.in',
    full_name = 'Priya Nair'
WHERE email = 'priya@capacityconnect.co.uk';

-- Trainee: alexraj@capacityconnect.co.uk → alex.raj@capacityconnect.co.in
UPDATE public.profiles
SET email = 'alex.raj@capacityconnect.co.in',
    full_name = 'Alex Raj'
WHERE email = 'alexraj@capacityconnect.co.uk';

-- Trainee: nilahegde@capacityconnect.co.uk → nila.hegde@capacityconnect.co.in
UPDATE public.profiles
SET email = 'nila.hegde@capacityconnect.co.in',
    full_name = 'Nila Hegde'
WHERE email = 'nilahegde@capacityconnect.co.uk';

-- Trainee: vaseegaran@capacityconnect.co.uk → vaseegaran@capacityconnect.co.in
UPDATE public.profiles
SET email = 'vaseegaran@capacityconnect.co.in',
    full_name = 'Vaseegaran'
WHERE email = 'vaseegaran@capacityconnect.co.uk';

-- 2. Verify profiles updated
-- ---------------------------------------------------------
SELECT id, email, full_name, role
FROM public.profiles
ORDER BY role DESC, email;

-- 3. Update enrollments (if email is stored there - it's not, but check)
-- The enrollments table uses user_id (FK to auth.users), so no email update needed there.

-- 4. Update courses trainer_id references (if any)
-- Courses reference auth.users via trainer_id (UUID), so no change needed.

-- ============================================================
-- IMPORTANT: Passwords & auth.users emails CANNOT be changed via SQL
-- ============================================================
-- You MUST update these in Supabase Dashboard → Authentication → Users:
--
-- | Old Email                          | New Email                              | New Password              |
-- |------------------------------------|----------------------------------------|---------------------------|
-- | aron@capacityconnect.co.uk         | abhishek.bachan@capacityconnect.co.in  | Abhishek@Admin2026        |
-- | priya@capacityconnect.co.uk        | priya.nair@capacityconnect.co.in       | PriyaNair@Trainer2026     |
-- | alexraj@capacityconnect.co.uk      | alex.raj@capacityconnect.co.in         | AlexRaj@Trainee2026       |
-- | nilahegde@capacityconnect.co.uk    | nila.hegde@capacityconnect.co.in       | Nilahegde@Trainee2026     |
-- | vaseegaran@capacityconnect.co.uk   | vaseegaran@capacityconnect.co.in       | Vaseegaran@Trainee2026    |
--
-- Steps in Supabase Dashboard:
-- 1. Go to Authentication → Users
-- 2. For each user: click "..." → "Delete user" (confirm)
-- 3. Click "Add user" → "Create new user"
--    - Email: new email from table above
--    - Password: new password from table above
--    - Auto-confirm: ON
--    - User metadata: { "full_name": "Name from table above" }
-- 4. The handle_new_user() trigger will auto-create the profile with correct email
--
-- AFTER recreating auth users, run this to fix profile full_names:
/*
UPDATE public.profiles
SET full_name = CASE
  WHEN email = 'abhishek.bachan@capacityconnect.co.in' THEN 'Abhishek Bachan'
  WHEN email = 'priya.nair@capacityconnect.co.in' THEN 'Priya Nair'
  WHEN email = 'alex.raj@capacityconnect.co.in' THEN 'Alex Raj'
  WHEN email = 'nila.hegde@capacityconnect.co.in' THEN 'Nila Hegde'
  WHEN email = 'vaseegaran@capacityconnect.co.in' THEN 'Vaseegaran'
END
WHERE email IN (
  'abhishek.bachan@capacityconnect.co.in',
  'priya.nair@capacityconnect.co.in',
  'alex.raj@capacityconnect.co.in',
  'nila.hegde@capacityconnect.co.in',
  'vaseegaran@capacityconnect.co.in'
);
*/

-- 5. Update the admin role for the new admin user
-- (Run after recreating the admin user)
/*
UPDATE public.profiles
SET role = 'admin'
WHERE email = 'abhishek.bachan@capacityconnect.co.in';
*/

-- 6. Update the trainer role for the new trainer user
/*
UPDATE public.profiles
SET role = 'trainer'
WHERE email = 'priya.nair@capacityconnect.co.in';
*/

-- 7. Verify all roles
SELECT email, full_name, role FROM public.profiles ORDER BY role DESC, email;