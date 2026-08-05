"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import { createStudent, deactivateStudent, updateStudent } from "@/features/students/api";

function present(value: FormDataEntryValue | null) {
  const text = String(value ?? "").trim();

  return text.length > 0 ? text : undefined;
}

function nullableValue(value: FormDataEntryValue | null) {
  return present(value) ?? null;
}

function checked(value: FormDataEntryValue | null) {
  return value === "true";
}

function contactFromForm(formData: FormData, prefix: "primary" | "additional") {
  const firstName = present(formData.get(`${prefix}_guardian_first_name`));
  const lastName = present(formData.get(`${prefix}_guardian_last_name`));
  const phone = present(formData.get(`${prefix}_guardian_phone`));
  const relationship = present(formData.get(`${prefix}_relationship`));

  if (!firstName && !lastName && !phone && !relationship) {
    return null;
  }

  return {
    guardian: {
      first_name: firstName,
      last_name: lastName,
      email: nullableValue(formData.get(`${prefix}_guardian_email`)),
      phone,
      identity_document: nullableValue(formData.get(`${prefix}_guardian_identity_document`)),
      address: nullableValue(formData.get(`${prefix}_guardian_address`)),
    },
    relationship,
    is_primary: prefix === "primary",
    can_pay: prefix === "primary" ? true : checked(formData.get(`${prefix}_can_pay`)),
    receives_notifications: prefix === "primary" ? true : checked(formData.get(`${prefix}_receives_notifications`)),
    can_authorize_pickup: prefix === "primary" ? true : checked(formData.get(`${prefix}_can_authorize_pickup`)),
    is_emergency_contact: prefix === "additional" ? checked(formData.get(`${prefix}_is_emergency_contact`)) : false,
    notes: nullableValue(formData.get(`${prefix}_notes`)),
  };
}

function studentPayload(formData: FormData) {
  const contacts = [
    checked(formData.get("include_primary_contact")) ? contactFromForm(formData, "primary") : null,
    checked(formData.get("include_additional_contact")) ? contactFromForm(formData, "additional") : null,
  ].filter(Boolean);

  return {
    first_name: present(formData.get("first_name")),
    last_name: present(formData.get("last_name")),
    birth_date: present(formData.get("birth_date")),
    gender: present(formData.get("gender")),
    identity_document: nullableValue(formData.get("identity_document")),
    email: nullableValue(formData.get("email")),
    phone: nullableValue(formData.get("phone")),
    status: present(formData.get("status")),
    medical_notes: nullableValue(formData.get("medical_notes")),
    contacts,
  };
}

async function getSessionHeaders() {
  const cookieStore = await cookies();

  return {
    cookieHeader: cookieStore.toString(),
    csrfToken: cookieStore.get("csrftoken")?.value ?? "",
  };
}

export async function createStudentAction(formData: FormData) {
  const { cookieHeader, csrfToken } = await getSessionHeaders();

  await createStudent(studentPayload(formData), cookieHeader, csrfToken);
  revalidatePath("/students");
}

export async function updateStudentAction(formData: FormData) {
  const id = Number(formData.get("id"));
  const { cookieHeader, csrfToken } = await getSessionHeaders();

  await updateStudent(id, studentPayload(formData), cookieHeader, csrfToken);
  revalidatePath("/students");
}

export async function deactivateStudentAction(formData: FormData) {
  const id = Number(formData.get("id"));
  const { cookieHeader, csrfToken } = await getSessionHeaders();

  await deactivateStudent(id, cookieHeader, csrfToken);
  revalidatePath("/students");
}

export async function reactivateStudentAction(formData: FormData) {
  const id = Number(formData.get("id"));
  const { cookieHeader, csrfToken } = await getSessionHeaders();

  await updateStudent(id, { status: "active" }, cookieHeader, csrfToken);
  revalidatePath("/students");
}
