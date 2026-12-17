#!/usr/bin/env bash
# =============================================================================
# TaxRocket — one-shot GCP deploy (Cloud Run + Cloud SQL for PostgreSQL)
# Run this in Google Cloud Shell (bash). Fill the EDIT section, then:
#   chmod +x deploy/gcp-deploy.sh && ./deploy/gcp-deploy.sh
# Secrets (DB password, NextAuth, OAuth) are stored in Secret Manager — they are
# NEVER written to the image or to .env.
# =============================================================================
set -euo pipefail

# ============================ EDIT THESE ======================================
PROJECT_ID="REPLACE_WITH_YOUR_GCP_PROJECT_ID"   # e.g. taxrocket-prod
REGION="asia-south1"                            # Mumbai (closest to PK/IN); change if needed
SERVICE_NAME="taxrocket"
DB_INSTANCE="taxrocket-pg"
DB_NAME="taxrocket"
DB_USER="taxrocket"
DB_PASSWORD="REPLACE_WITH_STRONG_DB_PASSWORD"   # used only to seed Secret Manager
NEXTAUTH_SECRET="$(openssl rand -base64 32)"    # generated fresh each run
GOOGLE_CLIENT_ID="REPLACE_WITH_OAUTH_CLIENT_ID"
GOOGLE_CLIENT_SECRET="REPLACE_WITH_OAUTH_CLIENT_SECRET"
GEMINI_API_KEY=""                              # optional; leave "" to skip
USE_GCS="false"                                # "true" if storing uploads in GCS
GCS_BUCKET_NAME=""                             # required when USE_GCS=true
# Build-time flags (mirror Dockerfile defaults)
BUSINESS_FLAG="false"   # keep step #1 "My Business / Client" card HIDDEN
SALES_FLAG="true"
ALL_INCOME_FLAG=""
# =============================================================================

IMAGE="${REGION}-docker.pkg.dev/${PROJECT_ID}/taxrocket/app:latest"
RUNTIME_SA="taxrocket-runtime@${PROJECT_ID}.iam.gserviceaccount.com"
SQL_CONN="${PROJECT_ID}:${REGION}:${DB_INSTANCE}"
# Cloud SQL Unix-socket URL (Prisma). Password is injected via Secret Manager.
DATABASE_URL="postgresql://${DB_USER}:${DB_PASSWORD}@localhost/${DB_NAME}?host=/cloudsql/${SQL_CONN}&sslmode=disable"

echo "==> Using project ${PROJECT_ID} in ${REGION}"

# 1) Enable APIs
gcloud config set project "${PROJECT_ID}"
gcloud services enable run.googleapis.com sqladmin.googleapis.com \
  artifactregistry.googleapis.com cloudbuild.googleapis.com secretmanager.googleapis.com

# 2) Artifact Registry
gcloud artifacts repositories create taxrocket --repository-format=docker \
  --location="${REGION}" --description="TaxRocket images" 2>/dev/null || echo "repo exists"

# 3) Cloud SQL for PostgreSQL (managed, plain PostgreSQL)
gcloud sql instances create "${DB_INSTANCE}" \
  --database-version=POSTGRES_15 --tier=db-f1-micro --region="${REGION}" \
  --availability-type=zonal --storage-size=10GB --storage-type=SSD 2>/dev/null || echo "instance exists"
gcloud sql users set-password "${DB_USER}" --instance="${DB_INSTANCE}" \
  --password="${DB_PASSWORD}" 2>/dev/null || true
gcloud sql databases create "${DB_NAME}" --instance="${DB_INSTANCE}" 2>/dev/null || echo "db exists"

# 4) Secret Manager
echo -n "${DATABASE_URL}" | gcloud secrets create database-url --data-file=- 2>/dev/null \
  || echo -n "${DATABASE_URL}" | gcloud secrets versions add database-url --data-file=-
echo -n "${NEXTAUTH_SECRET}" | gcloud secrets create nextauth-secret --data-file=- 2>/dev/null \
  || echo -n "${NEXTAUTH_SECRET}" | gcloud secrets versions add nextauth-secret --data-file=-
echo -n "${GOOGLE_CLIENT_SECRET}" | gcloud secrets create google-client-secret --data-file=- 2>/dev/null \
  || echo -n "${GOOGLE_CLIENT_SECRET}" | gcloud secrets versions add google-client-secret --data-file=-
