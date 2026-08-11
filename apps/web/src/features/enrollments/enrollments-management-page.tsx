"use client";

import { BadgePercent, CircleDollarSign, GraduationCap, Plus, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode } from "react";

import { DataTable } from "@/components/organisms/data-table";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  createEnrollmentAction,
  createPriceRuleAction,
  createScholarshipAction,
  deactivatePriceRuleAction,
  endEnrollmentAction,
  revokeScholarshipAction,
} from "@/features/enrollments/actions";
import type {
  EnrollmentStatusFilter,
  EnrollmentsData,
  PriceRuleStatusFilter,
  ScholarshipStatusFilter,
} from "@/features/enrollments/api";
import {
  createEnrollmentsColumns,
  createPriceRulesColumns,
  createScholarshipsColumns,
} from "@/features/enrollments/components/enrollments-columns";
import {
  EnrollmentForm,
  PriceRuleForm,
  ScholarshipForm,
} from "@/features/enrollments/enrollments-management-client";
import type { getMessages } from "@/lib/i18n/messages";

export type EnrollmentsSection = "enrollments" | "priceRules" | "scholarships";
export type EnrollmentsSearchParams = {
  category?: string;
  create?: string;
  discipline?: string;
  scholarship?: string;
  section?: string;
  status?: string;
  venue?: string;
};

type EnrollmentsMessages = ReturnType<typeof getMessages>["enrollments"];
type FilterOption = {
  label: string;
  value: string;
};
type EnrollmentRow = EnrollmentsData["enrollments"][number];
type PriceRuleRow = EnrollmentsData["priceRules"][number];
type ScholarshipFilter = "all" | "with" | "without";

export const sectionFilters: EnrollmentsSection[] = ["enrollments", "priceRules", "scholarships"];

const enrollmentStatusFilters = ["active", "ended", "all"] as const;
const priceRuleStatusFilters = ["active", "inactive", "all"] as const;
const scholarshipStatusFilters = ["active", "revoked", "all"] as const;
const scholarshipFilters = ["all", "with", "without"] as const;

function isSection(value: string | undefined): value is EnrollmentsSection {
  return sectionFilters.some((section) => section === value);
}

function isEnrollmentStatus(value: string | undefined): value is EnrollmentStatusFilter {
  return enrollmentStatusFilters.some((status) => status === value);
}

function isPriceRuleStatus(value: string | undefined): value is PriceRuleStatusFilter {
  return priceRuleStatusFilters.some((status) => status === value);
}

function isScholarshipStatus(value: string | undefined): value is ScholarshipStatusFilter {
  return scholarshipStatusFilters.some((status) => status === value);
}

function isScholarshipFilter(value: string | undefined): value is ScholarshipFilter {
  return scholarshipFilters.some((filter) => filter === value);
}

function getStatusFilterLabel(messages: EnrollmentsMessages, section: EnrollmentsSection, status: string) {
  if (section === "priceRules") {
    return messages.filters.priceRules[status as PriceRuleStatusFilter];
  }

  if (section === "scholarships") {
    return messages.filters.scholarships[status as ScholarshipStatusFilter];
  }

  return messages.filters.enrollments[status as EnrollmentStatusFilter];
}

function getEnrollmentScholarshipState(enrollment: EnrollmentRow, scholarships: EnrollmentsData["scholarships"]) {
  return scholarships.some(
    (scholarship) =>
      scholarship.status === "active" &&
      (scholarship.enrollment === enrollment.id || (scholarship.enrollment === null && scholarship.student === enrollment.student)),
  );
}

function buildEnrollmentsHref({
  category,
  discipline,
  scholarship,
  section,
  status,
  venue,
}: {
  category: string;
  discipline: string;
  scholarship: ScholarshipFilter;
  section: EnrollmentsSection;
  status: string;
  venue: string;
}) {
  const params = new URLSearchParams({
    section,
    status,
  });

  if (venue !== "all") {
    params.set("venue", venue);
  }

  if (discipline !== "all") {
    params.set("discipline", discipline);
  }

  if (category !== "all") {
    params.set("category", category);
  }

  if (scholarship !== "all") {
    params.set("scholarship", scholarship);
  }

  return `/enrollments?${params.toString()}`;
}

