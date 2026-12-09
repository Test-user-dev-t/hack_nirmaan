#!/usr/bin/env bash
# Run this FIRST in a brand-new sandbox (a new lab, a new subscription). It looks at the account you are signed in
# to, writes a fresh sandbox.env (keeping your lab settings from the previous one), and clears the old generated
# names and passwords. It changes nothing in Azure.
#   ./00-new-sandbox.sh [resource-group-name] [--yes]
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
say() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }
die() { printf '\033[31mERROR: %s\033[0m\n' "$*" >&2; exit 1; }

command -v az >/dev/null 2>&1 || die "Azure CLI not found."
az account show >/dev/null 2>&1 || die "Not signed in. Run: az login"

GROUP=""; YES=false
for arg in "$@"; do case "$arg" in --yes) YES=true ;; *) GROUP="$arg" ;; esac; done

SUB="$(az account show --query id -o tsv)"
SUB_NAME="$(az account show --query name -o tsv)"
say "Signed in to subscription: $SUB_NAME ($SUB)"

# Settings from the previous sandbox.env that describe how this kind of lab behaves.
old() { ( set +u; set -a; [ -f "$HERE/sandbox.env" ] && . "$HERE/sandbox.env" 2>/dev/null; eval "printf '%s' \"\${$1:-}\"" ) ; }

# The resource group: the only one in the subscription, or the one you name.
mapfile -t GROUPS_FOUND < <(az group list --query "[].name" -o tsv)
if [ -z "$GROUP" ]; then
  case "${#GROUPS_FOUND[@]}" in
    1) GROUP="${GROUPS_FOUND[0]}" ;;
    0) echo "This subscription has no resource group. The scripts will try to create one (many labs forbid that)."; GROUP="" ;;
    *) printf 'More than one resource group here:\n'; printf '  %s\n' "${GROUPS_FOUND[@]}"; die "Run again with the one you want: ./00-new-sandbox.sh <group>" ;;
  esac
fi
LOCATION=""
[ -z "$GROUP" ] || LOCATION="$(az group show -n "$GROUP" --query location -o tsv)"
echo "Resource group: ${GROUP:-<will be created>}   Region: ${LOCATION:-<default>}"

# Which regions accept a new PostgreSQL server for this subscription? (Some labs block some regions.)
pg_region_ok() {
  az postgres flexible-server list-skus -l "$1" -o json 2>/dev/null | python3 -c '
import sys, json
d = json.load(sys.stdin)
cap = [x for x in d if x.get("name") == "FlexibleServerCapabilities"]
sys.exit(1 if (not cap or cap[0].get("reason")) else 0)' 2>/dev/null
}
PG_LOCATION=""
for candidate in "$(old PG_LOCATION)" "$LOCATION" centralus eastus southcentralus westus eastus2 westus2 centralindia; do
  [ -n "$candidate" ] || continue
  if pg_region_ok "$candidate"; then PG_LOCATION="$candidate"; break; fi
done
[ -n "$PG_LOCATION" ] || die "No region I tried accepts a new PostgreSQL server for this subscription. Run: az postgres flexible-server list-skus -l <region>"
echo "Database region: $PG_LOCATION (checked: it accepts new PostgreSQL servers)"

if [ -f "$HERE/sandbox.env" ] || [ -d "$HERE/.state" ]; then
  if ! $YES; then
    read -r -p "This replaces sandbox.env and clears .state (old generated names and passwords). Continue? [y/N] " ans
    [ "$ans" = "y" ] || die "Nothing changed."
  fi
fi
rm -rf "$HERE/.state"

NEW_PASSWORD="Nirmaan-$(openssl rand -hex 6)-Sbx!"
{
  echo "# Written by 00-new-sandbox.sh on $(date -u +%Y-%m-%d). Private; gitignored."
  echo "AZ_SUBSCRIPTION=\"$SUB\""
  echo "AZ_RESOURCE_GROUP=\"$GROUP\""
  echo "PG_LOCATION=\"$PG_LOCATION\""
  echo "ADMIN_SEED_PASSWORD=\"$NEW_PASSWORD\""
  echo "NAME_PREFIX=\"$(old NAME_PREFIX | grep . || echo nirman)\""
  echo "CAE_NAME=\"$(old CAE_NAME)\""
  echo "BUILD_MODE=\"$(old BUILD_MODE | grep . || echo auto)\""
  echo "MIGRATE_MODE=\"$(old MIGRATE_MODE | grep . || echo auto)\""
  echo "MAIL_CATCHER=\"$(old MAIL_CATCHER | grep . || echo true)\""
  echo "API_INGRESS=\"$(old API_INGRESS | grep . || echo external)\""
  echo "API_DOCS=\"$(old API_DOCS | grep . || echo true)\""
  for k in SMTP_URL MAIL_FROM VAPID_PUBLIC_KEY VAPID_PRIVATE_KEY VAPID_SUBJECT WEB_URL; do
    v="$(old $k)"; [ -z "$v" ] || echo "$k=\"$v\""
  done
} > "$HERE/sandbox.env.new"      # written beside the old file: the old values are read while this runs
chmod 600 "$HERE/sandbox.env.new"
mv "$HERE/sandbox.env.new" "$HERE/sandbox.env"

say "New sandbox.env written"
grep -v PASSWORD "$HERE/sandbox.env"
cat <<EOM

Next:
  1. Check the account's rules BEFORE deploying (a new lab can differ):
       az policy definition list --query "[?ends_with(name,'-tpm')].name" -o tsv
     then read the ones that matter, for example:
       az policy definition show -n allowed_locations-tpm   --query policyRule
       az policy definition show -n container_app-tpm       --query "{rule:policyRule,params:parameters}"
       az policy definition show -n Azure_playground_allowed_services-tpm --query "policyRule.if.not.in"
     Things to look for: allowed regions, a fixed Container Apps environment name (set CAE_NAME), whether
     Microsoft.App/jobs and Container Registry builds are allowed (BUILD_MODE, MIGRATE_MODE), PostgreSQL limits.
  2. ./deploy-all.sh
  3. Open .state/ACCESS.md for the addresses and passwords.
EOM
