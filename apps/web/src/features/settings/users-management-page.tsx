"use client";

import { Plus, ShieldAlert, Users } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { DataTable } from "@/components/organisms/data-table";
import { Button } from "@/components/ui/button";
import {
  changeOperationalUserPasswordAction,
  createOperationalUserAction,
  deactivateOperationalUserAction,
  reactivateOperationalUserAction,
  updateOperationalUserAction,
} from "@/features/settings/actions";
import type {
  OperationalUser,
  OperationalUserRoleFilter,
  OperationalUserStatusFilter,
  SpecialPermission,
} from "@/features/settings/api";
import { createUsersColumns } from "@/features/settings/components/users-columns";
import { OperationalUserForm, PasswordForm } from "@/features/settings/settings-management-client";
import type { getMessages } from "@/lib/i18n/messages";

export type SettingsSearchParams = {
  create?: string;
  editing?: string;
  password?: string;
  role?: string;
  status?: string;
};

type SettingsMessages = ReturnType<typeof getMessages>["settings"];

const statusFilters = ["active", "inactive", "all"] as const;
const roleFilters = ["all", "admin", "staff", "coach"] as const;

function isStatusFilter(value: string | undefined): value is OperationalUserStatusFilter {
  return statusFilters.some((status) => status === value);
}

function isRoleFilter(value: string | undefined): value is OperationalUserRoleFilter {
  return roleFilters.some((role) => role === value);
}

export function UsersManagementPage({
  hasAnyUsers,
  messages,
  searchParams,
  specialPermissions,
  users,
}: {
  hasAnyUsers: boolean;
  messages: SettingsMessages;
  searchParams: SettingsSearchParams;
  specialPermissions: SpecialPermission[];
  users: OperationalUser[];
}) {
  const selectedStatus = isStatusFilter(searchParams.status) ? searchParams.status : "active";
  const selectedRole = isRoleFilter(searchParams.role) ? searchParams.role : "all";
  const createOpen = searchParams.create === "user";
  const editingId = Number(searchParams.editing);
  const passwordId = Number(searchParams.password);
  const editingUser = users.find((user) => user.id === editingId);
  const passwordUser = users.find((user) => user.id === passwordId);
  const isFilteredEmpty = users.length === 0 && hasAnyUsers;
  const columns = createUsersColumns({
    deactivateAction: deactivateOperationalUserAction,
    messages,
    reactivateAction: reactivateOperationalUserAction,
    selectedRole,
    selectedStatus,
  });
  const baseHref = `/settings?status=${selectedStatus}&role=${selectedRole}`;

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      <section className="mx-auto grid max-w-7xl gap-4">
        <div className="max-w-3xl">
          <p className="text-xs font-semibold uppercase text-primary">{messages.eyebrow}</p>
          <h1 className="mt-2 text-3xl font-semibold leading-tight">{messages.title}</h1>
          <p className="mt-3 text-sm leading-6 text-muted">{messages.description}</p>
        </div>

        <section className="rounded-lg border border-border bg-surface px-4 py-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Users aria-hidden className="h-4 w-4 text-primary" />
                <h2 className="text-base font-semibold">Usuarios operativos</h2>
              </div>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-muted">{messages.sectionDescription}</p>
            </div>
            <Button asChild className="gap-2" size="sm">
              <Link href={`/settings?status=${selectedStatus}&role=${selectedRole}&create=user`}>
                <Plus aria-hidden className="h-4 w-4" />
                {messages.createAction}
              </Link>
            </Button>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-md border border-border bg-background px-3 py-3">
            <span className="text-xs font-semibold text-muted">{messages.table.status}</span>
            <StatusFilterLinks messages={messages} selectedRole={selectedRole} selectedStatus={selectedStatus} />
            <span className="text-xs font-semibold text-muted md:ml-auto">{messages.table.roles}</span>
            <RoleFilterLinks messages={messages} selectedRole={selectedRole} selectedStatus={selectedStatus} />
          </div>
        </section>

        {createOpen ? (
          <InlinePanel title={messages.createTitle}>
            <OperationalUserForm
              action={createOperationalUserAction}
              cancelHref={baseHref}
              messages={messages}
              mode="create"
              specialPermissions={specialPermissions}
            />
          </InlinePanel>
        ) : null}

        {users.length > 0 ? (
          <DataTable
            columns={columns}
            data={users}
            emptyText={messages.emptyState}
            getRowId={(user) => String(user.id)}
            renderExpandedRow={(row) => {
              if (row.original.id === editingUser?.id) {
                return (
                  <InlinePanel title={messages.editTitle}>
                    <OperationalUserForm
                      action={updateOperationalUserAction}
                      cancelHref={baseHref}
                      messages={messages}
                      mode="edit"
                      specialPermissions={specialPermissions}
                      user={editingUser}
                    />
                  </InlinePanel>
                );
              }

              if (row.original.id === passwordUser?.id) {
                return (
                  <PasswordForm
                    action={changeOperationalUserPasswordAction}
                    cancelHref={baseHref}
                    messages={messages}
                    user={passwordUser}
                  />
                );
              }

              return undefined;
            }}
          />
        ) : isFilteredEmpty ? (
          <FilteredEmptyState messages={messages} />
        ) : (
          <TrueEmptyState messages={messages} selectedRole={selectedRole} selectedStatus={selectedStatus} />
        )}
      </section>
    </div>
  );
}

