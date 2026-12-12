import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import type { SupabaseClient, User } from '@supabase/supabase-js';

interface AdminCheck {
  error: NextResponse | null;
  user: User | null;
  supabase: SupabaseClient | null;
}

async function requireAdmin(): Promise<AdminCheck> {
  const empty = { user: null, supabase: null };
  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return { ...empty, error: NextResponse.json({ error: 'Supabase is not configured.' }, { status: 503 }) };
  }

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return { ...empty, error: NextResponse.json({ error: 'Not authenticated.' }, { status: 401 }) };
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();

  if (profile?.role !== 'admin') {
    return { ...empty, error: NextResponse.json({ error: 'Admin access required.' }, { status: 403 }) };
  }

  return { error: null, user, supabase };
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const check = await requireAdmin();
  if (check.error) return check.error;

  const { id } = await params;
  const body = await request.json();
  const { role, fullName, resetPassword } = body as {
    role?: string;
    fullName?: string;
    resetPassword?: boolean;
  };

  if (resetPassword) {
    const adminClient = createAdminClient();
    if (!adminClient) {
      return NextResponse.json({ error: 'Service role key is not configured on the server.' }, { status: 503 });
    }
    const temporaryPassword = generateTemporaryPassword();
    const { error } = await adminClient.auth.admin.updateUserById(id, { password: temporaryPassword });
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ temporaryPassword });
  }

  if (role !== undefined && role !== 'admin' && role !== 'sales_rep' && role !== 'site_supervisor') {
    return NextResponse.json({ error: 'role must be admin, sales_rep, or site_supervisor.' }, { status: 400 });
  }

  const { data, error } = await check.supabase!
    .from('profiles')
    .update({
      ...(role !== undefined ? { role } : {}),
      ...(fullName !== undefined ? { full_name: fullName } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ profile: data });
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const check = await requireAdmin();
  if (check.error) return check.error;

  const { id } = await params;

  if (id === check.user!.id) {
    return NextResponse.json({ error: 'You cannot remove your own account.' }, { status: 400 });
  }

  const adminClient = createAdminClient();
  if (!adminClient) {
    return NextResponse.json({ error: 'Service role key is not configured on the server.' }, { status: 503 });
  }

  const { error } = await adminClient.auth.admin.deleteUser(id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ success: true });
}

function generateTemporaryPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%';
  let password = '';
  for (let i = 0; i < 14; i++) {
    password += chars[Math.floor(Math.random() * chars.length)];
  }
  return password;
}
