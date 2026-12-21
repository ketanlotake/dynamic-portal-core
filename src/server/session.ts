import 'server-only';
import { cookies } from 'next/headers';

/**
 * Demo session: the role is chosen on the start page and kept in a cookie.
 * A real sign-in replaces only this file; everything else reads `currentRole()`.
 */
export const ROLE_COOKIE = 'role';

export async function currentRole(): Promise<string | undefined> {
    return (await cookies()).get(ROLE_COOKIE)?.value;
}
