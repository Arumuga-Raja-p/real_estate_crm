import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

async function requireAdmin(): Promise<NextResponse | null> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json({ error: 'Supabase is not configured.' }, { status: 503 });
  }

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();

  if (profile?.role !== 'admin') {
    return NextResponse.json({ error: 'Admin access required.' }, { status: 403 });
  }

  return null;
}

export async function POST(request: NextRequest) {
  const adminError = await requireAdmin();
  if (adminError) return adminError;

  const body = await request.json();
  const { email, fullName, role } = body as { email?: string; fullName?: string; role?: string };

  if (!email || !fullName || (role !== 'admin' && role !== 'sales_rep' && role !== 'site_supervisor')) {
    return NextResponse.json(
      { error: 'email, fullName, and a valid role (admin, sales_rep, or site_supervisor) are required.' },
      { status: 400 }
    );
  }

  const adminClient = createAdminClient();
  if (!adminClient) {
    return NextResponse.json({ error: 'Service role key is not configured on the server.' }, { status: 503 });
  }

  // Create the account with a temporary password instead of an email invite
  // link: invite links are one-time-use and are frequently burned by email
  // providers' automatic link-scanning before the real recipient clicks them
  // (shows up as an "otp_expired"/"invalid or expired" error). A temporary
  // password the admin shares directly sidesteps that entirely.
  const temporaryPassword = generateTemporaryPassword();

  const { data, error } = await adminClient.auth.admin.createUser({
    email,
    password: temporaryPassword,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  // The signup trigger always creates the profile as 'sales_rep' (it no longer
  // trusts client-supplied metadata), so apply the admin-chosen role here with
  // the service-role client.
  const { error: roleError } = await adminClient
    .from('profiles')
    .update({ role, updated_at: new Date().toISOString() })
    .eq('id', data.user.id);

  if (roleError) {
    // Don't leave behind an account with the wrong role.
    await adminClient.auth.admin.deleteUser(data.user.id);
    return NextResponse.json({ error: `Could not set role: ${roleError.message}` }, { status: 500 });
  }

  return NextResponse.json({ user: data.user, temporaryPassword });
}

function generateTemporaryPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%';
  let password = '';
  for (let i = 0; i < 14; i++) {
    password += chars[Math.floor(Math.random() * chars.length)];
  }
  return password;
}
