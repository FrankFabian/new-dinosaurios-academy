import re

from django.contrib.auth.models import User
from django.db import transaction
from rest_framework import serializers

from accounts.special_permissions import has_special_permission

from .models import Category, ClassGroup, ClassSchedule, Court, Discipline, Venue

MAX_SORT_ORDER = 999


def collapse_spaces(value):
    return " ".join(value.strip().split())


def nullable_text(value, *, collapse=False):
    if value is None:
        return None

    text = str(value).strip()

    if collapse:
        text = collapse_spaces(text)

    return text or None


def has_case_insensitive_duplicate(model, field, value, instance=None, **filters):
    queryset = model.objects.filter(**filters, **{f"{field}__iexact": value})

    if instance is not None:
        queryset = queryset.exclude(pk=instance.pk)

    return queryset.exists()


def validate_sort_order(attrs, errors):
    sort_order = attrs.get("sort_order")

    if sort_order is not None and (sort_order < 0 or sort_order > MAX_SORT_ORDER):
        errors["sort_order"] = ["Sort order must be between 0 and 999."]


def next_sort_order(model):
    highest = model.objects.order_by("-sort_order").values_list("sort_order", flat=True).first()

    return 0 if highest is None else min(highest + 1, MAX_SORT_ORDER)


def schedules_overlap(first_start, first_end, second_start, second_end):
    return first_start < second_end and first_end > second_start


def detect_schedule_conflicts(schedules, coaches, instance=None):
    conflicts = []
    coach_ids = {coach.id for coach in coaches}
    existing_schedules = (
        ClassSchedule.objects.select_related("class_group", "court")
        .prefetch_related("class_group__coaches")
        .filter(
            class_group__status="active",
        )
    )

    if instance is not None:
        existing_schedules = existing_schedules.exclude(class_group=instance)

    for schedule in schedules:
        court = schedule.get("court")
        weekday = schedule.get("weekday")
        start_time = schedule.get("start_time")
        end_time = schedule.get("end_time")

        if court is None or weekday is None or start_time is None or end_time is None:
            continue

        for existing in existing_schedules.filter(weekday=weekday):
            if not schedules_overlap(start_time, end_time, existing.start_time, existing.end_time):
                continue

            if existing.court_id == court.id:
                conflicts.append(
                    {
                        "type": "court",
                        "resource_id": court.id,
                        "resource_name": court.name,
                        "class_group_id": existing.class_group_id,
                        "class_group_name": existing.class_group.name,
                        "weekday": weekday,
                        "start_time": start_time.strftime("%H:%M"),
                        "end_time": end_time.strftime("%H:%M"),
                    }
                )

            matching_coaches = [coach for coach in existing.class_group.coaches.all() if coach.id in coach_ids]
            for coach in matching_coaches:
                conflicts.append(
                    {
                        "type": "coach",
                        "resource_id": coach.id,
                        "resource_name": coach.get_full_name() or coach.email,
                        "class_group_id": existing.class_group_id,
                        "class_group_name": existing.class_group.name,
                        "weekday": weekday,
                        "start_time": start_time.strftime("%H:%M"),
                        "end_time": end_time.strftime("%H:%M"),
                    }
                )

    return conflicts


class VenueSerializer(serializers.ModelSerializer):
    class Meta:
        model = Venue
        fields = ["id", "name", "address", "district", "google_maps_url", "notes", "status"]
        read_only_fields = ["id"]

        extra_kwargs = {
            "google_maps_url": {"allow_blank": True, "allow_null": True, "required": False},
            "notes": {"allow_blank": True, "allow_null": True, "required": False},
        }

    def validate(self, attrs):
        attrs = super().validate(attrs)

        for field in ["name", "address", "district"]:
            if field in attrs:
                attrs[field] = collapse_spaces(attrs[field])

        if "google_maps_url" in attrs:
            attrs["google_maps_url"] = nullable_text(attrs["google_maps_url"])

            if attrs["google_maps_url"] is not None and not attrs["google_maps_url"].startswith("https://"):
                raise serializers.ValidationError({"google_maps_url": ["Google Maps URL must use https."]})

        if "notes" in attrs:
            attrs["notes"] = nullable_text(attrs["notes"])

        name = attrs.get("name", getattr(self.instance, "name", None))
        if name and has_case_insensitive_duplicate(Venue, "name", name, self.instance):
            raise serializers.ValidationError({"name": ["A venue with this name already exists."]})

        return attrs


