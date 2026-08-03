import { ShieldAlert } from "lucide-react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/layout/app-shell";
import { getOperationalUsers, getSpecialPermissions } from "@/features/settings/api";
import { SettingsManagementClient } from "@/features/settings/settings-management-client";
import { type SettingsSearchParams, UsersManagementPage } from "@/features/settings/users-management-page";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getConfiguredLocale, getMessages } from "@/lib/i18n/messages";

export default async function SettingsPage({ searchParams }: { searchParams?: Promise<SettingsSearchParams> }) {
  const locale = getConfiguredLocale();
  const allMessages = getMessages(locale);
  const messages = allMessages.settings;
  const authState = await getCurrentUser();

  if (authState.status === "unauthenticated") {
    redirect("/");
  }

  if (authState.status !== "authenticated") {
    return (
      <main className="min-h-screen bg-background px-4 py-6 text-foreground sm:px-6 lg:px-8">
        <section className="mx-auto max-w-5xl border-b border-border pb-5">
          <h1 className="text-2xl font-semibold">{messages.title}</h1>
          <p className="mt-2 text-sm text-muted">{messages.unavailable}</p>
        </section>
      </main>
    );
  }

  if (!authState.user.roles.includes("admin")) {
    return (
      <AppShell activeKey="settings" messages={allMessages.shell} user={authState.user}>
        <section className="px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-5xl border-b border-border pb-5">
            <div className="flex items-center gap-3">
              <ShieldAlert aria-hidden className="h-5 w-5 text-primary" />
              <h1 className="text-2xl font-semibold">{messages.permissionDenied.title}</h1>
            </div>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">{messages.permissionDenied.description}</p>
          </div>
        </section>
      </AppShell>
    );
  }

  const [params, cookieStore] = await Promise.all([searchParams, cookies()]);
  const status = params?.status === "inactive" || params?.status === "all" ? params.status : "active";
  const role = params?.role === "admin" || params?.role === "staff" || params?.role === "coach" ? params.role : "all";
  const cookieHeader = cookieStore.toString();
  const [users, allUsers, specialPermissions] = await Promise.all([
    getOperationalUsers({ role, status }, cookieHeader),
    getOperationalUsers({ role: "all", status: "all" }, cookieHeader),
    getSpecialPermissions(cookieHeader),
  ]);

  return (
    <AppShell activeKey="settings" messages={allMessages.shell} user={authState.user}>
      <SettingsManagementClient>
        <UsersManagementPage
          hasAnyUsers={allUsers.length > 0}
          messages={messages}
          searchParams={params ?? {}}
          specialPermissions={specialPermissions}
          users={users}
        />
      </SettingsManagementClient>
    </AppShell>
  );
}
