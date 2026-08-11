from rest_framework import status, viewsets
from rest_framework.permissions import BasePermission
from rest_framework.response import Response

from accounts.special_permissions import has_special_permission

from .models import Enrollment, PriceRule, Scholarship
from .serializers import EnrollmentSerializer, PriceRuleSerializer, ScholarshipSerializer, recalculate_enrollment_final_price


class IsEnrollmentManager(BasePermission):
    def has_permission(self, request, view):
        if not request.user.is_authenticated:
            return False

        return request.user.groups.filter(name__in=["admin", "staff"]).exists()


class CanManageScholarships(BasePermission):
    def has_permission(self, request, view):
        if not request.user.is_authenticated:
            return False

        return has_special_permission(request.user, "manage_scholarships")


class ResultsListMixin:
    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        serializer = self.get_serializer(queryset, many=True)

        return Response({"results": serializer.data})

    def filter_queryset(self, queryset):
        queryset = super().filter_queryset(queryset)
        status_filter = self.request.query_params.get("status")

        if status_filter in {"active", "inactive", "ended"}:
            queryset = queryset.filter(status=status_filter)

        return queryset


class PriceRuleViewSet(ResultsListMixin, viewsets.ModelViewSet):
    queryset = PriceRule.objects.select_related("venue", "discipline", "category")
    serializer_class = PriceRuleSerializer
    permission_classes = [IsEnrollmentManager]

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        instance.status = "inactive"
        instance.save(update_fields=["status"])

        return Response(self.get_serializer(instance).data, status=status.HTTP_200_OK)


class EnrollmentViewSet(ResultsListMixin, viewsets.ModelViewSet):
    queryset = Enrollment.objects.select_related("student", "class_group", "effective_category", "price_rule")
    serializer_class = EnrollmentSerializer
    permission_classes = [IsEnrollmentManager]

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        instance.status = "ended"
        instance.save(update_fields=["status"])

        return Response(self.get_serializer(instance).data, status=status.HTTP_200_OK)


class ScholarshipViewSet(ResultsListMixin, viewsets.ModelViewSet):
    queryset = Scholarship.objects.select_related("student", "enrollment", "created_by", "revoked_by")
    serializer_class = ScholarshipSerializer
    permission_classes = [CanManageScholarships]

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        instance.status = "revoked"
        instance.revoked_by = request.user
        instance.save(update_fields=["status", "revoked_by"])

        if instance.enrollment_id is not None:
            recalculate_enrollment_final_price(instance.enrollment)
        else:
            for enrollment in Enrollment.objects.filter(student=instance.student, status="active"):
                recalculate_enrollment_final_price(enrollment)

        return Response(self.get_serializer(instance).data, status=status.HTTP_200_OK)