class CourtSerializer(serializers.ModelSerializer):
    venue_name = serializers.CharField(source="venue.name", read_only=True)

    class Meta:
        model = Court
        fields = ["id", "venue", "venue_name", "name", "status", "notes"]
        read_only_fields = ["id", "venue_name"]

        extra_kwargs = {
            "notes": {"allow_blank": True, "allow_null": True, "required": False},
        }

    def validate_venue(self, venue):
        if venue.status != "active":
            raise serializers.ValidationError("Courts can only be assigned to active venues.")

        return venue

    def validate(self, attrs):
        attrs = super().validate(attrs)

        if "name" in attrs:
            attrs["name"] = collapse_spaces(attrs["name"])

        if "notes" in attrs:
            attrs["notes"] = nullable_text(attrs["notes"])

        name = attrs.get("name", getattr(self.instance, "name", None))
        venue = attrs.get("venue", getattr(self.instance, "venue", None))
        court_status = attrs.get("status", getattr(self.instance, "status", None))

        if self.instance is not None and "venue" in attrs and attrs["venue"].pk != self.instance.venue_id:
            raise serializers.ValidationError({"venue": ["Court venue cannot be changed after creation."]})

        if court_status == "active" and venue is not None and venue.status == "inactive":
            raise serializers.ValidationError({"status": ["Court cannot be active while its venue is inactive."]})

        if name and venue and has_case_insensitive_duplicate(Court, "name", name, self.instance, venue=venue):
            raise serializers.ValidationError({"name": ["A court with this name already exists in this venue."]})

        return attrs


class DisciplineSerializer(serializers.ModelSerializer):
    class Meta:
        model = Discipline
        fields = ["id", "slug", "name", "sort_order", "status"]
        read_only_fields = ["id"]

    def validate(self, attrs):
        attrs = super().validate(attrs)
        errors = {}

        if "slug" in attrs:
            attrs["slug"] = collapse_spaces(attrs["slug"]).lower()

        if "name" in attrs:
            attrs["name"] = collapse_spaces(attrs["name"])

        slug = attrs.get("slug", getattr(self.instance, "slug", None))
        if slug and not re.fullmatch(r"[a-z0-9-]+", slug):
            errors["slug"] = ["Use lowercase letters, numbers, and hyphens only."]

        validate_sort_order(attrs, errors)

        if errors:
            raise serializers.ValidationError(errors)

        if self.instance is not None and "slug" in attrs and attrs["slug"] != self.instance.slug:
            raise serializers.ValidationError({"slug": ["Discipline slug cannot be changed after creation."]})

        if slug and has_case_insensitive_duplicate(Discipline, "slug", slug, self.instance):
            raise serializers.ValidationError({"slug": ["A discipline with this slug already exists."]})

        return attrs

    def create(self, validated_data):
        validated_data.setdefault("sort_order", next_sort_order(Discipline))

        return super().create(validated_data)


