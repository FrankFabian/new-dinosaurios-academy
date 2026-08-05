"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { MoreHorizontal, Pencil, Power, RotateCcw } from "lucide-react";
import Link from "next/link";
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
import type { ClassGroup } from "@/features/classes/api";
import type { getMessages } from "@/lib/i18n/messages";

type ClassGroupsMessages = ReturnType<typeof getMessages>["classGroups"];
type GroupAction = (formData: FormData) => void | Promise<void>;

export function createClassGroupsColumns({
  deactivateAction,
  messages,
  reactivateAction,
  selectedDiscipline,
  selectedStatus,
  selectedVenue,
}: {
  deactivateAction: GroupAction;
  messages: ClassGroupsMessages;
  reactivateAction: GroupAction;
  selectedDiscipline: string;
  selectedStatus: string;
  selectedVenue: string;
}): ColumnDef<ClassGroup>[] {
  return [
    {
      accessorKey: "name",
      header: messages.table.name,
      cell: ({ row }) => (
        <div>
          <div className="font-medium">{row.original.name}</div>
          <div className="mt-1 text-xs text-muted">
            {row.original.category_name} - {row.original.discipline_name}
          </div>
        </div>
      ),
    },
    {
      accessorKey: "venue_name",
      header: messages.table.venue,
    },
    {
      accessorKey: "gender_mode",
      header: messages.table.genderMode,
      cell: ({ row }) => (
        <Badge className="border-border bg-surface-raised text-foreground">
          {messages.genderModes[row.original.gender_mode]}
        </Badge>
      ),
    },
    {
      accessorKey: "coaches",
      enableSorting: false,
      header: messages.table.coaches,
      cell: ({ row }) => (
        <span className="text-sm text-muted">
          {row.original.coaches.length > 0
            ? row.original.coaches.map((coach) => coach.name).join(", ")
            : messages.table.noCoaches}
        </span>
      ),
    },
    {
      accessorKey: "schedules",
      enableSorting: false,
      header: messages.table.schedules,
      cell: ({ row }) => (
        <div className="grid gap-1 text-sm text-muted">
          {row.original.schedules.map((schedule) => (
            <span key={schedule.id}>
              {messages.weekdays[schedule.weekday]} - {schedule.start_time.slice(0, 5)}-{schedule.end_time.slice(0, 5)} -{" "}
              {schedule.court_name}
            </span>
          ))}
        </div>
      ),
    },
    {
      accessorKey: "status",
      header: messages.table.status,
      cell: ({ row }) => (
        <Badge className={row.original.status === "active" ? undefined : "border-border bg-surface-raised text-muted"}>
          {messages.status[row.original.status]}
        </Badge>
      ),
    },
    {
      id: "actions",
      enableSorting: false,
      header: messages.table.actions,
      cell: ({ row }) => (
        <RowActions
          deactivateAction={deactivateAction}
          group={row.original}
          messages={messages}
          reactivateAction={reactivateAction}
          selectedDiscipline={selectedDiscipline}
          selectedStatus={selectedStatus}
          selectedVenue={selectedVenue}
        />
      ),
    },
  ];
}

function RowActions({
  deactivateAction,
  group,
  messages,
  reactivateAction,
  selectedDiscipline,
  selectedStatus,
  selectedVenue,
}: {
  deactivateAction: GroupAction;
  group: ClassGroup;
  messages: ClassGroupsMessages;
  reactivateAction: GroupAction;
  selectedDiscipline: string;
  selectedStatus: string;
  selectedVenue: string;
}) {
  const router = useRouter();
  const action = group.status === "active" ? deactivateAction : reactivateAction;
  const statusLabel = group.status === "active" ? messages.deactivateAction : messages.reactivateAction;
  const StatusIcon = group.status === "active" ? Power : RotateCcw;
  const mutation = useMutation({
    mutationFn: async () => {
      const formData = new FormData();
      formData.set("id", String(group.id));
      await action(formData);
    },
    onError: () => toast.error(messages.toasts.error),
    onSuccess: () => {
      toast.success(group.status === "active" ? messages.toasts.deactivateSuccess : messages.toasts.reactivateSuccess);
      router.refresh();
    },
  });
  const query = `status=${selectedStatus}&venue=${selectedVenue}&discipline=${selectedDiscipline}`;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button aria-label={messages.table.actions} size="icon" variant="ghost">
          <MoreHorizontal aria-hidden className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem asChild>
          <Link href={`/classes?${query}&editing=${group.id}`}>
            <Pencil aria-hidden className="h-4 w-4" />
            {messages.editAction}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <button disabled={mutation.isPending} onClick={() => mutation.mutate()} type="button">
            <StatusIcon aria-hidden className="h-4 w-4" />
            {statusLabel}
          </button>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
