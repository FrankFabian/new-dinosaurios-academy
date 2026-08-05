"use client";

import { Plus, UsersRound } from "lucide-react";
import Link from "next/link";
import { type ReactNode } from "react";

import { DataTable } from "@/components/organisms/data-table";
import { Button } from "@/components/ui/button";
import {
  createStudentAction,
  deactivateStudentAction,
  reactivateStudentAction,
  updateStudentAction,
} from "@/features/students/actions";
import type { Student, StudentsData, StudentStatus } from "@/features/students/api";
import { StudentForm } from "@/features/students/students-management-client";
import { createStudentsColumns } from "@/features/students/components/students-columns";
import type { getMessages } from "@/lib/i18n/messages";

export type StudentsSearchParams = {
  create?: string;
  editing?: string;
  status?: string;
};

type StudentMessages = ReturnType<typeof getMessages>["students"];
const statusFilters = ["active", "inactive", "suspended", "all"] as const;
type StatusFilter = (typeof statusFilters)[number];

function isStatusFilter(value: string | undefined): value is StatusFilter {
  return statusFilters.some((status) => status === value);
}

function getRows(students: Student[], selectedStatus: StatusFilter) {
  return students.filter((student) => selectedStatus === "all" || student.status === selectedStatus);
}

export function StudentsManagementPage({
  data,
  messages,
  searchParams,
}: {
  data: StudentsData;
  messages: StudentMessages;
  searchParams: StudentsSearchParams;
}) {
  const selectedStatus = isStatusFilter(searchParams.status) ? searchParams.status : "active";
  const createOpen = searchParams.create === "student";
  const editingId = Number(searchParams.editing);
  const editingStudent = data.students.find((student) => student.id === editingId);
  const rows = getRows(data.students, selectedStatus);
  const isFilteredEmpty = rows.length === 0 && data.students.length > 0;
  const baseHref = `/students?status=${selectedStatus}`;
  const columns = createStudentsColumns({
    deactivateAction: deactivateStudentAction,
    messages,
    reactivateAction: reactivateStudentAction,
    selectedStatus,
  });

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
                <UsersRound aria-hidden className="h-4 w-4 text-primary" />
                <h2 className="text-base font-semibold">{messages.sectionTitle}</h2>
              </div>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-muted">{messages.sectionDescription}</p>
            </div>
            <Button asChild className="gap-2" size="sm">
              <Link href={`${baseHref}&create=student`}>
                <Plus aria-hidden className="h-4 w-4" />
                {messages.createAction}
              </Link>
            </Button>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-md border border-border bg-background px-3 py-3">
            <span className="text-xs font-semibold text-muted">{messages.table.status}</span>
            {statusFilters.map((status) => (
              <Link
                className="inline-flex min-h-8 items-center rounded-full border border-border px-3 py-1 text-sm text-muted transition-colors hover:bg-surface-raised hover:text-foreground data-[active=true]:border-primary/70 data-[active=true]:bg-primary-soft data-[active=true]:font-semibold data-[active=true]:text-primary"
                data-active={selectedStatus === status}
                href={`/students?status=${status}`}
                key={status}
              >
                {messages.filters.status[status]}
              </Link>
            ))}
          </div>
        </section>

        {createOpen ? (
          <InlinePanel title={messages.createTitle}>
            <StudentForm action={createStudentAction} cancelHref={baseHref} messages={messages} mode="create" />
          </InlinePanel>
        ) : null}

        {rows.length > 0 ? (
          <DataTable
            columns={columns}
            data={rows}
            emptyText={messages.emptyState}
            getRowClassName={(row) => (row.original.status === "inactive" ? "bg-background text-muted" : undefined)}
            getRowId={(student) => String(student.id)}
            renderExpandedRow={(row) => {
              if (row.original.id !== editingStudent?.id) {
                return undefined;
              }

              return (
                <InlinePanel title={messages.editTitle}>
                  <StudentForm
                    action={updateStudentAction}
                    cancelHref={baseHref}
                    messages={messages}
                    mode="edit"
                    student={editingStudent}
                  />
                </InlinePanel>
              );
            }}
          />
        ) : createOpen || editingStudent ? null : isFilteredEmpty ? (
          <FilteredEmptyState messages={messages} />
        ) : (
          <TrueEmptyState messages={messages} selectedStatus={selectedStatus} />
        )}
      </section>
    </div>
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

function TrueEmptyState({ messages, selectedStatus }: { messages: StudentMessages; selectedStatus: StatusFilter }) {
  return (
    <Link
      className="block rounded-lg border border-border bg-background px-4 py-5 transition-colors hover:border-primary/55 hover:bg-surface-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/45"
      href={`/students?status=${selectedStatus}&create=student`}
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

function FilteredEmptyState({ messages }: { messages: StudentMessages }) {
  return (
    <div className="rounded-lg border border-border bg-background px-4 py-5">
      <h3 className="text-sm font-semibold">{messages.filteredEmpty.title}</h3>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">{messages.filteredEmpty.description}</p>
      <Button asChild className="mt-4" size="sm" variant="outline">
        <Link href="/students?status=all">{messages.filteredEmpty.action}</Link>
      </Button>
    </div>
  );
}

