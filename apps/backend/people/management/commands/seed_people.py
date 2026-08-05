from django.contrib.auth.models import Group, User
from django.core.management.base import BaseCommand

from people.models import Guardian, Student, StudentGuardian


PASSWORD = "Dinosaurios1!"

ADULT_STUDENTS = [
    {
        "first_name": "Valeria",
        "last_name": "Campos",
        "birth_date": "2002-04-18",
        "gender": "female",
        "identity_document": "STU-ADULT-001",
        "email": "valeria.campos@example.com",
        "phone": "955100100",
        "medical_notes": "Sin restricciones registradas.",
    },
    {
        "first_name": "Diego",
        "last_name": "Herrera",
        "birth_date": "1999-09-02",
        "gender": "male",
        "identity_document": "STU-ADULT-002",
        "email": "diego.herrera@example.com",
        "phone": "955100101",
        "medical_notes": None,
    },
]

MINORS_PRIMARY_ONLY = [
    {
        "student": {
            "first_name": "Luciana",
            "last_name": "Rivas",
            "birth_date": "2015-06-12",
            "gender": "female",
            "identity_document": "STU-MINOR-001",
            "email": None,
            "phone": None,
            "medical_notes": "Alergia leve al polvo.",
        },
        "primary": {
            "guardian": {
                "first_name": "Mariana",
                "last_name": "Rivas",
                "email": "mariana.rivas@example.com",
                "phone": "955200100",
                "identity_document": "GUA-001",
                "address": "Av. Primavera 120, Surco",
            },
            "relationship": "Madre",
        },
    },
    {
        "student": {
            "first_name": "Emiliano",
            "last_name": "Vargas",
            "birth_date": "2013-11-24",
            "gender": "male",
            "identity_document": "STU-MINOR-002",
            "email": None,
            "phone": None,
            "medical_notes": None,
        },
        "primary": {
            "guardian": {
                "first_name": "Rodrigo",
                "last_name": "Vargas",
                "email": "rodrigo.vargas@example.com",
                "phone": "955200101",
                "identity_document": "GUA-002",
                "address": "Calle Los Cedros 450, Miraflores",
            },
            "relationship": "Padre",
        },
    },
]

MINORS_WITH_ADDITIONAL_CONTACT = [
    {
        "student": {
            "first_name": "Camila",
            "last_name": "Salazar",
            "birth_date": "2016-02-03",
            "gender": "female",
            "identity_document": "STU-MINOR-003",
            "email": None,
            "phone": None,
            "medical_notes": "Usa inhalador antes de entrenamientos intensos.",
        },
        "primary": {
            "guardian": {
                "first_name": "Patricia",
                "last_name": "Salazar",
                "email": "patricia.salazar@example.com",
                "phone": "955300100",
                "identity_document": "GUA-003",
                "address": "Jr. Las Gardenias 230, San Isidro",
            },
            "relationship": "Madre",
        },
        "additional": {
            "guardian": {
                "first_name": "Raul",
                "last_name": "Salazar",
                "email": "raul.salazar@example.com",
                "phone": "955300101",
                "identity_document": "GUA-004",
                "address": "Jr. Las Gardenias 230, San Isidro",
            },
            "relationship": "Tio",
            "can_pay": False,
            "receives_notifications": False,
            "can_authorize_pickup": True,
            "is_emergency_contact": True,
            "notes": "Contacto de emergencia y recojo autorizado.",
        },
    },
    {
        "student": {
            "first_name": "Tomas",
            "last_name": "Mendoza",
            "birth_date": "2012-08-19",
            "gender": "male",
            "identity_document": "STU-MINOR-004",
            "email": None,
            "phone": None,
            "medical_notes": None,
        },
        "primary": {
            "guardian": {
                "first_name": "Andrea",
                "last_name": "Mendoza",
                "email": "andrea.mendoza@example.com",
                "phone": "955300102",
                "identity_document": "GUA-005",
                "address": "Av. La Floresta 810, Surco",
            },
            "relationship": "Madre",
        },
        "additional": {
            "guardian": {
                "first_name": "Miguel",
                "last_name": "Mendoza",
                "email": "miguel.mendoza@example.com",
                "phone": "955300103",
                "identity_document": "GUA-006",
                "address": "Av. La Floresta 810, Surco",
            },
            "relationship": "Padre",
            "can_pay": True,
            "receives_notifications": True,
            "can_authorize_pickup": True,
            "is_emergency_contact": False,
            "notes": "Puede apoyar pagos y comunicacion operativa.",
        },
    },
]


