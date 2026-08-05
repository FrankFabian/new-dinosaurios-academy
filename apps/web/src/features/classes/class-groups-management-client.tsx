"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { QueryClient, QueryClientProvider, useMutation } from "@tanstack/react-query";
import { AlertTriangle, Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
  ClassGroup,
  ClassGroupWriteResult,
  ClassScheduleConflict,
  CoachOption,
  CourtOption,
  DisciplineOption,
  VenueOption,
} from "@/features/classes/api";
import type { getMessages } from "@/lib/i18n/messages";

type ClassGroupsMessages = ReturnType<typeof getMessages>["classGroups"];
type ClassGroupAction = (formData: FormData) => Promise<ClassGroupWriteResult>;

type FormValues = {
  category: string;
  coach_ids: string[];
  court: string;
  discipline: string;
  end_time: string;
  gender_mode: "male" | "female" | "mixed";
  name: string;
  notes: string;
  override_conflicts: boolean;
  start_time: string;
  status: "active" | "inactive";
  venue: string;
  weekdays: string[];
};

type SelectOption = {
  label: string;
  value: string;
};

function buildSchema(messages: ClassGroupsMessages) {
  return z
    .object({
      category: z.string().min(1, messages.validation.required),
      coach_ids: z.array(z.string()),
      court: z.string().min(1, messages.validation.required),
      discipline: z.string().min(1, messages.validation.required),
      end_time: z.string().min(1, messages.validation.required),
      gender_mode: z.enum(["male", "female", "mixed"]),
      name: z.string().trim().min(1, messages.validation.required),
      notes: z.string(),
      override_conflicts: z.boolean(),
      start_time: z.string().min(1, messages.validation.required),
      status: z.enum(["active", "inactive"]),
      venue: z.string().min(1, messages.validation.required),
      weekdays: z.array(z.string()).min(1, messages.validation.weekdays),
    })
    .superRefine((values, context) => {
      if (values.start_time >= values.end_time) {
        context.addIssue({ code: "custom", message: messages.validation.timeRange, path: ["end_time"] });
      }
    });
}

function defaultValuesFor(group: ClassGroup | undefined, fallbackVenue: VenueOption | undefined): FormValues {
  const schedule = group?.schedules[0];

  return {
    category: String(group?.category ?? ""),
    coach_ids: group?.coaches.map((coach) => String(coach.id)) ?? [],
    court: String(schedule?.court ?? ""),
    discipline: String(group?.discipline ?? ""),
    end_time: schedule?.end_time.slice(0, 5) ?? "",
    gender_mode: group?.gender_mode ?? "mixed",
    name: group?.name ?? "",
    notes: group?.notes ?? "",
    override_conflicts: false,
    start_time: schedule?.start_time.slice(0, 5) ?? "",
    status: group?.status ?? "active",
    venue: String(group?.venue ?? fallbackVenue?.id ?? ""),
    weekdays: group?.schedules.map((classSchedule) => String(classSchedule.weekday)) ?? ["1"],
  };
}

