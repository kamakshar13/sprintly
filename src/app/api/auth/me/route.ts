import { NextRequest } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { ok, fail, guard } from '@/lib/response';

export async function GET(req: NextRequest) {
  return guard(async () => {
    const payload = await getCurrentUser();
    if (!payload) return fail(401, 'Unauthorized');

    const { data: user, error } = await supabase
      .from('users')
      .select('id, name, email, role, avatar')
      .eq('id', payload.userId)
      .single();

    if (error || !user) return fail(401, 'User not found');

    return ok(user);
  });
}
