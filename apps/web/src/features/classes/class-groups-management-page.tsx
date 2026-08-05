"use client";

import { AlertTriangle, Check, ChevronsUpDown, Layers3, Plus, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";

import { DataTable } from "@/components/organisms/data-table";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  createClassGroupAction,
  deactivateClassGroupAction,
  reactivateClassGroupAction,
  updateClassGroupAction,
} from "@/features/classes/actions";
import type { ClassGroup, ClassGroupsData, ClassGroupStatusFilter, ClassScheduleConflict } from "@/features/classes/api";
import { ClassGroupForm } from "@/features/classes/class-groups-management-client";
import { createClassGroupsColumns } from "@/features/classes/components/class-groups-columns";
import type { getMessages } from "@/lib/i18n/messages";
import { cn } from "@/lib/utils";

export type ClassesSearchParams = {
  create?: string;
  editing?: string;
  discipline?: string;
  status?: string;
  venue?: string;
};

type ClassGroupsMessages = ReturnType<typeof getMessages>["classGroups"];
type FilterOption = {
  label: string;
  value: string;
};

const statusFilters = ["active", "inactive", "all"] as const;

function isStatusFilter(value: string | undefined): value is ClassGroupStatusFilter {
  return statusFilters.some((status) => status === value);
}

function getScopedGroups(groups: ClassGroup[], selectedVenue: string, selectedDiscipline: string) {
  return groups.filter((group) => {
    const venueMatches = selectedVenue === "all" || String(group.venue) === selectedVenue;
    const disciplineMatches = selectedDiscipline === "all" || String(group.discipline) === selectedDiscipline;

    return venueMatches && disciplineMatches;
  });
}

function getRows(
  groups: ClassGroup[],
  selectedStatus: ClassGroupStatusFilter,
  selectedVenue: string,
  selectedDiscipline: string,
) {
  return getScopedGroups(groups, selectedVenue, selectedDiscipline).filter(
    (group) => selectedStatus === "all" || group.status === selectedStatus,
  );
}

export function ClassGroupsManagementPage({
  canOverrideConflicts,
  data,
  messages,
  searchParams,
}: {
  canOverrideConflicts: boolean;
  data: ClassGroupsData;
  messages: ClassGroupsMessages;
  searchParams: ClassesSearchParams;
}) {
  const selectedStatus = isStatusFilter(searchParams.status) ? searchParams.status : "active";
  const selectedVenue = searchParams.venue ?? "all";
  const selectedDiscipline = searchParams.discipline ?? "all";
  const createOpen = searchParams.create === "group";
  const editingId = Number(searchParams.editing);
  const editingGroup = data.groups.find((group) => group.id === editingId);
  const scopedGroups = getScopedGroups(data.groups, selectedVenue, selectedDiscipline);
  const rows = getRows(data.groups, selectedStatus, selectedVenue, selectedDiscipline);
  const hasInlineFormOpen = createOpen || Boolean(editingGroup);
  const isFilteredEmpty = rows.length === 0 && scopedGroups.length > 0;
  const columns = createClassGroupsColumns({
    deactivateAction: deactivateClassGroupAction,
    messages,
    reactivateAction: reactivateClassGroupAction,
    selectedDiscipline,
    selectedStatus,
    selectedVenue,
  });
  const baseHref = `/classes?status=${selectedStatus}&venue=${selectedVenue}&discipline=${selectedDiscipline}`;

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
                <Layers3 aria-hidden className="h-4 w-4 text-primary" />
                <h2 className="text-base font-semibold">{messages.sectionTitle}</h2>
              </div>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-muted">{messages.sectionDescription}</p>
            </div>
            <Button asChild className="gap-2" size="sm">
              <Link href={`${baseHref}&create=group`}>
                <Plus aria-hidden className="h-4 w-4" />
                {messages.createAction}
              </Link>
            </Button>
          </div>

          <FilterSelects
            disciplines={data.disciplines}
            messages={messages}
            selectedDiscipline={selectedDiscipline}
            selectedStatus={selectedStatus}
            selectedVenue={selectedVenue}
            venues={data.venues}
          />
        </section>

        {createOpen ? (
          <InlinePanel title={messages.createTitle}>
            <ClassGroupForm
              action={createClassGroupAction}
              canOverrideConflicts={canOverrideConflicts}
              cancelHref={baseHref}
              messages={messages}
              mode="create"
              options={data}
            />
          </InlinePanel>
        ) : null}

        {rows.some((group) => group.schedules.some((schedule) => schedule.conflict_override)) ? (
          <ConflictPanel conflicts={rows.flatMap((group) => group.schedules.flatMap((schedule) => schedule.conflict_snapshot))} messages={messages} />
        ) : null}

        {rows.length > 0 ? (
          <DataTable
            columns={columns}
            data={rows}
            emptyText={messages.emptyState}
            getRowId={(group) => String(group.id)}
            renderExpandedRow={(row) => {
              if (row.original.id !== editingGroup?.id) {
                return undefined;
              }

              return (
                <InlinePanel title={messages.editTitle}>
                  <ClassGroupForm
                    action={updateClassGroupAction}
                    canOverrideConflicts={canOverrideConflicts}
                    cancelHref={baseHref}
                    group={editingGroup}
                    messages={messages}
                    mode="edit"
                    options={data}
                  />
                </InlinePanel>
              );
            }}
          />
        ) : hasInlineFormOpen ? null : isFilteredEmpty ? (
          <FilteredEmptyState messages={messages} />
        ) : (
          <TrueEmptyState
            messages={messages}
            selectedDiscipline={selectedDiscipline}
            selectedStatus={selectedStatus}
            selectedVenue={selectedVenue}
          />
        )}
      </section>
    </div>
  );
}

