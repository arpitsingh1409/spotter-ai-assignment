from rest_framework.decorators import api_view
from rest_framework.response import Response

from .serializers import PlaceQuery, PlanRequest, RiskQuery
from .services import assessment, heatmap, plans, tomtom


def _checked(serializer_class, data) -> dict:
    serializer = serializer_class(data=data)
    serializer.is_valid(raise_exception=True)
    return serializer.validated_data


@api_view(["GET"])
def health(request):
    return Response({"status": "ok"})


@api_view(["GET"])
def places(request):
    return Response(tomtom.suggest_places(_checked(PlaceQuery, request.query_params)["q"]))


@api_view(["POST"])
def create_plan(request):
    data = _checked(PlanRequest, request.data)
    origin, destination = data["origin"], data["destination"]
    plan = plans.create_plan((origin["lat"], origin["lon"]), (destination["lat"], destination["lon"]),
                             data["depart_at"], data["load_lb"], data.get("truck_lb"))
    return Response(plans.describe(plan))


@api_view(["GET"])
def plan_risk(request, plan_id):
    interval_miles = _checked(RiskQuery, request.query_params)["interval_miles"]
    return Response(assessment.assess_plan(plans.get_plan(plan_id), interval_miles))


@api_view(["GET"])
def plan_heatmap(request, plan_id):
    return Response(heatmap.heatmap_for_plan(plans.get_plan(plan_id)))
