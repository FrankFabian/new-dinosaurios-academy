export type OperationalRole = "admin" | "staff" | "coach";
export type OperationalUserStatus = "active" | "inactive";
export type OperationalUserStatusFilter = OperationalUserStatus | "all";
export type OperationalUserRoleFilter = OperationalRole | "all";

export type OperationalUser = {
  id: number;
  name: string;
  email: string;
  roles: OperationalRole[];
  special_permissions: string[];
  status: OperationalUserStatus;
};

export type SpecialPermission = {
  codename: string;
  labels: {
    es: string;
    en: string;
  };
  descriptions: {
    es: string;
    en: string;
  };
};

type ListPayload<T> = {
  results?: T[];
};

function getBackendUrl() {
  return process.env.BACKEND_URL ?? process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000";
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
    throw new Error("Could not load account data.");
  }

  const payload = (await response.json()) as ListPayload<T>;

  return payload.results ?? [];
}

async function writeUser(
  id: number | undefined,
  payload: Record<string, unknown>,
  cookieHeader: string,
  csrfToken: string,
  method: "POST" | "PATCH",
) {
  const path = id === undefined ? "users/" : `users/${id}/`;
  const response = await fetch(getAccountsUrl(path), {
    method,
    cache: "no-store",
    credentials: "include",
    headers: getWriteHeaders(cookieHeader, csrfToken),
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error("Could not save user.");
  }

  return response.json();
}

export async function getOperationalUsers(
  filters: {
    role: OperationalUserRoleFilter;
    status: OperationalUserStatusFilter;
  },
  cookieHeader: string,
) {
  const params = new URLSearchParams({
    status: filters.status,
    role: filters.role,
  });

  return readResults<OperationalUser>(getAccountsUrl("users/", params), cookieHeader);
}

export async function getSpecialPermissions(cookieHeader: string) {
  return readResults<SpecialPermission>(getAccountsUrl("special-permissions/"), cookieHeader);
}

export async function createOperationalUser(
  payload: Record<string, unknown>,
  cookieHeader: string,
  csrfToken: string,
) {
  return writeUser(undefined, payload, cookieHeader, csrfToken, "POST");
}

export async function updateOperationalUser(
  id: number,
  payload: Record<string, unknown>,
  cookieHeader: string,
  csrfToken: string,
) {
  return writeUser(id, payload, cookieHeader, csrfToken, "PATCH");
}

export async function changeOperationalUserPassword(
  id: number,
  password: string,
  cookieHeader: string,
  csrfToken: string,
) {
  const response = await fetch(getAccountsUrl(`users/${id}/change-password/`), {
    method: "POST",
    cache: "no-store",
    credentials: "include",
    headers: getWriteHeaders(cookieHeader, csrfToken),
    body: JSON.stringify({ password }),
  });

  if (!response.ok) {
    throw new Error("Could not change password.");
  }

  return response.json();
}

export async function deactivateOperationalUser(id: number, cookieHeader: string, csrfToken: string) {
  const response = await fetch(getAccountsUrl(`users/${id}/`), {
    method: "DELETE",
    cache: "no-store",
    credentials: "include",
    headers: getWriteHeaders(cookieHeader, csrfToken),
  });

  if (!response.ok) {
    throw new Error("Could not deactivate user.");
  }

  return response.json();
}

export async function reactivateOperationalUser(id: number, cookieHeader: string, csrfToken: string) {
  return updateOperationalUser(id, { status: "active" }, cookieHeader, csrfToken);
}
