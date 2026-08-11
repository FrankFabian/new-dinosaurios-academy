from decimal import Decimal

from django.contrib.auth.models import Permission, User
from django.core.management import call_command
from django.core.management.base import BaseCommand

from academics.models import Category, ClassGroup, Discipline, Venue
from enrollments.models import Enrollment, PriceRule, Scholarship
from enrollments.serializers import get_suggested_price_rule, recalculate_enrollment_final_price
from people.models import Student


PRICE_RULES = [
    {
        "venue": "Colegio Nuestra Senora de la Merced",
        "discipline": "basketball",
        "category": "Sub 12",
        "gender_mode": "mixed",
        "weekly_frequency": 3,
        "amount": "180.00",
    },
    {
        "venue": "Colegio Nuestra Senora de la Merced",
        "discipline": "volleyball",
        "category": "Sub 12",
        "gender_mode": "mixed",
        "weekly_frequency": 3,
        "amount": "185.00",
    },
    {
        "venue": "Colegio Nuestra Senora de la Merced",
        "discipline": "basketball",
        "category": "Sub 10",
        "gender_mode": "mixed",
        "weekly_frequency": 2,
        "amount": "165.00",
    },
    {
        "venue": "Colegio Nuestra Senora de la Merced",
        "discipline": "basketball",
        "category": "Sub 12",
        "gender_mode": "mixed",
        "weekly_frequency": 1,
        "amount": "120.00",
    },
    {
        "venue": "Colegio Santa Maria Marianistas",
        "discipline": "basketball",
        "category": "Sub 10",
        "gender_mode": "mixed",
        "weekly_frequency": 2,
        "amount": "175.00",
    },
    {
        "venue": "Colegio Santa Maria Marianistas",
        "discipline": "volleyball",
        "category": "Sub 12",
        "gender_mode": "mixed",
        "weekly_frequency": 3,
        "amount": "175.00",
    },
    {
        "venue": "Colegio San Agustin",
        "discipline": "basketball",
        "category": "Libre",
        "gender_mode": "mixed",
        "weekly_frequency": 1,
        "amount": "210.00",
    },
    {
        "venue": "Colegio San Agustin",
        "discipline": "volleyball",
        "category": "Libre",
        "gender_mode": "mixed",
        "weekly_frequency": 1,
        "amount": "215.00",
    },
    {
        "venue": "Colegio San Agustin",
        "discipline": "basketball",
        "category": "Libre",
        "gender_mode": "mixed",
        "weekly_frequency": 2,
        "amount": "230.00",
    },
    {
        "venue": "Colegio San Agustin",
        "discipline": "basketball",
        "category": "Libre",
        "gender_mode": "mixed",
        "weekly_frequency": 3,
        "amount": "205.00",
    },
]

ENROLLMENTS = [
    {
        "student": "STU-MINOR-001",
        "class_group": "Sub 12 Basketball Merced Lu Mie Vie",
        "starts_on": "2026-03-01",
        "pricing_notes": "Matricula regular con beca parcial.",
    },
    {
        "student": "STU-MINOR-002",
        "class_group": "Sub 12 Volleyball Merced Lu Mie Vie",
        "starts_on": "2026-03-01",
        "pricing_notes": "Matricula regular volleyball.",
    },
    {
        "student": "STU-MINOR-003",
        "class_group": "Sub 10 Basketball Marianistas Mar Jue",
        "starts_on": "2026-03-01",
        "pricing_notes": "Beca integral aprobada por direccion deportiva.",
    },
    {
        "student": "STU-MINOR-004",
        "class_group": "Sub 12 Volleyball Marianistas Lu Mie Vie",
        "starts_on": "2026-03-01",
        "pricing_notes": "Descuento fijo temporal.",
    },
    {
        "student": "STU-ADULT-001",
        "class_group": "Libre Basketball San Agustin Sab",
        "starts_on": "2026-03-01",
        "pricing_notes": "Adulto con matricula libre.",
    },
    {
        "student": "STU-ADULT-001",
        "class_group": "Libre Volleyball San Agustin Sab",
        "starts_on": "2026-03-01",
        "pricing_notes": "Segunda matricula activa del mismo estudiante.",
    },
    {
        "student": "STU-ADULT-002",
        "class_group": "Libre Volleyball San Agustin Sab",
        "starts_on": "2026-03-01",
        "pricing_notes": "Matricula libre regular.",
    },
]

