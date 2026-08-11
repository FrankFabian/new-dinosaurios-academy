from io import StringIO

from django.contrib.auth.models import Group, User
from django.contrib.auth import authenticate
from django.contrib.auth.models import Permission
from django.core.management import call_command
from django.test import Client, TestCase

from .special_permissions import has_special_permission


class SessionAuthenticationTests(TestCase):
    def setUp(self):
        self.client = Client(enforce_csrf_checks=True)
        self.user = User.objects.create_user(
            username="admin@example.com",
            email="admin@example.com",
            password="correct-password",
            first_name="Admin",
            last_name="Academy",
        )
        self.user.groups.add(Group.objects.get(name="admin"))

    def test_user_can_log_in_and_log_out_with_csrf_protected_session_cookie(self):
        csrf_response = self.client.get("/api/auth/csrf/")
        csrf_token = csrf_response.json()["csrfToken"]

        login_response = self.client.post(
            "/api/auth/login/",
            data='{"username": "admin@example.com", "password": "correct-password"}',
            content_type="application/json",
            HTTP_X_CSRFTOKEN=csrf_token,
        )

        self.assertEqual(login_response.status_code, 200)
        self.assertEqual(login_response.json()["user"]["roles"], ["admin"])
        self.assertIn("sessionid", login_response.cookies)
        self.assertTrue(login_response.cookies["sessionid"]["httponly"])

        me_response = self.client.get("/api/auth/me/")
        self.assertEqual(me_response.status_code, 200)
        self.assertEqual(me_response.json()["user"]["email"], "admin@example.com")

        session_csrf_token = login_response.cookies["csrftoken"].value
        logout_response = self.client.post(
            "/api/auth/logout/",
            data="{}",
            content_type="application/json",
            HTTP_X_CSRFTOKEN=session_csrf_token,
        )

        self.assertEqual(logout_response.status_code, 200)
        self.assertEqual(logout_response.json(), {"ok": True})
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 401)

    def test_current_user_includes_effective_product_special_permissions_for_admins(self):
        self.client.force_login(self.user)

        response = self.client.get("/api/auth/me/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.json()["user"]["permissions"],
            ["override_schedule_conflicts", "manage_scholarships"],
        )

    def test_rejects_unauthenticated_access_to_current_user(self):
        response = self.client.get("/api/auth/me/")

        self.assertEqual(response.status_code, 401)
        self.assertEqual(response.json(), {"detail": "Authentication credentials were not provided."})


class BaseRoleGroupTests(TestCase):
    def test_base_role_groups_exist(self):
        self.assertEqual(
            list(Group.objects.filter(name__in=["admin", "staff", "coach", "guardian", "student"]).values_list("name", flat=True).order_by("name")),
            ["admin", "coach", "guardian", "staff", "student"],
        )


