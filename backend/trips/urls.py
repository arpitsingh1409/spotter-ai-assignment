from django.urls import path

from . import views

urlpatterns = [
    path("health", views.health),
    path("places", views.places),
    path("plans", views.create_plan),
    path("plans/<str:plan_id>/risk", views.plan_risk),
    path("plans/<str:plan_id>/heatmap", views.plan_heatmap),
]
