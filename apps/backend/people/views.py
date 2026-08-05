from rest_framework import status, viewsets
from rest_framework.permissions import BasePermission
from rest_framework.response import Response

from .models import Guardian, Student
from .serializers import GuardianSerializer, StudentSerializer


class IsPeopleParticipant(BasePermission):
    def has_permission(self, request, view):
        if not request.user.is_authenticated:
            return False

        if request.user.groups.filter(name__in=["admin", "staff"]).exists():
            return True

        if request.method in {"GET", "HEAD", "OPTIONS"}:
            return request.user.groups.filter(name__in=["guardian", "student"]).exists()

        return False


class ResultsListMixin:
    def list(self, request, *args, **kwargs):
        serializer = self.get_serializer(self.filter_queryset(self.get_queryset()), many=True)

        return Response({"results": serializer.data})


class StudentViewSet(ResultsListMixin, viewsets.ModelViewSet):
    serializer_class = StudentSerializer
    permission_classes = [IsPeopleParticipant]
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_queryset(self):
        queryset = Student.objects.prefetch_related("guardian_relationships__guardian").all()
        user = self.request.user
        status_filter = self.request.query_params.get("status", "all")

        if user.is_authenticated and user.groups.filter(name__in=["admin", "staff"]).exists():
            pass
        elif user.is_authenticated and user.groups.filter(name="guardian").exists():
            queryset = queryset.filter(guardian_relationships__guardian__user=user).distinct()
        elif user.is_authenticated and user.groups.filter(name="student").exists():
            queryset = queryset.filter(user=user)
        else:
            queryset = queryset.none()

        if status_filter in {"active", "inactive", "suspended"}:
            queryset = queryset.filter(status=status_filter)

        return queryset

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        instance.status = "inactive"
        instance.save(update_fields=["status"])

        return Response(self.get_serializer(instance).data, status=status.HTTP_200_OK)


class GuardianViewSet(ResultsListMixin, viewsets.ModelViewSet):
    serializer_class = GuardianSerializer
    permission_classes = [IsPeopleParticipant]
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_queryset(self):
        queryset = Guardian.objects.all()
        user = self.request.user

        if user.is_authenticated and user.groups.filter(name__in=["admin", "staff"]).exists():
            return queryset

        if user.is_authenticated and user.groups.filter(name="guardian").exists():
            return queryset.filter(user=user)

        return queryset.none()