export function ClassGroupsManagementClient({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

export function ClassGroupForm({
  action,
  canOverrideConflicts,
  cancelHref,
  group,
  messages,
  mode,
  options,
}: {
  action: ClassGroupAction;
  canOverrideConflicts: boolean;
  cancelHref: string;
  group?: ClassGroup;
  messages: ClassGroupsMessages;
  mode: "create" | "edit";
  options: {
    categories: CategoryOption[];
    coaches: CoachOption[];
    courts: CourtOption[];
    disciplines: DisciplineOption[];
    venues: VenueOption[];
  };
}) {
  const router = useRouter();
  const [conflicts, setConflicts] = useState<ClassScheduleConflict[]>([]);
  const schema = useMemo(() => buildSchema(messages), [messages]);
  const form = useForm<FormValues>({
    defaultValues: defaultValuesFor(group, options.venues[0]),
    resolver: zodResolver(schema),
  });
  const selectedVenue = form.watch("venue");
  const selectedCoachIds = form.watch("coach_ids");
  const selectedWeekdays = form.watch("weekdays");
  const overrideConflicts = form.watch("override_conflicts");
  const visibleCourts = options.courts.filter((court) => court.status === "active" && String(court.venue) === selectedVenue);
  const setStringFieldValue = (
    name: "category" | "court" | "discipline" | "end_time" | "gender_mode" | "name" | "notes" | "start_time" | "status" | "venue",
    value: string,
  ) => {
    form.setValue(name, value, { shouldDirty: true, shouldValidate: true });
  };
  const setArrayFieldValue = (name: "coach_ids" | "weekdays", value: string[]) => {
    form.setValue(name, value, { shouldDirty: true, shouldValidate: true });
  };
  const setBooleanFieldValue = (name: "override_conflicts", value: boolean) => {
    form.setValue(name, value, { shouldDirty: true, shouldValidate: true });
  };
  const toggleArrayValue = (values: string[], value: string, checked: boolean) =>
    checked ? Array.from(new Set([...values, value])) : values.filter((currentValue) => currentValue !== value);
  const mutation = useMutation({
    mutationFn: async (values: FormValues) => {
      const formData = new FormData();
      formData.set("name", values.name);
      formData.set("venue", values.venue);
      formData.set("discipline", values.discipline);
      formData.set("category", values.category);
      formData.set("gender_mode", values.gender_mode);
      formData.set("start_time", values.start_time);
      formData.set("end_time", values.end_time);
      formData.set("court", values.court);
      formData.set("status", values.status);
      formData.set("notes", values.notes);
      formData.set("override_conflicts", String(values.override_conflicts));

      for (const coachId of values.coach_ids) {
        formData.append("coach_ids", coachId);
      }

      for (const weekday of values.weekdays) {
        formData.append("weekdays", weekday);
      }

      if (group) {
        formData.set("id", String(group.id));
      }

      return action(formData);
    },
    onError: () => {
      toast.error(messages.toasts.error);
    },
    onSuccess: (result, values) => {
      if (!result.ok) {
        setConflicts(result.conflicts ?? []);
        toast.error(result.message ?? messages.conflicts.blockedToast);
        return;
      }

      setConflicts([]);
      form.reset(values);
      toast.success(mode === "create" ? messages.toasts.createSuccess : messages.toasts.updateSuccess);
      router.replace(cancelHref);
      router.refresh();
    },
  });
  const SubmitIcon = mode === "create" ? Plus : Pencil;

  return (
    <form className="grid gap-4" onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
      {conflicts.length > 0 ? (
        <div className="rounded-md border border-warning/45 bg-surface px-3 py-3">
          <div className="flex items-center gap-2">
            <AlertTriangle aria-hidden className="h-4 w-4 text-warning" />
            <h4 className="text-sm font-semibold">{messages.conflicts.title}</h4>
          </div>
          <ul className="mt-2 grid gap-1 text-sm text-muted">
            {conflicts.map((conflict) => (
              <li
                key={`${conflict.type}-${conflict.resource_id}-${conflict.class_group_id}-${conflict.weekday}-${conflict.start_time}-${conflict.end_time}`}
              >
                {messages.conflicts.types[conflict.type]}: {messages.weekdays[conflict.weekday]}{" "}
                {conflict.start_time.slice(0, 5)}-{conflict.end_time.slice(0, 5)}, {conflict.resource_name},{" "}
                {conflict.class_group_name}
              </li>
            ))}
          </ul>
          {canOverrideConflicts ? (
            <div className="mt-3 flex items-center gap-2">
              <Checkbox
                checked={overrideConflicts}
                id="override_conflicts"
                onCheckedChange={(checked) => setBooleanFieldValue("override_conflicts", checked === true)}
              />
              <Label className="text-sm" htmlFor="override_conflicts">
                {messages.conflicts.overrideLabel}
              </Label>
            </div>
          ) : (
            <p className="mt-3 text-sm text-muted">{messages.conflicts.noOverride}</p>
          )}
        </div>
      ) : null}

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <Field label={messages.fields.name} error={form.formState.errors.name?.message}>
          <Input disabled={mutation.isPending} {...form.register("name")} />
        </Field>
        <SelectField label={messages.fields.venue} error={form.formState.errors.venue?.message}>
          <SelectControl
            disabled={mutation.isPending}
            onValueChange={(value) => {
              setStringFieldValue("venue", value);
              setStringFieldValue("court", "");
            }}
            options={options.venues
              .filter((venue) => venue.status === "active")
              .map((venue) => ({ label: venue.name, value: String(venue.id) }))}
            placeholder={messages.fields.selectPlaceholder}
            value={form.watch("venue")}
          />
        </SelectField>
        <SelectField label={messages.fields.discipline} error={form.formState.errors.discipline?.message}>
          <SelectControl
            disabled={mutation.isPending}
            onValueChange={(value) => setStringFieldValue("discipline", value)}
            options={options.disciplines
              .filter((discipline) => discipline.status === "active")
              .map((discipline) => ({ label: discipline.name, value: String(discipline.id) }))}
            placeholder={messages.fields.selectPlaceholder}
            value={form.watch("discipline")}
          />
        </SelectField>
        <SelectField label={messages.fields.category} error={form.formState.errors.category?.message}>
          <SelectControl
            disabled={mutation.isPending}
            onValueChange={(value) => setStringFieldValue("category", value)}
            options={options.categories
              .filter((category) => category.status === "active")
              .map((category) => ({ label: category.name, value: String(category.id) }))}
            placeholder={messages.fields.selectPlaceholder}
            value={form.watch("category")}
          />
        </SelectField>
        <SelectField label={messages.fields.genderMode} error={form.formState.errors.gender_mode?.message}>
          <SelectControl
            disabled={mutation.isPending}
            onValueChange={(value) => setStringFieldValue("gender_mode", value)}
            options={[
              { label: messages.genderModes.male, value: "male" },
              { label: messages.genderModes.female, value: "female" },
              { label: messages.genderModes.mixed, value: "mixed" },
            ]}
            placeholder={messages.fields.selectPlaceholder}
            value={form.watch("gender_mode")}
          />
        </SelectField>
        <SelectField label={messages.fields.court} error={form.formState.errors.court?.message}>
          <SelectControl
            disabled={mutation.isPending}
            onValueChange={(value) => setStringFieldValue("court", value)}
            options={visibleCourts.map((court) => ({ label: court.name, value: String(court.id) }))}
            placeholder={messages.fields.selectPlaceholder}
            value={form.watch("court")}
          />
        </SelectField>
        <Fieldset label={messages.fields.weekdays} error={form.formState.errors.weekdays?.message}>
          <div className="grid gap-2 rounded-md border border-border bg-surface-raised p-2 sm:grid-cols-2">
            {messages.weekdays.map((weekday, index) => (
              <div className="flex min-h-8 items-center gap-2 rounded-md px-2 transition-colors hover:bg-surface-soft" key={weekday}>
                <Checkbox
                  checked={selectedWeekdays.includes(String(index))}
                  disabled={mutation.isPending}
                  id={`weekday-${index}`}
                  onCheckedChange={(checked) =>
                    setArrayFieldValue("weekdays", toggleArrayValue(selectedWeekdays, String(index), checked === true))
                  }
                />
                <Label className="text-sm" htmlFor={`weekday-${index}`}>
                  {weekday}
                </Label>
              </div>
            ))}
          </div>
        </Fieldset>
        <Field label={messages.fields.startTime} error={form.formState.errors.start_time?.message}>
          <Input disabled={mutation.isPending} type="time" {...form.register("start_time")} />
        </Field>
        <Field label={messages.fields.endTime} error={form.formState.errors.end_time?.message}>
          <Input disabled={mutation.isPending} type="time" {...form.register("end_time")} />
        </Field>
        <SelectField label={messages.fields.status} error={form.formState.errors.status?.message}>
          <SelectControl
            disabled={mutation.isPending}
            onValueChange={(value) => setStringFieldValue("status", value)}
            options={[
              { label: messages.status.active, value: "active" },
              { label: messages.status.inactive, value: "inactive" },
            ]}
            placeholder={messages.fields.selectPlaceholder}
            value={form.watch("status")}
          />
        </SelectField>
        <SelectField label={messages.fields.coaches} error={form.formState.errors.coach_ids?.message}>
          <div className="grid max-h-32 gap-2 overflow-y-auto rounded-md border border-border bg-surface-raised p-2">
            {options.coaches.map((coach) => (
              <div className="flex min-h-8 items-center gap-2 rounded-md px-2 transition-colors hover:bg-surface-soft" key={coach.id}>
                <Checkbox
                  checked={selectedCoachIds.includes(String(coach.id))}
                  disabled={mutation.isPending}
                  id={`coach-${coach.id}`}
                  onCheckedChange={(checked) =>
                    setArrayFieldValue("coach_ids", toggleArrayValue(selectedCoachIds, String(coach.id), checked === true))
                  }
                />
                <Label className="text-sm" htmlFor={`coach-${coach.id}`}>
                  {coach.name || coach.email}
                </Label>
              </div>
            ))}
          </div>
        </SelectField>
        <Field label={messages.fields.notes} error={form.formState.errors.notes?.message}>
          <Input disabled={mutation.isPending} {...form.register("notes")} />
        </Field>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          className="w-fit gap-2"
          disabled={mutation.isPending || (mode === "edit" && !form.formState.isDirty)}
          type="submit"
        >
          <SubmitIcon aria-hidden className="h-4 w-4" />
          {mode === "create" ? messages.createAction : messages.saveAction}
        </Button>
        <Button asChild variant="outline">
          <Link href={cancelHref}>{messages.cancelAction}</Link>
        </Button>
      </div>
    </form>
  );
}

function SelectControl({
  disabled,
  onValueChange,
  options,
  placeholder,
  value,
}: {
  disabled?: boolean;
  onValueChange: (value: string) => void;
  options: SelectOption[];
  placeholder: string;
  value: string;
}) {
  return (
    <Select disabled={disabled} onValueChange={onValueChange} value={value}>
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

function Fieldset({
  children,
  error,
  label,
}: {
  children: ReactNode;
  error?: string;
  label: string;
}) {
  return (
    <fieldset className="grid gap-1">
      <legend className="text-sm font-medium">{label}</legend>
      {children}
      {error ? <span className="text-xs text-destructive">{error}</span> : null}
    </fieldset>
  );
}
