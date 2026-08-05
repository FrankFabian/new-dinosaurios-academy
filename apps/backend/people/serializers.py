from django.utils import timezone
from django.db import transaction
from rest_framework import serializers

from .models import Guardian, Student, StudentGuardian


def collapse_spaces(value):
    return " ".join(str(value).strip().split())


def nullable_text(value, *, collapse=False):
    if value is None:
        return None

    text = str(value).strip()

    if collapse:
        text = collapse_spaces(text)

    return text or None


def normalize_email(value):
    text = nullable_text(value)

    return text.lower() if text else None


def age_on(date_of_birth, today=None):
    current_date = today or timezone.localdate()
    years = current_date.year - date_of_birth.year

    if (current_date.month, current_date.day) < (date_of_birth.month, date_of_birth.day):
        years -= 1

    return years


class GuardianSerializer(serializers.ModelSerializer):
    class Meta:
        model = Guardian
        fields = ["id", "first_name", "last_name", "email", "phone", "identity_document", "address"]
        read_only_fields = ["id"]
        extra_kwargs = {
            "email": {"allow_blank": True, "allow_null": True, "required": False},
            "identity_document": {"allow_blank": True, "allow_null": True, "required": False},
            "address": {"allow_blank": True, "allow_null": True, "required": False},
        }

    def validate(self, attrs):
        attrs = super().validate(attrs)

        for field in ["first_name", "last_name"]:
            if field in attrs:
                attrs[field] = collapse_spaces(attrs[field])

        for field in ["phone", "identity_document", "address"]:
            if field in attrs:
                attrs[field] = nullable_text(attrs[field], collapse=field in {"phone", "identity_document"})

        if "email" in attrs:
            attrs["email"] = normalize_email(attrs["email"])

        return attrs


class StudentGuardianSerializer(serializers.ModelSerializer):
    guardian = GuardianSerializer()

    class Meta:
        model = StudentGuardian
        fields = [
            "id",
            "guardian",
            "relationship",
            "is_primary",
            "can_pay",
            "receives_notifications",
            "can_authorize_pickup",
            "is_emergency_contact",
            "notes",
        ]
        read_only_fields = ["id"]
        extra_kwargs = {
            "can_pay": {"required": False},
            "receives_notifications": {"required": False},
            "can_authorize_pickup": {"required": False},
            "is_emergency_contact": {"required": False},
            "notes": {"allow_blank": True, "allow_null": True, "required": False},
        }

    def validate(self, attrs):
        attrs = super().validate(attrs)

        if "relationship" in attrs:
            attrs["relationship"] = collapse_spaces(attrs["relationship"])

        if "notes" in attrs:
            attrs["notes"] = nullable_text(attrs["notes"])

        return attrs


class StudentSerializer(serializers.ModelSerializer):
    age_group = serializers.SerializerMethodField()
    contacts = StudentGuardianSerializer(source="guardian_relationships", many=True, required=False)

    class Meta:
        model = Student
        fields = [
            "id",
            "first_name",
            "last_name",
            "birth_date",
            "gender",
            "identity_document",
            "email",
            "phone",
            "status",
            "medical_notes",
            "photo",
            "qr_token",
            "age_group",
            "contacts",
        ]
        read_only_fields = ["id", "qr_token", "age_group"]
        extra_kwargs = {
            "identity_document": {"allow_blank": True, "allow_null": True, "required": False},
            "email": {"allow_blank": True, "allow_null": True, "required": False},
            "phone": {"allow_blank": True, "allow_null": True, "required": False},
            "medical_notes": {"allow_blank": True, "allow_null": True, "required": False},
            "photo": {"allow_blank": True, "allow_null": True, "required": False},
            "status": {"required": False},
        }

    def get_age_group(self, student):
        return "adult" if age_on(student.birth_date) >= 18 else "minor"

    def validate(self, attrs):
        attrs = super().validate(attrs)
        errors = {}

        for field in ["first_name", "last_name"]:
            if field in attrs:
                attrs[field] = collapse_spaces(attrs[field])

        for field in ["identity_document", "phone", "medical_notes", "photo"]:
            if field in attrs:
                attrs[field] = nullable_text(attrs[field], collapse=field in {"identity_document", "phone"})

        if "email" in attrs:
            attrs["email"] = normalize_email(attrs["email"])

        birth_date = attrs.get("birth_date", getattr(self.instance, "birth_date", None))
        email = attrs.get("email", getattr(self.instance, "email", None))
        phone = attrs.get("phone", getattr(self.instance, "phone", None))
        incoming_contacts = attrs.get("guardian_relationships")

        if birth_date and age_on(birth_date) >= 18:
            if not email:
                errors["email"] = ["Adult students require email."]

            if not phone:
                errors["phone"] = ["Adult students require phone."]
        elif birth_date:
            has_primary_guardian = False

            if incoming_contacts is not None:
                has_primary_guardian = any(contact.get("is_primary") for contact in incoming_contacts)
            elif self.instance is not None:
                has_primary_guardian = self.instance.guardian_relationships.filter(is_primary=True).exists()

            if not has_primary_guardian:
                errors["contacts"] = ["Minor students require a primary guardian."]

        if errors:
            raise serializers.ValidationError(errors)

        return attrs

    @transaction.atomic
    def create(self, validated_data):
        contacts = validated_data.pop("guardian_relationships", [])
        student = Student.objects.create(**validated_data)
        self.replace_contacts(student, contacts)

        return student

    @transaction.atomic
    def update(self, instance, validated_data):
        contacts = validated_data.pop("guardian_relationships", None)

        for field, value in validated_data.items():
            setattr(instance, field, value)

        instance.save()

        if contacts is not None:
            instance.guardian_relationships.all().delete()
            self.replace_contacts(instance, contacts)

        return instance

    def replace_contacts(self, student, contacts):
        for contact in contacts:
            guardian_data = contact.pop("guardian")
            guardian = Guardian.objects.create(**guardian_data)
            is_primary = contact.get("is_primary", False)

            if is_primary:
                contact.setdefault("can_pay", True)
                contact.setdefault("receives_notifications", True)
                contact.setdefault("can_authorize_pickup", True)

            StudentGuardian.objects.create(student=student, guardian=guardian, **contact)
