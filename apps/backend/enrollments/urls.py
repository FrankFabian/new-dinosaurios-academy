from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import EnrollmentViewSet, PriceRuleViewSet, ScholarshipViewSet


router = DefaultRouter()
router.register("price-rules", PriceRuleViewSet, basename="price-rule")
router.register("enrollments", EnrollmentViewSet, basename="enrollment")
router.register("scholarships", ScholarshipViewSet, basename="scholarship")

urlpatterns = [
    path("", include(router.urls)),
]
