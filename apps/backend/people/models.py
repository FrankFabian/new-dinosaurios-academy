import uuid

from django.contrib.auth.models import User
from django.db import models


class StudentStatus(models.TextChoices):
    ACTIVE = "active", "Active"
    INACTIVE = "inactive", "Inactive"
    SUSPENDED = "suspended", "Suspended"


class StudentGender(models.TextChoices):
    FEMALE = "female", "Female"
    MALE = "male", "Male"
    OTHER = "other", "Other"


class Student(models.Model):
    first_name = models.CharField(max_length=120)
    last_name = models.CharField(max_length=120)
    birth_date = models.DateField()
    gender = models.CharField(max_length=16, choices=StudentGender.choices)
    identity_document = models.CharField(max_length=32, blank=True, null=True)
    email = models.EmailField(blank=True, null=True)
    phone = models.CharField(max_length=32, blank=True, null=True)
    status = models.CharField(max_length=16, choices=StudentStatus.choices, default=StudentStatus.ACTIVE)
    medical_notes = models.TextField(blank=True, null=True)
    photo = models.CharField(max_length=240, blank=True, null=True)
    qr_token = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    user = models.OneToOneField(User, related_name="student_profile", on_delete=models.SET_NULL, blank=True, null=True)

    class Meta:
        ordering = ["last_name", "first_name", "id"]

    def __str__(self):
        return f"{self.first_name} {self.last_name}"


class Guardian(models.Model):
    first_name = models.CharField(max_length=120)
    last_name = models.CharField(max_length=120)
    email = models.EmailField(blank=True, null=True)
    phone = models.CharField(max_length=32)
    identity_document = models.CharField(max_length=32, blank=True, null=True)
    address = models.CharField(max_length=240, blank=True, null=True)
    user = models.OneToOneField(User, related_name="guardian_profile", on_delete=models.SET_NULL, blank=True, null=True)

    class Meta:
        ordering = ["last_name", "first_name", "id"]

    def __str__(self):
        return f"{self.first_name} {self.last_name}"


class StudentGuardian(models.Model):
    student = models.ForeignKey(Student, related_name="guardian_relationships", on_delete=models.CASCADE)
    guardian = models.ForeignKey(Guardian, related_name="student_relationships", on_delete=models.CASCADE)
    relationship = models.CharField(max_length=80)
    is_primary = models.BooleanField(default=False)
    can_pay = models.BooleanField(default=False)
    receives_notifications = models.BooleanField(default=False)
    can_authorize_pickup = models.BooleanField(default=False)
    is_emergency_contact = models.BooleanField(default=False)
    notes = models.TextField(blank=True, null=True)

    class Meta:
        ordering = ["-is_primary", "guardian__last_name", "guardian__first_name", "id"]

    def __str__(self):
        return f"{self.student} - {self.guardian}"
