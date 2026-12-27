export interface AuthUser {
  id: number;
  name: string;
  email: string;
  departmentId: number | null;
  roles: string[];
  permissions: ReadonlySet<string>;
  sessionId: number;
  csrfToken: string;
}

export function can(user: AuthUser, permission: string): boolean {
  return user.permissions.has(permission);
}
