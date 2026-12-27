import { apiRequest } from "@/lib/api-client";
import type { AuthSessionData } from "@/types/domain";

export async function login(
  email: string,
  password: string,
): Promise<AuthSessionData> {
  const body = await apiRequest<AuthSessionData>("/auth/login", {
    method: "POST",
    body: { email, password },
  });
  return body.data;
}

export async function getSession(
  signal?: AbortSignal,
): Promise<AuthSessionData> {
  const body = await apiRequest<AuthSessionData>("/auth/me", { signal });
  return body.data;
}

export async function logout(): Promise<void> {
  await apiRequest<null>("/auth/logout", { method: "POST" });
}

export async function changePassword(input: {
  current_password: string;
  password: string;
}): Promise<void> {
  await apiRequest<null>("/auth/password", { method: "PUT", body: input });
}
