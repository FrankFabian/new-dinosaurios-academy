"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import {
  changeOperationalUserPassword,
  createOperationalUser,
  deactivateOperationalUser,
  reactivateOperationalUser,
  updateOperationalUser,
} from "@/features/settings/api";

function present(value: FormDataEntryValue | null) {
  const text = String(value ?? "").trim();

  return text.length > 0 ? text : undefined;
}

function arrayValues(formData: FormData, name: string) {
  return formData.getAll(name).map(String).filter(Boolean);
}

async function getSessionHeaders() {
  const cookieStore = await cookies();

  return {
    cookieHeader: cookieStore.toString(),
    csrfToken: cookieStore.get("csrftoken")?.value ?? "",
  };
}

function userPayload(formData: FormData, includePassword: boolean) {
  return {
    name: present(formData.get("name")),
    email: present(formData.get("email")),
    password: includePassword ? present(formData.get("password")) : undefined,
    roles: arrayValues(formData, "roles"),
    special_permissions: arrayValues(formData, "special_permissions"),
    status: present(formData.get("status")),
  };
}

export async function createOperationalUserAction(formData: FormData) {
  const { cookieHeader, csrfToken } = await getSessionHeaders();

  await createOperationalUser(userPayload(formData, true), cookieHeader, csrfToken);
  revalidatePath("/settings");
}

export async function updateOperationalUserAction(formData: FormData) {
  const id = Number(formData.get("id"));
  const { cookieHeader, csrfToken } = await getSessionHeaders();

  await updateOperationalUser(id, userPayload(formData, false), cookieHeader, csrfToken);
  revalidatePath("/settings");
}

export async function changeOperationalUserPasswordAction(formData: FormData) {
  const id = Number(formData.get("id"));
  const password = String(formData.get("password") ?? "");
  const { cookieHeader, csrfToken } = await getSessionHeaders();

  await changeOperationalUserPassword(id, password, cookieHeader, csrfToken);
  revalidatePath("/settings");
}

export async function deactivateOperationalUserAction(formData: FormData) {
  const id = Number(formData.get("id"));
  const { cookieHeader, csrfToken } = await getSessionHeaders();

  await deactivateOperationalUser(id, cookieHeader, csrfToken);
  revalidatePath("/settings");
}

export async function reactivateOperationalUserAction(formData: FormData) {
  const id = Number(formData.get("id"));
  const { cookieHeader, csrfToken } = await getSessionHeaders();

  await reactivateOperationalUser(id, cookieHeader, csrfToken);
  revalidatePath("/settings");
}
