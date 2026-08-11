from django.contrib import admin
from django.urls import include, path

from health.views import health


urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/accounts/", include("accounts.api_urls")),
    path("api/academics/", include("academics.urls")),
    path("api/enrollments/", include("enrollments.urls")),
    path("api/people/", include("people.urls")),
    path("api/auth/", include("accounts.urls")),
    path("api/health/", health, name="health"),
]
