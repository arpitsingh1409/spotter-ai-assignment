#!/usr/bin/env bash
# NOT RUN YET. Written ahead of time; nobody has executed this script.
#
# Deploys the app to Google Cloud Run (region us-central1) with ONE fixed outgoing IP address.
#
# What it creates (each only if it does not exist yet, so running it twice is safe):
#   - a private network and subnet, a router, one reserved public IP address,
#     and a NAT gateway that sends all outgoing traffic out through that address
#   - the Cloud Run service "truck-weather": exactly one always-on instance
# It also lets the service's own account read the two secrets below.
#
# Rough cost: the NAT gateway plus one always-on instance, about a dollar or two a day.
# Delete the service, NAT, router and address when you stop using it.
#
# BEFORE running, create the two secrets yourself (paste the value, then press Ctrl-D):
#   gcloud secrets create tomtom-api-key --data-file=-
#   gcloud secrets create django-secret-key --data-file=-
#
# Usage: scripts/deploy.sh [PROJECT_ID]   (defaults to the project set in gcloud config)
set -euo pipefail

PROJECT="${1:-$(gcloud config get-value project 2>/dev/null)}"
[ -n "$PROJECT" ] || { echo "No project: pass PROJECT_ID or run 'gcloud config set project ...'" >&2; exit 1; }
REGION=us-central1
NET=truck-weather-net SUBNET=truck-weather-subnet ROUTER=truck-weather-router
ADDR=truck-weather-ip NAT=truck-weather-nat SERVICE=truck-weather
G="--project=$PROJECT"

gcloud services enable run.googleapis.com compute.googleapis.com secretmanager.googleapis.com \
  cloudbuild.googleapis.com artifactregistry.googleapis.com $G

gcloud compute networks describe $NET $G >/dev/null 2>&1 ||
  gcloud compute networks create $NET --subnet-mode=custom $G
gcloud compute networks subnets describe $SUBNET --region=$REGION $G >/dev/null 2>&1 ||
  gcloud compute networks subnets create $SUBNET --network=$NET --region=$REGION --range=10.8.0.0/26 $G
gcloud compute addresses describe $ADDR --region=$REGION $G >/dev/null 2>&1 ||
  gcloud compute addresses create $ADDR --region=$REGION $G
gcloud compute routers describe $ROUTER --region=$REGION $G >/dev/null 2>&1 ||
  gcloud compute routers create $ROUTER --network=$NET --region=$REGION $G
gcloud compute routers nats describe $NAT --router=$ROUTER --region=$REGION $G >/dev/null 2>&1 ||
  gcloud compute routers nats create $NAT --router=$ROUTER --region=$REGION \
    --nat-custom-subnet-ip-ranges=$SUBNET --nat-external-ip-pool=$ADDR $G

# The service runs as the project's default compute account unless changed.
PROJECT_NUMBER="$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')"
SA="${PROJECT_NUMBER}-compute@developer.gserviceaccount.com"
for SECRET in tomtom-api-key django-secret-key; do
  gcloud secrets add-iam-policy-binding $SECRET --member="serviceAccount:$SA" \
    --role=roles/secretmanager.secretAccessor $G >/dev/null
done

# One instance only: plans live in that process's memory.
gcloud run deploy $SERVICE --source . --region=$REGION $G \
  --min-instances 1 --max-instances 1 --allow-unauthenticated \
  --network=$NET --subnet=$SUBNET --vpc-egress all-traffic \
  --set-secrets TOMTOM_API_KEY=tomtom-api-key:latest,DJANGO_SECRET_KEY=django-secret-key:latest \
  --set-env-vars DJANGO_DEBUG=0,DJANGO_ALLOWED_HOSTS=.run.app

echo "Outgoing address: $(gcloud compute addresses describe $ADDR --region=$REGION $G --format='value(address)')"
