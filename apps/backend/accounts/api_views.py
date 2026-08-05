from django.contrib.auth.models import User
from rest_framework import status, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.permissions import BasePermission
from rest_framework.response import Response

from .serializers import (
    ChangePasswordSerializer,
    OPERATIONAL_ROLES,
    OperationalUserSerializer,
    special_permission_payloads,
)


class IsProductAdmin(BasePermission):
    def has_permission(self, request, view):
        if not request.user.is_authenticated:
            return False

        return request.user.groups.filter(name="admin").exists()


class IsProductAdminOrActiveCoachSelector(BasePermission):
    def has_permission(self, request, view):
        if not request.user.is_authenticated:
            return False

        if request.user.groups.filter(name="admin").exists():
            return True

        is_active_coach_selector = (
            getattr(view, "action", None) == "list"
            and request.method == "GET"
            and request.query_params.get("role") == "coach"
            and request.query_params.get("status") == "active"
        )

        return is_active_coach_selector and request.user.groups.filter(name="staff").exists()


class OperationalUserViewSet(viewsets.ModelViewSet):
    serializer_class = OperationalUserSerializer
    permission_classes = [IsProductAdminOrActiveCoachSelector]
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_queryset(self):
        queryset = (
            User.objects.filter(groups__name__in=OPERATIONAL_ROLES)
            .filter(is_superuser=False)
            .distinct()
            .order_by("email", "id")
        )
        status_filter = self.request.query_params.get("status", "all")
        role_filter = self.request.query_params.get("role", "all")

        if status_filter == "active":
            queryset = queryset.filter(is_active=True)
        elif status_filter == "inactive":
            queryset = queryset.filter(is_active=False)

        if role_filter in OPERATIONAL_ROLES:
            queryset = queryset.filter(groups__name=role_filter)

        return queryset

    def list(self, request, *args, **kwargs):
        serializer = self.get_serializer(self.filter_queryset(self.get_queryset()), many=True)

        return Response({"results": serializer.data})

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        serializer = self.get_serializer(instance, data={"status": "inactive"}, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()

        return Response(serializer.data, status=status.HTTP_200_OK)

    @action(detail=True, methods=["post"], url_path="change-password")
    def change_password(self, request, pk=None):
        user = self.get_object()
        serializer = ChangePasswordSerializer(data=request.data, context={"user": user})
        serializer.is_valid(raise_exception=True)
        user.set_password(serializer.validated_data["password"])
        user.save(update_fields=["password"])

        return Response({"ok": True})


@api_view(["GET"])
@permission_classes([IsProductAdmin])
def special_permissions(request):
    return Response({"results": special_permission_payloads()})
