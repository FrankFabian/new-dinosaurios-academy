from django.contrib.auth.models import Group, Permission, User
from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from .special_permissions import SPECIAL_PERMISSIONS, get_special_permission_content_type, special_permission_codenames


OPERATIONAL_ROLES = ("admin", "staff", "coach")
NON_OPERATIONAL_ROLES = ("guardian", "student")
STATUS_VALUES = ("active", "inactive")


def collapse_spaces(value):
    return " ".join(str(value).strip().split())


def normalize_email(value):
    return str(value).strip().lower()


def operational_roles_for_user(user):
    user_roles = set(user.groups.values_list("name", flat=True))

    return [role for role in OPERATIONAL_ROLES if role in user_roles]


def direct_special_permission_codenames(user):
    codenames = set(
        user.user_permissions.filter(
            content_type=get_special_permission_content_type(),
            codename__in=special_permission_codenames(),
        ).values_list("codename", flat=True)
    )

    return [codename for codename in special_permission_codenames() if codename in codenames]


def active_product_admins():
    return User.objects.filter(
        is_active=True,
        is_superuser=False,
        groups__name="admin",
    ).distinct()


class OperationalUserSerializer(serializers.ModelSerializer):
    name = serializers.CharField(required=False)
    roles = serializers.ListField(
        child=serializers.ChoiceField(choices=OPERATIONAL_ROLES),
        required=False,
    )
    special_permissions = serializers.ListField(
        child=serializers.ChoiceField(choices=special_permission_codenames()),
        required=False,
    )
    status = serializers.ChoiceField(choices=STATUS_VALUES, required=False)
    password = serializers.CharField(write_only=True, required=False, trim_whitespace=False)

    class Meta:
        model = User
        fields = ["id", "name", "email", "roles", "special_permissions", "status", "password"]
        read_only_fields = ["id"]
        extra_kwargs = {"email": {"required": False}}

    def to_representation(self, instance):
        return {
            "id": instance.id,
            "name": instance.get_full_name() or instance.get_username(),
            "email": instance.email,
            "roles": operational_roles_for_user(instance),
            "special_permissions": direct_special_permission_codenames(instance),
            "status": "active" if instance.is_active else "inactive",
        }

    def validate(self, attrs):
        attrs = super().validate(attrs)
        errors = {}

        if "name" in attrs:
            attrs["name"] = collapse_spaces(attrs["name"])

        if "email" in attrs:
            attrs["email"] = normalize_email(attrs["email"])

        if self.instance is None:
            for field in ["name", "email", "password", "roles"]:
                if not attrs.get(field):
                    errors[field] = ["This field is required."]
        elif "email" in attrs and attrs["email"] != self.instance.email:
            errors["email"] = ["Email cannot be changed after creation."]

        if "roles" in attrs and not attrs["roles"]:
            errors["roles"] = ["Select at least one operational role."]

        if "email" in attrs:
            duplicate = User.objects.filter(email__iexact=attrs["email"])

            if self.instance is not None:
                duplicate = duplicate.exclude(pk=self.instance.pk)

            if duplicate.exists():
                errors["email"] = ["A user with this email already exists."]

        if "status" in attrs and attrs["status"] == "inactive":
            self.validate_deactivation(errors)

        if "roles" in attrs and "admin" not in attrs["roles"]:
            self.validate_admin_removal(errors)

        if "password" in attrs and attrs["password"]:
            validation_user = self.instance or User(
                username=attrs.get("email", ""),
                email=attrs.get("email", ""),
                first_name=attrs.get("name", ""),
            )

            try:
                validate_password(attrs["password"], validation_user)
            except Exception as error:
                errors["password"] = list(error.messages)

        if errors:
            raise serializers.ValidationError(errors)

        return attrs

    def validate_deactivation(self, errors):
        request = self.context.get("request")

        if self.instance is not None and request is not None and self.instance.pk == request.user.pk:
            errors["status"] = ["You cannot deactivate your own user."]
            return

        if self.instance is not None and self.instance.groups.filter(name="admin").exists():
            remaining_admins = active_product_admins().exclude(pk=self.instance.pk)

            if not remaining_admins.exists():
                errors["status"] = ["At least one active product admin is required."]

    def validate_admin_removal(self, errors):
        request = self.context.get("request")

        if self.instance is None or not self.instance.groups.filter(name="admin").exists():
            return

        if request is not None and self.instance.pk == request.user.pk:
            errors["roles"] = ["You cannot remove your own admin role."]
            return

        if not active_product_admins().exclude(pk=self.instance.pk).exists():
            errors["roles"] = ["At least one active product admin is required."]

    def create(self, validated_data):
        roles = validated_data.pop("roles")
        special_permissions = validated_data.pop("special_permissions", [])
        password = validated_data.pop("password")
        status = validated_data.pop("status", "active")
        name = validated_data.pop("name")
        email = validated_data.pop("email")

        user = User.objects.create_user(
            username=email,
            email=email,
            password=password,
            first_name=name,
            is_active=status == "active",
            is_staff=False,
            is_superuser=False,
        )
        self.set_operational_roles(user, roles)
        self.set_special_permissions(user, special_permissions)

        return user

    def update(self, instance, validated_data):
        roles = validated_data.pop("roles", None)
        special_permissions = validated_data.pop("special_permissions", None)
        validated_data.pop("password", None)
        validated_data.pop("email", None)

        if "name" in validated_data:
            instance.first_name = validated_data.pop("name")
            instance.last_name = ""

        if "status" in validated_data:
            instance.is_active = validated_data.pop("status") == "active"

        instance.is_staff = False
        instance.is_superuser = False
        instance.save()

        if roles is not None:
            self.set_operational_roles(instance, roles)

        if special_permissions is not None:
            self.set_special_permissions(instance, special_permissions)

        return instance

    def set_operational_roles(self, user, roles):
        non_operational_groups = list(user.groups.exclude(name__in=OPERATIONAL_ROLES))
        operational_groups = list(Group.objects.filter(name__in=roles))
        user.groups.set(non_operational_groups + operational_groups)

    def set_special_permissions(self, user, codenames):
        special_content_type = get_special_permission_content_type()
        user.user_permissions.remove(
            *Permission.objects.filter(
                content_type=special_content_type,
                codename__in=special_permission_codenames(),
            )
        )
        user.user_permissions.add(
            *Permission.objects.filter(
                content_type=special_content_type,
                codename__in=codenames,
            )
        )


class ChangePasswordSerializer(serializers.Serializer):
    password = serializers.CharField(trim_whitespace=False)

    def validate_password(self, password):
        validate_password(password, self.context["user"])

        return password


class SpecialPermissionSerializer(serializers.Serializer):
    codename = serializers.CharField()
    labels = serializers.DictField()
    descriptions = serializers.DictField()


def special_permission_payloads():
    return [
        {
            "codename": permission["codename"],
            "labels": permission["labels"],
            "descriptions": permission["descriptions"],
        }
        for permission in SPECIAL_PERMISSIONS
    ]
