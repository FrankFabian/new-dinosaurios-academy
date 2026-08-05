"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import {
  createClassGroup,
  deactivateClassGroup,
  reactivateClassGroup,
  updateClassGroup,
} from "@/features/classes/api";

function present(value: FormDataEntryValue | null) {
  const text = String(value ?? "").trim();

  return text.length > 0 ? text : undefined;
}

function numberValue(value: FormDataEntryValue | null) {
  const text = present(value);

  return text === undefined ? undefined : Number(text);
}

function booleanValue(value: FormDataEntryValue | null) {
  return value === "true" || value === "on";
}

function payloadFor(formData: FormData) {
  const weekdays = formData.getAll("weekdays");

  return {
    name: present(formData.get("name")),
    venue: numberValue(formData.get("venue")),
    discipline: numberValue(formData.get("discipline")),
    category: numberValue(formData.get("category")),
    gender_mode: present(formData.get("gender_mode")),
    coach_ids: formData.getAll("coach_ids").map((value) => Number(value)),
    override_conflicts: booleanValue(formData.get("override_conflicts")),
    schedules: weekdays.map((weekday) => ({
      weekday: Number(weekday),
      start_time: present(formData.get("start_time")),
      end_time: present(formData.get("end_time")),
      court: numberValue(formData.get("court")),
    })),
    status: present(formData.get("status")),
    notes: present(formData.get("notes")) ?? null,
  };
}

async function getSessionHeaders() {
  const cookieStore = await cookies();

  return {
    cookieHeader: cookieStore.toString(),
    csrfToken: cookieStore.get("csrftoken")?.value ?? "",
  };
}

export async function createClassGroupAction(formData: FormData) {
  const { cookieHeader, csrfToken } = await getSessionHeaders();
  const result = await createClassGroup(payloadFor(formData), cookieHeader, csrfToken);

  if (result.ok) {
    revalidatePath("/classes");
  }

  return result;
}

export async function updateClassGroupAction(formData: FormData) {
  const id = Number(formData.get("id"));
  const { cookieHeader, csrfToken } = await getSessionHeaders();
  const result = await updateClassGroup(id, payloadFor(formData), cookieHeader, csrfToken);

  if (result.ok) {
    revalidatePath("/classes");
  }

  return result;
}

export async function deactivateClassGroupAction(formData: FormData) {
  const id = Number(formData.get("id"));
  const { cookieHeader, csrfToken } = await getSessionHeaders();

  await deactivateClassGroup(id, cookieHeader, csrfToken);
  revalidatePath("/classes");
}

export async function reactivateClassGroupAction(formData: FormData) {
  const id = Number(formData.get("id"));
  const { cookieHeader, csrfToken } = await getSessionHeaders();

  await reactivateClassGroup(id, cookieHeader, csrfToken);
  revalidatePath("/classes");
}
