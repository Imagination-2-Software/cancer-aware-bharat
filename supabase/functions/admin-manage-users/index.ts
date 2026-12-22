import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function generateTempPassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  let pw = "Cab!";
  for (const b of bytes) pw += chars[b % chars.length];
  return pw;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const authHeader = req.headers.get("Authorization") || "";
    const jwt = authHeader.replace(/^Bearer\s+/i, "").trim();

    if (!jwt) return json({ error: "Missing authorization token" }, 401);

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: callerData, error: callerErr } = await supabaseAdmin.auth.getUser(jwt);
    if (callerErr || !callerData.user) {
      return json({ error: "Invalid or expired token" }, 401);
    }

    const callerRole = callerData.user.app_metadata?.role;
    if (callerRole !== "superadmin") {
      return json({ error: "Only Super Admin can perform user management actions" }, 403);
    }

    const body = await req.json();
    const action = body?.action as string;

    if (action === "create_admin") {
      const payload = body.payload || {};
      const email = String(payload.email || "").trim().toLowerCase();
      const name = String(payload.name || "").trim();
      if (!email || !name) return json({ error: "Name and email are required" }, 400);

      const tempPassword = generateTempPassword();
      const { data: authRes, error: authErr } = await supabaseAdmin.auth.admin.createUser({
        email,
        password: tempPassword,
        email_confirm: true,
        app_metadata: { role: "admin" },
        user_metadata: { name },
      });
      if (authErr || !authRes.user) {
        return json({ error: authErr?.message || "Failed to create auth user" }, 400);
      }

      const { data: userRow, error: dbErr } = await supabaseAdmin
        .from("users")
        .insert({
          auth_user_id: authRes.user.id,
          name,
          email,
          role: "admin",
          phone: payload.phone || null,
          region: payload.region || null,
          is_active: true,
        })
        .select("*, custom_roles(name)")
        .single();

      if (dbErr || !userRow) {
        await supabaseAdmin.auth.admin.deleteUser(authRes.user.id);
        return json({ error: dbErr?.message || "Failed to insert admin record" }, 400);
      }

      await supabaseAdmin.from("audit_logs").insert({
        event_type: "admin_created",
        role: "superadmin",
        actor_id: callerData.user.id,
        detail: `Created regional admin ${email}`,
      });

      return json({
        admin: {
          id: userRow.id,
          name: userRow.name,
          email: userRow.email,
          phone: userRow.phone ?? null,
          region: userRow.region ?? null,
          isActive: Boolean(userRow.is_active),
          customRoleId: userRow.custom_role_id ?? null,
          customRoleName: userRow.custom_roles?.name ?? null,
          createdAt: userRow.created_at,
        },
        loginEmail: email,
        tempPassword,
      });
    }

    if (action === "delete_admin") {
      const id = body.id as string;
      const { data: target, error: findErr } = await supabaseAdmin
        .from("users")
        .select("id, auth_user_id, email, role")
        .eq("id", id)
        .single();
      if (findErr || !target) return json({ error: "Admin not found" }, 404);
      if (target.role !== "admin") return json({ error: "Cannot delete Super Admin" }, 403);

      await supabaseAdmin.from("users").delete().eq("id", id);
      if (target.auth_user_id) {
        await supabaseAdmin.auth.admin.deleteUser(target.auth_user_id);
      }

      await supabaseAdmin.from("audit_logs").insert({
        event_type: "admin_deleted",
        role: "superadmin",
        actor_id: callerData.user.id,
        detail: `Deleted admin ${target.email}`,
      });

      return json({ ok: true });
    }

    if (action === "approve_hospital") {
      const requestId = body.requestId as string;
      const p = body.payload || {};
      const { data: reqRow, error: reqErr } = await supabaseAdmin
        .from("hospital_partner_requests")
        .select("*")
        .eq("id", requestId)
        .single();
      if (reqErr || !reqRow) return json({ error: "Partner request not found" }, 404);

      const loginEmail = String(reqRow.email).trim().toLowerCase();
      const tempPassword = generateTempPassword();

      const { data: authRes, error: authErr } = await supabaseAdmin.auth.admin.createUser({
        email: loginEmail,
        password: tempPassword,
        email_confirm: true,
        app_metadata: { role: "hospital" },
        user_metadata: { name: reqRow.hospital_name },
      });
      if (authErr || !authRes.user) {
        return json({ error: authErr?.message || "Failed to create hospital auth user" }, 400);
      }

      const specialties = reqRow.specialties
        ? String(reqRow.specialties).split(",").map((s: string) => s.trim()).filter(Boolean)
        : [];

      const { data: hospRow, error: hospErr } = await supabaseAdmin
        .from("hospitals")
        .insert({
          auth_user_id: authRes.user.id,
          name: reqRow.hospital_name,
          type: p.type || "Community Partner",
          region: p.region || "north",
          city: reqRow.city,
          state: p.state || "",
          specialties,
          phone: reqRow.phone,
          email: loginEmail,
          address: p.address || reqRow.city,
          lat: Number(p.lat || 28.6139),
          lng: Number(p.lng || 77.2090),
          description: reqRow.motivation || "",
          login_email: loginEmail,
          is_active: true,
        })
        .select("*")
        .single();

      if (hospErr || !hospRow) {
        await supabaseAdmin.auth.admin.deleteUser(authRes.user.id);
        return json({ error: hospErr?.message || "Failed to create hospital" }, 400);
      }

      await supabaseAdmin.auth.admin.updateUserById(authRes.user.id, {
        app_metadata: { role: "hospital", hospital_id: hospRow.id },
      });

      await supabaseAdmin
        .from("hospital_partner_requests")
        .update({ status: "Approved", decision_notes: p.notes || "Approved by Super Admin" })
        .eq("id", requestId);

      await supabaseAdmin.from("audit_logs").insert({
        event_type: "hospital_approved",
        role: "superadmin",
        actor_id: callerData.user.id,
        detail: `Approved hospital ${hospRow.name} (${loginEmail})`,
      });

      return json({
        hospital: {
          id: hospRow.id,
          name: hospRow.name,
          logo: hospRow.logo ?? null,
          type: hospRow.type,
          region: hospRow.region,
          city: hospRow.city,
          state: hospRow.state,
          specialties: hospRow.specialties || [],
          phone: hospRow.phone,
          email: hospRow.email,
          address: hospRow.address,
          lat: hospRow.lat,
          lng: hospRow.lng,
          description: hospRow.description || "",
        },
        loginEmail,
        tempPassword,
      });
    }

    if (action === "reissue_hospital_credentials") {
      const requestId = body.requestId as string;
      const { data: reqRow, error: reqErr } = await supabaseAdmin
        .from("hospital_partner_requests")
        .select("*")
        .eq("id", requestId)
        .single();
      if (reqErr || !reqRow) return json({ error: "Partner request not found" }, 404);

      const loginEmail = String(reqRow.email).trim().toLowerCase();
      const { data: hospRow, error: hospErr } = await supabaseAdmin
        .from("hospitals")
        .select("*")
        .or(`login_email.eq.${loginEmail},email.eq.${loginEmail}`)
        .single();
      if (hospErr || !hospRow || !hospRow.auth_user_id) {
        return json({ error: "Hospital auth account not found" }, 404);
      }

      const tempPassword = generateTempPassword();
      const { error: updErr } = await supabaseAdmin.auth.admin.updateUserById(hospRow.auth_user_id, {
        password: tempPassword,
      });
      if (updErr) return json({ error: updErr.message }, 400);

      return json({
        hospital: {
          id: hospRow.id,
          name: hospRow.name,
          logo: hospRow.logo ?? null,
          type: hospRow.type,
          region: hospRow.region,
          city: hospRow.city,
          state: hospRow.state,
          specialties: hospRow.specialties || [],
          phone: hospRow.phone,
          email: hospRow.email,
          address: hospRow.address,
          lat: hospRow.lat,
          lng: hospRow.lng,
          description: hospRow.description || "",
        },
        loginEmail,
        tempPassword,
      });
    }

    return json({ error: `Unknown action: ${action}` }, 400);
  } catch (err: any) {
    return json({ error: err?.message || "Internal error" }, 500);
  }
});
