// ============================================================
// CAPACITY CONNECT — Edge Function: create a trainee account
//
// Supabase Dashboard -> Edge Functions -> create-trainee -> Secrets
//   SB_URL            (fallback: auto-injected SUPABASE_URL)
//   SERVICE_ROLE_KEY  (fallback: auto-injected SUPABASE_SERVICE_ROLE_KEY)
//   SITE_URL          (optional, returned to the admin screen)
//
// The caller must send the admin's own Supabase session JWT in the
// Authorization header. The function verifies that the caller has the
// "admin" role before it creates anything.
//
// The portal shows the generated email + password to the admin so it can
// be handed to the trainee. The trainee then signs in with those details.
// ============================================================

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// Supabase injects SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY into every
// Edge Function by default. We prefer those, and fall back to the custom
// secret names (SB_URL / SERVICE_ROLE_KEY) if they were set instead.
const SB_URL =
  Deno.env.get("SUPABASE_URL") ?? Deno.env.get("SB_URL") ?? "";
const SERVICE_ROLE_KEY =
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ??
  Deno.env.get("SERVICE_ROLE_KEY") ??
  "";
const SITE_URL = Deno.env.get("SITE_URL") ?? "http://127.0.0.1:5173";
const COURSE_TITLE =
  "Workplace Communication & Professional Etiquette";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  try {
    if (!SB_URL || !SERVICE_ROLE_KEY) {
      return json(
        {
          error:
            "Function secrets are not configured (SB_URL / SERVICE_ROLE_KEY).",
        },
        500,
      );
    }

    // 1. The caller must be a signed-in admin --------------------------
    const authHeader = req.headers.get("Authorization") ?? "";
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (!token) {
      return json({ error: "You must be signed in as an admin." }, 401);
    }

    // DEBUG: log what keys the function sees
    console.log("SB_URL:", SB_URL?.slice(0, 30) + "...");
    console.log("SERVICE_ROLE_KEY prefix:", SERVICE_ROLE_KEY?.slice(0, 14));
    console.log("Has SUPABASE_SERVICE_ROLE_KEY:", !!Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"));
    console.log("Has SUPABASE_URL:", !!Deno.env.get("SUPABASE_URL"));

    const admin = createClient(SB_URL, SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: userData, error: userError } = await admin.auth.getUser(
      token,
    );
    if (userError || !userData?.user) {
      return json({ error: "Your session has expired. Sign in again." }, 401);
    }

    const { data: callerProfile, error: profileError } = await admin
      .from("profiles")
      .select("id, role")
      .eq("id", userData.user.id)
      .maybeSingle();
    if (profileError) return json({ error: profileError.message }, 400);
    if (callerProfile?.role !== "admin") {
      return json({ error: "Only admins can create trainee accounts." }, 403);
    }

    // 2. Validate the input ------------------------------------------
    const body = await req.json();
    const email = String(body?.email ?? "").trim().toLowerCase();
    const password = String(body?.password ?? "");
    const fullName = String(body?.full_name ?? "").trim();

    if (!email || !email.includes("@")) {
      return json({ error: "Enter a valid email address." }, 400);
    }
    if (!fullName) {
      return json({ error: "Enter the trainee's full name." }, 400);
    }
    if (password.length < 8) {
      return json({ error: "Password must be at least 8 characters." }, 400);
    }

    // 3. Create the auth account (confirmed, so they can log in) -------
    const { data: created, error: createError } =
      await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName },
      });
    if (createError) {
      const message = createError.message.toLowerCase().includes("already")
        ? "A user with this email already exists."
        : createError.message;
      return json({ error: message }, 400);
    }

    const userId = created.user.id;

    // 4. Create the trainee profile ------------------------------------
    // The email column is optional so this still works on projects that
    // have not run add-profile-email.sql yet.
    let { error: insertError } = await admin
      .from("profiles")
      .upsert(
        { id: userId, full_name: fullName, role: "trainee", email },
        { onConflict: "id" },
      );

    if (insertError) {
      const retry = await admin
        .from("profiles")
        .upsert(
          { id: userId, full_name: fullName, role: "trainee" },
          { onConflict: "id" },
        );
      insertError = retry.error;
    }

    if (insertError) {
      await admin.auth.admin.deleteUser(userId);
      return json({ error: insertError.message }, 400);
    }

    // 5. Enrol the trainee on the course --------------------------------
    let courseId: string | null = null;
    const { data: course } = await admin
      .from("courses")
      .select("id")
      .eq("title", COURSE_TITLE)
      .limit(1)
      .maybeSingle();

    if (course) {
      courseId = course.id;
      const { error: enrollError } = await admin
        .from("enrollments")
        .upsert(
          { user_id: userId, course_id: course.id },
          { onConflict: "user_id,course_id" },
        );
      if (enrollError) {
        // Not fatal - the admin can enrol the trainee from the portal.
        console.error("enrollment failed:", enrollError.message);
      }
    }

    return json({
      user_id: userId,
      email,
      password,
      full_name: fullName,
      course_id: courseId,
      site_url: SITE_URL,
      message: "Trainee account created and enrolled.",
    });
  } catch (err) {
    return json(
      { error: err instanceof Error ? err.message : "Unexpected error" },
      500,
    );
  }
});
