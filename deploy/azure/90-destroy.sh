#!/usr/bin/env bash
# Deletes EVERYTHING in the sandbox resource group (database, files, apps, registry). Asks first.
. "$(dirname "$0")/lib.sh"
say "This deletes the resource group $RG and everything in it, including the database and all uploaded files."
read -r -p "Type the resource group name ($RG) to confirm: " answer
[ "$answer" = "$RG" ] || die "Not confirmed. Nothing deleted."
az group delete -n "$RG" --yes --no-wait
rm -f "$STATE_FILE"
echo "Deleting in the background. Generated passwords and names were removed from .state/."
