#!/usr/bin/env bash
# Creates the Azure resources: resource group, container registry, storage (private container),
# PostgreSQL, and the Container Apps environment. Safe to run again: it skips what exists.
. "$(dirname "$0")/lib.sh"

say "Registering Azure providers (first time only, can take a few minutes)"
for ns in Microsoft.App Microsoft.OperationalInsights Microsoft.ContainerRegistry Microsoft.Storage Microsoft.DBforPostgreSQL; do
  [ "$(az provider show -n "$ns" --query registrationState -o tsv)" = "Registered" ] || az provider register --namespace "$ns" --wait >/dev/null
done

if [ -n "$AZ_RESOURCE_GROUP" ]; then
  say "Using existing resource group $RG ($AZ_LOCATION)"
else
  say "Resource group $RG ($AZ_LOCATION)"
  az group create -n "$RG" -l "$AZ_LOCATION" -o none
fi

say "Container registry $ACR"
az acr show -n "$ACR" >/dev/null 2>&1 || az acr create -g "$RG" -n "$ACR" --sku Basic --admin-enabled true -l "$AZ_LOCATION" -o none

say "Storage account $SA (private blob container $CONTAINER)"
if ! az storage account show -g "$RG" -n "$SA" >/dev/null 2>&1; then
  az storage account create -g "$RG" -n "$SA" -l "$AZ_LOCATION" --sku Standard_LRS --kind StorageV2 \
    --allow-blob-public-access false --min-tls-version TLS1_2 --https-only true -o none
fi
SA_KEY="$(az storage account keys list -g "$RG" -n "$SA" --query '[0].value' -o tsv)"
# No --public-access: blobs stay private. Browsers only ever get short-lived SAS links.
az storage container create --account-name "$SA" --account-key "$SA_KEY" -n "$CONTAINER" -o none
az storage cors clear --services b --account-name "$SA" --account-key "$SA_KEY"
if [ -n "${WEB_URL:-}" ]; then
  az storage cors add --services b --methods GET PUT HEAD OPTIONS --origins "$WEB_URL" \
    --allowed-headers '*' --exposed-headers '*' --max-age 3600 --account-name "$SA" --account-key "$SA_KEY"
else
  echo "WEB_URL is empty: no browser upload origin allowed yet. Set it and run this script again when the web app exists."
fi

say "PostgreSQL $PG in $PG_LOCATION (Burstable B1ms, version 16)"
if ! az postgres flexible-server show -g "$RG" -n "$PG" >/dev/null 2>&1; then
  # --public-access 0.0.0.0 means "allow Azure services only"; the database has no open internet rule.
  az postgres flexible-server create -g "$RG" -n "$PG" -l "$PG_LOCATION" \
    --admin-user "$PGUSER" --admin-password "$PG_PASSWORD" \
    --sku-name Standard_B1ms --tier Burstable --storage-size 32 --version 16 \
    --performance-tier P4 --storage-auto-grow Disabled --backup-retention 7 \
    --geo-redundant-backup Disabled \
    --public-access 0.0.0.0 --yes -o none
fi
az postgres flexible-server db show -g "$RG" -s "$PG" -n "$PGDB" >/dev/null 2>&1 || az postgres flexible-server db create -g "$RG" -s "$PG" -n "$PGDB" -o none

say "Container Apps environment $CAE"
# We make the log workspace ourselves, so it has a known name and is removed with everything else.
az monitor log-analytics workspace show -g "$RG" -n "$LOGS" >/dev/null 2>&1 || az monitor log-analytics workspace create -g "$RG" -n "$LOGS" -l "$AZ_LOCATION" -o none
if ! az containerapp env show -g "$RG" -n "$CAE" >/dev/null 2>&1; then
  LOGS_ID="$(az monitor log-analytics workspace show -g "$RG" -n "$LOGS" --query customerId -o tsv)"
  LOGS_KEY="$(az monitor log-analytics workspace get-shared-keys -g "$RG" -n "$LOGS" --query primarySharedKey -o tsv)"
  az containerapp env create -g "$RG" -n "$CAE" -l "$AZ_LOCATION" --enable-workload-profiles true \
    --logs-destination log-analytics --logs-workspace-id "$LOGS_ID" --logs-workspace-key "$LOGS_KEY" -o none
fi

say "Done. Next: ./02-build.sh"
