import { createClient } from "npm:@supabase/supabase-js@2.57.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json"
};

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders });

const escapeHtml = (value: unknown) => String(value ?? "")
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;")
  .replace(/'/g, "&#39;");

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  try {
    const authorization = req.headers.get("Authorization") || "";
    const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    if (!token) return json({ error: "Authentication required." }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    const resendKey = Deno.env.get("LF_RESEND_API_KEY") || "";
    const sender = Deno.env.get("LF_EMAIL_FROM") || "";

    if (!supabaseUrl || !anonKey || !serviceRoleKey) return json({ error: "Report service is not configured." }, 503);
    if (!resendKey || !sender) return json({ error: "Admin email delivery is not configured." }, 503);

    const authClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: "Bearer " + token } },
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const { data: authData, error: authError } = await authClient.auth.getUser(token);
    if (authError || !authData.user) return json({ error: "Your session could not be verified." }, 401);

    const payload = await req.json();
    const reportId = String(payload.report_id || "").trim();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(reportId)) {
      return json({ error: "A valid report reference is required." }, 400);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const { data: report, error: reportError } = await admin
      .from("lumen_play_reports")
      .select("id,reporter_id,report_type,subject,details,reported_user_id,status,created_at,email_status")
      .eq("id", reportId)
      .eq("reporter_id", authData.user.id)
      .maybeSingle();

    if (reportError || !report) return json({ error: "Report not found or not owned by this account." }, 404);
    if (report.email_status === "sent") return json({ sent: true, already_sent: true });

    const { data: reporter } = await admin.from("profiles").select("username,display_name").eq("id", report.reporter_id).maybeSingle();
    const { data: reported } = report.reported_user_id
      ? await admin.from("profiles").select("username,display_name").eq("id", report.reported_user_id).maybeSingle()
      : { data: null };

    const createdAt = new Date(report.created_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });
    const reportKind = report.report_type === "problem" ? "Problem report" : "Account report";
    const html = `<div style="margin:0;padding:28px 12px;background:#f4f6fb;font-family:Arial,sans-serif;color:#26334d"><div style="max-width:640px;margin:0 auto;background:#fff;border:1px solid #e6eaf2;border-radius:16px;overflow:hidden"><div style="padding:24px 28px;background:#17243d;color:#fff"><div style="font-size:11px;letter-spacing:2px;color:#c4d0e8">LUMEN PLAY</div><h1 style="margin:10px 0 0;font-size:22px">${escapeHtml(reportKind)}</h1></div><div style="padding:26px 28px"><div style="font-size:11px;color:#8792a5">REPORT REFERENCE</div><div style="margin:4px 0 20px;font-size:13px">${escapeHtml(report.id)}</div><h2 style="margin:0 0 10px;font-size:18px">${escapeHtml(report.subject)}</h2><div style="padding:14px 16px;border-radius:10px;background:#f6f8fb;color:#4c5c73;font-size:13px;line-height:1.7;white-space:pre-wrap">${escapeHtml(report.details)}</div><table style="width:100%;margin-top:20px;border-collapse:collapse;font-size:12px"><tr><td style="padding:8px 0;color:#8993a5">Reporter</td><td style="padding:8px 0;color:#34415a">${escapeHtml(reporter?.display_name || reporter?.username || authData.user.email || "Lumen Play user")} (@${escapeHtml(reporter?.username || "unknown")})</td></tr><tr><td style="padding:8px 0;color:#8993a5">Reporter email</td><td style="padding:8px 0;color:#34415a">${escapeHtml(authData.user.email || "Not available")}</td></tr><tr><td style="padding:8px 0;color:#8993a5">Reported account</td><td style="padding:8px 0;color:#34415a">${escapeHtml(reported ? (reported.display_name || reported.username) + " (@" + reported.username + ")" : "Not applicable")}</td></tr><tr><td style="padding:8px 0;color:#8993a5">Submitted</td><td style="padding:8px 0;color:#34415a">${escapeHtml(createdAt)} UTC</td></tr></table></div></div></div>`;

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer " + resendKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: sender,
        to: ["emmanuelpobee112@gmail.com"],
        subject: "[Lumen Play] " + reportKind + ": " + report.subject,
        html
      })
    });
    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      await admin.from("lumen_play_reports").update({
        email_status: "failed",
        email_error: String(result.message || result.name || "Email provider rejected the request.").slice(0, 500)
      }).eq("id", report.id);
      return json({ error: "The report was saved, but the admin email could not be delivered." }, 502);
    }

    await admin.from("lumen_play_reports").update({
      email_status: "sent",
      email_message_id: result.id || null,
      email_error: null
    }).eq("id", report.id);

    return json({ sent: true, message_id: result.id || null });
  } catch {
    return json({ error: "The report email could not be processed." }, 500);
  }
});