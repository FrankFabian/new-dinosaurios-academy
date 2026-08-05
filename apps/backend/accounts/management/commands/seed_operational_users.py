from django.contrib.auth.models import Group, User
from django.core.management.base import BaseCommand


SEED_USERS = [
    ("admin@example.com", "Admin Academy", "admin"),
    ("staff@example.com", "Staff Academy", "staff"),
    ("coach@example.com", "Coach Academy", "coach"),
    ("coach.basketball@example.com", "Coach Basketball", "coach"),
    ("coach.volleyball@example.com", "Coach Volleyball", "coach"),
    ("coach.merced@example.com", "Coach Merced", "coach"),
    ("coach.marianistas@example.com", "Coach Marianistas", "coach"),
    ("coach.sanagustin@example.com", "Coach San Agustin", "coach"),
    ("coach.assistant@example.com", "Coach Assistant", "coach"),
]


class Command(BaseCommand):
    help = "Seed local development operational users."

    def handle(self, *args, **options):
        password = "Dinosaurios1!"

        for email, name, role in SEED_USERS:
            user, _ = User.objects.get_or_create(
                email=email,
                defaults={
                    "username": email,
                    "first_name": name,
                    "is_active": True,
                    "is_staff": False,
                    "is_superuser": False,
                },
            )
            user.username = email
            user.email = email
            user.first_name = name
            user.last_name = ""
            user.is_active = True
            user.is_staff = False
            user.is_superuser = False
            user.set_password(password)
            user.save()
            user.groups.set([Group.objects.get(name=role)])

        self.stdout.write(self.style.SUCCESS(f"Seeded {len(SEED_USERS)} operational users for local development."))
