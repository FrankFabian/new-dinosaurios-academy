from io import StringIO

from django.contrib.auth.models import Group, User
from django.core.management import call_command
from django.test import Client, TestCase

from .models import Guardian, Student, StudentGuardian


class StudentApiTests(TestCase):
    def setUp(self):
        self.client = Client()
        self.staff = User.objects.create_user(
            username="staff-people@example.com",
            email="staff-people@example.com",
            password="Correct1!",
        )
        self.staff.groups.add(Group.objects.get(name="staff"))

    def test_staff_can_create_and_list_adult_student_with_required_contact_fields(self):
        self.client.force_login(self.staff)

        create_response = self.client.post(
            "/api/people/students/",
            data={
                "first_name": "  Maria ",
                "last_name": "  Torres  ",
                "birth_date": "2000-05-14",
                "gender": "female",
                "email": " MARIA@example.com ",
                "phone": " 999 111 222 ",
                "status": "active",
            },
            content_type="application/json",
        )

        self.assertEqual(create_response.status_code, 201)
        created = create_response.json()
        self.assertEqual(created["first_name"], "Maria")
        self.assertEqual(created["last_name"], "Torres")
        self.assertEqual(created["email"], "maria@example.com")
        self.assertEqual(created["phone"], "999 111 222")
        self.assertEqual(created["age_group"], "adult")

        list_response = self.client.get("/api/people/students/")

        self.assertEqual(list_response.status_code, 200)
        self.assertEqual([student["email"] for student in list_response.json()["results"]], ["maria@example.com"])

    def test_adult_student_requires_email_and_phone(self):
        self.client.force_login(self.staff)

        response = self.client.post(
            "/api/people/students/",
            data={
                "first_name": "Luis",
                "last_name": "Paredes",
                "birth_date": "1998-02-20",
                "gender": "male",
                "status": "active",
            },
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["email"], ["Adult students require email."])
        self.assertEqual(response.json()["phone"], ["Adult students require phone."])

    def test_minor_student_requires_primary_guardian_with_default_responsibilities(self):
        self.client.force_login(self.staff)

        missing_guardian_response = self.client.post(
            "/api/people/students/",
            data={
                "first_name": "Sofia",
                "last_name": "Ramos",
                "birth_date": "2016-08-10",
                "gender": "female",
                "status": "active",
            },
            content_type="application/json",
        )

        self.assertEqual(missing_guardian_response.status_code, 400)
        self.assertEqual(missing_guardian_response.json()["contacts"], ["Minor students require a primary guardian."])

        create_response = self.client.post(
            "/api/people/students/",
            data={
                "first_name": "Sofia",
                "last_name": "Ramos",
                "birth_date": "2016-08-10",
                "gender": "female",
                "status": "active",
                "contacts": [
                    {
                        "guardian": {
                            "first_name": "Claudia",
                            "last_name": "Ramos",
                            "email": "CLAUDIA@example.com",
                            "phone": "988777666",
                        },
                        "relationship": "Madre",
                        "is_primary": True,
                    }
                ],
            },
            content_type="application/json",
        )

        self.assertEqual(create_response.status_code, 201)
        contact = create_response.json()["contacts"][0]
        self.assertEqual(contact["guardian"]["email"], "claudia@example.com")
        self.assertTrue(contact["is_primary"])
        self.assertTrue(contact["can_pay"])
        self.assertTrue(contact["receives_notifications"])
        self.assertTrue(contact["can_authorize_pickup"])
        self.assertFalse(contact["is_emergency_contact"])

    def test_additional_contacts_can_be_configured_for_limited_responsibilities(self):
        self.client.force_login(self.staff)

        response = self.client.post(
            "/api/people/students/",
            data={
                "first_name": "Mateo",
                "last_name": "Salazar",
                "birth_date": "2015-03-12",
                "gender": "male",
                "contacts": [
                    {
                        "guardian": {
                            "first_name": "Patricia",
                            "last_name": "Salazar",
                            "email": "patricia@example.com",
                            "phone": "977111222",
                        },
                        "relationship": "Madre",
                        "is_primary": True,
                    },
                    {
                        "guardian": {
                            "first_name": "Raul",
                            "last_name": "Salazar",
                            "phone": "966222333",
                        },
                        "relationship": "Tio",
                        "is_emergency_contact": True,
                        "can_authorize_pickup": True,
                        "notes": "Solo emergencias",
                    },
                ],
            },
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 201)
        contacts = response.json()["contacts"]
        additional = next(contact for contact in contacts if contact["relationship"] == "Tio")
        self.assertFalse(additional["can_pay"])
        self.assertFalse(additional["receives_notifications"])
        self.assertTrue(additional["can_authorize_pickup"])
        self.assertTrue(additional["is_emergency_contact"])
        self.assertEqual(additional["notes"], "Solo emergencias")

    def test_guardians_and_adult_students_only_see_linked_student_records(self):
        guardian_user = User.objects.create_user(
            username="guardian-linked@example.com",
            email="guardian-linked@example.com",
            password="Correct1!",
        )
        guardian_user.groups.add(Group.objects.get(name="guardian"))
        student_user = User.objects.create_user(
            username="adult-linked@example.com",
            email="adult-linked@example.com",
            password="Correct1!",
        )
        student_user.groups.add(Group.objects.get(name="student"))

        linked_minor = Student.objects.create(
            first_name="Nina",
            last_name="Vega",
            birth_date="2014-04-08",
            gender="female",
        )
        guardian = Guardian.objects.create(
            first_name="Ana",
            last_name="Vega",
            email="guardian-linked@example.com",
            phone="955444333",
            user=guardian_user,
        )
        StudentGuardian.objects.create(
            student=linked_minor,
            guardian=guardian,
            relationship="Madre",
            is_primary=True,
            can_pay=True,
            receives_notifications=True,
            can_authorize_pickup=True,
        )
        adult_student = Student.objects.create(
            first_name="Carlos",
            last_name="Lopez",
            birth_date="1999-07-21",
            gender="male",
            email="adult-linked@example.com",
            phone="944333222",
            user=student_user,
        )
        Student.objects.create(
            first_name="Hidden",
            last_name="Record",
            birth_date="2010-01-01",
            gender="other",
        )

        self.client.force_login(guardian_user)
        guardian_response = self.client.get("/api/people/students/")
        self.assertEqual(guardian_response.status_code, 200)
        self.assertEqual([student["id"] for student in guardian_response.json()["results"]], [linked_minor.id])

        self.client.force_login(student_user)
        student_response = self.client.get("/api/people/students/")
        self.assertEqual(student_response.status_code, 200)
        self.assertEqual([student["id"] for student in student_response.json()["results"]], [adult_student.id])

        forbidden_response = self.client.post(
            "/api/people/students/",
            data={
                "first_name": "Blocked",
                "last_name": "Create",
                "birth_date": "1999-01-01",
                "gender": "male",
                "email": "blocked@example.com",
                "phone": "900111222",
            },
            content_type="application/json",
        )
        self.assertEqual(forbidden_response.status_code, 403)