function getEnrollmentRows(
  enrollments: EnrollmentRow[],
  classGroups: EnrollmentsData["classGroups"],
  scholarships: EnrollmentsData["scholarships"],
  selectedStatus: EnrollmentStatusFilter,
  selectedVenue: string,
  selectedDiscipline: string,
  selectedCategory: string,
  selectedScholarship: ScholarshipFilter,
) {
  const classGroupById = new Map(classGroups.map((group) => [group.id, group]));

  return enrollments.filter((enrollment) => {
    const classGroup = classGroupById.get(enrollment.class_group);
    const statusMatches = selectedStatus === "all" || enrollment.status === selectedStatus;
    const venueMatches = selectedVenue === "all" || String(classGroup?.venue) === selectedVenue;
    const disciplineMatches = selectedDiscipline === "all" || String(classGroup?.discipline) === selectedDiscipline;
    const categoryMatches = selectedCategory === "all" || String(enrollment.effective_category) === selectedCategory;
    const hasScholarship = getEnrollmentScholarshipState(enrollment, scholarships);
    const scholarshipMatches =
      selectedScholarship === "all" || (selectedScholarship === "with" ? hasScholarship : !hasScholarship);

    return statusMatches && venueMatches && disciplineMatches && categoryMatches && scholarshipMatches;
  });
}

function getPriceRuleRows(
  rules: PriceRuleRow[],
  selectedStatus: PriceRuleStatusFilter,
  selectedVenue: string,
  selectedDiscipline: string,
  selectedCategory: string,
) {
  return rules.filter((rule) => {
    const statusMatches = selectedStatus === "all" || rule.status === selectedStatus;
    const venueMatches = selectedVenue === "all" || String(rule.venue) === selectedVenue;
    const disciplineMatches = selectedDiscipline === "all" || String(rule.discipline) === selectedDiscipline;
    const categoryMatches = selectedCategory === "all" || String(rule.category) === selectedCategory;

    return statusMatches && venueMatches && disciplineMatches && categoryMatches;
  });
}

