import { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { ok, fail, guard } from '@/lib/response';

export async function GET(req: NextRequest) {
  return guard(async () => {
    await requireAuth();

    const { data: users, error } = await supabase
      .from('users')
      .select('id, name, email, role, avatar, created_at')
      .order('name', { ascending: true });

    if (error) {
      return fail(500, `Failed to fetch users: ${error.message}`);
    }

    return ok(users);
  });
}
