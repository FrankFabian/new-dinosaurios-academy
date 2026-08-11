from datetime import date
from decimal import Decimal
from io import StringIO

from django.contrib.auth.models import Group, Permission, User
from django.core.management import call_command
from django.test import Client, TestCase

from academics.models import Category, ClassGroup, Court, Discipline, Venue
from people.models import Student
from .models import Enrollment, PriceRule, Scholarship


class EnrollmentApiTests(TestCase):
    def setUp(self):
        self.client = Client()
        self.staff = User.objects.create_user(
            username="staff-enrollments@example.com",
            email="staff-enrollments@example.com",
            password="Correct1!",
        )
        self.staff.groups.add(Group.objects.get(name="staff"))
        self.venue = Venue.objects.create(
            name="Sede Surco",
            address="Av. Primavera 123",
            district="Surco",
        )
        self.court = Court.objects.create(venue=self.venue, name="Cancha 1")
        self.discipline = Discipline.objects.get(slug="basketball")
        self.volleyball = Discipline.objects.get(slug="volleyball")
        self.category = Category.objects.create(name="Sub 12", code="U12", min_age=10, max_age=12)
        self.class_group = ClassGroup.objects.create(
            name="Sub 12 Verde",
            venue=self.venue,
            discipline=self.discipline,
            category=self.category,
            gender_mode="mixed",
        )
        self.student = Student.objects.create(
            first_name="Sofia",
            last_name="Ramos",
            birth_date="2014-08-10",
            gender="female",
        )
        for weekday in [1, 3, 5]:
            self.class_group.schedules.create(
                court=self.court,
                weekday=weekday,
                start_time="16:00",
                end_time="17:30",
            )

    def create_price_rule(self, **overrides):
        payload = {
            "venue": self.venue.id,
            "discipline": self.discipline.id,
            "category": self.category.id,
            "gender_mode": "mixed",
            "weekly_frequency": 3,
            "amount": "180.00",
            "currency": "PEN",
            "starts_on": "2026-01-01",
        }
        payload.update(overrides)

        return self.client.post(
            "/api/enrollments/price-rules/",
            data=payload,
            content_type="application/json",
        )

    def create_enrollment(self, **overrides):
        payload = {
            "student": self.student.id,
            "class_group": self.class_group.id,
            "effective_category": self.category.id,
            "starts_on": "2026-03-01",
        }
        payload.update(overrides)

        return self.client.post(
            "/api/enrollments/enrollments/",
            data=payload,
            content_type="application/json",
        )

    def test_staff_can_enroll_student_with_suggested_price_snapshot(self):
        self.client.force_login(self.staff)

        price_response = self.create_price_rule()
        self.assertEqual(price_response.status_code, 201)

        response = self.create_enrollment(pricing_notes="Precio regular Surco")

        self.assertEqual(response.status_code, 201)
        created = response.json()
        self.assertEqual(created["student"], self.student.id)
        self.assertEqual(created["class_group"], self.class_group.id)
        self.assertEqual(Decimal(created["base_monthly_price_snapshot"]), Decimal("180.00"))
        self.assertEqual(Decimal(created["final_monthly_price_snapshot"]), Decimal("180.00"))
        self.assertEqual(created["currency"], "PEN")

    def test_price_rule_is_selected_by_discipline_and_weekly_frequency(self):
        self.client.force_login(self.staff)
        self.create_price_rule(discipline=self.volleyball.id, weekly_frequency=3, amount="150.00")
        self.create_price_rule(weekly_frequency=3, amount="210.00")

        response = self.create_enrollment()

        self.assertEqual(response.status_code, 201)
        self.assertEqual(Decimal(response.json()["base_monthly_price_snapshot"]), Decimal("210.00"))

    def test_percentage_scholarship_can_cover_full_enrollment_without_deleting_trail(self):
        self.staff.user_permissions.add(Permission.objects.get(codename="manage_scholarships"))
        self.client.force_login(self.staff)
        self.create_price_rule()
        enrollment = self.create_enrollment().json()

        scholarship_response = self.client.post(
            "/api/enrollments/scholarships/",
            data={
                "student": self.student.id,
                "enrollment": enrollment["id"],
                "discount_type": "percentage",
                "value": "100.00",
                "starts_on": "2026-03-01",
                "reason": "Beca deportiva integral",
                "status": "active",
            },
            content_type="application/json",
        )

        self.assertEqual(scholarship_response.status_code, 201)
        scholarship = scholarship_response.json()
        self.assertEqual(scholarship["discount_type"], "percentage")
        self.assertEqual(Decimal(scholarship["value"]), Decimal("100.00"))
        self.assertEqual(scholarship["created_by"], self.staff.id)

        enrollment_response = self.client.get(f"/api/enrollments/enrollments/{enrollment['id']}/")

        self.assertEqual(enrollment_response.status_code, 200)
        self.assertEqual(enrollment_response.json()["status"], "active")
        self.assertEqual(Decimal(enrollment_response.json()["base_monthly_price_snapshot"]), Decimal("180.00"))
        self.assertEqual(Decimal(enrollment_response.json()["final_monthly_price_snapshot"]), Decimal("0.00"))

    def test_staff_without_scholarship_permission_cannot_create_scholarships(self):
        self.client.force_login(self.staff)
        self.create_price_rule()
        enrollment = self.create_enrollment().json()

        response = self.client.post(
            "/api/enrollments/scholarships/",
            data={
                "student": self.student.id,
                "enrollment": enrollment["id"],
                "discount_type": "fixed_amount",
                "value": "50.00",
                "starts_on": "2026-03-01",
                "reason": "Apoyo temporal",
                "status": "active",
            },
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 403)

    def test_student_wide_scholarship_recalculates_all_active_enrollments_and_future_enrollments(self):
        self.staff.user_permissions.add(Permission.objects.get(codename="manage_scholarships"))
        second_group = ClassGroup.objects.create(
            name="Sub 12 Naranja",
            venue=self.venue,
            discipline=self.discipline,
            category=self.category,
            gender_mode="mixed",
        )
        for weekday in [2, 4]:
            second_group.schedules.create(
                court=self.court,
                weekday=weekday,
                start_time="18:00",
                end_time="19:30",
            )
        third_group = ClassGroup.objects.create(
            name="Sub 12 Azul",
            venue=self.venue,
            discipline=self.discipline,
            category=self.category,
            gender_mode="mixed",
        )
        third_group.schedules.create(
            court=self.court,
            weekday=6,
            start_time="09:00",
            end_time="10:30",
        )
        self.client.force_login(self.staff)
        self.create_price_rule(weekly_frequency=3, amount="210.00")
        self.create_price_rule(weekly_frequency=2, amount="160.00")
        self.create_price_rule(weekly_frequency=1, amount="95.00")
        first = self.create_enrollment().json()
        second = self.create_enrollment(class_group=second_group.id).json()

        response = self.client.post(
            "/api/enrollments/scholarships/",
            data={
                "student": self.student.id,
                "discount_type": "percentage",
                "value": "50.00",
                "starts_on": "2026-03-01",
                "reason": "Beca general de estudiante",
                "status": "active",
            },
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(
            Decimal(self.client.get(f"/api/enrollments/enrollments/{first['id']}/").json()["final_monthly_price_snapshot"]),
            Decimal("105.00"),
        )
        self.assertEqual(
            Decimal(self.client.get(f"/api/enrollments/enrollments/{second['id']}/").json()["final_monthly_price_snapshot"]),
            Decimal("80.00"),
        )

        third = self.create_enrollment(class_group=third_group.id).json()

        self.assertEqual(Decimal(third["base_monthly_price_snapshot"]), Decimal("95.00"))
        self.assertEqual(Decimal(third["final_monthly_price_snapshot"]), Decimal("47.50"))

    def test_specific_scholarship_replaces_student_wide_scholarship_for_that_enrollment(self):
        self.staff.user_permissions.add(Permission.objects.get(codename="manage_scholarships"))
        second_group = ClassGroup.objects.create(
            name="Sub 12 Naranja",
            venue=self.venue,
            discipline=self.discipline,
            category=self.category,
            gender_mode="mixed",
        )
        for weekday in [2, 4]:
            second_group.schedules.create(
                court=self.court,
                weekday=weekday,
                start_time="18:00",
                end_time="19:30",
            )
        self.client.force_login(self.staff)
        self.create_price_rule(weekly_frequency=3, amount="210.00")
        self.create_price_rule(weekly_frequency=2, amount="160.00")
        first = self.create_enrollment().json()
        second = self.create_enrollment(class_group=second_group.id).json()

        global_response = self.client.post(
            "/api/enrollments/scholarships/",
            data={
                "student": self.student.id,
                "discount_type": "percentage",
                "value": "50.00",
                "starts_on": "2026-03-01",
                "reason": "Beca general de estudiante",
                "status": "active",
            },
            content_type="application/json",
        )
        specific_response = self.client.post(
            "/api/enrollments/scholarships/",
            data={
                "student": self.student.id,
                "enrollment": first["id"],
                "discount_type": "fixed_amount",
                "value": "30.00",
                "starts_on": "2026-03-01",
                "reason": "Excepcion por matricula",
                "status": "active",
            },
            content_type="application/json",
        )

        self.assertEqual(global_response.status_code, 201)
        self.assertEqual(specific_response.status_code, 201)
        self.assertEqual(
            Decimal(self.client.get(f"/api/enrollments/enrollments/{first['id']}/").json()["final_monthly_price_snapshot"]),
            Decimal("180.00"),
        )
        self.assertEqual(
            Decimal(self.client.get(f"/api/enrollments/enrollments/{second['id']}/").json()["final_monthly_price_snapshot"]),
            Decimal("80.00"),
        )

    def test_overlapping_specific_scholarships_for_same_enrollment_are_rejected(self):
        self.staff.user_permissions.add(Permission.objects.get(codename="manage_scholarships"))
        self.client.force_login(self.staff)
        self.create_price_rule()
        enrollment = self.create_enrollment().json()

        first_response = self.client.post(
            "/api/enrollments/scholarships/",
            data={
                "student": self.student.id,
                "enrollment": enrollment["id"],
                "discount_type": "percentage",
                "value": "20.00",
                "starts_on": "2026-03-01",
                "ends_on": "2026-06-30",
                "reason": "Beca especifica aprobada",
                "status": "active",
            },
            content_type="application/json",
        )
        overlap_response = self.client.post(
            "/api/enrollments/scholarships/",
            data={
                "student": self.student.id,
                "enrollment": enrollment["id"],
                "discount_type": "percentage",
                "value": "30.00",
                "starts_on": "2026-06-01",
                "reason": "Beca especifica traslapada",
                "status": "active",
            },
            content_type="application/json",
        )

        self.assertEqual(first_response.status_code, 201)
        self.assertEqual(overlap_response.status_code, 400)
        self.assertEqual(overlap_response.json()["enrollment"], ["An active scholarship already overlaps this enrollment."])

    def test_overlapping_student_wide_scholarships_for_same_student_are_rejected(self):
        self.staff.user_permissions.add(Permission.objects.get(codename="manage_scholarships"))
        self.client.force_login(self.staff)

        first_response = self.client.post(
            "/api/enrollments/scholarships/",
            data={
                "student": self.student.id,
                "discount_type": "percentage",
                "value": "20.00",
                "starts_on": "2026-03-01",
                "ends_on": "2026-06-30",
                "reason": "Beca general aprobada",
                "status": "active",
            },
            content_type="application/json",
        )
        overlap_response = self.client.post(
            "/api/enrollments/scholarships/",
            data={
                "student": self.student.id,
                "discount_type": "percentage",
                "value": "30.00",
                "starts_on": "2026-06-01",
                "reason": "Beca general traslapada",
                "status": "active",
            },
            content_type="application/json",
        )

        self.assertEqual(first_response.status_code, 201)
        self.assertEqual(overlap_response.status_code, 400)
        self.assertEqual(overlap_response.json()["student"], ["An active student-wide scholarship already overlaps this student."])

    def test_revoking_student_wide_scholarship_recalculates_active_enrollments(self):
        self.staff.user_permissions.add(Permission.objects.get(codename="manage_scholarships"))
        self.client.force_login(self.staff)
        self.create_price_rule(amount="180.00")
        enrollment = self.create_enrollment().json()
        scholarship = self.client.post(
            "/api/enrollments/scholarships/",
            data={
                "student": self.student.id,
                "discount_type": "percentage",
                "value": "50.00",
                "starts_on": "2026-03-01",
                "reason": "Beca general temporal",
                "status": "active",
            },
            content_type="application/json",
        ).json()

        revoke_response = self.client.delete(f"/api/enrollments/scholarships/{scholarship['id']}/")

        self.assertEqual(revoke_response.status_code, 200)
        self.assertEqual(
            Decimal(self.client.get(f"/api/enrollments/enrollments/{enrollment['id']}/").json()["final_monthly_price_snapshot"]),
            Decimal("180.00"),
        )

    def test_student_can_have_multiple_active_enrollments(self):
        second_group = ClassGroup.objects.create(
            name="Sub 12 Naranja",
            venue=self.venue,
            discipline=self.discipline,
            category=self.category,
            gender_mode="mixed",
        )
        for weekday in [1, 3, 5]:
            second_group.schedules.create(
                court=self.court,
                weekday=weekday,
                start_time="18:00",
                end_time="19:30",
            )
        self.client.force_login(self.staff)
        self.create_price_rule(weekly_frequency=3)

        first_response = self.create_enrollment()
        second_response = self.create_enrollment(class_group=second_group.id)

        self.assertEqual(first_response.status_code, 201)
        self.assertEqual(second_response.status_code, 201)
        self.assertEqual(
            [enrollment["status"] for enrollment in self.client.get("/api/enrollments/enrollments/").json()["results"]],
            ["active", "active"],
        )

    def test_fixed_scholarship_cannot_exceed_enrollment_base_price(self):
        self.staff.user_permissions.add(Permission.objects.get(codename="manage_scholarships"))
        self.client.force_login(self.staff)
        self.create_price_rule()
        enrollment = self.create_enrollment().json()

        response = self.client.post(
            "/api/enrollments/scholarships/",
            data={
                "student": self.student.id,
                "enrollment": enrollment["id"],
                "discount_type": "fixed_amount",
                "value": "181.00",
                "starts_on": "2026-03-01",
                "reason": "Descuento mayor al precio",
                "status": "active",
            },
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["value"], ["Fixed scholarships cannot exceed the enrollment base price."])

    def test_only_admin_and_staff_can_manage_enrollments_and_price_rules(self):
        coach = User.objects.create_user(
            username="coach-enrollments@example.com",
            email="coach-enrollments@example.com",
            password="Correct1!",
        )
        coach.groups.add(Group.objects.get(name="coach"))
        self.client.force_login(coach)

        price_response = self.client.post(
            "/api/enrollments/price-rules/",
            data={
                "venue": self.venue.id,
                "discipline": self.discipline.id,
                "category": self.category.id,
                "gender_mode": "mixed",
                "weekly_frequency": 3,
                "amount": "180.00",
                "currency": "PEN",
                "starts_on": "2026-01-01",
            },
            content_type="application/json",
        )
        enrollment_response = self.client.post(
            "/api/enrollments/enrollments/",
            data={
                "student": self.student.id,
                "class_group": self.class_group.id,
                "effective_category": self.category.id,
                "starts_on": "2026-03-01",
            },
            content_type="application/json",
        )

        self.assertEqual(price_response.status_code, 403)
        self.assertEqual(enrollment_response.status_code, 403)


class EnrollmentSeedTests(TestCase):
    def test_seed_enrollments_creates_price_rules_enrollments_and_scholarships_idempotently(self):
        first_output = StringIO()
        second_output = StringIO()

        call_command("seed_enrollments", stdout=first_output)
        PriceRule.objects.create(
            venue=Venue.objects.get(name="Colegio Nuestra Senora de la Merced"),
            discipline=Discipline.objects.get(slug="basketball"),
            category=Category.objects.get(name="Sub 12"),
            gender_mode="mixed",
            weekly_frequency=3,
            amount=Decimal("999.00"),
            currency="PEN",
            starts_on=date(2026, 1, 1),
            status="active",
        )
        call_command("seed_enrollments", stdout=second_output)

        self.assertEqual(PriceRule.objects.count(), 10)
        self.assertEqual(Enrollment.objects.count(), 7)
        self.assertEqual(Scholarship.objects.count(), 3)
        self.assertTrue(
            PriceRule.objects.filter(
                venue__name="Colegio Nuestra Senora de la Merced",
                discipline__slug="basketball",
                category__name="Sub 12",
                gender_mode="mixed",
                weekly_frequency=3,
                amount=Decimal("180.00"),
            ).exists()
        )
        self.assertTrue(
            Enrollment.objects.filter(
                student__identity_document="STU-MINOR-001",
                class_group__name="Sub 12 Basketball Merced Lu Mie Vie",
                status="active",
                base_monthly_price_snapshot=Decimal("180.00"),
                final_monthly_price_snapshot=Decimal("90.00"),
            ).exists()
        )
        self.assertTrue(
            Enrollment.objects.filter(
                student__identity_document="STU-MINOR-003",
                final_monthly_price_snapshot=Decimal("0.00"),
            ).exists()
        )
        self.assertTrue(Scholarship.objects.filter(reason="Beca deportiva integral").exists())
        self.assertIn("10 price rules, 7 enrollments, 3 scholarships", second_output.getvalue())
