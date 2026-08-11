export type EnrollmentStatus = "active" | "ended";
export type EnrollmentStatusFilter = EnrollmentStatus | "all";
export type PriceRuleStatus = "active" | "inactive";
export type PriceRuleStatusFilter = PriceRuleStatus | "all";
export type ScholarshipStatus = "active" | "revoked";
export type ScholarshipStatusFilter = ScholarshipStatus | "all";
export type GenderMode = "male" | "female" | "mixed";
export type DiscountType = "percentage" | "fixed_amount";

export type Enrollment = {
  id: number;
  student: number;
  student_name: string;
  class_group: number;
  class_group_name: string;
  effective_category: number;
  category_name: string;
  starts_on: string;
  ends_on: string | null;
  status: EnrollmentStatus;
  price_rule: number;
  currency: string;
  base_monthly_price_snapshot: string;
  final_monthly_price_snapshot: string;
  pricing_notes: string | null;
};

export type PriceRule = {
  id: number;
  venue: number;
  venue_name: string;
  discipline: number;
  discipline_name: string;
  category: number;
  category_name: string;
  gender_mode: GenderMode;
  weekly_frequency: number;
  amount: string;
  currency: string;
  starts_on: string;
  ends_on: string | null;
  status: PriceRuleStatus;
};

export type Scholarship = {
  id: number;
  student: number;
  enrollment: number | null;
  discount_type: DiscountType;
  value: string;
  starts_on: string;
  ends_on: string | null;
  reason: string;
  status: ScholarshipStatus;
  created_by: number;
  revoked_by: number | null;
};

export type StudentOption = {
  id: number;
  first_name: string;
  last_name: string;
  status: "active" | "inactive" | "suspended";
};

export type ClassGroupOption = {
  id: number;
  name: string;
  venue: number;
  venue_name: string;
  discipline: number;
  discipline_name: string;
  category: number;
  category_name: string;
  gender_mode: GenderMode;
  status: "active" | "inactive";
};

export type VenueOption = {
  id: number;
  name: string;
  status: "active" | "inactive";
};

export type DisciplineOption = {
  id: number;
  name: string;
  status: "active" | "inactive";
};

export type CategoryOption = {
  id: number;
  name: string;
  status: "active" | "inactive";
};

export type EnrollmentsData = {
  enrollments: Enrollment[];
  priceRules: PriceRule[];
  scholarships: Scholarship[];
  students: StudentOption[];
  classGroups: ClassGroupOption[];
  venues: VenueOption[];
  disciplines: DisciplineOption[];
  categories: CategoryOption[];
};

type ListPayload<T> = {
  results?: T[];
};

function getBackendUrl() {
  return process.env.BACKEND_URL ?? process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000";
}

function getApiUrl(scope: "academics" | "enrollments" | "people", path: string) {
  const fullPath = `/api/${scope}/${path}`;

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
    throw new Error(`Could not load enrollment data from ${url}: ${response.status}`);
  }

  const payload = (await response.json()) as ListPayload<T>;

  return payload.results ?? [];
}

async function writeResource<T>(
  url: string,
  payload: Record<string, unknown>,
  cookieHeader: string,
  csrfToken: string,
  method: "POST" | "PATCH",
): Promise<T> {
  const response = await fetch(url, {
    method,
    cache: "no-store",
    credentials: "include",
    headers: getWriteHeaders(cookieHeader, csrfToken),
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error("Could not save enrollment data.");
  }

  return response.json() as Promise<T>;
}

async function deactivateResource<T>(url: string, cookieHeader: string, csrfToken: string): Promise<T> {
  const response = await fetch(url, {
    method: "DELETE",
    cache: "no-store",
    credentials: "include",
    headers: getWriteHeaders(cookieHeader, csrfToken),
  });

  if (!response.ok) {
    throw new Error("Could not update enrollment data.");
  }

  return response.json() as Promise<T>;
}

export async function getEnrollmentsData(cookieHeader: string, includeScholarships = true): Promise<EnrollmentsData> {
  const [enrollments, priceRules, scholarships, students, classGroups, venues, disciplines, categories] = await Promise.all([
    readResults<Enrollment>(getApiUrl("enrollments", "enrollments/"), cookieHeader),
    readResults<PriceRule>(getApiUrl("enrollments", "price-rules/"), cookieHeader),
    includeScholarships ? readResults<Scholarship>(getApiUrl("enrollments", "scholarships/"), cookieHeader) : Promise.resolve([]),
    readResults<StudentOption>(getApiUrl("people", "students/"), cookieHeader),
    readResults<ClassGroupOption>(getApiUrl("academics", "class-groups/"), cookieHeader),
    readResults<VenueOption>(getApiUrl("academics", "venues/"), cookieHeader),
    readResults<DisciplineOption>(getApiUrl("academics", "disciplines/"), cookieHeader),
    readResults<CategoryOption>(getApiUrl("academics", "categories/"), cookieHeader),
  ]);

  return { enrollments, priceRules, scholarships, students, classGroups, venues, disciplines, categories };
}

export async function createEnrollment(payload: Record<string, unknown>, cookieHeader: string, csrfToken: string) {
  return writeResource<Enrollment>(getApiUrl("enrollments", "enrollments/"), payload, cookieHeader, csrfToken, "POST");
}

export async function createPriceRule(payload: Record<string, unknown>, cookieHeader: string, csrfToken: string) {
  return writeResource<PriceRule>(getApiUrl("enrollments", "price-rules/"), payload, cookieHeader, csrfToken, "POST");
}

export async function createScholarship(payload: Record<string, unknown>, cookieHeader: string, csrfToken: string) {
  return writeResource<Scholarship>(getApiUrl("enrollments", "scholarships/"), payload, cookieHeader, csrfToken, "POST");
}

export async function endEnrollment(id: number, cookieHeader: string, csrfToken: string) {
  return deactivateResource<Enrollment>(getApiUrl("enrollments", `enrollments/${id}/`), cookieHeader, csrfToken);
}

export async function deactivatePriceRule(id: number, cookieHeader: string, csrfToken: string) {
  return deactivateResource<PriceRule>(getApiUrl("enrollments", `price-rules/${id}/`), cookieHeader, csrfToken);
}

export async function revokeScholarship(id: number, cookieHeader: string, csrfToken: string) {
  return deactivateResource<Scholarship>(getApiUrl("enrollments", `scholarships/${id}/`), cookieHeader, csrfToken);
}
