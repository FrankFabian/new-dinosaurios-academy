from django.contrib.auth.models import Permission
from django.contrib.contenttypes.models import ContentType


SPECIAL_PERMISSIONS = [
    {
        "codename": "override_schedule_conflicts",
        "name": "Can override schedule conflicts",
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
        "name": "Can manage scholarships",
        "labels": {
            "es": "Gestionar becas y descuentos",
            "en": "Manage scholarships and discounts",
        },
        "descriptions": {
            "es": "Permite crear, ajustar y revocar becas o descuentos con datos de auditoria.",
            "en": "Allows creating, adjusting, and revoking scholarships or discounts with audit data.",
        },
    },
]


def get_special_permission_content_type():
    content_type, _ = ContentType.objects.get_or_create(
        app_label="accounts",
        model="specialpermission",
    )

    return content_type


def ensure_special_permissions():
    content_type = get_special_permission_content_type()

    for permission_config in SPECIAL_PERMISSIONS:
        Permission.objects.update_or_create(
            content_type=content_type,
            codename=permission_config["codename"],
            defaults={"name": permission_config["name"]},
        )


def special_permission_codenames():
    return [permission["codename"] for permission in SPECIAL_PERMISSIONS]


def has_special_permission(user, codename):
    if not user.is_authenticated:
        return False

    if user.groups.filter(name="admin").exists():
        return codename in special_permission_codenames()

    permission = f"accounts.{codename}"

    return user.has_perm(permission)


def effective_special_permissions(user):
    return [
        codename
        for codename in special_permission_codenames()
        if has_special_permission(user, codename)
    ]