class OperationalUserApiTests(TestCase):
    def setUp(self):
        self.client = Client()
        self.admin = User.objects.create_user(
            username="admin-api@example.com",
            email="admin-api@example.com",
            password="Correct1!",
            first_name="Admin",
            last_name="Academy",
        )
        self.admin.groups.add(Group.objects.get(name="admin"))
        self.staff = User.objects.create_user(
            username="staff-api@example.com",
            email="staff-api@example.com",
            password="Correct1!",
        )
        self.staff.groups.add(Group.objects.get(name="staff"))

    def test_admin_can_create_list_edit_deactivate_and_reactivate_operational_users(self):
        self.client.force_login(self.admin)

        create_response = self.client.post(
            "/api/accounts/users/",
            data={
                "name": "  Coach   Academy  ",
                "email": "  COACH@EXAMPLE.COM ",
                "password": "Dinosaurios1!",
                "roles": ["coach"],
                "special_permissions": ["override_schedule_conflicts"],
            },
            content_type="application/json",
        )

        self.assertEqual(create_response.status_code, 201)
        created = create_response.json()
        user = User.objects.get(pk=created["id"])
        self.assertEqual(user.username, "coach@example.com")
        self.assertEqual(user.email, "coach@example.com")
        self.assertFalse(user.is_staff)
        self.assertFalse(user.is_superuser)
        self.assertEqual(created["name"], "Coach Academy")
        self.assertEqual(created["roles"], ["coach"])
        self.assertEqual(created["special_permissions"], ["override_schedule_conflicts"])
        self.assertEqual(created["status"], "active")

        list_response = self.client.get("/api/accounts/users/")
        self.assertEqual(list_response.status_code, 200)
        self.assertIn("coach@example.com", [item["email"] for item in list_response.json()["results"]])

        edit_response = self.client.patch(
            f"/api/accounts/users/{created['id']}/",
            data={
                "name": "Coach Principal",
                "roles": ["staff", "coach"],
                "special_permissions": [],
            },
            content_type="application/json",
        )

        self.assertEqual(edit_response.status_code, 200)
        self.assertEqual(edit_response.json()["name"], "Coach Principal")
        self.assertEqual(edit_response.json()["roles"], ["staff", "coach"])
        self.assertEqual(edit_response.json()["special_permissions"], [])

        deactivate_response = self.client.delete(f"/api/accounts/users/{created['id']}/")
        self.assertEqual(deactivate_response.status_code, 200)
        self.assertEqual(deactivate_response.json()["status"], "inactive")

        reactivate_response = self.client.patch(
            f"/api/accounts/users/{created['id']}/",
            data={"status": "active"},
            content_type="application/json",
        )
        self.assertEqual(reactivate_response.status_code, 200)
        self.assertEqual(reactivate_response.json()["status"], "active")

    def test_user_list_filters_by_role_and_status_for_future_coach_selectors(self):
        self.client.force_login(self.admin)
        active_coach = User.objects.create_user(
            username="active-coach@example.com",
            email="active-coach@example.com",
            password="Correct1!",
        )
        active_coach.groups.add(Group.objects.get(name="coach"))
        inactive_coach = User.objects.create_user(
            username="inactive-coach@example.com",
            email="inactive-coach@example.com",
            password="Correct1!",
            is_active=False,
        )
        inactive_coach.groups.add(Group.objects.get(name="coach"))

        response = self.client.get("/api/accounts/users/?role=coach&status=active")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            [user["email"] for user in response.json()["results"]],
            ["active-coach@example.com"],
        )

    def test_non_admin_users_cannot_administer_operational_users(self):
        self.client.force_login(self.staff)

        response = self.client.get("/api/accounts/users/")

        self.assertEqual(response.status_code, 403)

    def test_email_is_normalized_unique_case_insensitively_and_not_editable(self):
        self.client.force_login(self.admin)
        existing = User.objects.create_user(
            username="duplicate@example.com",
            email="duplicate@example.com",
            password="Correct1!",
        )
        existing.groups.add(Group.objects.get(name="coach"))

        duplicate_response = self.client.post(
            "/api/accounts/users/",
            data={
                "name": "Duplicate",
                "email": " DUPLICATE@example.com ",
                "password": "Dinosaurios1!",
                "roles": ["staff"],
            },
            content_type="application/json",
        )
        edit_email_response = self.client.patch(
            f"/api/accounts/users/{existing.id}/",
            data={"email": "new@example.com"},
            content_type="application/json",
        )

        self.assertEqual(duplicate_response.status_code, 400)
        self.assertEqual(duplicate_response.json()["email"], ["A user with this email already exists."])
        self.assertEqual(edit_email_response.status_code, 400)
        self.assertEqual(edit_email_response.json()["email"], ["Email cannot be changed after creation."])

    def test_operational_role_is_required_and_non_operational_roles_are_preserved_on_edit(self):
        self.client.force_login(self.admin)
        user = User.objects.create_user(
            username="guardian-coach@example.com",
            email="guardian-coach@example.com",
            password="Correct1!",
        )
        user.groups.add(Group.objects.get(name="guardian"), Group.objects.get(name="coach"))

        invalid_response = self.client.patch(
            f"/api/accounts/users/{user.id}/",
            data={"roles": []},
            content_type="application/json",
        )
        valid_response = self.client.patch(
            f"/api/accounts/users/{user.id}/",
            data={"roles": ["staff"]},
            content_type="application/json",
        )

        user.refresh_from_db()
        self.assertEqual(invalid_response.status_code, 400)
        self.assertEqual(invalid_response.json()["roles"], ["Select at least one operational role."])
        self.assertEqual(valid_response.status_code, 200)
        self.assertEqual(valid_response.json()["roles"], ["staff"])
        self.assertTrue(user.groups.filter(name="guardian").exists())

    def test_direct_special_permissions_and_admin_implicit_permissions_are_effective(self):
        permission = Permission.objects.get(codename="override_schedule_conflicts")
        self.staff.user_permissions.add(permission)

        self.assertTrue(has_special_permission(self.admin, "override_schedule_conflicts"))
        self.assertTrue(has_special_permission(self.staff, "override_schedule_conflicts"))

    def test_admin_can_change_password_and_backend_policy_is_enforced(self):
        self.client.force_login(self.admin)
        user = User.objects.create_user(
            username="password-user@example.com",
            email="password-user@example.com",
            password="Oldcorrect1!",
        )
        user.groups.add(Group.objects.get(name="coach"))

        weak_response = self.client.post(
            f"/api/accounts/users/{user.id}/change-password/",
            data={"password": "weak"},
            content_type="application/json",
        )
        strong_response = self.client.post(
            f"/api/accounts/users/{user.id}/change-password/",
            data={"password": "Newcorrect1!"},
            content_type="application/json",
        )

        self.assertEqual(weak_response.status_code, 400)
        self.assertIn("password", weak_response.json())
        self.assertEqual(strong_response.status_code, 200)
        self.assertEqual(strong_response.json(), {"ok": True})
        self.assertIsNotNone(authenticate(username="password-user@example.com", password="Newcorrect1!"))

    def test_self_deactivation_self_admin_removal_and_last_active_admin_are_prevented(self):
        self.client.force_login(self.admin)

        self_deactivation_response = self.client.delete(f"/api/accounts/users/{self.admin.id}/")
        self_admin_removal_response = self.client.patch(
            f"/api/accounts/users/{self.admin.id}/",
            data={"roles": ["staff"]},
            content_type="application/json",
        )

        self.assertEqual(self_deactivation_response.status_code, 400)
        self.assertEqual(self_deactivation_response.json()["status"], ["You cannot deactivate your own user."])
        self.assertEqual(self_admin_removal_response.status_code, 400)
        self.assertEqual(self_admin_removal_response.json()["roles"], ["You cannot remove your own admin role."])

    def test_technical_superusers_are_excluded_and_not_editable(self):
        self.client.force_login(self.admin)
        superuser = User.objects.create_superuser(
            username="root@example.com",
            email="root@example.com",
            password="Correct1!",
        )
        superuser.groups.add(Group.objects.get(name="admin"))

        list_response = self.client.get("/api/accounts/users/?role=admin&status=all")
        detail_response = self.client.get(f"/api/accounts/users/{superuser.id}/")

        self.assertEqual(list_response.status_code, 200)
        self.assertNotIn("root@example.com", [item["email"] for item in list_response.json()["results"]])
        self.assertEqual(detail_response.status_code, 404)

    def test_special_permissions_endpoint_returns_i18n_metadata(self):
        self.client.force_login(self.admin)

        response = self.client.get("/api/accounts/special-permissions/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.json()["results"],
            [
                {
                    "codename": "override_schedule_conflicts",
                    "labels": {
                        "es": "Ignorar conflictos de horario",
                        "en": "Override schedule conflicts",
                    },
                    "descriptions": {
                        "es": "Permite guardar horarios aunque existan conflictos de cancha o entrenador.",
                        "en": "Allows saving schedules even when court or coach conflicts exist.",
                    },
                },
                {
                    "codename": "manage_scholarships",
                    "labels": {
                        "es": "Gestionar becas y descuentos",
                        "en": "Manage scholarships and discounts",
                    },
                    "descriptions": {
                        "es": "Permite crear, ajustar y revocar becas o descuentos con datos de auditoria.",
                        "en": "Allows creating, adjusting, and revoking scholarships or discounts with audit data.",
                    },
                },
            ],
        )


