from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .api_views import OperationalUserViewSet, special_permissions


router = DefaultRouter()
router.register("users", OperationalUserViewSet, basename="account-user")

urlpatterns = [
    path("", include(router.urls)),
    path("special-permissions/", special_permissions, name="special-permissions"),
]
