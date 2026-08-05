export type ClassGroupStatus = "active" | "inactive";
export type ClassGroupStatusFilter = ClassGroupStatus | "all";
export type GenderMode = "male" | "female" | "mixed";

export type ClassGroupCoach = {
  id: number;
  email: string;
  name: string;
};

export type ClassScheduleConflict = {
  type: "coach" | "court";
  resource_id: number;
  resource_name: string;
  class_group_id: number;
  class_group_name: string;
  weekday: number;
  start_time: string;
  end_time: string;
};

export type ClassSchedule = {
  id: number;
  weekday: number;
  start_time: string;
  end_time: string;
  court: number;
  court_name: string;
  conflict_override: boolean;
  conflict_snapshot: ClassScheduleConflict[];
};

export type ClassGroup = {
  id: number;
  name: string;
  venue: number;
  venue_name: string;
  discipline: number;
  discipline_name: string;
  category: number;
  category_name: string;
  gender_mode: GenderMode;
  coaches: ClassGroupCoach[];
  schedules: ClassSchedule[];
  status: ClassGroupStatus;
  notes: string | null;
};

export type VenueOption = {
  id: number;
  name: string;
  status: ClassGroupStatus;
};

export type CourtOption = {
  id: number;
  venue: number;
  venue_name: string;
  name: string;
  status: ClassGroupStatus;
};

export type DisciplineOption = {
  id: number;
  name: string;
  slug: string;
  status: ClassGroupStatus;
};

export type CategoryOption = {
  id: number;
  name: string;
  code: string | null;
  status: ClassGroupStatus;
};

export type CoachOption = {
  id: number;
  name: string;
  email: string;
  status: ClassGroupStatus;
};

export type ClassGroupsData = {
  groups: ClassGroup[];
  venues: VenueOption[];
  courts: CourtOption[];
  disciplines: DisciplineOption[];
  categories: CategoryOption[];
  coaches: CoachOption[];
};

export type ClassGroupWriteResult =
  | { ok: true; data: ClassGroup }
  | { ok: false; conflicts?: ClassScheduleConflict[]; message?: string };

type ListPayload<T> = {
  results?: T[];
};

function getBackendUrl() {
  return process.env.BACKEND_URL ?? process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000";
}

function getAcademicsUrl(path: string) {
  const fullPath = `/api/academics/${path}`;

  return typeof window === "undefined" ? `${getBackendUrl()}${fullPath}` : fullPath;
}

function getAccountsUrl(path: string, params?: URLSearchParams) {
  const query = params?.toString();
  const fullPath = `/api/accounts/${path}${query ? `?${query}` : ""}`;

  return typeof window === "undefined" ? `${getBackendUrl()}${fullPath}` : fullPath;
}

function getWriteHeaders(cookieHeader: string, csrfToken: string) {
  return {
    "Content-Type": "application/json",
    "X-CSRFToken": csrfToken,
    Cookie: cookieHeader,
  };
}

async function readResults<T>(url: string, cookieHeader: string): Promise<T[]> {
  const response = await fetch(url, {
    cache: "no-store",
    credentials: "include",
    headers: cookieHeader ? { Cookie: cookieHeader } : {},
  });

  if (!response.ok) {
    throw new Error("Could not load class group data.");
  }

  const payload = (await response.json()) as ListPayload<T>;

  return payload.results ?? [];
}

async function writeClassGroup(
  id: number | undefined,
  payload: Record<string, unknown>,
  cookieHeader: string,
  csrfToken: string,
  method: "POST" | "PATCH",
): Promise<ClassGroupWriteResult> {
  const response = await fetch(getAcademicsUrl(`class-groups/${id === undefined ? "" : `${id}/`}`), {
    method,
    cache: "no-store",
    credentials: "include",
    headers: getWriteHeaders(cookieHeader, csrfToken),
    body: JSON.stringify(payload),
  });
  const responsePayload = (await response.json().catch(() => ({}))) as {
    conflicts?: ClassScheduleConflict[];
    override_conflicts?: string[];
  };

  if (!response.ok) {
    return {
      ok: false,
      conflicts: responsePayload.conflicts,
      message: responsePayload.override_conflicts?.join(" "),
    };
  }

  return { ok: true, data: responsePayload as ClassGroup };
}

export async function getClassGroupsData(cookieHeader: string): Promise<ClassGroupsData> {
  const coachParams = new URLSearchParams({ status: "active", role: "coach" });
  const [groups, venues, courts, disciplines, categories, coaches] = await Promise.all([
    readResults<ClassGroup>(getAcademicsUrl("class-groups/"), cookieHeader),
    readResults<VenueOption>(getAcademicsUrl("venues/"), cookieHeader),
    readResults<CourtOption>(getAcademicsUrl("courts/"), cookieHeader),
    readResults<DisciplineOption>(getAcademicsUrl("disciplines/"), cookieHeader),
    readResults<CategoryOption>(getAcademicsUrl("categories/"), cookieHeader),
    readResults<CoachOption>(getAccountsUrl("users/", coachParams), cookieHeader),
  ]);

  return { groups, venues, courts, disciplines, categories, coaches };
}

export async function createClassGroup(
  payload: Record<string, unknown>,
  cookieHeader: string,
  csrfToken: string,
) {
  return writeClassGroup(undefined, payload, cookieHeader, csrfToken, "POST");
}

export async function updateClassGroup(
  id: number,
  payload: Record<string, unknown>,
  cookieHeader: string,
  csrfToken: string,
) {
  return writeClassGroup(id, payload, cookieHeader, csrfToken, "PATCH");
}

export async function deactivateClassGroup(id: number, cookieHeader: string, csrfToken: string) {
  const response = await fetch(getAcademicsUrl(`class-groups/${id}/`), {
    method: "DELETE",
    cache: "no-store",
    credentials: "include",
    headers: getWriteHeaders(cookieHeader, csrfToken),
  });

  if (!response.ok) {
    throw new Error("Could not deactivate class group.");
  }

  return response.json();
}

export async function reactivateClassGroup(id: number, cookieHeader: string, csrfToken: string) {
  return updateClassGroup(id, { status: "active" }, cookieHeader, csrfToken);
}