class OperationalUserSeedTests(TestCase):
    def test_seed_operational_users_creates_local_users_idempotently(self):
        first_output = StringIO()
        second_output = StringIO()

        call_command("seed_operational_users", stdout=first_output)
        call_command("seed_operational_users", stdout=second_output)

        self.assertEqual(
            User.objects.filter(
                email__in=[
                    "admin@example.com",
                    "staff@example.com",
                    "coach@example.com",
                    "coach.basketball@example.com",
                    "coach.volleyball@example.com",
                    "coach.merced@example.com",
                    "coach.marianistas@example.com",
                    "coach.sanagustin@example.com",
                    "coach.assistant@example.com",
                ]
            ).count(),
            9,
        )
        self.assertTrue(User.objects.get(email="admin@example.com").groups.filter(name="admin").exists())
        self.assertTrue(User.objects.get(email="staff@example.com").groups.filter(name="staff").exists())
        self.assertTrue(User.objects.get(email="coach@example.com").groups.filter(name="coach").exists())
        self.assertTrue(User.objects.get(email="coach.basketball@example.com").groups.filter(name="coach").exists())
        self.assertTrue(User.objects.get(email="coach@example.com").is_active)
        self.assertIsNotNone(authenticate(username="coach@example.com", password="Dinosaurios1!"))
        self.assertIn("9 operational users", second_output.getvalue())
