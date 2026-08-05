"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { QueryClient, QueryClientProvider, useMutation } from "@tanstack/react-query";
import { Plus, Save } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { type FieldErrors, type FieldValues, type UseFormRegister, type UseFormSetValue, useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Student, StudentContact } from "@/features/students/api";
import type { getMessages } from "@/lib/i18n/messages";

type StudentMessages = ReturnType<typeof getMessages>["students"];
type StudentAction = (formData: FormData) => void | Promise<void>;
type StudentFormValues = FieldValues;

const genderValues = ["female", "male", "other"] as const;
const statusValues = ["active", "inactive", "suspended"] as const;

function optionalText() {
  return z.preprocess((value) => (value === "" ? undefined : value), z.string().optional());
}

function requiredText(message: string) {
  return z.string().trim().min(1, message);
}

function buildStudentSchema(messages: StudentMessages) {
  return z
    .object({
      first_name: requiredText(messages.validation.required),
      last_name: requiredText(messages.validation.required),
      birth_date: requiredText(messages.validation.required),
      gender: z.enum(genderValues),
      identity_document: optionalText(),
      email: optionalText().refine((value) => value === undefined || value.includes("@"), messages.validation.email),
      phone: optionalText(),
      status: z.enum(statusValues),
      medical_notes: optionalText(),
      primary_guardian_first_name: optionalText(),
      primary_guardian_last_name: optionalText(),
      primary_guardian_email: optionalText().refine((value) => value === undefined || value.includes("@"), messages.validation.email),
      primary_guardian_phone: optionalText(),
      primary_guardian_identity_document: optionalText(),
      primary_guardian_address: optionalText(),
      primary_relationship: optionalText(),
      primary_notes: optionalText(),
      additional_guardian_first_name: optionalText(),
      additional_guardian_last_name: optionalText(),
      additional_guardian_email: optionalText().refine((value) => value === undefined || value.includes("@"), messages.validation.email),
      additional_guardian_phone: optionalText(),
      additional_guardian_identity_document: optionalText(),
      additional_guardian_address: optionalText(),
      additional_relationship: optionalText(),
      additional_can_pay: z.boolean().default(false),
      additional_receives_notifications: z.boolean().default(false),
      additional_can_authorize_pickup: z.boolean().default(false),
      additional_is_emergency_contact: z.boolean().default(false),
      additional_notes: optionalText(),
    })
    .superRefine((values, context) => {
      const birthDate = new Date(`${values.birth_date}T00:00:00`);
      const today = new Date();
      let age = today.getFullYear() - birthDate.getFullYear();

      if (Number.isNaN(age)) {
        return;
      }

      if (
        today.getMonth() < birthDate.getMonth() ||
        (today.getMonth() === birthDate.getMonth() && today.getDate() < birthDate.getDate())
      ) {
        age -= 1;
      }

      if (age >= 18) {
        if (!values.email) {
          context.addIssue({ code: "custom", message: messages.validation.adultEmail, path: ["email"] });
        }

        if (!values.phone) {
          context.addIssue({ code: "custom", message: messages.validation.adultPhone, path: ["phone"] });
        }
      } else if (
        !values.primary_guardian_first_name ||
        !values.primary_guardian_last_name ||
        !values.primary_guardian_email ||
        !values.primary_guardian_phone ||
        !values.primary_relationship
      ) {
        context.addIssue({
          code: "custom",
          message: messages.validation.primaryGuardian,
          path: ["primary_guardian_first_name"],
        });
      }
    });
}

function isMinorBirthDate(value: unknown) {
  if (typeof value !== "string" || value.length === 0) {
    return false;
  }

  const birthDate = new Date(`${value}T00:00:00`);
  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();

  if (Number.isNaN(age)) {
    return false;
  }

  if (
    today.getMonth() < birthDate.getMonth() ||
    (today.getMonth() === birthDate.getMonth() && today.getDate() < birthDate.getDate())
  ) {
    age -= 1;
  }

  return age < 18;
}

function contactByPriority(student: Student | undefined, primary: boolean) {
  return student?.contacts.find((contact) => contact.is_primary === primary);
}

function contactDefaults(contact: StudentContact | undefined, prefix: "primary" | "additional") {
  return {
    [`${prefix}_guardian_first_name`]: contact?.guardian.first_name ?? "",
    [`${prefix}_guardian_last_name`]: contact?.guardian.last_name ?? "",
    [`${prefix}_guardian_email`]: contact?.guardian.email ?? "",
    [`${prefix}_guardian_phone`]: contact?.guardian.phone ?? "",
    [`${prefix}_guardian_identity_document`]: contact?.guardian.identity_document ?? "",
    [`${prefix}_guardian_address`]: contact?.guardian.address ?? "",
    [`${prefix}_relationship`]: contact?.relationship ?? "",
    [`${prefix}_notes`]: contact?.notes ?? "",
  };
}

