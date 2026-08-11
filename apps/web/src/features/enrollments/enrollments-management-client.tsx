"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { QueryClient, QueryClientProvider, useMutation } from "@tanstack/react-query";
import { CircleDollarSign, GraduationCap, Percent } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type {
  CategoryOption,
  ClassGroupOption,
  DisciplineOption,
  DiscountType,
  Enrollment,
  EnrollmentsData,
  GenderMode,
  StudentOption,
} from "@/features/enrollments/api";
import type { getMessages } from "@/lib/i18n/messages";

type EnrollmentsMessages = ReturnType<typeof getMessages>["enrollments"];
type ServerAction = (formData: FormData) => Promise<void>;
const WEEKLY_FREQUENCIES = [1, 2, 3, 4, 5, 6, 7] as const;

type SelectOption = {
  label: string;
  value: string;
};

export function EnrollmentsManagementClient({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

function studentName(student: StudentOption) {
  return `${student.first_name} ${student.last_name}`;
}

function schemaWithRequired(messages: EnrollmentsMessages, fields: string[]) {
  return z.object(
    Object.fromEntries(fields.map((field) => [field, z.string().trim().min(1, messages.validation.required)])),
  );
}

export function EnrollmentForm({
  action,
  cancelHref,
  classGroups,
  messages,
  students,
}: {
  action: ServerAction;
  cancelHref: string;
  classGroups: ClassGroupOption[];
  messages: EnrollmentsMessages;
  students: StudentOption[];
}) {
  const router = useRouter();
  const schema = useMemo(
    () =>
      schemaWithRequired(messages, ["student", "class_group", "effective_category", "starts_on"]).extend({
        ends_on: z.string(),
        pricing_notes: z.string(),
      }),
    [messages],
  );
  const form = useForm({
    defaultValues: {
      student: "",
      class_group: "",
      effective_category: "",
      starts_on: "",
      ends_on: "",
      pricing_notes: "",
    },
    resolver: zodResolver(schema),
  });
  const selectedGroup = classGroups.find((group) => String(group.id) === form.watch("class_group"));
  const mutation = useMutation({
    mutationFn: async (values: z.infer<typeof schema>) => {
      const formData = new FormData();
      for (const [key, value] of Object.entries(values)) {
        formData.set(key, value);
      }

      await action(formData);
    },
    onError: () => toast.error(messages.toasts.error),
    onSuccess: () => {
      toast.success(messages.toasts.createSuccess);
      router.replace(cancelHref);
      router.refresh();
    },
  });

  return (
    <form className="grid gap-4" onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <SelectField label={messages.fields.student} error={form.formState.errors.student?.message}>
          <SelectControl
            onValueChange={(value) => form.setValue("student", value, { shouldDirty: true, shouldValidate: true })}
            options={students.filter((student) => student.status === "active").map((student) => ({ label: studentName(student), value: String(student.id) }))}
            placeholder={messages.fields.selectPlaceholder}
            value={form.watch("student")}
          />
        </SelectField>
        <SelectField label={messages.fields.classGroup} error={form.formState.errors.class_group?.message}>
          <SelectControl
            onValueChange={(value) => {
              const nextGroup = classGroups.find((group) => String(group.id) === value);
              form.setValue("class_group", value, { shouldDirty: true, shouldValidate: true });
              form.setValue("effective_category", nextGroup ? String(nextGroup.category) : "", {
                shouldDirty: true,
                shouldValidate: true,
              });
            }}
            options={classGroups.filter((group) => group.status === "active").map((group) => ({ label: group.name, value: String(group.id) }))}
            placeholder={messages.fields.selectPlaceholder}
            value={form.watch("class_group")}
          />
        </SelectField>
        <Field label={messages.fields.effectiveCategory} error={form.formState.errors.effective_category?.message}>
          <Input readOnly value={selectedGroup?.category_name ?? ""} />
          <input type="hidden" {...form.register("effective_category")} />
        </Field>
        <Field label={messages.fields.startsOn} error={form.formState.errors.starts_on?.message}>
          <Input type="date" {...form.register("starts_on")} />
        </Field>
        <Field label={messages.fields.endsOn} error={form.formState.errors.ends_on?.message}>
          <Input type="date" {...form.register("ends_on")} />
        </Field>
        <Field label={messages.fields.pricingNotes} error={form.formState.errors.pricing_notes?.message}>
          <Input {...form.register("pricing_notes")} />
        </Field>
      </div>
      <FormActions
        cancelHref={cancelHref}
        cancelLabel={messages.cancelAction}
        disabled={mutation.isPending}
        icon={<GraduationCap aria-hidden className="h-4 w-4" />}
        label={messages.createAction}
      />
    </form>
  );
}

export function PriceRuleForm({
  action,
  cancelHref,
  categories,
  disciplines,
  messages,
  options,
}: {
  action: ServerAction;
  cancelHref: string;
  categories: CategoryOption[];
  disciplines: DisciplineOption[];
  messages: EnrollmentsMessages;
  options: Pick<EnrollmentsData, "venues">;
}) {
  const router = useRouter();
  const schema = useMemo(
    () =>
      schemaWithRequired(messages, ["venue", "discipline", "category", "gender_mode", "weekly_frequency", "amount", "starts_on"]).extend({
        ends_on: z.string(),
      }),
    [messages],
  );
  const form = useForm({
    defaultValues: {
      venue: "",
      discipline: "",
      category: "",
      gender_mode: "mixed" as GenderMode,
      weekly_frequency: "",
      amount: "",
      starts_on: "",
      ends_on: "",
    },
    resolver: zodResolver(schema),
  });
  const mutation = useMutation({
    mutationFn: async (values: z.infer<typeof schema>) => {
      const formData = new FormData();
      for (const [key, value] of Object.entries(values)) {
        formData.set(key, value);
      }

      await action(formData);
    },
    onError: () => toast.error(messages.toasts.error),
    onSuccess: () => {
      toast.success(messages.toasts.priceRuleSuccess);
      router.replace(cancelHref);
      router.refresh();
    },
  });

  return (
    <form className="grid gap-4" onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <SelectField label={messages.fields.venue} error={form.formState.errors.venue?.message}>
          <SelectControl
            onValueChange={(value) => form.setValue("venue", value, { shouldDirty: true, shouldValidate: true })}
            options={options.venues.filter((venue) => venue.status === "active").map((venue) => ({ label: venue.name, value: String(venue.id) }))}
            placeholder={messages.fields.selectPlaceholder}
            value={form.watch("venue")}
          />
        </SelectField>
        <SelectField label={messages.fields.discipline} error={form.formState.errors.discipline?.message}>
          <SelectControl
            onValueChange={(value) => form.setValue("discipline", value, { shouldDirty: true, shouldValidate: true })}
            options={disciplines
              .filter((discipline) => discipline.status === "active")
              .map((discipline) => ({ label: discipline.name, value: String(discipline.id) }))}
            placeholder={messages.fields.selectPlaceholder}
            value={form.watch("discipline")}
          />
        </SelectField>
        <SelectField label={messages.fields.category} error={form.formState.errors.category?.message}>
          <SelectControl
            onValueChange={(value) => form.setValue("category", value, { shouldDirty: true, shouldValidate: true })}
            options={categories.filter((category) => category.status === "active").map((category) => ({ label: category.name, value: String(category.id) }))}
            placeholder={messages.fields.selectPlaceholder}
            value={form.watch("category")}
          />
        </SelectField>
        <SelectField label={messages.fields.genderMode} error={form.formState.errors.gender_mode?.message}>
          <SelectControl
            onValueChange={(value) => form.setValue("gender_mode", value as GenderMode, { shouldDirty: true, shouldValidate: true })}
            options={[
              { label: messages.genderModes.male, value: "male" },
              { label: messages.genderModes.female, value: "female" },
              { label: messages.genderModes.mixed, value: "mixed" },
            ]}
            placeholder={messages.fields.selectPlaceholder}
            value={form.watch("gender_mode")}
          />
        </SelectField>
        <SelectField label={messages.fields.weeklyFrequency} error={form.formState.errors.weekly_frequency?.message}>
          <SelectControl
            onValueChange={(value) => form.setValue("weekly_frequency", value, { shouldDirty: true, shouldValidate: true })}
            options={WEEKLY_FREQUENCIES.map((frequency) => ({
              label: messages.priceRules.frequencyLabels[frequency],
              value: String(frequency),
            }))}
            placeholder={messages.fields.selectPlaceholder}
            value={form.watch("weekly_frequency")}
          />
        </SelectField>
        <Field label={messages.fields.amount} error={form.formState.errors.amount?.message}>
          <Input inputMode="decimal" {...form.register("amount")} />
        </Field>
        <Field label={messages.fields.startsOn} error={form.formState.errors.starts_on?.message}>
          <Input type="date" {...form.register("starts_on")} />
        </Field>
        <Field label={messages.fields.endsOn} error={form.formState.errors.ends_on?.message}>
          <Input type="date" {...form.register("ends_on")} />
        </Field>
      </div>
      <FormActions
        cancelHref={cancelHref}
        cancelLabel={messages.cancelAction}
        disabled={mutation.isPending}
        icon={<CircleDollarSign aria-hidden className="h-4 w-4" />}
        label={messages.priceRules.createAction}
      />
    </form>
  );
}

export function ScholarshipForm({
  action,
  cancelHref,
  enrollments,
  messages,
  students,
}: {
  action: ServerAction;
  cancelHref: string;
  enrollments: Enrollment[];
  messages: EnrollmentsMessages;
  students: StudentOption[];
}) {
  const router = useRouter();
  const schema = useMemo(
    () =>
      schemaWithRequired(messages, ["student", "discount_type", "value", "starts_on", "reason"]).extend({
        enrollment: z.string(),
        ends_on: z.string(),
      }),
    [messages],
  );
  const form = useForm({
    defaultValues: {
      student: "",
      enrollment: "",
      discount_type: "percentage" as DiscountType,
      value: "",
      starts_on: "",
      ends_on: "",
      reason: "",
    },
    resolver: zodResolver(schema),
  });
  const selectedStudent = form.watch("student");
  const visibleEnrollments = enrollments.filter((enrollment) => String(enrollment.student) === selectedStudent && enrollment.status === "active");
  const mutation = useMutation({
    mutationFn: async (values: z.infer<typeof schema>) => {
      const formData = new FormData();
      for (const [key, value] of Object.entries(values)) {
        formData.set(key, value);
      }

      await action(formData);
    },
    onError: () => toast.error(messages.toasts.error),
    onSuccess: () => {
      toast.success(messages.toasts.scholarshipSuccess);
      router.replace(cancelHref);
      router.refresh();
    },
  });

  return (
    <form className="grid gap-4" onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <SelectField label={messages.fields.student} error={form.formState.errors.student?.message}>
          <SelectControl
            onValueChange={(value) => {
              form.setValue("student", value, { shouldDirty: true, shouldValidate: true });
              form.setValue("enrollment", "", { shouldDirty: true, shouldValidate: true });
            }}
            options={students.filter((student) => student.status === "active").map((student) => ({ label: studentName(student), value: String(student.id) }))}
            placeholder={messages.fields.selectPlaceholder}
            value={form.watch("student")}
          />
        </SelectField>
        <SelectField label={messages.fields.enrollmentOptional} error={form.formState.errors.enrollment?.message}>
          <SelectControl
            onValueChange={(value) => form.setValue("enrollment", value === "none" ? "" : value, { shouldDirty: true, shouldValidate: true })}
            options={[{ label: messages.scholarships.allActiveEnrollments, value: "none" }, ...visibleEnrollments.map((enrollment) => ({ label: enrollment.class_group_name, value: String(enrollment.id) }))]}
            placeholder={messages.fields.selectPlaceholder}
            value={form.watch("enrollment") || "none"}
          />
        </SelectField>
        <SelectField label={messages.fields.discountType} error={form.formState.errors.discount_type?.message}>
          <SelectControl
            onValueChange={(value) => form.setValue("discount_type", value as DiscountType, { shouldDirty: true, shouldValidate: true })}
            options={[
              { label: messages.scholarships.discountTypes.percentage, value: "percentage" },
              { label: messages.scholarships.discountTypes.fixed_amount, value: "fixed_amount" },
            ]}
            placeholder={messages.fields.selectPlaceholder}
            value={form.watch("discount_type")}
          />
        </SelectField>
        <Field label={messages.fields.value} error={form.formState.errors.value?.message}>
          <Input inputMode="decimal" {...form.register("value")} />
        </Field>
        <Field label={messages.fields.startsOn} error={form.formState.errors.starts_on?.message}>
          <Input type="date" {...form.register("starts_on")} />
        </Field>
        <Field label={messages.fields.endsOn} error={form.formState.errors.ends_on?.message}>
          <Input type="date" {...form.register("ends_on")} />
        </Field>
        <Field label={messages.fields.reason} error={form.formState.errors.reason?.message}>
          <Input {...form.register("reason")} />
        </Field>
      </div>
      <FormActions
        cancelHref={cancelHref}
        cancelLabel={messages.cancelAction}
        disabled={mutation.isPending}
        icon={<Percent aria-hidden className="h-4 w-4" />}
        label={messages.scholarships.createAction}
      />
    </form>
  );
}

function SelectControl({
  onValueChange,
  options,
  placeholder,
  value,
}: {
  onValueChange: (value: string) => void;
  options: SelectOption[];
  placeholder: string;
  value: string;
}) {
  return (
    <Select onValueChange={onValueChange} value={value}>
      <SelectTrigger className="h-10 w-full border-border bg-surface-raised text-foreground">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent className="border-border bg-surface text-foreground">
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function Field({
  children,
  error,
  label,
}: {
  children: ReactNode;
  error?: string;
  label: string;
}) {
  return (
    <Label className="grid gap-1">
      {label}
      {children}
      {error ? <span className="text-xs text-destructive">{error}</span> : null}
    </Label>
  );
}

function SelectField({
  children,
  error,
  label,
}: {
  children: ReactNode;
  error?: string;
  label: string;
}) {
  return (
    <Label className="grid gap-1">
      {label}
      {children}
      {error ? <span className="text-xs text-destructive">{error}</span> : null}
    </Label>
  );
}

function FormActions({
  cancelHref,
  cancelLabel,
  disabled,
  icon,
  label,
}: {
  cancelHref: string;
  cancelLabel: string;
  disabled: boolean;
  icon: ReactNode;
  label: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button className="w-fit gap-2" disabled={disabled} type="submit">
        {icon}
        {label}
      </Button>
      <Button asChild variant="outline">
        <Link href={cancelHref}>{cancelLabel}</Link>
      </Button>
    </div>
  );
}