function StatusFilterLinks({
  messages,
  selectedRole,
  selectedStatus,
}: {
  messages: SettingsMessages;
  selectedRole: OperationalUserRoleFilter;
  selectedStatus: OperationalUserStatusFilter;
}) {
  return (
    <span className="inline-flex flex-wrap gap-2">
      {statusFilters.map((status) => (
        <Link
          className="inline-flex min-h-8 items-center rounded-full border border-border px-3 py-1 text-sm text-muted transition-colors hover:bg-surface-raised hover:text-foreground data-[active=true]:border-primary/70 data-[active=true]:bg-primary-soft data-[active=true]:font-semibold data-[active=true]:text-primary"
          data-active={selectedStatus === status}
          href={`/settings?status=${status}&role=${selectedRole}`}
          key={status}
        >
          {messages.filters.status[status]}
        </Link>
      ))}
    </span>
  );
}

function RoleFilterLinks({
  messages,
  selectedRole,
  selectedStatus,
}: {
  messages: SettingsMessages;
  selectedRole: OperationalUserRoleFilter;
  selectedStatus: OperationalUserStatusFilter;
}) {
  return (
    <span className="inline-flex flex-wrap gap-2">
      {roleFilters.map((role) => (
        <Link
          className="inline-flex min-h-8 items-center rounded-full border border-border px-3 py-1 text-sm text-muted transition-colors hover:bg-surface-raised hover:text-foreground data-[active=true]:border-primary/70 data-[active=true]:bg-primary-soft data-[active=true]:font-semibold data-[active=true]:text-primary"
          data-active={selectedRole === role}
          href={`/settings?status=${selectedStatus}&role=${role}`}
          key={role}
        >
          {messages.filters.roles[role]}
        </Link>
      ))}
    </span>
  );
}

function InlinePanel({ children, title }: { children: ReactNode; title: string }) {
  return (
    <section className="rounded-lg border border-primary/60 bg-background p-4">
      <h3 className="text-base font-semibold">{title}</h3>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function TrueEmptyState({
  messages,
  selectedRole,
  selectedStatus,
}: {
  messages: SettingsMessages;
  selectedRole: OperationalUserRoleFilter;
  selectedStatus: OperationalUserStatusFilter;
}) {
  return (
    <Link
      className="block rounded-lg border border-border bg-background px-4 py-5 transition-colors hover:border-primary/55 hover:bg-surface-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/45"
      href={`/settings?status=${selectedStatus}&role=${selectedRole}&create=user`}
    >
      <span className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-primary/45 bg-primary-soft text-primary">
        <Plus aria-hidden className="h-4 w-4" />
      </span>
      <h3 className="mt-4 text-sm font-semibold">{messages.trueEmpty.title}</h3>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">{messages.trueEmpty.description}</p>
      <span className="mt-4 inline-flex text-sm font-semibold text-primary">{messages.trueEmpty.action}</span>
    </Link>
  );
}

function FilteredEmptyState({ messages }: { messages: SettingsMessages }) {
  return (
    <div className="rounded-lg border border-border bg-background px-4 py-5">
      <div className="flex items-center gap-2">
        <ShieldAlert aria-hidden className="h-4 w-4 text-primary" />
        <h3 className="text-sm font-semibold">{messages.filteredEmpty.title}</h3>
      </div>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">{messages.filteredEmpty.description}</p>
      <Button asChild className="mt-4" size="sm" variant="outline">
        <Link href="/settings?status=all&role=all">{messages.filteredEmpty.action}</Link>
      </Button>
    </div>
  );
}