def seed_user(email, name, role):
    group = Group.objects.get(name=role)
    user, _created = User.objects.get_or_create(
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
    user.set_password(PASSWORD)
    user.save()
    user.groups.set([group])

    return user


def seed_guardian(guardian_data):
    user = seed_user(
        guardian_data["email"],
        f"{guardian_data['first_name']} {guardian_data['last_name']}",
        "guardian",
    )
    guardian, _created = Guardian.objects.update_or_create(
        email=guardian_data["email"],
        defaults={
            **guardian_data,
            "user": user,
        },
    )

    return guardian


def seed_student(student_data, user=None):
    student, _created = Student.objects.update_or_create(
        identity_document=student_data["identity_document"],
        defaults={
            **student_data,
            "status": "active",
            "user": user,
        },
    )

    return student


def create_primary_relationship(student, guardian, relationship):
    StudentGuardian.objects.create(
        student=student,
        guardian=guardian,
        relationship=relationship,
        is_primary=True,
        can_pay=True,
        receives_notifications=True,
        can_authorize_pickup=True,
        is_emergency_contact=False,
    )


class Command(BaseCommand):
    help = "Seed local development students, guardians, and contact relationships."

    def handle(self, *args, **options):
        student_count = 0
        guardian_count = 0
        relationship_count = 0
        seeded_student_documents = [
            *[student["identity_document"] for student in ADULT_STUDENTS],
            *[item["student"]["identity_document"] for item in MINORS_PRIMARY_ONLY],
            *[item["student"]["identity_document"] for item in MINORS_WITH_ADDITIONAL_CONTACT],
        ]

        StudentGuardian.objects.filter(student__identity_document__in=seeded_student_documents).delete()

        for student_data in ADULT_STUDENTS:
            user = seed_user(
                student_data["email"],
                f"{student_data['first_name']} {student_data['last_name']}",
                "student",
            )
            seed_student(student_data, user=user)
            student_count += 1

        for item in MINORS_PRIMARY_ONLY:
            student = seed_student(item["student"])
            guardian = seed_guardian(item["primary"]["guardian"])
            create_primary_relationship(student, guardian, item["primary"]["relationship"])
            student_count += 1
            guardian_count += 1
            relationship_count += 1

        for item in MINORS_WITH_ADDITIONAL_CONTACT:
            student = seed_student(item["student"])
            primary_guardian = seed_guardian(item["primary"]["guardian"])
            additional_guardian = seed_guardian(item["additional"]["guardian"])
            create_primary_relationship(student, primary_guardian, item["primary"]["relationship"])
            StudentGuardian.objects.create(
                student=student,
                guardian=additional_guardian,
                relationship=item["additional"]["relationship"],
                can_pay=item["additional"]["can_pay"],
                receives_notifications=item["additional"]["receives_notifications"],
                can_authorize_pickup=item["additional"]["can_authorize_pickup"],
                is_emergency_contact=item["additional"]["is_emergency_contact"],
                notes=item["additional"]["notes"],
            )
            student_count += 1
            guardian_count += 2
            relationship_count += 2

        self.stdout.write(
            self.style.SUCCESS(
                f"Seeded people: {student_count} students, {guardian_count} guardians, {relationship_count} contact relationships."
            )
        )

