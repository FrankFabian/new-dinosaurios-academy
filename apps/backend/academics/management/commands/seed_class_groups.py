from django.contrib.auth.models import User
from django.core.management import call_command
from django.core.management.base import BaseCommand

from academics.models import Category, ClassGroup, ClassSchedule, Court, Discipline, Venue


FREQUENCIES = [
    {
        "key": "lmv",
        "label": "Lu Mie Vie",
        "weekdays": [1, 3, 5],
        "category": "Sub 12",
        "gender_mode": "mixed",
    },
    {
        "key": "mj",
        "label": "Mar Jue",
        "weekdays": [2, 4],
        "category": "Sub 10",
        "gender_mode": "mixed",
    },
    {
        "key": "sab",
        "label": "Sab",
        "weekdays": [6],
        "category": "Libre",
        "gender_mode": "mixed",
    },
]

VENUE_SCHEDULES = {
    "Colegio Nuestra Senora de la Merced": {
        "short_name": "Merced",
        "coach": "coach.merced@example.com",
        "start_offsets": {
            "basketball": {"lmv": "15:30", "mj": "15:30", "sab": "08:30"},
            "volleyball": {"lmv": "17:15", "mj": "17:15", "sab": "10:15"},
        },
    },
    "Colegio Santa Maria Marianistas": {
        "short_name": "Marianistas",
        "coach": "coach.marianistas@example.com",
        "start_offsets": {
            "basketball": {"lmv": "15:45", "mj": "15:45", "sab": "08:45"},
            "volleyball": {"lmv": "17:30", "mj": "17:30", "sab": "10:30"},
        },
    },
    "Colegio San Agustin": {
        "short_name": "San Agustin",
        "coach": "coach.sanagustin@example.com",
        "start_offsets": {
            "basketball": {"lmv": "16:00", "mj": "16:00", "sab": "09:00"},
            "volleyball": {"lmv": "17:45", "mj": "17:45", "sab": "10:45"},
        },
    },
}

DISCIPLINES = {
    "basketball": {
        "label": "Basketball",
        "coach": "coach.basketball@example.com",
    },
    "volleyball": {
        "label": "Volleyball",
        "coach": "coach.volleyball@example.com",
    },
}

LEGACY_SEED_GROUP_NAMES = [
    "Sub 12 Verde",
    "Sub 10 Iniciacion",
    "Libre Volleyball",
    "Sub 14 Pausado",
]


def end_time_for(start_time):
    hour, minute = [int(part) for part in start_time.split(":")]
    total_minutes = hour * 60 + minute + 90

    return f"{total_minutes // 60:02d}:{total_minutes % 60:02d}"


class Command(BaseCommand):
    help = "Seed local development class groups with recurring schedules."

    def handle(self, *args, **options):
        call_command("seed_academic_structure", verbosity=0)
        call_command("seed_operational_users", verbosity=0)

        group_count = 0
        schedule_count = 0
        ClassGroup.objects.filter(name__in=LEGACY_SEED_GROUP_NAMES).delete()

        for venue_name, venue_config in VENUE_SCHEDULES.items():
            venue = Venue.objects.get(name=venue_name)
            court = Court.objects.filter(venue=venue, status="active").first()

            for discipline_slug, discipline_config in DISCIPLINES.items():
                discipline = Discipline.objects.get(slug=discipline_slug)

                for frequency in FREQUENCIES:
                    category = Category.objects.get(name=frequency["category"])
                    start_time = venue_config["start_offsets"][discipline_slug][frequency["key"]]
                    class_group, _created = ClassGroup.objects.update_or_create(
                        name=f"{frequency['category']} {discipline_config['label']} {venue_config['short_name']} {frequency['label']}",
                        defaults={
                            "venue": venue,
                            "discipline": discipline,
                            "category": category,
                            "gender_mode": frequency["gender_mode"],
                            "status": "active",
                            "notes": f"Seed {discipline_config['label']} {frequency['label']} en {venue_config['short_name']}.",
                        },
                    )
                    class_group.coaches.set(
                        [
                            User.objects.get(email=venue_config["coach"]),
                            User.objects.get(email=discipline_config["coach"]),
                        ]
                    )
                    class_group.schedules.all().delete()

                    for weekday in frequency["weekdays"]:
                        ClassSchedule.objects.create(
                            class_group=class_group,
                            court=court,
                            weekday=weekday,
                            start_time=start_time,
                            end_time=end_time_for(start_time),
                        )
                        schedule_count += 1

                    group_count += 1

        venue = Venue.objects.get(name="Colegio Nuestra Senora de la Merced")
        court = Court.objects.filter(venue=venue, status="active").last()
        inactive_group, _created = ClassGroup.objects.update_or_create(
            name="Sub 14 Basketball Merced Pausado",
            defaults={
                "venue": venue,
                "discipline": Discipline.objects.get(slug="basketball"),
                "category": Category.objects.get(name="Sub 14"),
                "gender_mode": "male",
                "status": "inactive",
                "notes": "Seed inactivo para validar filtro de estado.",
            },
        )
        inactive_group.coaches.set([User.objects.get(email="coach.assistant@example.com")])
        inactive_group.schedules.all().delete()

        for weekday in [2, 4]:
            ClassSchedule.objects.create(
                class_group=inactive_group,
                court=court,
                weekday=weekday,
                start_time="19:00",
                end_time="20:30",
            )
            schedule_count += 1

        inactive_group.status = "inactive"
        inactive_group.save(update_fields=["status", "notes"])
        group_count += 1

        self.stdout.write(
            self.style.SUCCESS(
                f"Seeded class groups: {group_count} groups, {schedule_count} recurring schedules."
            )
        )