SCHOLARSHIPS = [
    {
        "student": "STU-MINOR-001",
        "class_group": "Sub 12 Basketball Merced Lu Mie Vie",
        "discount_type": "percentage",
        "value": "50.00",
        "starts_on": "2026-03-01",
        "reason": "Beca familiar parcial",
    },
    {
        "student": "STU-MINOR-003",
        "class_group": "Sub 10 Basketball Marianistas Mar Jue",
        "discount_type": "percentage",
        "value": "100.00",
        "starts_on": "2026-03-01",
        "reason": "Beca deportiva integral",
    },
    {
        "student": "STU-MINOR-004",
        "class_group": "Sub 12 Volleyball Marianistas Lu Mie Vie",
        "discount_type": "fixed_amount",
        "value": "25.00",
        "starts_on": "2026-03-01",
        "reason": "Descuento temporal por hermanos",
    },
]


def get_seed_user():
    user = User.objects.get(email="staff@example.com")
    permission = Permission.objects.get(codename="manage_scholarships")
    user.user_permissions.add(permission)

    return user


def seed_price_rules():
    count = 0

    for rule_data in PRICE_RULES:
        venue = Venue.objects.get(name=rule_data["venue"])
        discipline = Discipline.objects.get(slug=rule_data["discipline"])
        category = Category.objects.get(name=rule_data["category"])
        lookup = {
            "venue": venue,
            "discipline": discipline,
            "category": category,
            "gender_mode": rule_data["gender_mode"],
            "weekly_frequency": rule_data["weekly_frequency"],
            "starts_on": rule_data.get("starts_on", "2026-01-01"),
        }
        defaults = {
            "amount": Decimal(rule_data["amount"]),
            "currency": "PEN",
            "ends_on": rule_data.get("ends_on"),
            "status": rule_data.get("status", "active"),
        }
        matches = list(PriceRule.objects.filter(**lookup).order_by("id"))

        if matches:
            price_rule = matches[0]
            for field, value in defaults.items():
                setattr(price_rule, field, value)
            price_rule.save(update_fields=defaults.keys())

            duplicates = matches[1:]
            if duplicates:
                duplicate_ids = [duplicate.id for duplicate in duplicates]
                Enrollment.objects.filter(price_rule_id__in=duplicate_ids).update(price_rule=price_rule)
                PriceRule.objects.filter(id__in=duplicate_ids).delete()
        else:
            PriceRule.objects.create(**lookup, **defaults)
        count += 1

    return count


def seed_enrollments(user):
    count = 0

    for enrollment_data in ENROLLMENTS:
        student = Student.objects.get(identity_document=enrollment_data["student"])
        class_group = ClassGroup.objects.get(name=enrollment_data["class_group"])
        price_rule = get_suggested_price_rule(class_group, class_group.category, enrollment_data["starts_on"])

        enrollment, _created = Enrollment.objects.update_or_create(
            student=student,
            class_group=class_group,
            starts_on=enrollment_data["starts_on"],
            defaults={
                "effective_category": class_group.category,
                "ends_on": enrollment_data.get("ends_on"),
                "status": enrollment_data.get("status", "active"),
                "price_rule": price_rule,
                "currency": price_rule.currency,
                "base_monthly_price_snapshot": price_rule.amount,
                "final_monthly_price_snapshot": price_rule.amount,
                "pricing_notes": enrollment_data["pricing_notes"],
                "created_by": user,
            },
        )
        enrollment.scholarships.exclude(reason__in=[item["reason"] for item in SCHOLARSHIPS]).delete()
        count += 1

    return count


def seed_scholarships(user):
    count = 0

    for scholarship_data in SCHOLARSHIPS:
        student = Student.objects.get(identity_document=scholarship_data["student"])
        enrollment = Enrollment.objects.get(
            student=student,
            class_group__name=scholarship_data["class_group"],
            starts_on=scholarship_data["starts_on"],
        )
        Scholarship.objects.update_or_create(
            student=student,
            enrollment=enrollment,
            reason=scholarship_data["reason"],
            starts_on=scholarship_data["starts_on"],
            defaults={
                "discount_type": scholarship_data["discount_type"],
                "value": Decimal(scholarship_data["value"]),
                "ends_on": scholarship_data.get("ends_on"),
                "status": "active",
                "created_by": user,
                "revoked_by": None,
            },
        )
        recalculate_enrollment_final_price(enrollment)
        count += 1

    return count


class Command(BaseCommand):
    help = "Seed local development enrollments, price rules, and scholarships."

    def handle(self, *args, **options):
        call_command("seed_class_groups", verbosity=0)
        call_command("seed_people", verbosity=0)

        user = get_seed_user()
        price_rule_count = seed_price_rules()
        enrollment_count = seed_enrollments(user)
        scholarship_count = seed_scholarships(user)

        self.stdout.write(
            self.style.SUCCESS(
                f"Seeded enrollments: {price_rule_count} price rules, {enrollment_count} enrollments, {scholarship_count} scholarships."
            )
        )