function defaultValues(student?: Student): StudentFormValues {
  const primary = contactByPriority(student, true);
  const additional = student?.contacts.find((contact) => !contact.is_primary);

  return {
    first_name: student?.first_name ?? "",
    last_name: student?.last_name ?? "",
    birth_date: student?.birth_date ?? "",
    gender: student?.gender ?? "female",
    identity_document: student?.identity_document ?? "",
    email: student?.email ?? "",
    phone: student?.phone ?? "",
    status: student?.status ?? "active",
    medical_notes: student?.medical_notes ?? "",
    ...contactDefaults(primary, "primary"),
    ...contactDefaults(additional, "additional"),
    additional_can_pay: additional?.can_pay ?? false,
    additional_receives_notifications: additional?.receives_notifications ?? false,
    additional_can_authorize_pickup: additional?.can_authorize_pickup ?? false,
    additional_is_emergency_contact: additional?.is_emergency_contact ?? false,
  };
}

export function StudentsManagementClient({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

export function StudentForm({
  action,
  cancelHref,
  messages,
  mode,
  student,
}: {
  action: StudentAction;
  cancelHref: string;
  messages: StudentMessages;
  mode: "create" | "edit";
  student?: Student;
}) {
  const router = useRouter();
  const form = useForm<StudentFormValues>({
    defaultValues: defaultValues(student),
    resolver: zodResolver(buildStudentSchema(messages)) as never,
  });
  const existingAdditionalContact = student?.contacts.find((contact) => !contact.is_primary);
  const [additionalContactOpen, setAdditionalContactOpen] = useState(Boolean(existingAdditionalContact));
  const isMinor = isMinorBirthDate(form.watch("birth_date"));
  const mutation = useMutation({
    mutationFn: async (values: StudentFormValues) => {
      const formData = new FormData();

      for (const [key, value] of Object.entries(values)) {
        formData.set(key, String(value));
      }

      if (student) {
        formData.set("id", String(student.id));
      }
      formData.set("include_primary_contact", String(isMinor));
      formData.set("include_additional_contact", String(isMinor && additionalContactOpen));

      await action(formData);
    },
    onError: () => {
      toast.error(messages.toasts.error);
    },
    onSuccess: (_result, values) => {
      form.reset(values);
      toast.success(mode === "create" ? messages.toasts.createSuccess : messages.toasts.updateSuccess);
      router.replace(cancelHref);
      router.refresh();
    },
  });
  const requireDirty = mode === "edit";
  const fieldProps = { errors: form.formState.errors, register: form.register };

  return (
    <form className="grid gap-5" onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
      <FormSection description={messages.sections.studentDescription} title={messages.sections.student}>
        <TextField label={messages.fields.firstName} name="first_name" required {...fieldProps} />
        <TextField label={messages.fields.lastName} name="last_name" required {...fieldProps} />
        <TextField label={messages.fields.birthDate} name="birth_date" required type="date" {...fieldProps} />
        <SelectField label={messages.fields.gender} name="gender" {...fieldProps}>
          {genderValues.map((gender) => (
            <option key={gender} value={gender}>
              {messages.gender[gender]}
            </option>
          ))}
        </SelectField>
        <TextField label={messages.fields.identityDocument} name="identity_document" {...fieldProps} />
        <TextField label={messages.fields.email} name="email" type="email" {...fieldProps} />
        <TextField label={messages.fields.phone} name="phone" {...fieldProps} />
        <SelectField label={messages.fields.status} name="status" {...fieldProps}>
          {statusValues.map((status) => (
            <option key={status} value={status}>
              {messages.status[status]}
            </option>
          ))}
        </SelectField>
        <TextField className="md:col-span-2 xl:col-span-3" label={messages.fields.medicalNotes} name="medical_notes" {...fieldProps} />
      </FormSection>

      {isMinor ? (
        <>
          <FormSection description={messages.sections.primaryDescription} title={messages.sections.primaryGuardian}>
            <TextField label={messages.fields.guardianFirstName} name="primary_guardian_first_name" {...fieldProps} />
            <TextField label={messages.fields.guardianLastName} name="primary_guardian_last_name" {...fieldProps} />
            <TextField label={messages.fields.guardianEmail} name="primary_guardian_email" type="email" {...fieldProps} />
            <TextField label={messages.fields.guardianPhone} name="primary_guardian_phone" {...fieldProps} />
            <TextField label={messages.fields.relationship} name="primary_relationship" {...fieldProps} />
            <TextField label={messages.fields.guardianDocument} name="primary_guardian_identity_document" {...fieldProps} />
            <TextField className="md:col-span-2" label={messages.fields.guardianAddress} name="primary_guardian_address" {...fieldProps} />
            <TextField label={messages.fields.notes} name="primary_notes" {...fieldProps} />
          </FormSection>

          {additionalContactOpen ? (
            <FormSection
              action={
                <Button size="sm" type="button" variant="outline" onClick={() => setAdditionalContactOpen(false)}>
                  {messages.removeAdditionalContactAction}
                </Button>
              }
              description={messages.sections.additionalDescription}
              title={messages.sections.additionalContact}
            >
              <TextField label={messages.fields.guardianFirstName} name="additional_guardian_first_name" {...fieldProps} />
              <TextField label={messages.fields.guardianLastName} name="additional_guardian_last_name" {...fieldProps} />
              <TextField label={messages.fields.guardianEmail} name="additional_guardian_email" type="email" {...fieldProps} />
              <TextField label={messages.fields.guardianPhone} name="additional_guardian_phone" {...fieldProps} />
              <TextField label={messages.fields.relationship} name="additional_relationship" {...fieldProps} />
              <TextField label={messages.fields.guardianDocument} name="additional_guardian_identity_document" {...fieldProps} />
              <TextField className="md:col-span-2" label={messages.fields.guardianAddress} name="additional_guardian_address" {...fieldProps} />
              <TextField label={messages.fields.notes} name="additional_notes" {...fieldProps} />
              <div className="grid gap-2 md:col-span-2 xl:col-span-3">
                <CheckboxField control={form.setValue} label={messages.permissions.canPay} name="additional_can_pay" value={Boolean(form.watch("additional_can_pay"))} />
                <CheckboxField
                  control={form.setValue}
                  label={messages.permissions.receivesNotifications}
                  name="additional_receives_notifications"
                  value={Boolean(form.watch("additional_receives_notifications"))}
                />
                <CheckboxField
                  control={form.setValue}
                  label={messages.permissions.canAuthorizePickup}
                  name="additional_can_authorize_pickup"
                  value={Boolean(form.watch("additional_can_authorize_pickup"))}
                />
                <CheckboxField
                  control={form.setValue}
                  label={messages.permissions.isEmergencyContact}
                  name="additional_is_emergency_contact"
                  value={Boolean(form.watch("additional_is_emergency_contact"))}
                />
              </div>
            </FormSection>
          ) : (
            <div className="border-t border-border pt-4">
              <Button className="gap-2" type="button" variant="outline" onClick={() => setAdditionalContactOpen(true)}>
                <Plus aria-hidden className="h-4 w-4" />
                {messages.addAdditionalContactAction}
              </Button>
            </div>
          )}
        </>
      ) : null}

      <FormErrors errors={form.formState.errors} messages={messages} />

      <div className="flex flex-wrap items-center gap-2">
        <Button className="w-fit gap-2" disabled={mutation.isPending || (requireDirty && !form.formState.isDirty)} type="submit">
          <Save aria-hidden className="h-4 w-4" />
          {mode === "create" ? messages.createSaveAction : messages.saveAction}
        </Button>
        <Button asChild variant="outline">
          <Link href={cancelHref}>{messages.cancelAction}</Link>
        </Button>
      </div>
    </form>
  );
}

function FormSection({
  action,
  children,
  description,
  title,
}: {
  action?: ReactNode;
  children: ReactNode;
  description: string;
  title: string;
}) {
  return (
    <fieldset className="grid gap-3 border-t border-border pt-4 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <legend className="text-sm font-semibold">{title}</legend>
          <p className="mt-1 text-sm leading-6 text-muted">{description}</p>
        </div>
        {action}
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{children}</div>
    </fieldset>
  );
}

function TextField({
  className,
  errors,
  label,
  name,
  register,
  required = false,
  type = "text",
}: {
  className?: string;
  errors: FieldErrors<StudentFormValues>;
  label: string;
  name: string;
  register: UseFormRegister<StudentFormValues>;
  required?: boolean;
  type?: string;
}) {
  const error = errors[name]?.message;

  return (
    <Label className={`grid gap-1 ${className ?? ""}`}>
      {label}
      <Input required={required} type={type} {...register(name)} />
      {error ? <span className="text-xs text-destructive">{String(error)}</span> : null}
    </Label>
  );
}

function SelectField({
  children,
  errors,
  label,
  name,
  register,
}: {
  children: ReactNode;
  errors: FieldErrors<StudentFormValues>;
  label: string;
  name: string;
  register: UseFormRegister<StudentFormValues>;
}) {
  const error = errors[name]?.message;

  return (
    <Label className="grid gap-1">
      {label}
      <select className="h-10 rounded-md border border-border bg-surface-raised px-3 text-sm text-foreground" {...register(name)}>
        {children}
      </select>
      {error ? <span className="text-xs text-destructive">{String(error)}</span> : null}
    </Label>
  );
}

function CheckboxField({
  control,
  label,
  name,
  value,
}: {
  control: UseFormSetValue<StudentFormValues>;
  label: string;
  name: string;
  value: boolean;
}) {
  return (
    <label className="flex items-center gap-2 text-sm text-foreground">
      <Checkbox checked={value} onCheckedChange={(checkedValue) => control(name, checkedValue === true, { shouldDirty: true })} />
      {label}
    </label>
  );
}

function FormErrors({
  errors,
  messages,
}: {
  errors: FieldErrors<StudentFormValues>;
  messages: StudentMessages;
}) {
  const firstError = Object.values(errors)[0]?.message;

  if (!firstError) {
    return null;
  }

  return (
    <div className="rounded-md border border-destructive/45 bg-background px-3 py-2 text-sm text-destructive">
      <span className="font-semibold">{messages.validation.summary}</span> {String(firstError)}
    </div>
  );
}
