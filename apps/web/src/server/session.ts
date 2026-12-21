import 'server-only';
import { cookies } from 'next/headers';

/**
 * Demo session: the role is chosen on the start page and kept in an http-only cookie.
 * A real sign-in (OIDC) replaces only this file and the start page.
 */
export const ROLE_COOKIE = 'portal-role';

export async function currentRole(): Promise<string | undefined> {
    return (await cookies()).get(ROLE_COOKIE)?.value;
}
