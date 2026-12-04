import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ALLOWED_ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") || "")
  .split(",").map((v) => v.trim()).filter(Boolean);

function corsHeaders(origin: string | null) {
  const allowed = origin && ALLOWED_ORIGINS.includes(origin) ? origin : "";
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

function json(data: unknown, status: number, origin: string | null) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

async function sha256(value: string) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders(origin) });
  }
  if (origin && !ALLOWED_ORIGINS.includes(origin)) {
    return json({ ok: false, error: "Origin not allowed." }, 403, origin);
  }
  if (req.method !== "POST") return json({ ok: false, error: "Method not allowed." }, 405, origin);

  let data: Record<string, unknown>;
  try {
    const length = Number(req.headers.get("content-length") || "0");
    if (length > 16000) return json({ ok: false, error: "Request is too large." }, 413, origin);
    data = await req.json();
  } catch {
    return json({ ok: false, error: "Invalid JSON request." }, 400, origin);
  }

  // Honeypot: silently accept bot submissions without storing them.
  if (String(data.website || "").trim()) return json({ ok: true }, 200, origin);

  const fields = {
    name: String(data.name || "").trim(),
    organisation: String(data.org || "").trim(),
    email: String(data.email || "").trim(),
    phone: String(data.phone || "").trim(),
    enquiry_type: String(data.type || "").trim(),
    message: String(data.message || "").trim(),
  };

  if (!fields.name || fields.name.length > 120)
    return json({ ok: false, error: "Please enter a valid name (up to 120 characters)." }, 400, origin);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email) || fields.email.length > 254)
    return json({ ok: false, error: "Please enter a valid email address." }, 400, origin);
  if (!fields.message || fields.message.length > 5000)
    return json({ ok: false, error: "Please enter a message (up to 5,000 characters)." }, 400, origin);
  if (!["Technical", "Commercial", "Investment"].includes(fields.enquiry_type))
    return json({ ok: false, error: "Please select a valid enquiry type." }, 400, origin);
  if (fields.organisation.length > 160 || fields.phone.length > 40)
    return json({ ok: false, error: "One of the fields is too long." }, 400, origin);

  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const ipHash = await sha256(forwarded);
  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: blocked, error: rateError } = await supabase.rpc("consume_enquiry_rate_limit", {
    p_ip_hash: ipHash,
  });
  if (rateError) {
    console.error("Rate limit check failed:", rateError.message);
    return json({ ok: false, error: "The enquiry service is temporarily unavailable. Please try again." }, 503, origin);
  }
  if (blocked) return json({ ok: false, error: "Too many enquiries from this connection. Please try again later." }, 429, origin);

  const { error } = await supabase.from("enquiries").insert(fields);
  if (error) {
    console.error("Enquiry insert failed:", error.message);
    return json({ ok: false, error: "We could not save your application. Please try again later." }, 500, origin);
  }

  // Send notification email after the enquiry is saved.
  const resendApiKey = Deno.env.get("RESEND_API_KEY");

  if (!resendApiKey) {
    console.error("RESEND_API_KEY is not configured.");
  } else {
    try {
      const emailResponse = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: "RRD Nanotechnologies <onboarding@resend.dev>",
          to: ["rrdnanotechnologies@gmail.com"],
          reply_to: fields.email,
          subject: `New ${fields.enquiry_type} Enquiry - RRD Nanotechnologies`,
          text: `A new enquiry has been received through the RRD Nanotechnologies website.

Name: ${fields.name}
Organisation: ${fields.organisation || "Not provided"}
Email: ${fields.email}
Phone: ${fields.phone || "Not provided"}
Enquiry Type: ${fields.enquiry_type}

Message:
${fields.message}

Please log in to your admin dashboard to manage this enquiry.`,
        }),
      });

      const emailResult = await emailResponse.text();

      if (!emailResponse.ok) {
        console.error(
          "Resend email failed:",
          emailResponse.status,
          emailResult
        );
      } else {
        console.log("Enquiry notification accepted by Resend:", emailResult);
      }
    } catch (emailError) {
      console.error("Email notification error:", emailError);
    }
  }

  return json({ ok: true, message: "Your enquiry has been securely received." }, 201, origin);
});
