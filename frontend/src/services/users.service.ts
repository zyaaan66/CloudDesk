import { apiRequest } from "@/lib/api-client";
import { queryString } from "@/lib/query-string";
import type {
  Department,
  Permission,
  Role,
  Technician,
  UserRecord,
} from "@/types/domain";
import { toPage, type Page } from "./page";

export interface UserListQuery {
  page?: number;
  per_page?: number;
  search?: string;
  department_id?: number;
  role?: string;
  is_active?: boolean;
}

export async function listUsers(query: UserListQuery, signal?: AbortSignal): Promise<Page<UserRecord>> {
  return toPage(await apiRequest<UserRecord[]>(`/users${queryString({ ...query })}`, { signal }));
}
export async function listTechnicians(signal?: AbortSignal) {
  return (await apiRequest<Technician[]>("/technicians", { signal })).data;
}
export async function createUser(input: {
  name: string;
  email: string;
  password: string;
  department_id?: number;
  role_ids?: number[];
}) {
  return (await apiRequest<UserRecord>("/users", { method: "POST", body: input })).data;
}
export async function updateUser(id: number, input: { name?: string; email?: string }) {
  return (await apiRequest<UserRecord>(`/users/${id}`, { method: "PUT", body: input })).data;
}
export async function setUserActive(id: number, isActive: boolean) {
  return (await apiRequest<UserRecord>(`/users/${id}/status`, { method: "PATCH", body: { is_active: isActive } })).data;
}
export async function setUserRoles(id: number, roleIds: number[]) {
  return (await apiRequest<UserRecord>(`/users/${id}/roles`, { method: "PUT", body: { role_ids: roleIds } })).data;
}
export async function setUserDepartment(id: number, departmentId: number | null) {
  return (await apiRequest<UserRecord>(`/users/${id}/department`, { method: "PUT", body: { department_id: departmentId } })).data;
}
export async function deleteUser(id: number) {
  await apiRequest<null>(`/users/${id}`, { method: "DELETE" });
}

export async function listDepartments(
  query: { page?: number; per_page?: number; search?: string; is_active?: boolean } = {},
  signal?: AbortSignal,
): Promise<Page<Department>> {
  return toPage(await apiRequest<Department[]>(`/departments${queryString({ ...query })}`, { signal }));
}
export async function createDepartment(input: {
  name: string;
  code: string;
  description?: string;
  manager_id?: number;
  is_active?: boolean;
}) {
  return (await apiRequest<Department>("/departments", { method: "POST", body: input })).data;
}
export async function updateDepartment(
  id: number,
  input: { name: string; code: string; description?: string; manager_id?: number; is_active?: boolean },
) {
  return (await apiRequest<Department>(`/departments/${id}`, { method: "PUT", body: input })).data;
}
export async function deleteDepartment(id: number) {
  await apiRequest<null>(`/departments/${id}`, { method: "DELETE" });
}

export async function listRoles(signal?: AbortSignal) {
  return (await apiRequest<Role[]>("/roles", { signal })).data;
}
export async function listPermissions(signal?: AbortSignal) {
  return (await apiRequest<Permission[]>("/permissions", { signal })).data;
}
export async function setRolePermissions(id: number, permissions: string[]) {
  return (await apiRequest<Role>(`/roles/${id}/permissions`, { method: "PUT", body: { permissions } })).data;
}
