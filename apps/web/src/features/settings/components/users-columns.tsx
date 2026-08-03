"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { KeyRound, MoreHorizontal, Pencil, Power, RotateCcw } from "lucide-react";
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
import type { OperationalUser } from "@/features/settings/api";
import type { getMessages } from "@/lib/i18n/messages";

type SettingsMessages = ReturnType<typeof getMessages>["settings"];
type UserAction = (formData: FormData) => void | Promise<void>;

export function createUsersColumns({
  deactivateAction,
  messages,
  reactivateAction,
  selectedRole,
  selectedStatus,
}: {
  deactivateAction: UserAction;
  messages: SettingsMessages;
  reactivateAction: UserAction;
  selectedRole: string;
  selectedStatus: string;
}): ColumnDef<OperationalUser>[] {
  const specialPermissionLabels = messages.specialPermissionLabels as Record<string, string>;

  return [
    {
      accessorKey: "name",
      header: messages.table.name,
    },
    {
      accessorKey: "email",
      header: messages.table.email,
    },
    {
      accessorKey: "roles",
      enableSorting: false,
      header: messages.table.roles,
      cell: ({ row }) => (
        <div className="flex flex-wrap gap-1.5">
          {row.original.roles.map((role) => (
            <Badge className="border-border bg-surface-raised text-foreground" key={role}>
              {messages.roles[role]}
            </Badge>
          ))}
        </div>
      ),
    },
    {
      accessorKey: "special_permissions",
      enableSorting: false,
      header: messages.table.specialPermissions,
      cell: ({ row }) => (
        <div className="max-w-56 text-sm text-muted">
          {row.original.special_permissions.length > 0
            ? row.original.special_permissions.map((permission) => specialPermissionLabels[permission] ?? permission).join(", ")
            : messages.table.noSpecialPermissions}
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
          messages={messages}
          reactivateAction={reactivateAction}
          selectedRole={selectedRole}
          selectedStatus={selectedStatus}
          user={row.original}
        />
      ),
    },
  ];
}

function RowActions({
  deactivateAction,
  messages,
  reactivateAction,
  selectedRole,
  selectedStatus,
  user,
}: {
  deactivateAction: UserAction;
  messages: SettingsMessages;
  reactivateAction: UserAction;
  selectedRole: string;
  selectedStatus: string;
  user: OperationalUser;
}) {
  const router = useRouter();
  const action = user.status === "active" ? deactivateAction : reactivateAction;
  const statusLabel = user.status === "active" ? messages.deactivateAction : messages.reactivateAction;
  const StatusIcon = user.status === "active" ? Power : RotateCcw;
  const mutation = useMutation({
    mutationFn: async () => {
      const formData = new FormData();
      formData.set("id", String(user.id));
      await action(formData);
    },
    onError: () => toast.error(messages.toasts.error),
    onSuccess: () => {
      toast.success(user.status === "active" ? messages.toasts.deactivateSuccess : messages.toasts.reactivateSuccess);
      router.refresh();
    },
  });
  const query = `status=${selectedStatus}&role=${selectedRole}`;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button aria-label={messages.table.actions} size="icon" variant="ghost">
          <MoreHorizontal aria-hidden className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem asChild>
          <Link href={`/settings?${query}&editing=${user.id}`}>
            <Pencil aria-hidden className="h-4 w-4" />
            {messages.editAction}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href={`/settings?${query}&password=${user.id}`}>
            <KeyRound aria-hidden className="h-4 w-4" />
            {messages.passwordAction}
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
