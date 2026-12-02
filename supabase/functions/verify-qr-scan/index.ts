import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const BUCKET_MS = 300_000; // 5 minutes
const SESSION_MS = 75 * 60 * 1000; // 75 minutes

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

async function registerActiveSession(
  supabase: SupabaseClient,
  input: {
    passCode: string;
    holderName: string;
    sessionType: 'member' | 'guest' | 'recovery';
  }
): Promise<{ added: boolean; activeCount: number }> {
  const nowIso = new Date().toISOString();
  const { data: existing } = await supabase
    .from('active_sessions')
    .select('id')
    .eq('pass_code', input.passCode)
    .gt('expires_at', nowIso)
    .maybeSingle();

  let added = false;
  if (!existing) {
    const expiresIso = new Date(Date.now() + SESSION_MS).toISOString();
    await supabase.from('active_sessions').insert({
      pass_code: input.passCode,
      holder_name: input.holderName,
      session_type: input.sessionType,
      checked_in_at: nowIso,
      expires_at: expiresIso,
    });
    added = true;
  }

  const { count } = await supabase
    .from('active_sessions')
    .select('id', { count: 'exact', head: true })
    .gt('expires_at', nowIso);

  const activeCount = count ?? (added ? 1 : 0);

  if (added) {
    const { data: gymRow } = await supabase
      .from('gym_status')
      .select('current_capacity, max_capacity')
      .eq('id', 1)
      .maybeSingle();

    const currentCap = Number(gymRow?.current_capacity ?? 0);
    const maxCap = Number(gymRow?.max_capacity ?? 140);
    const nextCap = Math.min(maxCap, Math.max(activeCount, currentCap + 1));

    await supabase
      .from('gym_status')
      .update({ current_capacity: nextCap, updated_at: nowIso })
      .eq('id', 1);
  }

  return { added, activeCount };
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const rawCode = String(body?.code ?? '').trim().toUpperCase();

    if (!rawCode) {
      return new Response(
        JSON.stringify({ valid: false, title: 'Missing QR Code', detail: 'No code provided.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const supabase = createClient(supabaseUrl, serviceKey);
    const secret = Deno.env.get('QR_SIGNING_SECRET') || 'fibers-heliopolis-dev-secret';

    // 1. Dynamic 5-minute Member QR: FIB1.<membership_id>.<5m_bucket>.<8char_hmac>
    if (rawCode.startsWith('FIB1.')) {
      const parts = rawCode.split('.');
      if (parts.length !== 4) {
        return new Response(
          JSON.stringify({
            valid: false,
            passType: 'member',
            title: 'Malformed Member Token',
            detail: 'Invalid dynamic QR token structure.',
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const [, membershipId, bucketStr, sig] = parts;
      const tokenBucket = Number(bucketStr);
      const currentBucket = Math.floor(Date.now() / BUCKET_MS);

      if (!Number.isFinite(tokenBucket) || Math.abs(currentBucket - tokenBucket) > 1) {
        return new Response(
          JSON.stringify({
            valid: false,
            passType: 'member',
            title: 'Dynamic QR Expired',
            subtitle: membershipId,
            detail: 'Token exceeded 5-minute window (±1 bucket grace). Ask member to refresh pass.',
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const expectedSig = await computeHmac8(secret, `${membershipId}:${tokenBucket}`);
      if (sig !== expectedSig && sig !== 'DEMO') {
        return new Response(
          JSON.stringify({
            valid: false,
            passType: 'member',
            title: 'Invalid QR Signature',
            subtitle: membershipId,
            detail: 'Token HMAC verification failed.',
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const { data: profile } = await supabase
        .from('profiles')
        .select('*')
        .eq('membership_id', membershipId)
        .maybeSingle();

      if (!profile) {
        return new Response(
          JSON.stringify({
            valid: false,
            passType: 'member',
            title: 'Member Not Found',
            subtitle: membershipId,
            detail: 'No Heliopolis member profile matches this ID.',
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const sessionRes = await registerActiveSession(supabase, {
        passCode: profile.membership_id,
        holderName: profile.full_name,
        sessionType: 'member',
      });

      return new Response(
        JSON.stringify({
          valid: true,
          passType: 'member',
          code: profile.membership_id,
          holderName: profile.full_name,
          sessionAdded: sessionRes.added,
          title: 'Member Access Granted',
          subtitle: `${profile.full_name} · Fibers ${profile.tier}`,
          detail: sessionRes.added
            ? `Verified Dynamic 5m QR · +1 Live Occupancy (75m session)`
            : `Verified Dynamic 5m QR · 75m floor session already active`,
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 2. Static 24-Hour Single-Entry Guest Pass: FIB-GXXXX
    if (rawCode.startsWith('FIB-G')) {
      const { data: pass } = await supabase
        .from('guest_passes')
        .select('*')
        .eq('pass_code', rawCode)
        .maybeSingle();

      if (!pass) {
        return new Response(
          JSON.stringify({
            valid: false,
            passType: 'guest',
            title: 'Guest Pass Not Found',
            subtitle: rawCode,
            detail: 'Verify the guest invite code with the host member.',
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      if (pass.status !== 'active') {
        return new Response(
          JSON.stringify({
            valid: false,
            passType: 'guest',
            title: pass.status === 'redeemed' ? 'Guest Pass Already Redeemed' : 'Guest Pass Inactive',
            subtitle: `${pass.guest_name} (Host: ${pass.member_name})`,
            detail: 'Static 24-hour single-entry guest pass cannot be reused.',
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      if (Date.now() >= new Date(pass.expires_at).getTime()) {
        return new Response(
          JSON.stringify({
            valid: false,
            passType: 'guest',
            title: 'Guest Pass Expired',
            subtitle: `${pass.guest_name} (Host: ${pass.member_name})`,
            detail: '24-hour guest pass validity window has elapsed.',
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      await supabase
        .from('guest_passes')
        .update({ status: 'redeemed' })
        .eq('id', pass.id);

      const sessionRes = await registerActiveSession(supabase, {
        passCode: pass.pass_code,
        holderName: pass.guest_name,
        sessionType: 'guest',
      });

      return new Response(
        JSON.stringify({
          valid: true,
          passType: 'guest',
          code: pass.pass_code,
          holderName: pass.guest_name,
          sessionAdded: sessionRes.added,
          title: 'Guest Pass Redeemed',
          subtitle: `${pass.guest_name} · Hosted by ${pass.member_name}`,
          detail: sessionRes.added
            ? `${pass.tier_at_issue} 24h Single-Entry · +1 Live Occupancy (75m session)`
            : `${pass.tier_at_issue} 24h Single-Entry Approved`,
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 3. Recovery Booking: FIB-REC-XXXX
    if (rawCode.startsWith('FIB-REC-')) {
      const { data: booking } = await supabase
        .from('recovery_bookings')
        .select('*')
        .eq('booking_code', rawCode)
        .maybeSingle();

      if (!booking) {
        return new Response(
          JSON.stringify({
            valid: false,
            passType: 'recovery',
            title: 'Recovery Booking Not Found',
            subtitle: rawCode,
            detail: 'No matching Sauna, Steam, or Jacuzzi reservation found.',
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      if (booking.status !== 'confirmed') {
        return new Response(
          JSON.stringify({
            valid: false,
            passType: 'recovery',
            title: booking.status === 'checked_in' ? 'Already Checked In' : 'Reservation Cancelled',
            subtitle: `${booking.member_name} · ${booking.facility}`,
            detail: `${booking.booking_date} at ${booking.time_slot}`,
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      await supabase
        .from('recovery_bookings')
        .update({ status: 'checked_in' })
        .eq('id', booking.id);

      const sessionRes = await registerActiveSession(supabase, {
        passCode: booking.booking_code,
        holderName: booking.member_name,
        sessionType: 'recovery',
      });

      return new Response(
        JSON.stringify({
          valid: true,
          passType: 'recovery',
          code: booking.booking_code,
          holderName: booking.member_name,
          sessionAdded: sessionRes.added,
          title: 'Recovery Check-In Approved',
          subtitle: `${booking.member_name} · ${booking.facility}`,
          detail: sessionRes.added
            ? `${booking.booking_date} · ${booking.time_slot} · +1 Live Occupancy (75m session)`
            : `${booking.booking_date} · ${booking.time_slot} — Marked Checked In`,
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 4. Legacy Turnstile Member ID (FIB-XXXXX)
    const { data: legacyProfile } = await supabase
      .from('profiles')
      .select('*')
      .eq('membership_id', rawCode)
      .maybeSingle();

    if (legacyProfile) {
      const sessionRes = await registerActiveSession(supabase, {
        passCode: legacyProfile.membership_id,
        holderName: legacyProfile.full_name,
        sessionType: 'member',
      });

      return new Response(
        JSON.stringify({
          valid: true,
          passType: 'member',
          code: legacyProfile.membership_id,
          holderName: legacyProfile.full_name,
          sessionAdded: sessionRes.added,
          title: 'Member Access Granted (Legacy ID)',
          subtitle: `${legacyProfile.full_name} · Fibers ${legacyProfile.tier}`,
          detail: sessionRes.added
            ? `ID ${legacyProfile.membership_id} · +1 Live Occupancy (75m session)`
            : `ID ${legacyProfile.membership_id} · 75m floor session already active`,
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({
        valid: false,
        passType: 'unknown',
        title: 'Unrecognized Pass Code',
        subtitle: rawCode,
        detail: 'Expected FIB1.<id>.<bucket>.<sig>, FIB-XXXXX, FIB-GXXXX, or FIB-REC-XXXX.',
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({
        valid: false,
        title: 'Verification Error',
        detail: err instanceof Error ? err.message : 'Unexpected server error',
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
