from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import GuardianViewSet, StudentViewSet


router = DefaultRouter()
router.register("guardians", GuardianViewSet, basename="guardian")
router.register("students", StudentViewSet, basename="student")

urlpatterns = [
    path("", include(router.urls)),
]
