#!/usr/bin/env bash
# Deletes EVERYTHING in the sandbox resource group (database, files, apps, registry). Asks first.
. "$(dirname "$0")/lib.sh"
if [ -n "$AZ_RESOURCE_GROUP" ]; then
  say "This deletes what these scripts created inside the existing group $RG (apps, jobs, environment, database, storage, registry, logs). The group itself stays."
else
  say "This deletes the resource group $RG and everything in it, including the database and all uploaded files."
fi
read -r -p "Type the resource group name ($RG) to confirm: " answer
[ "$answer" = "$RG" ] || die "Not confirmed. Nothing deleted."
if [ -n "$AZ_RESOURCE_GROUP" ]; then
  for app in "$API_APP" "$WORKER_APP"; do az containerapp delete -g "$RG" -n "$app" --yes 2>/dev/null || true; done
  for job in "$MIGRATE_JOB" "$SEED_JOB"; do az containerapp job delete -g "$RG" -n "$job" --yes 2>/dev/null || true; done
  az containerapp env delete -g "$RG" -n "$CAE" --yes 2>/dev/null || true
  az postgres flexible-server delete -g "$RG" -n "$PG" --yes 2>/dev/null || true
  az storage account delete -g "$RG" -n "$SA" --yes 2>/dev/null || true
  az acr delete -g "$RG" -n "$ACR" --yes 2>/dev/null || true
  az monitor log-analytics workspace delete -g "$RG" -n "$LOGS" --yes --force 2>/dev/null || true
  echo "Deleted what we created. The resource group $RG was left in place."
else
  az group delete -n "$RG" --yes --no-wait
  echo "Deleting in the background."
fi
rm -f "$STATE_FILE"
echo "Generated passwords and names were removed from .state/."