export function EnrollmentsManagementPage({
  canManageScholarships,
  data,
  messages,
  searchParams,
}: {
  canManageScholarships: boolean;
  data: EnrollmentsData;
  messages: EnrollmentsMessages;
  searchParams: EnrollmentsSearchParams;
}) {
  const section = isSection(searchParams.section) ? searchParams.section : "enrollments";
  const selectedVenue = searchParams.venue ?? "all";
  const selectedDiscipline = searchParams.discipline ?? "all";
  const selectedCategory = searchParams.category ?? "all";
  const selectedScholarship = isScholarshipFilter(searchParams.scholarship) ? searchParams.scholarship : "all";
  const selectedStatus =
    section === "priceRules"
      ? isPriceRuleStatus(searchParams.status)
        ? searchParams.status
        : "active"
      : section === "scholarships"
        ? isScholarshipStatus(searchParams.status)
          ? searchParams.status
          : "active"
        : isEnrollmentStatus(searchParams.status)
          ? searchParams.status
          : "active";
  const createOpen = searchParams.create === section;
  const baseHref = buildEnrollmentsHref({
    category: selectedCategory,
    discipline: selectedDiscipline,
    scholarship: selectedScholarship,
    section,
    status: selectedStatus,
    venue: selectedVenue,
  });
  const clearFiltersHref = buildEnrollmentsHref({
    category: "all",
    discipline: "all",
    scholarship: "all",
    section,
    status: "all",
    venue: "all",
  });
  const enrollmentRows = getEnrollmentRows(
    data.enrollments,
    data.classGroups,
    data.scholarships,
    selectedStatus as EnrollmentStatusFilter,
    selectedVenue,
    selectedDiscipline,
    selectedCategory,
    selectedScholarship,
  );
  const priceRuleRows = getPriceRuleRows(
    data.priceRules,
    selectedStatus as PriceRuleStatusFilter,
    selectedVenue,
    selectedDiscipline,
    selectedCategory,
  );
  const scholarshipRows = data.scholarships.filter((scholarship) => selectedStatus === "all" || scholarship.status === selectedStatus);
  const activeRows = section === "priceRules" ? priceRuleRows : section === "scholarships" ? scholarshipRows : enrollmentRows;
  const isFilteredEmpty =
    activeRows.length === 0 &&
    (section === "priceRules" ? data.priceRules.length > 0 : section === "scholarships" ? data.scholarships.length > 0 : data.enrollments.length > 0);
  const columns = {
    enrollments: createEnrollmentsColumns({ endAction: endEnrollmentAction, messages }),
    priceRules: createPriceRulesColumns({ deactivateAction: deactivatePriceRuleAction, messages }),
    scholarships: createScholarshipsColumns({ enrollments: data.enrollments, messages, revokeAction: revokeScholarshipAction, students: data.students }),
  };
  const Icon = section === "priceRules" ? CircleDollarSign : section === "scholarships" ? BadgePercent : GraduationCap;

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      <section className="mx-auto grid max-w-7xl gap-4">
        <div className="max-w-3xl">
          <p className="text-xs font-semibold uppercase text-primary">{messages.eyebrow}</p>
          <h1 className="mt-2 text-3xl font-semibold leading-tight">{messages.title}</h1>
          <p className="mt-3 text-sm leading-6 text-muted">{messages.description}</p>
        </div>

        <section className="overflow-hidden rounded-lg border border-border bg-surface">
          <div className="flex flex-wrap items-start justify-between gap-4 px-4 py-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Icon aria-hidden className="h-4 w-4 text-primary" />
                <h2 className="text-base font-semibold">{messages.sections[section].title}</h2>
              </div>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-muted">{messages.sections[section].description}</p>
            </div>
            {(section !== "scholarships" || canManageScholarships) && (
              <Button asChild className="gap-2" size="sm">
                <Link href={`${baseHref}&create=${section}`}>
                  <Plus aria-hidden className="h-4 w-4" />
                  {messages.sections[section].createAction}
                </Link>
              </Button>
            )}
          </div>

          <nav className="subnav grid border-y border-border bg-background sm:grid-cols-3" aria-label={messages.filterLabels.sections}>
            {sectionFilters.map((nextSection) => (
              <Link
                className="inline-flex min-h-11 items-center justify-center border-b border-border px-4 py-2 text-sm font-semibold text-muted transition-colors hover:bg-surface-raised hover:text-foreground data-[active=true]:bg-primary-soft data-[active=true]:text-primary sm:border-b-0 sm:border-r sm:last:border-r-0"
                data-active={section === nextSection}
                href={`/enrollments?section=${nextSection}&status=active`}
                key={nextSection}
              >
                {messages.sections[nextSection].tab}
              </Link>
            ))}
          </nav>

          <FilterSelects
            categories={data.categories}
            disciplines={data.disciplines}
            messages={messages}
            section={section}
            selectedCategory={selectedCategory}
            selectedDiscipline={selectedDiscipline}
            selectedScholarship={selectedScholarship}
            selectedStatus={selectedStatus}
            selectedVenue={selectedVenue}
            venues={data.venues}
          />
        </section>

        {createOpen ? (
          <InlinePanel title={messages.sections[section].createTitle}>
            {section === "priceRules" ? (
              <PriceRuleForm
                action={createPriceRuleAction}
                cancelHref={baseHref}
                categories={data.categories}
                disciplines={data.disciplines}
                messages={messages}
                options={data}
              />
            ) : section === "scholarships" ? (
              canManageScholarships ? (
                <ScholarshipForm
                  action={createScholarshipAction}
                  cancelHref={baseHref}
                  enrollments={data.enrollments}
                  messages={messages}
                  students={data.students}
                />
              ) : (
                <PermissionPanel messages={messages} />
              )
            ) : (
              <EnrollmentForm
                action={createEnrollmentAction}
                cancelHref={baseHref}
                classGroups={data.classGroups}
                messages={messages}
                students={data.students}
              />
            )}
          </InlinePanel>
        ) : null}

        {section === "scholarships" && !canManageScholarships ? (
          <PermissionPanel messages={messages} />
        ) : activeRows.length > 0 ? (
          section === "priceRules" ? (
            <DataTable columns={columns.priceRules} data={priceRuleRows} emptyText={messages.emptyState} getRowId={(row) => String(row.id)} />
          ) : section === "scholarships" ? (
            <DataTable columns={columns.scholarships} data={scholarshipRows} emptyText={messages.emptyState} getRowId={(row) => String(row.id)} />
          ) : (
            <DataTable columns={columns.enrollments} data={enrollmentRows} emptyText={messages.emptyState} getRowId={(row) => String(row.id)} />
          )
        ) : createOpen ? null : isFilteredEmpty ? (
          <FilteredEmptyState clearHref={clearFiltersHref} messages={messages} />
        ) : (
          <TrueEmptyState baseHref={baseHref} messages={messages} section={section} />
        )}
      </section>
    </div>
  );
}

