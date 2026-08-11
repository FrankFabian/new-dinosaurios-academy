"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { MoreHorizontal, Power } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Enrollment, PriceRule, Scholarship, StudentOption } from "@/features/enrollments/api";
import type { getMessages } from "@/lib/i18n/messages";

type EnrollmentsMessages = ReturnType<typeof getMessages>["enrollments"];
type RowAction = (formData: FormData) => void | Promise<void>;
type WeeklyFrequency = 1 | 2 | 3 | 4 | 5 | 6 | 7;

function money(value: string, currency = "PEN") {
  return `${currency === "PEN" ? "S/" : currency} ${Number(value).toFixed(2)}`;
}

function StatusBadge({ children, muted }: { children: string; muted?: boolean }) {
  return <Badge className={muted ? "border-border bg-surface-raised text-muted" : undefined}>{children}</Badge>;
}

function isWeeklyFrequency(value: number): value is WeeklyFrequency {
  return Number.isInteger(value) && value >= 1 && value <= 7;
}

function weeklyFrequencyLabel(messages: EnrollmentsMessages, frequency: number) {
  return isWeeklyFrequency(frequency) ? messages.priceRules.frequencyLabels[frequency] : String(frequency);
}

function ActionMenu({
  action,
  id,
  label,
  toastError,
  toastSuccess,
}: {
  action: RowAction;
  id: number;
  label: string;
  toastError: string;
  toastSuccess: string;
}) {
  const router = useRouter();
  const mutation = useMutation({
    mutationFn: async () => {
      const formData = new FormData();
      formData.set("id", String(id));
      await action(formData);
    },
    onError: () => toast.error(toastError),
    onSuccess: () => {
      toast.success(toastSuccess);
      router.refresh();
    },
  });

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button aria-label={label} size="icon" variant="ghost">
          <MoreHorizontal aria-hidden className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem asChild>
          <button disabled={mutation.isPending} onClick={() => mutation.mutate()} type="button">
            <Power aria-hidden className="h-4 w-4" />
            {label}
          </button>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function createEnrollmentsColumns({
  endAction,
  messages,
}: {
  endAction: RowAction;
  messages: EnrollmentsMessages;
}): ColumnDef<Enrollment>[] {
  return [
    {
      accessorKey: "student_name",
      header: messages.table.student,
      size: 180,
      cell: ({ row }) => (
        <span className="font-medium">{row.original.student_name}</span>
      ),
    },
    {
      accessorKey: "class_group_name",
      header: messages.table.group,
      size: 280,
      cell: ({ row }) => <span className="text-sm text-muted">{row.original.class_group_name}</span>,
    },
    {
      accessorKey: "category_name",
      header: messages.table.category,
      size: 110,
    },
    {
      accessorKey: "starts_on",
      header: messages.table.period,
      size: 130,
      cell: ({ row }) => (
        <span className="text-sm text-muted">
          {row.original.starts_on}
          {row.original.ends_on ? ` - ${row.original.ends_on}` : ""}
        </span>
      ),
    },
    {
      accessorKey: "final_monthly_price_snapshot",
      header: messages.table.price,
      size: 120,
      cell: ({ row }) => (
        <div className="text-right tabular-nums">
          <div className="font-medium">{money(row.original.final_monthly_price_snapshot, row.original.currency)}</div>
          <div className="mt-1 text-xs text-muted">{money(row.original.base_monthly_price_snapshot, row.original.currency)}</div>
        </div>
      ),
    },
    {
      accessorKey: "status",
      header: messages.table.status,
      size: 100,
      cell: ({ row }) => <StatusBadge muted={row.original.status !== "active"}>{messages.status[row.original.status]}</StatusBadge>,
    },
    {
      id: "actions",
      enableSorting: false,
      header: messages.table.actions,
      cell: ({ row }) =>
        row.original.status === "active" ? (
          <ActionMenu
            action={endAction}
            id={row.original.id}
            label={messages.endAction}
            toastError={messages.toasts.error}
            toastSuccess={messages.toasts.endSuccess}
          />
        ) : null,
    },
  ];
}

export function createPriceRulesColumns({
  deactivateAction,
  messages,
}: {
  deactivateAction: RowAction;
  messages: EnrollmentsMessages;
}): ColumnDef<PriceRule>[] {
  return [
    {
      accessorKey: "venue_name",
      header: messages.priceRules.table.scope,
      cell: ({ row }) => (
        <div>
          <div className="font-medium">{row.original.venue_name}</div>
          <div className="mt-1 text-xs text-muted">
            {row.original.discipline_name} - {row.original.category_name} - {messages.genderModes[row.original.gender_mode]} -{" "}
            {weeklyFrequencyLabel(messages, row.original.weekly_frequency)}
          </div>
        </div>
      ),
    },
    {
      accessorKey: "amount",
      header: messages.priceRules.table.amount,
      cell: ({ row }) => <span className="font-medium">{money(row.original.amount, row.original.currency)}</span>,
    },
    {
      accessorKey: "starts_on",
      header: messages.table.period,
      cell: ({ row }) => (
        <span className="text-sm text-muted">
          {row.original.starts_on}
          {row.original.ends_on ? ` - ${row.original.ends_on}` : ""}
        </span>
      ),
    },
    {
      accessorKey: "status",
      header: messages.table.status,
      cell: ({ row }) => <StatusBadge muted={row.original.status !== "active"}>{messages.priceRules.status[row.original.status]}</StatusBadge>,
    },
    {
      id: "actions",
      enableSorting: false,
      header: messages.table.actions,
      cell: ({ row }) =>
        row.original.status === "active" ? (
          <ActionMenu
            action={deactivateAction}
            id={row.original.id}
            label={messages.deactivateAction}
            toastError={messages.toasts.error}
            toastSuccess={messages.toasts.deactivateSuccess}
          />
        ) : null,
    },
  ];
}

export function createScholarshipsColumns({
  enrollments,
  messages,
  revokeAction,
  students,
}: {
  enrollments: Enrollment[];
  messages: EnrollmentsMessages;
  revokeAction: RowAction;
  students: StudentOption[];
}): ColumnDef<Scholarship>[] {
  return [
    {
      accessorKey: "student",
      header: messages.table.student,
      cell: ({ row }) => {
        const student = students.find((item) => item.id === row.original.student);

        return <span className="font-medium">{student ? `${student.first_name} ${student.last_name}` : `#${row.original.student}`}</span>;
      },
    },
    {
      accessorKey: "discount_type",
      header: messages.scholarships.table.type,
      size: 130,
      cell: ({ row }) => <span className="font-medium">{messages.scholarships.discountTypes[row.original.discount_type]}</span>,
    },
    {
      accessorKey: "value",
      header: messages.scholarships.table.value,
      size: 110,
      cell: ({ row }) => (
        <span className="font-medium tabular-nums">
          {row.original.discount_type === "percentage" ? `${Number(row.original.value).toFixed(2)}%` : money(row.original.value)}
        </span>
      ),
    },
    {
      accessorKey: "enrollment",
      header: messages.scholarships.table.application,
      size: 240,
      cell: ({ row }) => {
        const enrollment = enrollments.find((item) => item.id === row.original.enrollment);

        return (
          <span className="font-medium">
            {row.original.enrollment === null ? messages.scholarships.allActiveEnrollments : (enrollment?.class_group_name ?? `#${row.original.enrollment}`)}
          </span>
        );
      },
    },
    {
      accessorKey: "reason",
      header: messages.scholarships.table.reason,
      cell: ({ row }) => <span className="text-sm text-muted">{row.original.reason}</span>,
    },
    {
      accessorKey: "status",
      header: messages.table.status,
      cell: ({ row }) => (
        <StatusBadge muted={row.original.status !== "active"}>{messages.scholarships.status[row.original.status]}</StatusBadge>
      ),
    },
    {
      id: "actions",
      enableSorting: false,
      header: messages.table.actions,
      cell: ({ row }) =>
        row.original.status === "active" ? (
          <ActionMenu
            action={revokeAction}
            id={row.original.id}
            label={messages.revokeAction}
            toastError={messages.toasts.error}
            toastSuccess={messages.toasts.revokeSuccess}
          />
        ) : null,
    },
  ];
}