function FilterSelects({
  disciplines,
  messages,
  selectedDiscipline,
  selectedStatus,
  selectedVenue,
  venues,
}: {
  disciplines: ClassGroupsData["disciplines"];
  messages: ClassGroupsMessages;
  selectedDiscipline: string;
  selectedStatus: ClassGroupStatusFilter;
  selectedVenue: string;
  venues: ClassGroupsData["venues"];
}) {
  const router = useRouter();
  const updateFilters = (nextFilters: Partial<{ discipline: string; status: string; venue: string }>) => {
    const params = new URLSearchParams({
      discipline: nextFilters.discipline ?? selectedDiscipline,
      status: nextFilters.status ?? selectedStatus,
      venue: nextFilters.venue ?? selectedVenue,
    });

    router.push(`/classes?${params.toString()}`);
  };

  return (
    <div className="mt-4 grid gap-3 rounded-md border border-border bg-background px-3 py-3 sm:grid-cols-2 lg:grid-cols-3">
      <FilterSelect label={messages.table.status}>
        <ComboboxFilter
          emptyText={messages.filters.empty}
          onValueChange={(value) => updateFilters({ status: value })}
          options={statusFilters.map((status) => ({
            label: messages.filters.status[status],
            value: status,
          }))}
          value={selectedStatus}
        />
      </FilterSelect>
      <FilterSelect label={messages.table.venue}>
        <ComboboxFilter
          emptyText={messages.filters.empty}
          onValueChange={(value) => updateFilters({ venue: value })}
          options={[
            { label: messages.filters.venues.all, value: "all" },
            ...venues.map((venue) => ({ label: venue.name, value: String(venue.id) })),
          ]}
          value={selectedVenue}
        />
      </FilterSelect>
      <FilterSelect label={messages.fields.discipline}>
        <ComboboxFilter
          emptyText={messages.filters.empty}
          onValueChange={(value) => updateFilters({ discipline: value })}
          options={[
            { label: messages.filters.disciplines.all, value: "all" },
            ...disciplines.map((discipline) => ({ label: discipline.name, value: String(discipline.id) })),
          ]}
          value={selectedDiscipline}
        />
      </FilterSelect>
    </div>
  );
}

function FilterSelect({ children, label }: { children: ReactNode; label: string }) {
  return (
    <label className="grid gap-1 text-xs font-semibold text-muted">
      {label}
      {children}
    </label>
  );
}

function ComboboxFilter({
  emptyText,
  onValueChange,
  options,
  value,
}: {
  emptyText: string;
  onValueChange: (value: string) => void;
  options: FilterOption[];
  value: string;
}) {
  const [open, setOpen] = useState(false);
  const selectedOption = options.find((option) => option.value === value) ?? options[0];

  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger asChild>
        <Button
          aria-expanded={open}
          className="h-10 w-full justify-between gap-2 border-border bg-surface-raised text-left font-medium text-foreground hover:bg-surface-soft"
          role="combobox"
          variant="outline"
        >
          <span className="truncate">{selectedOption.label}</span>
          <ChevronsUpDown aria-hidden className="h-4 w-4 shrink-0 text-muted" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] border-border bg-surface p-0 text-foreground">
        <Command>
          <CommandInput placeholder={selectedOption.label} />
          <CommandList>
            <CommandEmpty>{emptyText}</CommandEmpty>
            <CommandGroup>
              {options.map((option) => (
                <CommandItem
                  key={option.value}
                  onSelect={() => {
                    onValueChange(option.value);
                    setOpen(false);
                  }}
                  value={`${option.label} ${option.value}`}
                >
                  <Check className={cn("h-4 w-4", option.value === value ? "opacity-100" : "opacity-0")} />
                  <span>{option.label}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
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

function ConflictPanel({ conflicts, messages }: { conflicts: ClassScheduleConflict[]; messages: ClassGroupsMessages }) {
  if (conflicts.length === 0) {
    return null;
  }

  return (
    <section className="rounded-lg border border-warning/45 bg-surface px-4 py-4">
      <div className="flex items-center gap-2">
        <AlertTriangle aria-hidden className="h-4 w-4 text-warning" />
        <h3 className="text-sm font-semibold">{messages.conflicts.savedTitle}</h3>
      </div>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">{messages.conflicts.savedDescription}</p>
    </section>
  );
}

function TrueEmptyState({
  messages,
  selectedDiscipline,
  selectedStatus,
  selectedVenue,
}: {
  messages: ClassGroupsMessages;
  selectedDiscipline: string;
  selectedStatus: ClassGroupStatusFilter;
  selectedVenue: string;
}) {
  return (
    <Link
      className="block rounded-lg border border-border bg-background px-4 py-5 transition-colors hover:border-primary/55 hover:bg-surface-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/45"
      href={`/classes?status=${selectedStatus}&venue=${selectedVenue}&discipline=${selectedDiscipline}&create=group`}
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

function FilteredEmptyState({ messages }: { messages: ClassGroupsMessages }) {
  return (
    <div className="rounded-lg border border-border bg-background px-4 py-5">
      <div className="flex items-center gap-2">
        <ShieldAlert aria-hidden className="h-4 w-4 text-primary" />
        <h3 className="text-sm font-semibold">{messages.filteredEmpty.title}</h3>
      </div>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">{messages.filteredEmpty.description}</p>
      <Button asChild className="mt-4" size="sm" variant="outline">
        <Link href="/classes?status=all&venue=all&discipline=all">{messages.filteredEmpty.action}</Link>
      </Button>
    </div>
  );
}