function FilterSelects({
  categories,
  disciplines,
  messages,
  section,
  selectedCategory,
  selectedDiscipline,
  selectedScholarship,
  selectedStatus,
  selectedVenue,
  venues,
}: {
  categories: EnrollmentsData["categories"];
  disciplines: EnrollmentsData["disciplines"];
  messages: EnrollmentsMessages;
  section: EnrollmentsSection;
  selectedCategory: string;
  selectedDiscipline: string;
  selectedScholarship: ScholarshipFilter;
  selectedStatus: string;
  selectedVenue: string;
  venues: EnrollmentsData["venues"];
}) {
  const router = useRouter();
  const statusOptions =
    section === "priceRules"
      ? priceRuleStatusFilters.map((status) => ({ label: messages.filters.priceRules[status], value: status }))
      : section === "scholarships"
        ? scholarshipStatusFilters.map((status) => ({ label: messages.filters.scholarships[status], value: status }))
        : enrollmentStatusFilters.map((status) => ({ label: messages.filters.enrollments[status], value: status }));
  const updateFilters = (
    nextFilters: Partial<{
      category: string;
      discipline: string;
      scholarship: ScholarshipFilter;
      status: string;
      venue: string;
    }>,
  ) => {
    router.push(
      buildEnrollmentsHref({
        category: nextFilters.category ?? selectedCategory,
        discipline: nextFilters.discipline ?? selectedDiscipline,
        scholarship: nextFilters.scholarship ?? selectedScholarship,
        section,
        status: nextFilters.status ?? selectedStatus,
        venue: nextFilters.venue ?? selectedVenue,
      }),
    );
  };
  const showScopeFilters = section !== "scholarships";
  const clearHref = buildEnrollmentsHref({
    category: "all",
    discipline: "all",
    scholarship: "all",
    section,
    status: "all",
    venue: "all",
  });

  return (
    <div className="filter-band grid gap-3 bg-surface px-3 py-3 lg:grid-cols-[1fr_auto] lg:items-end">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <FilterSelect
          label={messages.filterLabels.status}
          onValueChange={(value) => updateFilters({ status: value })}
          options={statusOptions}
          value={selectedStatus}
        />
        {showScopeFilters ? (
          <>
            <FilterSelect
              label={messages.fields.venue}
              onValueChange={(value) => updateFilters({ venue: value })}
              options={[
                { label: messages.filters.venues.all, value: "all" },
                ...venues.map((venue) => ({ label: venue.name, value: String(venue.id) })),
              ]}
              value={selectedVenue}
            />
            <FilterSelect
              label={messages.fields.discipline}
              onValueChange={(value) => updateFilters({ discipline: value })}
              options={[
                { label: messages.filters.disciplines.all, value: "all" },
                ...disciplines.map((discipline) => ({ label: discipline.name, value: String(discipline.id) })),
              ]}
              value={selectedDiscipline}
            />
            <FilterSelect
              label={messages.fields.category}
              onValueChange={(value) => updateFilters({ category: value })}
              options={[
                { label: messages.filters.categories.all, value: "all" },
                ...categories.map((category) => ({ label: category.name, value: String(category.id) })),
              ]}
              value={selectedCategory}
            />
          </>
        ) : null}
        {section === "enrollments" ? (
          <FilterSelect
            label={messages.filterLabels.scholarship}
            onValueChange={(value) => updateFilters({ scholarship: value as ScholarshipFilter })}
            options={scholarshipFilters.map((filter) => ({ label: messages.filters.scholarship[filter], value: filter }))}
            value={selectedScholarship}
          />
        ) : null}
      </div>
      <Button asChild className="justify-self-start lg:justify-self-end" size="sm" variant="outline">
        <Link href={clearHref}>{messages.filteredEmpty.action}</Link>
      </Button>
    </div>
  );
}

