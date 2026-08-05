"use client";

import { Archive, MoreHorizontal, Pencil, RotateCcw, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { Student, StudentStatus } from "@/features/students/api";
import type { getMessages } from "@/lib/i18n/messages";

type StudentMessages = ReturnType<typeof getMessages>["students"];
type StudentAction = (formData: FormData) => void | Promise<void>;

type ColumnOptions = {
  deactivateAction: StudentAction;
  messages: StudentMessages;
  reactivateAction: StudentAction;
  selectedStatus: string;
};

function studentName(student: Student) {
  return `${student.first_name} ${student.last_name}`;
}

function primaryContact(student: Student) {
  return student.contacts.find((contact) => contact.is_primary);
}

function statusBadge(messages: StudentMessages, status: StudentStatus) {
  const classes = {
    active: "border-primary/50 bg-primary-soft text-primary",
    inactive: "border-border bg-background text-muted",
    suspended: "border-warning/45 bg-background text-warning",
  };

  return <Badge className={classes[status]}>{messages.status[status]}</Badge>;
}

export function createStudentsColumns({
  deactivateAction,
  messages,
  reactivateAction,
  selectedStatus,
}: ColumnOptions): ColumnDef<Student>[] {
  return [
    {
      accessorFn: studentName,
      header: messages.table.student,
      cell: ({ row }) => (
        <div className="min-w-0">
          <div className="font-medium text-foreground">{studentName(row.original)}</div>
          <div className="mt-1 text-xs text-muted">{row.original.identity_document || messages.table.noDocument}</div>
        </div>
      ),
    },
    {
      accessorKey: "birth_date",
      header: messages.table.birthDate,
      cell: ({ row }) => (
        <div className="text-sm">
          <div>{row.original.birth_date}</div>
          <div className="mt-1 text-xs text-muted">{messages.ageGroups[row.original.age_group]}</div>
        </div>
      ),
    },
    {
      accessorKey: "email",
      header: messages.table.contact,
      cell: ({ row }) => (
        <div className="text-sm">
          <div>{row.original.email || messages.table.noEmail}</div>
          <div className="mt-1 text-xs text-muted">{row.original.phone || messages.table.noPhone}</div>
        </div>
      ),
    },
    {
      id: "primary_guardian",
      header: messages.table.primaryGuardian,
      enableSorting: false,
      cell: ({ row }) => {
        const contact = primaryContact(row.original);

        if (!contact) {
          return <span className="text-sm text-muted">{messages.table.noPrimaryGuardian}</span>;
        }

        return (
          <div className="text-sm">
            <div className="inline-flex items-center gap-1.5 font-medium">
              <ShieldCheck aria-hidden className="h-3.5 w-3.5 text-primary" />
              {contact.guardian.first_name} {contact.guardian.last_name}
            </div>
            <div className="mt-1 text-xs text-muted">{contact.relationship}</div>
          </div>
        );
      },
    },
    {
      accessorKey: "status",
      header: messages.table.status,
      enableSorting: false,
      cell: ({ row }) => statusBadge(messages, row.original.status),
    },
    {
      id: "actions",
      header: messages.table.actions,
      enableSorting: false,
      cell: ({ row }) => (
        <StudentRowActions
          deactivateAction={deactivateAction}
          id={row.original.id}
          messages={messages}
          reactivateAction={reactivateAction}
          selectedStatus={selectedStatus}
          status={row.original.status}
        />
      ),
    },
  ];
}

function StudentRowActions({
  deactivateAction,
  id,
  messages,
  reactivateAction,
  selectedStatus,
  status,
}: {
  deactivateAction: StudentAction;
  id: number;
  messages: StudentMessages;
  reactivateAction: StudentAction;
  selectedStatus: string;
  status: StudentStatus;
}) {
  const router = useRouter();
  const deactivateMutation = useMutation({
    mutationFn: async () => {
      const formData = new FormData();
      formData.set("id", String(id));
      await deactivateAction(formData);
    },
    onError: () => toast.error(messages.toasts.error),
    onSuccess: () => {
      toast.success(messages.toasts.deactivateSuccess);
      router.refresh();
    },
  });
  const reactivateMutation = useMutation({
    mutationFn: async () => {
      const formData = new FormData();
      formData.set("id", String(id));
      await reactivateAction(formData);
    },
    onError: () => toast.error(messages.toasts.error),
    onSuccess: () => {
      toast.success(messages.toasts.reactivateSuccess);
      router.refresh();
    },
  });
  const isPending = deactivateMutation.isPending || reactivateMutation.isPending;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button aria-label={messages.table.actions} disabled={isPending} size="icon" type="button" variant="ghost">
          <MoreHorizontal aria-hidden className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem asChild>
          <Link href={`/students?status=${selectedStatus}&editing=${id}`}>
            <Pencil aria-hidden className="h-3.5 w-3.5" />
            {messages.editAction}
          </Link>
        </DropdownMenuItem>
        {status === "active" ? (
          <DropdownMenuItem disabled={isPending} onSelect={() => deactivateMutation.mutate()}>
            <Archive aria-hidden className="h-3.5 w-3.5" />
            {messages.deactivateAction}
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem className="text-primary" disabled={isPending} onSelect={() => reactivateMutation.mutate()}>
            <RotateCcw aria-hidden className="h-3.5 w-3.5" />
            {messages.reactivateAction}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

