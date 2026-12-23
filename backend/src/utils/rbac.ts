export type RequestClaims = {
  userId?: string;
  email?: string;
  phoneNumber?: string;
  role?: string;
  scope?: string;
};

export function getRequestRole(user: unknown): string | undefined {
  const claims = user as RequestClaims | undefined;
  return claims?.role ?? claims?.scope;
}

export function isSuperAdmin(user: unknown): boolean {
  return getRequestRole(user) === 'super_admin';
}

export function photographerScope(
  user: unknown,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  if (isSuperAdmin(user)) {
    return { ...extra };
  }
  const claims = user as RequestClaims;
  return { ...extra, photographerId: claims.userId };
}
