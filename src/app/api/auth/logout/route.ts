import { NextRequest } from 'next/server';
import { ok, guard } from '@/lib/response';

export async function POST(req: NextRequest) {
  return guard(async () => {
    const response = ok({ message: 'Logged out successfully' });
    response.cookies.delete('token');
    return response;
  });
}
