import re

from django.core.exceptions import ValidationError


class UppercasePasswordValidator:
    def validate(self, password, user=None):
        if not re.search(r"[A-Z]", password):
            raise ValidationError("Password must include at least one uppercase letter.", code="password_no_uppercase")

    def get_help_text(self):
        return "Your password must include at least one uppercase letter."


class NumberPasswordValidator:
    def validate(self, password, user=None):
        if not re.search(r"\d", password):
            raise ValidationError("Password must include at least one number.", code="password_no_number")

    def get_help_text(self):
        return "Your password must include at least one number."


class SpecialCharacterPasswordValidator:
    def validate(self, password, user=None):
        if not re.search(r"[^A-Za-z0-9]", password):
            raise ValidationError(
                "Password must include at least one non-alphanumeric character.",
                code="password_no_special",
            )

    def get_help_text(self):
        return "Your password must include at least one non-alphanumeric character."
