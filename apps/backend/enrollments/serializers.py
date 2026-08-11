from decimal import Decimal

from django.db.models import Q
from rest_framework import serializers

from academics.models import ClassGroup

from .models import Enrollment, PriceRule, Scholarship


def nullable_text(value):
    if value is None:
        return None

    text = str(value).strip()

    return text or None


def get_suggested_price_rule(class_group, effective_category, starts_on):
    weekly_frequency = class_group.schedules.values("weekday").distinct().count()

    return (
        PriceRule.objects.filter(
            venue=class_group.venue,
            discipline=class_group.discipline,
            category=effective_category,
            gender_mode=class_group.gender_mode,
            weekly_frequency=weekly_frequency,
            status="active",
            starts_on__lte=starts_on,
        )
        .filter(Q(ends_on__isnull=True) | Q(ends_on__gte=starts_on))
        .order_by("-starts_on", "-id")
        .first()
    )


def calculate_discount_amount(enrollment, scholarship):
    if scholarship.discount_type == "percentage":
        return enrollment.base_monthly_price_snapshot * scholarship.value / Decimal("100")

    return scholarship.value


def filter_overlapping_scholarships(queryset, starts_on, ends_on):
    queryset = queryset.filter(Q(ends_on__isnull=True) | Q(ends_on__gte=starts_on))

    if ends_on is not None:
        queryset = queryset.filter(starts_on__lte=ends_on)

    return queryset


def recalculate_enrollment_final_price(enrollment):
    discount_total = Decimal("0.00")
    applicable_scholarships = Scholarship.objects.filter(
        student=enrollment.student,
        status="active",
    )

    if enrollment.ends_on is not None:
        applicable_scholarships = applicable_scholarships.filter(starts_on__lte=enrollment.ends_on)

    applicable_scholarships = applicable_scholarships.filter(Q(ends_on__isnull=True) | Q(ends_on__gte=enrollment.starts_on))
    specific_scholarships = applicable_scholarships.filter(enrollment=enrollment)
    scholarships = specific_scholarships if specific_scholarships.exists() else applicable_scholarships.filter(enrollment__isnull=True)

    for scholarship in scholarships:
        discount_total += calculate_discount_amount(enrollment, scholarship)

    enrollment.final_monthly_price_snapshot = max(enrollment.base_monthly_price_snapshot - discount_total, Decimal("0.00"))
    enrollment.save(update_fields=["final_monthly_price_snapshot"])


class PriceRuleSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source="category.name", read_only=True)
    discipline_name = serializers.CharField(source="discipline.name", read_only=True)
    venue_name = serializers.CharField(source="venue.name", read_only=True)

    class Meta:
        model = PriceRule
        fields = [
            "id",
            "venue",
            "venue_name",
            "discipline",
            "discipline_name",
            "category",
            "category_name",
            "gender_mode",
            "weekly_frequency",
            "amount",
            "currency",
            "starts_on",
            "ends_on",
            "status",
        ]
        read_only_fields = ["id", "venue_name", "discipline_name", "category_name"]

        extra_kwargs = {
            "ends_on": {"allow_null": True, "required": False},
        }

    def validate(self, attrs):
        attrs = super().validate(attrs)
        amount = attrs.get("amount", getattr(self.instance, "amount", None))
        currency = attrs.get("currency", getattr(self.instance, "currency", "PEN"))
        starts_on = attrs.get("starts_on", getattr(self.instance, "starts_on", None))
        ends_on = attrs.get("ends_on", getattr(self.instance, "ends_on", None))
        weekly_frequency = attrs.get("weekly_frequency", getattr(self.instance, "weekly_frequency", None))
        errors = {}

        if amount is not None and amount <= 0:
            errors["amount"] = ["Amount must be greater than zero."]

        if currency != "PEN":
            errors["currency"] = ["Currency must be PEN."]

        if starts_on is not None and ends_on is not None and starts_on > ends_on:
            errors["ends_on"] = ["End date cannot be before start date."]

        if weekly_frequency is not None and (weekly_frequency < 1 or weekly_frequency > 7):
            errors["weekly_frequency"] = ["Weekly frequency must be between 1 and 7."]

        if errors:
            raise serializers.ValidationError(errors)

        return attrs


class EnrollmentSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source="effective_category.name", read_only=True)
    class_group_name = serializers.CharField(source="class_group.name", read_only=True)
    student_name = serializers.SerializerMethodField()

    class Meta:
        model = Enrollment
        fields = [
            "id",
            "student",
            "student_name",
            "class_group",
            "class_group_name",
            "effective_category",
            "category_name",
            "starts_on",
            "ends_on",
            "status",
            "price_rule",
            "currency",
            "base_monthly_price_snapshot",
            "final_monthly_price_snapshot",
            "pricing_notes",
        ]
        read_only_fields = [
            "id",
            "student_name",
            "class_group_name",
            "category_name",
            "price_rule",
            "currency",
            "base_monthly_price_snapshot",
            "final_monthly_price_snapshot",
        ]

        extra_kwargs = {
            "ends_on": {"allow_null": True, "required": False},
            "pricing_notes": {"allow_blank": True, "allow_null": True, "required": False},
        }

    def get_student_name(self, enrollment):
        return str(enrollment.student)

    def validate_class_group(self, class_group: ClassGroup):
        if class_group.status != "active":
            raise serializers.ValidationError("Enrollments can only use active class groups.")

        return class_group

    def validate(self, attrs):
        attrs = super().validate(attrs)
        class_group = attrs.get("class_group", getattr(self.instance, "class_group", None))
        effective_category = attrs.get("effective_category", getattr(self.instance, "effective_category", None))
        starts_on = attrs.get("starts_on", getattr(self.instance, "starts_on", None))
        ends_on = attrs.get("ends_on", getattr(self.instance, "ends_on", None))

        if "pricing_notes" in attrs:
            attrs["pricing_notes"] = nullable_text(attrs["pricing_notes"])

        if starts_on is not None and ends_on is not None and starts_on > ends_on:
            raise serializers.ValidationError({"ends_on": ["End date cannot be before start date."]})

        if self.instance is None and class_group is not None and effective_category is not None and starts_on is not None:
            price_rule = get_suggested_price_rule(class_group, effective_category, starts_on)

            if price_rule is None:
                raise serializers.ValidationError({"price_rule": ["No active price rule matches this enrollment."]})

            self._price_rule = price_rule

        return attrs

    def create(self, validated_data):
        request = self.context.get("request")
        user = getattr(request, "user", None)
        price_rule = self._price_rule

        enrollment = Enrollment.objects.create(
            price_rule=price_rule,
            currency=price_rule.currency,
            base_monthly_price_snapshot=price_rule.amount,
            final_monthly_price_snapshot=price_rule.amount,
            created_by=user if getattr(user, "is_authenticated", False) else None,
            **validated_data,
        )
        recalculate_enrollment_final_price(enrollment)

        return enrollment


class ScholarshipSerializer(serializers.ModelSerializer):
    class Meta:
        model = Scholarship
        fields = [
            "id",
            "student",
            "enrollment",
            "discount_type",
            "value",
            "starts_on",
            "ends_on",
            "reason",
            "status",
            "created_by",
            "revoked_by",
        ]
        read_only_fields = ["id", "created_by", "revoked_by"]

        extra_kwargs = {
            "enrollment": {"allow_null": True, "required": False},
            "ends_on": {"allow_null": True, "required": False},
        }

    def validate(self, attrs):
        attrs = super().validate(attrs)
        enrollment = attrs.get("enrollment", getattr(self.instance, "enrollment", None))
        student = attrs.get("student", getattr(self.instance, "student", None))
        discount_type = attrs.get("discount_type", getattr(self.instance, "discount_type", None))
        value = attrs.get("value", getattr(self.instance, "value", None))
        starts_on = attrs.get("starts_on", getattr(self.instance, "starts_on", None))
        ends_on = attrs.get("ends_on", getattr(self.instance, "ends_on", None))
        errors = {}

        if enrollment is not None and student is not None and enrollment.student_id != student.id:
            errors["enrollment"] = ["Enrollment must belong to the selected student."]

        if value is not None and value <= 0:
            errors["value"] = ["Scholarship value must be greater than zero."]

        if discount_type == "percentage" and value is not None and value > 100:
            errors["value"] = ["Percentage scholarships cannot be greater than 100%."]

        if discount_type == "fixed_amount" and enrollment is not None and value is not None:
            if value > enrollment.base_monthly_price_snapshot:
                errors["value"] = ["Fixed scholarships cannot exceed the enrollment base price."]

        if not nullable_text(attrs.get("reason", getattr(self.instance, "reason", None))):
            errors["reason"] = ["Reason is required."]

        if "reason" in attrs:
            attrs["reason"] = nullable_text(attrs["reason"])

        if starts_on is not None and ends_on is not None and starts_on > ends_on:
            errors["ends_on"] = ["End date cannot be before start date."]

        if enrollment is not None and starts_on is not None:
            overlapping_scholarships = filter_overlapping_scholarships(
                Scholarship.objects.filter(enrollment=enrollment, status="active"),
                starts_on,
                ends_on,
            )

            if self.instance is not None:
                overlapping_scholarships = overlapping_scholarships.exclude(id=self.instance.id)

            if overlapping_scholarships.exists():
                errors["enrollment"] = ["An active scholarship already overlaps this enrollment."]

        if enrollment is None and student is not None and starts_on is not None:
            overlapping_scholarships = filter_overlapping_scholarships(
                Scholarship.objects.filter(student=student, enrollment__isnull=True, status="active"),
                starts_on,
                ends_on,
            )

            if self.instance is not None:
                overlapping_scholarships = overlapping_scholarships.exclude(id=self.instance.id)

            if overlapping_scholarships.exists():
                errors["student"] = ["An active student-wide scholarship already overlaps this student."]

        if errors:
            raise serializers.ValidationError(errors)

        return attrs

    def create(self, validated_data):
        request = self.context.get("request")
        scholarship = Scholarship.objects.create(created_by=request.user, **validated_data)

        if scholarship.enrollment_id is not None:
            recalculate_enrollment_final_price(scholarship.enrollment)
        else:
            for enrollment in Enrollment.objects.filter(student=scholarship.student, status="active"):
                recalculate_enrollment_final_price(enrollment)

        return scholarship