class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ["id", "name", "code", "min_age", "max_age", "sort_order", "status"]
        read_only_fields = ["id"]

        extra_kwargs = {
            "code": {"allow_blank": True, "allow_null": True, "required": False},
        }

    def validate(self, attrs):
        errors = {}

        if "name" in attrs:
            attrs["name"] = collapse_spaces(attrs["name"])

        if "code" in attrs:
            code = nullable_text(attrs["code"], collapse=True)
            attrs["code"] = code.upper() if code is not None else None

            if attrs["code"] is not None and not re.fullmatch(r"[A-Z0-9-]+", attrs["code"]):
                errors["code"] = ["Use uppercase letters, numbers, and hyphens only."]

        for field in ["min_age", "max_age"]:
            age = attrs.get(field)

            if age is not None and (age < 0 or age > 99):
                errors[field] = ["Age must be between 0 and 99."]

        validate_sort_order(attrs, errors)

        if errors:
            raise serializers.ValidationError(errors)

        name = attrs.get("name", getattr(self.instance, "name", None))
        if name and has_case_insensitive_duplicate(Category, "name", name, self.instance):
            raise serializers.ValidationError({"name": ["A category with this name already exists."]})

        code = attrs.get("code", getattr(self.instance, "code", None))
        if code and has_case_insensitive_duplicate(Category, "code", code, self.instance):
            raise serializers.ValidationError({"code": ["A category with this code already exists."]})

        min_age = attrs.get("min_age", getattr(self.instance, "min_age", None))
        max_age = attrs.get("max_age", getattr(self.instance, "max_age", None))

        if (min_age is None) != (max_age is None):
            raise serializers.ValidationError(
                {"max_age": ["Provide both minimum and maximum age, or leave both empty."]}
            )

        if min_age is not None and max_age is not None and min_age > max_age:
            raise serializers.ValidationError(
                {"min_age": ["Minimum age cannot be greater than maximum age."]}
            )

        status = attrs.get("status", getattr(self.instance, "status", "active"))
        if min_age is not None and max_age is not None and status == "active":
            overlapping_ranges = Category.objects.filter(
                status="active",
                min_age__isnull=False,
                max_age__isnull=False,
                min_age__lte=max_age,
                max_age__gte=min_age,
            )

            if self.instance is not None:
                overlapping_ranges = overlapping_ranges.exclude(pk=self.instance.pk)

            if overlapping_ranges.exists():
                raise serializers.ValidationError(
                    {"min_age": ["Active category age ranges cannot overlap."]}
                )

        return attrs

    def create(self, validated_data):
        validated_data.setdefault("sort_order", next_sort_order(Category))

        return super().create(validated_data)


class CoachSummarySerializer(serializers.ModelSerializer):
    name = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ["id", "email", "name"]

    def get_name(self, user):
        return user.get_full_name() or user.email


class ClassScheduleSerializer(serializers.ModelSerializer):
    court_name = serializers.CharField(source="court.name", read_only=True)

    class Meta:
        model = ClassSchedule
        fields = [
            "id",
            "weekday",
            "start_time",
            "end_time",
            "court",
            "court_name",
            "conflict_override",
            "conflict_snapshot",
        ]
        read_only_fields = ["id", "court_name", "conflict_override", "conflict_snapshot"]

    def validate(self, attrs):
        attrs = super().validate(attrs)
        weekday = attrs.get("weekday")
        start_time = attrs.get("start_time")
        end_time = attrs.get("end_time")
        court = attrs.get("court")

        errors = {}

        if weekday is not None and (weekday < 0 or weekday > 6):
            errors["weekday"] = ["Weekday must be between 0 and 6."]

        if start_time is not None and end_time is not None and start_time >= end_time:
            errors["end_time"] = ["End time must be after start time."]

        if court is not None and court.status != "active":
            errors["court"] = ["Schedules can only use active courts."]

        if errors:
            raise serializers.ValidationError(errors)

        return attrs


class ClassGroupSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source="category.name", read_only=True)
    coach_ids = serializers.PrimaryKeyRelatedField(
        many=True,
        queryset=User.objects.filter(groups__name="coach", is_active=True),
        required=False,
        write_only=True,
    )
    coaches = CoachSummarySerializer(many=True, read_only=True)
    discipline_name = serializers.CharField(source="discipline.name", read_only=True)
    override_conflicts = serializers.BooleanField(default=False, required=False, write_only=True)
    schedules = ClassScheduleSerializer(many=True)
    venue_name = serializers.CharField(source="venue.name", read_only=True)

    class Meta:
        model = ClassGroup
        fields = [
            "id",
            "name",
            "venue",
            "venue_name",
            "discipline",
            "discipline_name",
            "category",
            "category_name",
            "gender_mode",
            "coach_ids",
            "coaches",
            "override_conflicts",
            "schedules",
            "status",
            "notes",
        ]
        read_only_fields = ["id", "venue_name", "discipline_name", "category_name", "coaches"]

        extra_kwargs = {
            "notes": {"allow_blank": True, "allow_null": True, "required": False},
        }

    def validate(self, attrs):
        attrs = super().validate(attrs)

        if "name" in attrs:
            attrs["name"] = collapse_spaces(attrs["name"])

        if "notes" in attrs:
            attrs["notes"] = nullable_text(attrs["notes"])

        venue = attrs.get("venue", getattr(self.instance, "venue", None))
        discipline = attrs.get("discipline", getattr(self.instance, "discipline", None))
        category = attrs.get("category", getattr(self.instance, "category", None))
        schedules = attrs.get("schedules", [])
        coaches = attrs.get("coach_ids", [])
        override_conflicts = attrs.get("override_conflicts", False)

        errors = {}

        for field, value, label in [
            ("venue", venue, "Class groups can only use active venues."),
            ("discipline", discipline, "Class groups can only use active disciplines."),
            ("category", category, "Class groups can only use active categories."),
        ]:
            if value is not None and value.status != "active":
                errors[field] = [label]

        if schedules:
            for index, schedule in enumerate(schedules):
                court = schedule.get("court")

                if venue is not None and court is not None and court.venue_id != venue.id:
                    errors[f"schedules.{index}.court"] = ["Schedule court must belong to the class group venue."]

        if errors:
            raise serializers.ValidationError(errors)

        conflicts = detect_schedule_conflicts(schedules, coaches, self.instance)

        if conflicts:
            request = self.context.get("request")
            user = getattr(request, "user", None)

            if override_conflicts and not has_special_permission(user, "override_schedule_conflicts"):
                raise serializers.ValidationError(
                    {"override_conflicts": ["You do not have permission to override schedule conflicts."]}
                )

            if override_conflicts:
                self._detected_conflicts = conflicts

                return attrs

            raise serializers.ValidationError({"conflicts": conflicts})

        return attrs

    @transaction.atomic
    def create(self, validated_data):
        coaches = validated_data.pop("coach_ids", [])
        override_conflicts = validated_data.pop("override_conflicts", False)
        schedules = validated_data.pop("schedules", [])
        conflicts = getattr(self, "_detected_conflicts", [])
        class_group = ClassGroup.objects.create(**validated_data)
        class_group.coaches.set(coaches)

        for schedule in schedules:
            ClassSchedule.objects.create(
                class_group=class_group,
                conflict_override=bool(override_conflicts and conflicts),
                conflict_snapshot=conflicts if override_conflicts else [],
                **schedule,
            )

        return class_group

    @transaction.atomic
    def update(self, instance, validated_data):
        coaches = validated_data.pop("coach_ids", None)
        override_conflicts = validated_data.pop("override_conflicts", False)
        schedules = validated_data.pop("schedules", None)
        conflicts = getattr(self, "_detected_conflicts", [])

        for field, value in validated_data.items():
            setattr(instance, field, value)

        instance.save()

        if coaches is not None:
            instance.coaches.set(coaches)

        if schedules is not None:
            instance.schedules.all().delete()
            for schedule in schedules:
                ClassSchedule.objects.create(
                    class_group=instance,
                    conflict_override=bool(override_conflicts and conflicts),
                    conflict_snapshot=conflicts if override_conflicts else [],
                    **schedule,
                )

        return instance
