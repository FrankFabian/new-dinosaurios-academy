"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { QueryClient, QueryClientProvider, useMutation } from "@tanstack/react-query";
import { KeyRound, Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import type { Resolver } from "react-hook-form";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { OperationalRole, OperationalUser, OperationalUserStatus, SpecialPermission } from "@/features/settings/api";
import type { getMessages } from "@/lib/i18n/messages";

type SettingsMessages = ReturnType<typeof getMessages>["settings"];
type UserAction = (formData: FormData) => void | Promise<void>;

const roles = ["admin", "staff", "coach"] as const;

type UserFormValues = {
  name: string;
  email: string;
  password?: string;
  passwordConfirmation?: string;
  roles: OperationalRole[];
  special_permissions: string[];
  status: OperationalUserStatus;
};

type PasswordFormValues = {
  password: string;
  passwordConfirmation: string;
};

function passwordSchema(messages: SettingsMessages) {
  return z
    .string()
    .min(8, messages.validation.passwordPolicy)
    .regex(/[A-Z]/, messages.validation.passwordPolicy)
    .regex(/\d/, messages.validation.passwordPolicy)
    .regex(/[^A-Za-z0-9]/, messages.validation.passwordPolicy);
}

function buildUserSchema(messages: SettingsMessages, mode: "create" | "edit") {
  const base = z.object({
    name: z.string().trim().min(1, messages.validation.required),
    email: mode === "create" ? z.string().trim().email(messages.validation.email) : z.string().optional(),
    password: mode === "create" ? passwordSchema(messages) : z.string().optional(),
    passwordConfirmation: mode === "create" ? z.string().min(1, messages.validation.required) : z.string().optional(),
    roles: z.array(z.enum(roles)).min(1, messages.validation.roles),
    special_permissions: z.array(z.string()),
    status: z.enum(["active", "inactive"]),
  });

  return base.superRefine((values, context) => {
    if (mode === "create" && values.password !== values.passwordConfirmation) {
      context.addIssue({
        code: "custom",
        message: messages.validation.passwordMatch,
        path: ["passwordConfirmation"],
      });
    }
  });
}

function buildPasswordSchema(messages: SettingsMessages) {
  return z
    .object({
      password: passwordSchema(messages),
      passwordConfirmation: z.string().min(1, messages.validation.required),
    })
    .superRefine((values, context) => {
      if (values.password !== values.passwordConfirmation) {
        context.addIssue({
          code: "custom",
          message: messages.validation.passwordMatch,
          path: ["passwordConfirmation"],
        });
      }
    });
}

function formDataFromValues(values: UserFormValues, id?: number) {
  const formData = new FormData();

  if (id !== undefined) {
    formData.set("id", String(id));
  }

  formData.set("name", values.name);
  formData.set("email", values.email);
  formData.set("status", values.status);

  if (values.password) {
    formData.set("password", values.password);
  }

  values.roles.forEach((role) => formData.append("roles", role));
  values.special_permissions.forEach((permission) => formData.append("special_permissions", permission));

  return formData;
}

export function SettingsManagementClient({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

export function OperationalUserForm({
  action,
  cancelHref,
  messages,
  mode,
  specialPermissions,
  user,
}: {
  action: UserAction;
  cancelHref: string;
  messages: SettingsMessages;
  mode: "create" | "edit";
  specialPermissions: SpecialPermission[];
  user?: OperationalUser;
}) {
  const router = useRouter();
  const form = useForm<UserFormValues>({
    defaultValues: {
      name: user?.name ?? "",
      email: user?.email ?? "",
      password: "",
      passwordConfirmation: "",
      roles: user?.roles ?? [],
      special_permissions: user?.special_permissions ?? [],
      status: user?.status ?? "active",
    },
    mode: "onChange",
    resolver: zodResolver(buildUserSchema(messages, mode)) as Resolver<UserFormValues>,
  });
  const mutation = useMutation({
    mutationFn: async (values: UserFormValues) => {
      await action(formDataFromValues(values, user?.id));
    },
    onError: () => toast.error(messages.toasts.error),
    onSuccess: (_result, values) => {
      form.reset(values);
      toast.success(mode === "create" ? messages.toasts.createSuccess : messages.toasts.updateSuccess);
      router.replace(cancelHref);
      router.refresh();
    },
  });
  const SubmitIcon = mode === "create" ? Plus : Pencil;

  return (
    <form className="grid gap-4" onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
      <div className="grid gap-3 md:grid-cols-2">
        <Label className="grid gap-1">
          {messages.fields.name}
          <Input disabled={mutation.isPending} {...form.register("name")} />
          <FieldError message={form.formState.errors.name?.message} />
        </Label>
        <Label className="grid gap-1">
          {messages.fields.email}
          <Input disabled={mode === "edit" || mutation.isPending} type="email" {...form.register("email")} />
          <FieldError message={form.formState.errors.email?.message} />
        </Label>
        {mode === "create" ? (
          <>
            <Label className="grid gap-1">
              {messages.fields.password}
              <Input
                disabled={mutation.isPending}
                placeholder="Dinosaurios1!"
                type="password"
                {...form.register("password")}
              />
              <FieldError message={form.formState.errors.password?.message} />
            </Label>
            <Label className="grid gap-1">
              {messages.fields.passwordConfirmation}
              <Input disabled={mutation.isPending} type="password" {...form.register("passwordConfirmation")} />
              <FieldError message={form.formState.errors.passwordConfirmation?.message} />
            </Label>
          </>
        ) : null}
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <CheckboxGroup
          disabled={mutation.isPending}
          error={form.formState.errors.roles?.message}
          label={messages.fields.roles}
          options={roles.map((role) => ({ label: messages.roles[role], value: role }))}
          value={form.watch("roles")}
          onChange={(value) => form.setValue("roles", value as OperationalRole[], { shouldDirty: true, shouldValidate: true })}
        />
        <CheckboxGroup
          disabled={mutation.isPending}
          label={messages.fields.specialPermissions}
          options={specialPermissions.map((permission) => ({
            label: (messages.specialPermissionLabels as Record<string, string>)[permission.codename] ?? permission.labels.es,
            value: permission.codename,
          }))}
          value={form.watch("special_permissions")}
          onChange={(value) => form.setValue("special_permissions", value, { shouldDirty: true, shouldValidate: true })}
        />
      </div>

      <Label className="grid max-w-xs gap-1">
        {messages.fields.status}
        <select
          className="h-10 rounded-md border border-border bg-surface-raised px-3 text-sm text-foreground"
          disabled={mutation.isPending}
          {...form.register("status")}
        >
          <option value="active">{messages.status.active}</option>
          <option value="inactive">{messages.status.inactive}</option>
        </select>
      </Label>

      <FormActions
        cancelHref={cancelHref}
        cancelLabel={messages.cancelAction}
        disabled={mutation.isPending || !form.formState.isDirty || !form.formState.isValid}
        icon={<SubmitIcon aria-hidden className="h-4 w-4" />}
        submitLabel={mode === "create" ? messages.createAction : messages.saveAction}
      />
    </form>
  );
}

export function PasswordForm({
  action,
  cancelHref,
  messages,
  user,
}: {
  action: UserAction;
  cancelHref: string;
  messages: SettingsMessages;
  user: OperationalUser;
}) {
  const router = useRouter();
  const form = useForm<PasswordFormValues>({
    defaultValues: {
      password: "",
      passwordConfirmation: "",
    },
    mode: "onChange",
    resolver: zodResolver(buildPasswordSchema(messages)),
  });
  const mutation = useMutation({
    mutationFn: async (values: PasswordFormValues) => {
      const formData = new FormData();
      formData.set("id", String(user.id));
      formData.set("password", values.password);
      await action(formData);
    },
    onError: () => toast.error(messages.toasts.error),
    onSuccess: () => {
      form.reset();
      toast.success(messages.toasts.passwordSuccess);
      router.replace(cancelHref);
      router.refresh();
    },
  });

  return (
    <form className="grid gap-4" onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
      <div>
        <h3 className="text-base font-semibold">{messages.passwordTitle}</h3>
        <p className="mt-1 text-sm leading-6 text-muted">{user.email}</p>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <Label className="grid gap-1">
          {messages.fields.password}
          <Input
            disabled={mutation.isPending}
            placeholder="Dinosaurios1!"
            type="password"
            {...form.register("password")}
          />
          <FieldError message={form.formState.errors.password?.message} />
        </Label>
        <Label className="grid gap-1">
          {messages.fields.passwordConfirmation}
          <Input disabled={mutation.isPending} type="password" {...form.register("passwordConfirmation")} />
          <FieldError message={form.formState.errors.passwordConfirmation?.message} />
        </Label>
      </div>
      <p className="text-sm leading-6 text-muted">{messages.passwordPolicy}</p>
      <FormActions
        cancelHref={cancelHref}
        cancelLabel={messages.cancelAction}
        disabled={mutation.isPending || !form.formState.isDirty || !form.formState.isValid}
        icon={<KeyRound aria-hidden className="h-4 w-4" />}
        submitLabel={messages.passwordAction}
      />
    </form>
  );
}

function CheckboxGroup({
  disabled,
  error,
  label,
  onChange,
  options,
  value,
}: {
  disabled: boolean;
  error?: string;
  label: string;
  onChange: (value: string[]) => void;
  options: Array<{ label: string; value: string }>;
  value: string[];
}) {
  return (
    <fieldset className="grid gap-2 rounded-md border border-border bg-background p-3">
      <legend className="px-1 text-sm font-semibold">{label}</legend>
      <div className="grid gap-2">
        {options.map((option) => {
          const checked = value.includes(option.value);

          return (
            <label className="flex min-h-8 items-center gap-2 text-sm text-muted" key={option.value}>
              <input
                checked={checked}
                className="h-4 w-4 accent-[oklch(45%_0.12_158)]"
                disabled={disabled}
                onChange={(event) => {
                  onChange(event.target.checked ? [...value, option.value] : value.filter((item) => item !== option.value));
                }}
                type="checkbox"
              />
              <span>{option.label}</span>
            </label>
          );
        })}
      </div>
      <FieldError message={error} />
    </fieldset>
  );
}

function FormActions({
  cancelHref,
  cancelLabel,
  disabled,
  icon,
  submitLabel,
}: {
  cancelHref: string;
  cancelLabel: string;
  disabled: boolean;
  icon: ReactNode;
  submitLabel: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button className="gap-2" disabled={disabled} type="submit">
        {icon}
        {submitLabel}
      </Button>
      <Button asChild variant="outline">
        <Link href={cancelHref}>{cancelLabel}</Link>
      </Button>
    </div>
  );
}

function FieldError({ message }: { message?: string }) {
  return message ? <span className="text-xs text-destructive">{message}</span> : null;
}