function FilterSelect({
  label,
  onValueChange,
  options,
  value,
}: {
  label: string;
  onValueChange: (value: string) => void;
  options: FilterOption[];
  value: string;
}) {
  return (
    <label className="grid gap-1 text-xs font-semibold uppercase text-muted">
      {label}
      <Select onValueChange={onValueChange} value={value}>
        <SelectTrigger className="h-9 w-full border-border bg-surface-raised text-foreground">
          <SelectValue />
        </SelectTrigger>
        <SelectContent align="start" className="border-border bg-surface text-foreground">
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </label>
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

function PermissionPanel({ messages }: { messages: EnrollmentsMessages }) {
  return (
    <section className="rounded-lg border border-border bg-background px-4 py-5">
      <div className="flex items-center gap-2">
        <ShieldAlert aria-hidden className="h-4 w-4 text-primary" />
        <h3 className="text-sm font-semibold">{messages.scholarships.permissionDenied.title}</h3>
      </div>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">{messages.scholarships.permissionDenied.description}</p>
    </section>
  );
}

function TrueEmptyState({
  baseHref,
  messages,
  section,
}: {
  baseHref: string;
  messages: EnrollmentsMessages;
  section: EnrollmentsSection;
}) {
  return (
    <Link
      className="block rounded-lg border border-border bg-background px-4 py-5 transition-colors hover:border-primary/55 hover:bg-surface-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/45"
      href={`${baseHref}&create=${section}`}
    >
      <span className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-primary/45 bg-primary-soft text-primary">
        <Plus aria-hidden className="h-4 w-4" />
      </span>
      <h3 className="mt-4 text-sm font-semibold">{messages.trueEmpty[section].title}</h3>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">{messages.trueEmpty[section].description}</p>
      <span className="mt-4 inline-flex text-sm font-semibold text-primary">{messages.sections[section].createAction}</span>
    </Link>
  );
}

function FilteredEmptyState({ clearHref, messages }: { clearHref: string; messages: EnrollmentsMessages }) {
  return (
    <div className="rounded-lg border border-border bg-background px-4 py-5">
      <h3 className="text-sm font-semibold">{messages.filteredEmpty.title}</h3>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">{messages.filteredEmpty.description}</p>
      <Button asChild className="mt-4" size="sm" variant="outline">
        <Link href={clearHref}>{messages.filteredEmpty.action}</Link>
      </Button>
    </div>
  );
}
