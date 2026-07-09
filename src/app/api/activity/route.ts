import { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { ok, fail, guard } from '@/lib/response';

export async function GET(req: NextRequest) {
  return guard(async () => {
    await requireAuth();

    const { searchParams } = new URL(req.url);
    const limit = parseInt(searchParams.get('limit') || '50', 10);

    const { data: activity, error } = await supabase
      .from('activity_log')
      .select('*, users(name, avatar), tasks(title)')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      return fail(500, `Failed to fetch activity: ${error.message}`);
    }

    return ok(activity);
  });
}
