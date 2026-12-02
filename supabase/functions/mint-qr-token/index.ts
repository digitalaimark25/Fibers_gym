import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const BUCKET_MS = 300_000; // 5 minutes

async function computeHmac8(secret: string, payload: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(payload));
  const bytes = new Uint8Array(sig);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 8)
    .toUpperCase();
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const membershipId = String(body?.membership_id ?? '').trim().toUpperCase();

    if (!membershipId) {
      return new Response(
        JSON.stringify({ error: 'membership_id is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const nowMs = Date.now();
    const bucket = Math.floor(nowMs / BUCKET_MS);
    const expiresInSeconds = Math.ceil(((bucket + 1) * BUCKET_MS - nowMs) / 1000);
    const secret = Deno.env.get('QR_SIGNING_SECRET') || 'fibers-heliopolis-dev-secret';
    const hmac = await computeHmac8(secret, `${membershipId}:${bucket}`);
    const token = `FIB1.${membershipId}.${bucket}.${hmac}`;

    return new Response(
      JSON.stringify({
        token,
        membership_id: membershipId,
        bucket,
        expires_in_seconds: expiresInSeconds,
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Failed to mint QR token' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
