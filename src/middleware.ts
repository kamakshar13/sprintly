import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { verifyJWT } from './lib/jwt';

// Protected routes
const protectedApiRoutes = [
  '/api/tasks',
  '/api/import',
  '/api/board',
  '/api/comments',
  '/api/stats',
  '/api/activity',
  '/api/users',
  '/api/stream',
];

const protectedPageRoutes = [
  '/board',
  '/dashboard',
];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  
  // Check if route is protected
  const isProtectedApi = protectedApiRoutes.some(route => pathname.startsWith(route));
  const isProtectedPage = protectedPageRoutes.some(route => pathname.startsWith(route));
  
  if (!isProtectedApi && !isProtectedPage) {
    return NextResponse.next();
  }
  
  // Get token from cookie
  const token = req.cookies.get('token')?.value;
  
  if (!token) {
    if (isProtectedApi) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }
    // Redirect to login for pages
    return NextResponse.redirect(new URL('/login', req.url));
  }
  
  // Verify JWT
  const payload = await verifyJWT(token);
  
  if (!payload) {
    if (isProtectedApi) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }
    // Redirect to login for pages
    return NextResponse.redirect(new URL('/login', req.url));
  }
  
  // Add user info to headers for server components
  const response = NextResponse.next();
  response.headers.set('x-user-id', payload.userId);
  response.headers.set('x-user-role', payload.role);
  response.headers.set('x-user-name', payload.name);
  
  return response;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
