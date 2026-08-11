"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import {
  createEnrollment,
  createPriceRule,
  createScholarship,
  deactivatePriceRule,
  endEnrollment,
  revokeScholarship,
} from "@/features/enrollments/api";

function present(value: FormDataEntryValue | null) {
  const text = String(value ?? "").trim();

  return text.length > 0 ? text : undefined;
}

function nullableValue(value: FormDataEntryValue | null) {
  return present(value) ?? null;
}

function numberValue(value: FormDataEntryValue | null) {
  const text = present(value);

  return text === undefined ? undefined : Number(text);
}

async function getSessionHeaders() {
  const cookieStore = await cookies();

  return {
    cookieHeader: cookieStore.toString(),
    csrfToken: cookieStore.get("csrftoken")?.value ?? "",
  };
}

export async function createEnrollmentAction(formData: FormData) {
  const { cookieHeader, csrfToken } = await getSessionHeaders();

  await createEnrollment(
    {
      student: numberValue(formData.get("student")),
      class_group: numberValue(formData.get("class_group")),
      effective_category: numberValue(formData.get("effective_category")),
      starts_on: present(formData.get("starts_on")),
      ends_on: nullableValue(formData.get("ends_on")),
      pricing_notes: nullableValue(formData.get("pricing_notes")),
    },
    cookieHeader,
    csrfToken,
  );
  revalidatePath("/enrollments");
}

export async function createPriceRuleAction(formData: FormData) {
  const { cookieHeader, csrfToken } = await getSessionHeaders();

  await createPriceRule(
    {
      venue: numberValue(formData.get("venue")),
      discipline: numberValue(formData.get("discipline")),
      category: numberValue(formData.get("category")),
      gender_mode: present(formData.get("gender_mode")),
      weekly_frequency: numberValue(formData.get("weekly_frequency")),
      amount: present(formData.get("amount")),
      currency: "PEN",
      starts_on: present(formData.get("starts_on")),
      ends_on: nullableValue(formData.get("ends_on")),
      status: "active",
    },
    cookieHeader,
    csrfToken,
  );
  revalidatePath("/enrollments");
}

export async function createScholarshipAction(formData: FormData) {
  const { cookieHeader, csrfToken } = await getSessionHeaders();

  await createScholarship(
    {
      student: numberValue(formData.get("student")),
      enrollment: numberValue(formData.get("enrollment")) ?? null,
      discount_type: present(formData.get("discount_type")),
      value: present(formData.get("value")),
      starts_on: present(formData.get("starts_on")),
      ends_on: nullableValue(formData.get("ends_on")),
      reason: present(formData.get("reason")),
      status: "active",
    },
    cookieHeader,
    csrfToken,
  );
  revalidatePath("/enrollments");
}

export async function endEnrollmentAction(formData: FormData) {
  const id = Number(formData.get("id"));
  const { cookieHeader, csrfToken } = await getSessionHeaders();

  await endEnrollment(id, cookieHeader, csrfToken);
  revalidatePath("/enrollments");
}

export async function deactivatePriceRuleAction(formData: FormData) {
  const id = Number(formData.get("id"));
  const { cookieHeader, csrfToken } = await getSessionHeaders();

  await deactivatePriceRule(id, cookieHeader, csrfToken);
  revalidatePath("/enrollments");
}

export async function revokeScholarshipAction(formData: FormData) {
  const id = Number(formData.get("id"));
  const { cookieHeader, csrfToken } = await getSessionHeaders();

  await revokeScholarship(id, cookieHeader, csrfToken);
  revalidatePath("/enrollments");
}
