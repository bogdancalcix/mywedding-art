import { createClient } from "npm:@supabase/supabase-js@2";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const STUDIO_EMAIL = "hello@mywedding.art";
const FROM_HEADER = "My Wedding Art <hello@mywedding.art>";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function str(value: unknown, max = 2000): string {
  return String(value ?? "").trim().slice(0, max);
}

async function sendResendEmail(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
}): Promise<{ sent: boolean; error?: string }> {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  if (!apiKey) return { sent: false, error: "RESEND_API_KEY not set" };

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: FROM_HEADER,
      to: [params.to],
      reply_to: params.replyTo || undefined,
      subject: params.subject,
      html: params.html,
      text: params.text,
    }),
  });

  if (!res.ok) {
    const detail = await res.text();
    console.error("Resend error:", res.status, detail);
    return { sent: false, error: detail };
  }
  return { sent: true };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  // 1. Keep-alive ping (called every 4 days by GitHub Actions so Free Tier never pauses)
  if (req.method === "GET") {
    const { error } = await supabase.from("weddings").select("slug").limit(1);
    if (error) return json({ ok: false, error: error.message }, 500);
    return json({ ok: true, status: "awake", ts: new Date().toISOString() });
  }

  if (req.method !== "POST") {
    return json({ ok: false, error: "Method not allowed" }, 405);
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ ok: false, error: "Invalid JSON body" }, 400);
  }

  const action = str(body.action, 40);

  // 2. Studio Inquiry (from https://mywedding.art)
  if (action === "inquiry") {
    if (body.botcheck) return json({ ok: true, skipped: true });

    const couple_names = str(body.couple_names, 200);
    const email = str(body.email, 200);
    if (!couple_names || !email) {
      return json({ ok: false, error: "Name and email are required." }, 400);
    }

    const row = {
      couple_names,
      email,
      wedding_date: str(body.wedding_date, 120),
      wedding_location: str(body.wedding_location, 240),
      languages: str(body.languages, 160),
      atmosphere: str(body.atmosphere, 240),
      scope: str(body.scope, 240),
      timeline: str(body.timeline, 160),
      moodboard_url: str(body.moodboard_url, 500),
      notes: str(body.notes, 4000),
    };

    const { data, error } = await supabase
      .from("studio_inquiries")
      .insert(row)
      .select("id")
      .single();

    if (error) {
      console.error("Insert inquiry error:", error);
      return json({ ok: false, error: "Database save failed." }, 500);
    }

    const fields: [string, string][] = [
      ["Couple", row.couple_names],
      ["Email", row.email],
      ["Wedding Date", row.wedding_date],
      ["Location / Venue", row.wedding_location],
      ["Languages", row.languages],
      ["Atmosphere", row.atmosphere],
      ["Scope", row.scope],
      ["Timeline", row.timeline],
      ["Moodboard / Inspiration", row.moodboard_url],
      ["Notes", row.notes],
    ].filter(([, v]) => Boolean(v));

    const htmlRows = fields
      .map(
        ([k, v]) =>
          `<tr><td style="padding:8px 14px 8px 0;color:#8a7356;font-size:11px;letter-spacing:0.12em;text-transform:uppercase;vertical-align:top;white-space:nowrap;">${esc(k)}</td><td style="padding:8px 0;color:#221c18;font-size:15px;line-height:1.5;">${esc(v).replace(/\n/g, "<br>")}</td></tr>`,
      )
      .join("");

    const emailResult = await sendResendEmail({
      to: STUDIO_EMAIL,
      replyTo: row.email,
      subject: `New Wedding Inquiry — ${row.couple_names}${row.wedding_date ? ` (${row.wedding_date})` : ""}`,
      html: `<div style="font-family:Georgia,serif;background:#f9f4ec;padding:32px 20px;color:#221c18;"><div style="max-width:580px;margin:0 auto;background:#ffffff;border:1px solid #dfd3c0;padding:32px;"><p style="margin:0 0 8px;font-size:11px;letter-spacing:0.22em;text-transform:uppercase;color:#8a7356;">My Wedding Art · New Inquiry</p><h2 style="margin:0 0 24px;font-weight:400;font-size:26px;color:#3d241c;">${esc(row.couple_names)}</h2><table style="width:100%;border-collapse:collapse;">${htmlRows}</table></div></div>`,
      text: fields.map(([k, v]) => `${k}: ${v}`).join("\n"),
    });

    return json({ ok: true, id: data.id, email_sent: emailResult.sent });
  }

  // 3. Guest RSVP Submission (for any client wedding)
  if (action === "rsvp") {
    const wedding_slug = str(body.wedding_slug, 100);
    const full_name = str(body.full_name, 200);
    if (!wedding_slug || !full_name || typeof body.attending !== "boolean") {
      return json({ ok: false, error: "Missing required RSVP fields." }, 400);
    }

    const { data: wedding, error: wErr } = await supabase
      .from("weddings")
      .select("slug, couple_name, notify_email")
      .eq("slug", wedding_slug)
      .maybeSingle();

    if (wErr || !wedding) {
      return json({ ok: false, error: "Unknown wedding." }, 404);
    }

    const attending = Boolean(body.attending);
    const shuttle = attending && Boolean(body.shuttle ?? body.transfer);
    const guest_count = attending
      ? Math.max(1, Math.min(12, Number(body.guest_count) || 1))
      : 0;

    const rsvpRow = {
      wedding_slug,
      full_name,
      attending,
      events: attending ? str(body.events, 160) : "Declined",
      guest_count,
      guest_names: attending ? str(body.guest_names, 500) : "",
      dietary: attending ? str(body.dietary, 500) : "",
      shuttle,
      airport: shuttle ? str(body.airport, 120) : "",
      message: str(body.message, 2000),
      lang: str(body.lang || "en", 10),
      extra: typeof body.extra === "object" && body.extra !== null ? body.extra : {},
    };

    const { data, error } = await supabase
      .from("wedding_rsvps")
      .insert(rsvpRow)
      .select("id, submitted_at")
      .single();

    if (error) {
      console.error("Insert RSVP error:", error);
      return json({ ok: false, error: "Could not save RSVP." }, 500);
    }

    if (wedding.notify_email) {
      const statusText = attending
        ? `Attending (${guest_count} ${guest_count === 1 ? "guest" : "guests"}${rsvpRow.events ? ` · ${rsvpRow.events}` : ""})`
        : "Regretfully declines";

      const lines: [string, string][] = [
        ["Guest", rsvpRow.full_name],
        ["Status", statusText],
        ["Companions", rsvpRow.guest_names],
        ["Dietary / Allergies", rsvpRow.dietary],
        ["Transport / Shuttle", attending ? (shuttle ? `Yes${rsvpRow.airport ? ` · ${rsvpRow.airport}` : ""}` : "No") : ""],
        ["Note", rsvpRow.message],
      ].filter(([, v]) => Boolean(v));

      const htmlRows = lines
        .map(
          ([k, v]) =>
            `<tr><td style="padding:7px 14px 7px 0;color:#8a7356;font-size:11px;letter-spacing:0.12em;text-transform:uppercase;vertical-align:top;white-space:nowrap;">${esc(k)}</td><td style="padding:7px 0;color:#221c18;font-size:15px;">${esc(v).replace(/\n/g, "<br>")}</td></tr>`,
        )
        .join("");

      await sendResendEmail({
        to: wedding.notify_email,
        subject: `RSVP · ${wedding.couple_name} — ${rsvpRow.full_name} (${attending ? `Yes, ${guest_count}` : "Declined"})`,
        html: `<div style="font-family:Georgia,serif;background:#f9f4ec;padding:28px 20px;color:#221c18;"><div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #dfd3c0;padding:28px;"><p style="margin:0 0 6px;font-size:11px;letter-spacing:0.22em;text-transform:uppercase;color:#8a7356;">${esc(wedding.couple_name)} · New RSVP</p><h2 style="margin:0 0 20px;font-weight:400;font-size:24px;color:#3d241c;">${esc(rsvpRow.full_name)}</h2><table style="width:100%;border-collapse:collapse;">${htmlRows}</table></div></div>`,
        text: lines.map(([k, v]) => `${k}: ${v}`).join("\n"),
      });
    }

    return json({ ok: true, id: data.id, submitted_at: data.submitted_at });
  }

  // 4. Private Replies Ledger (password-verified server-side per couple)
  if (action === "list_rsvps") {
    const wedding_slug = str(body.wedding_slug, 100);
    const password = str(body.password, 120);
    if (!wedding_slug || !password) {
      return json({ ok: false, error: "unauthorized" }, 401);
    }

    const { data: wedding, error: wErr } = await supabase
      .from("weddings")
      .select("slug, replies_passcode")
      .eq("slug", wedding_slug)
      .maybeSingle();

    if (wErr || !wedding || wedding.replies_passcode !== password) {
      return json({ ok: false, error: "unauthorized" }, 401);
    }

    const { data: rows, error } = await supabase
      .from("wedding_rsvps")
      .select("id, submitted_at, full_name, attending, events, guest_count, guest_names, dietary, shuttle, airport, message, lang, extra")
      .eq("wedding_slug", wedding_slug)
      .order("submitted_at", { ascending: false });

    if (error) {
      console.error("List RSVPs error:", error);
      return json({ ok: false, error: "Could not load replies." }, 500);
    }

    const replies = (rows || []).map((r) => ({
      ...r,
      transfer: r.shuttle,
    }));

    return json({ ok: true, replies });
  }

  return json({ ok: false, error: "Unknown action" }, 400);
});
