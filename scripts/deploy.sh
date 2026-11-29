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
# BEFORE running, read Google's current "Static outbound IP address" page for Cloud Run,
# and create the two secrets yourself. Do not press Enter inside the quotes: a hidden
# newline in the value would break every TomTom call.
#   printf %s 'THE-TOMTOM-KEY' | gcloud secrets create tomtom-api-key --data-file=-
#   printf %s 'A-LONG-RANDOM-STRING' | gcloud secrets create django-secret-key --data-file=-
#
# The first run asks once whether to create a build repository (Artifact Registry): answer yes.
#
# Check after the first run: the rate limit (60 requests a minute) must count per visitor.
# The script tells Django to trust one proxy (DJANGO_NUM_PROXIES=1, Google's front end).
# Confirm that by sending a request with a made-up X-Forwarded-For header 70 times; it must
# still get rate limited. If not, the number of proxies is wrong.
#
# Your own web address (optional): set DOMAIN. Prove once that the base domain is yours:
#   gcloud domains verify example.com
# The script then points the address at the service and prints the DNS record to add at your
# DNS provider. On Cloudflare add it as "DNS only" (grey cloud), so Google can issue the
# certificate; that usually takes about 15 minutes. Cloud Run's domain mapping is a preview
# feature: fine for a demo; for production Google suggests a load balancer instead.
#
# Usage: scripts/deploy.sh [PROJECT_ID]   (defaults to the project set in gcloud config)
#        DOMAIN=app.example.com scripts/deploy.sh [PROJECT_ID]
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

# Django answers only for the host names listed here. The value has a comma in it, so the
# env vars below are separated with "@" instead (gcloud's ^@^ prefix says so).
HOSTS=".run.app${DOMAIN:+,$DOMAIN}"

# One instance only: plans live in that process's memory.
gcloud run deploy $SERVICE --source . --region=$REGION $G \
  --min-instances 1 --max-instances 1 --memory 1Gi --allow-unauthenticated \
  --network=$NET --subnet=$SUBNET --vpc-egress all-traffic \
  --set-secrets TOMTOM_API_KEY=tomtom-api-key:latest,DJANGO_SECRET_KEY=django-secret-key:latest \
  --set-env-vars "^@^DJANGO_DEBUG=0@DJANGO_ALLOWED_HOSTS=$HOSTS@DJANGO_NUM_PROXIES=1"

echo "Outgoing address: $(gcloud compute addresses describe $ADDR --region=$REGION $G --format='value(address)')"

if [ -n "${DOMAIN:-}" ]; then
  gcloud beta run domain-mappings describe --domain "$DOMAIN" --region=$REGION $G >/dev/null 2>&1 ||
    gcloud beta run domain-mappings create --service $SERVICE --domain "$DOMAIN" --region=$REGION $G
  echo "DNS record to add for $DOMAIN:"
  gcloud beta run domain-mappings describe --domain "$DOMAIN" --region=$REGION $G \
    --format='value(status.resourceRecords)'
fi