class GuardianApiTests(TestCase):
    def setUp(self):
        self.client = Client()
        self.staff = User.objects.create_user(
            username="staff-guardians@example.com",
            email="staff-guardians@example.com",
            password="Correct1!",
        )
        self.staff.groups.add(Group.objects.get(name="staff"))

    def test_staff_can_create_edit_and_list_guardians(self):
        self.client.force_login(self.staff)

        create_response = self.client.post(
            "/api/people/guardians/",
            data={
                "first_name": "  Elena ",
                "last_name": "  Prado ",
                "email": " ELENA@example.com ",
                "phone": " 955123456 ",
                "identity_document": "  DNI-1 ",
                "address": "Av. Principal 123",
            },
            content_type="application/json",
        )

        self.assertEqual(create_response.status_code, 201)
        created = create_response.json()
        self.assertEqual(created["first_name"], "Elena")
        self.assertEqual(created["email"], "elena@example.com")

        edit_response = self.client.patch(
            f"/api/people/guardians/{created['id']}/",
            data={"phone": " 999888777 "},
            content_type="application/json",
        )
        self.assertEqual(edit_response.status_code, 200)
        self.assertEqual(edit_response.json()["phone"], "999888777")

        list_response = self.client.get("/api/people/guardians/")
        self.assertEqual(list_response.status_code, 200)
        self.assertEqual([guardian["email"] for guardian in list_response.json()["results"]], ["elena@example.com"])


class PeopleSeedTests(TestCase):
    def test_people_seed_creates_adults_minors_and_contact_variants_idempotently(self):
        first_output = StringIO()
        second_output = StringIO()

        call_command("seed_people", stdout=first_output)
        call_command("seed_people", stdout=second_output)

        self.assertIn("6 students, 6 guardians, 6 contact relationships", second_output.getvalue())
        self.assertEqual(Student.objects.filter(identity_document__startswith="STU-ADULT").count(), 2)
        self.assertEqual(Student.objects.filter(identity_document__startswith="STU-MINOR").count(), 4)
        self.assertEqual(Guardian.objects.filter(email__endswith="@example.com").count(), 6)
        self.assertEqual(StudentGuardian.objects.count(), 6)

        adult = Student.objects.get(identity_document="STU-ADULT-001")
        self.assertEqual(adult.email, "valeria.campos@example.com")
        self.assertEqual(list(adult.user.groups.values_list("name", flat=True)), ["student"])
        self.assertEqual(adult.guardian_relationships.count(), 0)

        primary_only_minor = Student.objects.get(identity_document="STU-MINOR-001")
        self.assertEqual(primary_only_minor.guardian_relationships.count(), 1)
        primary_contact = primary_only_minor.guardian_relationships.get()
        self.assertTrue(primary_contact.is_primary)
        self.assertTrue(primary_contact.can_pay)
        self.assertTrue(primary_contact.receives_notifications)
        self.assertTrue(primary_contact.can_authorize_pickup)
        self.assertFalse(primary_contact.is_emergency_contact)

        minor_with_additional = Student.objects.get(identity_document="STU-MINOR-003")
        self.assertEqual(minor_with_additional.guardian_relationships.count(), 2)
        additional_contact = minor_with_additional.guardian_relationships.get(is_primary=False)
        self.assertFalse(additional_contact.can_pay)
        self.assertFalse(additional_contact.receives_notifications)
        self.assertTrue(additional_contact.can_authorize_pickup)
        self.assertTrue(additional_contact.is_emergency_contact)
