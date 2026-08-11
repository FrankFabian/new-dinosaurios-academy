from django.conf import settings
from django.db import models


class Status(models.TextChoices):
    ACTIVE = "active", "Active"
    INACTIVE = "inactive", "Inactive"


class EnrollmentStatus(models.TextChoices):
    ACTIVE = "active", "Active"
    ENDED = "ended", "Ended"


class ScholarshipStatus(models.TextChoices):
    ACTIVE = "active", "Active"
    REVOKED = "revoked", "Revoked"


class DiscountType(models.TextChoices):
    PERCENTAGE = "percentage", "Percentage"
    FIXED_AMOUNT = "fixed_amount", "Fixed amount"


class PriceRule(models.Model):
    venue = models.ForeignKey("academics.Venue", related_name="price_rules", on_delete=models.PROTECT)
    discipline = models.ForeignKey("academics.Discipline", related_name="price_rules", on_delete=models.PROTECT)
    category = models.ForeignKey("academics.Category", related_name="price_rules", on_delete=models.PROTECT)
    gender_mode = models.CharField(max_length=16)
    weekly_frequency = models.PositiveSmallIntegerField()
    amount = models.DecimalField(max_digits=8, decimal_places=2)
    currency = models.CharField(max_length=3, default="PEN")
    starts_on = models.DateField()
    ends_on = models.DateField(blank=True, null=True)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.ACTIVE)

    class Meta:
        ordering = ["-starts_on", "-id"]

    def __str__(self):
        return f"{self.venue} {self.discipline} {self.category} {self.gender_mode} {self.weekly_frequency}x {self.amount} {self.currency}"


class Enrollment(models.Model):
    student = models.ForeignKey("people.Student", related_name="enrollments", on_delete=models.PROTECT)
    class_group = models.ForeignKey("academics.ClassGroup", related_name="enrollments", on_delete=models.PROTECT)
    effective_category = models.ForeignKey("academics.Category", related_name="enrollments", on_delete=models.PROTECT)
    starts_on = models.DateField()
    ends_on = models.DateField(blank=True, null=True)
    status = models.CharField(max_length=16, choices=EnrollmentStatus.choices, default=EnrollmentStatus.ACTIVE)
    price_rule = models.ForeignKey(PriceRule, related_name="enrollments", on_delete=models.PROTECT)
    currency = models.CharField(max_length=3, default="PEN")
    base_monthly_price_snapshot = models.DecimalField(max_digits=8, decimal_places=2)
    final_monthly_price_snapshot = models.DecimalField(max_digits=8, decimal_places=2)
    pricing_notes = models.TextField(blank=True, null=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        related_name="created_enrollments",
        on_delete=models.PROTECT,
        blank=True,
        null=True,
    )

    class Meta:
        ordering = ["student__last_name", "student__first_name", "class_group__name", "id"]

    def __str__(self):
        return f"{self.student} - {self.class_group}"


class Scholarship(models.Model):
    student = models.ForeignKey("people.Student", related_name="scholarships", on_delete=models.PROTECT)
    enrollment = models.ForeignKey(
        Enrollment,
        related_name="scholarships",
        on_delete=models.PROTECT,
        blank=True,
        null=True,
    )
    discount_type = models.CharField(max_length=16, choices=DiscountType.choices)
    value = models.DecimalField(max_digits=8, decimal_places=2)
    starts_on = models.DateField()
    ends_on = models.DateField(blank=True, null=True)
    reason = models.TextField()
    status = models.CharField(max_length=16, choices=ScholarshipStatus.choices, default=ScholarshipStatus.ACTIVE)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        related_name="created_scholarships",
        on_delete=models.PROTECT,
    )
    revoked_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        related_name="revoked_scholarships",
        on_delete=models.PROTECT,
        blank=True,
        null=True,
    )

    class Meta:
        ordering = ["student__last_name", "student__first_name", "-starts_on", "-id"]

    def __str__(self):
        return f"{self.student} {self.discount_type} {self.value}"