if [ -n "${GEMINI_API_KEY}" ]; then
  echo -n "${GEMINI_API_KEY}" | gcloud secrets create gemini-api-key --data-file=- 2>/dev/null \
    || echo -n "${GEMINI_API_KEY}" | gcloud secrets versions add gemini-api-key --data-file=-
fi

# 5) Build + push (Cloud Build — no local Docker needed)
gcloud builds submit --config cloudbuild.yaml \
  --substitutions="_IMAGE=${IMAGE},_BUSINESS_FLAG=${BUSINESS_FLAG},_SALES_FLAG=${SALES_FLAG},_ALL_INCOME_FLAG=${ALL_INCOME_FLAG}"

# 6) Runtime service account + IAM
gcloud iam service-accounts create taxrocket-runtime --display-name="TaxRocket runtime" 2>/dev/null || true
for SEC in database-url nextauth-secret google-client-secret; do
  gcloud secrets add-iam-policy-binding "${SEC}" \
    --member="serviceAccount:${RUNTIME_SA}" --role="roles/secretmanager.secretAccessor" 2>/dev/null || true
done
[ -n "${GEMINI_API_KEY}" ] && gcloud secrets add-iam-policy-binding gemini-api-key \
  --member="serviceAccount:${RUNTIME_SA}" --role="roles/secretmanager.secretAccessor" 2>/dev/null || true
gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
  --member="serviceAccount:${RUNTIME_SA}" --role="roles/cloudsql.client" 2>/dev/null || true

# 7) Deploy Cloud Run (first pass without NEXTAUTH_URL — we capture the URL next)
SECRETS="DATABASE_URL=database-url:latest,NEXTAUTH_SECRET=nextauth-secret:latest,GOOGLE_CLIENT_SECRET=google-client-secret:latest"
[ -n "${GEMINI_API_KEY}" ] && SECRETS="${SECRETS},GEMINI_API_KEY=gemini-api-key:latest"

gcloud run deploy "${SERVICE_NAME}" \
  --image "${IMAGE}" --region "${REGION}" --platform managed \
  --service-account "${RUNTIME_SA}" \
  --add-cloudsql-instances "${SQL_CONN}" \
  --port 8080 \
  --set-env-vars="NODE_ENV=production,GOOGLE_CLIENT_ID=${GOOGLE_CLIENT_ID},USE_GCS=${USE_GCS},GCS_BUCKET_NAME=${GCS_BUCKET_NAME},NEXT_PUBLIC_TAXROCKET_BUSINESS_FILING_ENABLED=${BUSINESS_FLAG},NEXT_PUBLIC_TAXROCKET_SALES_TAX_ENABLED=${SALES_FLAG}" \
  --set-secrets="${SECRETS}" \
  --allow-unauthenticated \
  --min-instances=0 --max-instances=2

# 8) Capture URL and set NEXTAUTH_URL (required by NextAuth)
SERVICE_URL="$(gcloud run services describe "${SERVICE_NAME}" --region "${REGION}" --format='value(status.url)')"
gcloud run services update "${SERVICE_NAME}" --region "${REGION}" \
  --set-env-vars="NEXTAUTH_URL=${SERVICE_URL}/api/auth"

# 9) Run Prisma migrations as a one-off Cloud Run Job
gcloud run jobs create taxrocket-migrate \
  --image "${IMAGE}" --region "${REGION}" \
  --command="npx" --args="prisma,migrate,deploy" \
  --service-account "${RUNTIME_SA}" \
  --add-cloudsql-instances "${SQL_CONN}" \
  --set-env-vars="DIRECT_URL=${DATABASE_URL}" \
  --set-secrets="DATABASE_URL=database-url:latest" 2>/dev/null || true
gcloud run jobs execute taxrocket-migrate --region "${REGION}" --wait

echo
echo "==============================================================="
echo " DEPLOY DONE"
echo " URL:              ${SERVICE_URL}"
echo " NEXTAUTH_URL:     ${SERVICE_URL}/api/auth"
echo " DB:               Cloud SQL PostgreSQL (${SQL_CONN})"
echo
echo " NEXT STEP — add this Redirect URI to your Google OAuth client:"
echo "   ${SERVICE_URL}/api/auth/callback/google"
echo "==============================================================="
