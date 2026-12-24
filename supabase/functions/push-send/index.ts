// دالة Supabase Edge Function: push-send — ترسل إشعارات الموبايل (Web Push)
// النشر: supabase functions deploy push-send --no-verify-jwt   (أو من لوحة Supabase > Edge Functions > Deploy a new function)
// الأسرار المطلوبة: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, PUSH_SECRET
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
webpush.setVapidDetails(
  Deno.env.get("VAPID_SUBJECT") || "mailto:ahmedyosf8910@gmail.com",
  Deno.env.get("VAPID_PUBLIC_KEY")!,
  Deno.env.get("VAPID_PRIVATE_KEY")!,
);
const OWNER = "ahmedyosf8910@gmail.com";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-push-secret, content-type, apikey, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const secret = Deno.env.get("PUSH_SECRET") || "";
    let allowed = !!secret && req.headers.get("x-push-secret") === secret;
    if (!allowed) {
      const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
      if (token) {
        const { data } = await sb.auth.getUser(token);
        allowed = data?.user?.email === OWNER;
      }
    }
    if (!allowed) return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401, headers: cors });

    const { kind = "general", title = "إشعار", body = "", go = "home" } = await req.json();
    const { data: subs, error } = await sb.from("push_subscriptions").select("*");
    if (error) throw error;
    const payload = JSON.stringify({ kind, title, body, go, tag: kind });
    let sent = 0, removed = 0;
    await Promise.all(
      (subs || [])
        .filter((s: any) => kind === "test" || (s.prefs || {})[kind] !== false)
        .map(async (s: any) => {
          try {
            await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86400 });
            sent++;
          } catch (e: any) {
            if (e?.statusCode === 404 || e?.statusCode === 410) {
              await sb.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
              removed++;
            }
          }
        }),
    );
    return new Response(JSON.stringify({ sent, removed }), { headers: { ...cors, "Content-Type": "application/json" } });
  } catch (e: any) {
    return new Response(JSON.stringify({ error: String(e?.message || e) }), { status: 500, headers: cors });
  }
});
