import { NextResponse } from 'next/server';

export function ok<T>(data: T, status: number = 200): NextResponse {
  return NextResponse.json({ ok: true, data }, { status });
}

export function fail(status: number, error: string): NextResponse {
  return NextResponse.json({ ok: false, error }, { status });
}

export async function guard<T>(
  fn: () => Promise<NextResponse>
): Promise<NextResponse> {
  try {
    return await fn();
  } catch (error) {
    console.error('API Error:', error);
    
    if (error instanceof Error) {
      if (error.message === 'Unauthorized') {
        return fail(401, 'Unauthorized');
      }
      if (error.message === 'Forbidden') {
        return fail(403, 'Forbidden');
      }
      if (error.message === 'Conflict') {
        return fail(409, 'Conflict');
      }
      return fail(500, error.message);
    }
    
    return fail(500, 'Internal server error');
  }
}
