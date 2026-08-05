export type StudentStatus = "active" | "inactive" | "suspended";
export type StudentGender = "female" | "male" | "other";
export type StudentAgeGroup = "adult" | "minor";

export type Guardian = {
  id: number;
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string;
  identity_document: string | null;
  address: string | null;
};

export type StudentContact = {
  id: number;
  guardian: Guardian;
  relationship: string;
  is_primary: boolean;
  can_pay: boolean;
  receives_notifications: boolean;
  can_authorize_pickup: boolean;
  is_emergency_contact: boolean;
  notes: string | null;
};

export type Student = {
  id: number;
  first_name: string;
  last_name: string;
  birth_date: string;
  gender: StudentGender;
  identity_document: string | null;
  email: string | null;
  phone: string | null;
  status: StudentStatus;
  medical_notes: string | null;
  photo: string | null;
  qr_token: string;
  age_group: StudentAgeGroup;
  contacts: StudentContact[];
};

export type StudentsData = {
  students: Student[];
};

type ListPayload<T> = {
  results?: T[];
};

function getBackendUrl() {
  return process.env.BACKEND_URL ?? process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000";
}

function getStudentUrl(id?: number) {
  const suffix = id === undefined ? "" : `${id}/`;
  const path = `/api/people/students/${suffix}`;

  return typeof window === "undefined" ? `${getBackendUrl()}${path}` : path;
}

async function readResults<T>(url: string, cookieHeader: string): Promise<T[]> {
  const response = await fetch(url, {
    cache: "no-store",
    credentials: "include",
    headers: cookieHeader ? { Cookie: cookieHeader } : {},
  });

  if (!response.ok) {
    throw new Error("Could not load people records.");
  }

  const payload = (await response.json()) as ListPayload<T>;

  return payload.results ?? [];
}

function getWriteHeaders(cookieHeader: string, csrfToken: string) {
  return {
    "Content-Type": "application/json",
    "X-CSRFToken": csrfToken,
    Cookie: cookieHeader,
  };
}

async function writeStudent(
  payload: Record<string, unknown>,
  cookieHeader: string,
  csrfToken: string,
  method: "POST" | "PATCH",
  id?: number,
) {
  const response = await fetch(getStudentUrl(id), {
    method,
    cache: "no-store",
    credentials: "include",
    headers: getWriteHeaders(cookieHeader, csrfToken),
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error("Could not save student.");
  }

  return response.json();
}

export async function getStudentsData(cookieHeader: string): Promise<StudentsData> {
  const students = await readResults<Student>(getStudentUrl(), cookieHeader);

  return { students };
}

export async function createStudent(payload: Record<string, unknown>, cookieHeader: string, csrfToken: string) {
  return writeStudent(payload, cookieHeader, csrfToken, "POST");
}

export async function updateStudent(id: number, payload: Record<string, unknown>, cookieHeader: string, csrfToken: string) {
  return writeStudent(payload, cookieHeader, csrfToken, "PATCH", id);
}

export async function deactivateStudent(id: number, cookieHeader: string, csrfToken: string) {
  const response = await fetch(getStudentUrl(id), {
    method: "DELETE",
    cache: "no-store",
    credentials: "include",
    headers: getWriteHeaders(cookieHeader, csrfToken),
  });

  if (!response.ok) {
    throw new Error("Could not deactivate student.");
  }

  return response.json();
}

