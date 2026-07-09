import { cookies } from 'next/headers';
import { verifyJWT, JWTPayload } from './jwt';

export async function getCurrentUser(): Promise<JWTPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get('token')?.value;
  
  if (!token) {
    return null;
  }
  
  return verifyJWT(token);
}

export async function requireAuth(): Promise<JWTPayload> {
  const user = await getCurrentUser();
  
  if (!user) {
    throw new Error('Unauthorized');
  }
  
  return user;
}

export function canUserPerformAction(userRole: string, action: string): boolean {
  const role = userRole as 'admin' | 'manager' | 'member';
  
  // All roles can view and comment
  if (action === 'view' || action === 'comment') {
    return true;
  }
  
  // All roles can drag (except Done column restrictions handled separately)
  if (action === 'drag') {
    return true;
  }
  
  // Only manager and admin can create, edit, delete
  if (action === 'create' || action === 'edit' || action === 'delete') {
    return role === 'admin' || role === 'manager';
  }
  
  // Only manager and admin can move into/out of Done
  if (action === 'move_done') {
    return role === 'admin' || role === 'manager';
  }
  
  return false;
}
