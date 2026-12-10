#!/usr/bin/env bash
# Shared by the other scripts. Source it; do not run it.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
STATE_DIR="$HERE/.state"
STATE_FILE="$STATE_DIR/sandbox.state"

say() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }
die() { printf '\033[31mERROR: %s\033[0m\n' "$*" >&2; exit 1; }

command -v az >/dev/null 2>&1 || die "Azure CLI not found. Install it: https://learn.microsoft.com/cli/azure/install-azure-cli"
az account show >/dev/null 2>&1 || die "Not signed in. Run: az login"

[ -f "$HERE/sandbox.env" ] || die "Missing $HERE/sandbox.env. Copy sandbox.env.example to sandbox.env and fill it in."
set -a
# shellcheck disable=SC1091
. "$HERE/sandbox.env"
set +a

: "${AZ_SUBSCRIPTION:?Set AZ_SUBSCRIPTION in sandbox.env}"
: "${ADMIN_SEED_PASSWORD:?Set ADMIN_SEED_PASSWORD in sandbox.env}"
[ "${#ADMIN_SEED_PASSWORD}" -ge 12 ] || die "ADMIN_SEED_PASSWORD must be at least 12 characters."
[ "$ADMIN_SEED_PASSWORD" != "NirmanDemo123!" ] || die "ADMIN_SEED_PASSWORD must not be the public default."
AZ_RESOURCE_GROUP="${AZ_RESOURCE_GROUP:-}"   # an existing group to use (needed where you cannot create groups, e.g. training labs)
NAME_PREFIX="${NAME_PREFIX:-nirman}"
API_INGRESS="${API_INGRESS:-external}"
case "$API_INGRESS" in external|internal) ;; *) die "API_INGRESS must be external or internal." ;; esac

az account set --subscription "$AZ_SUBSCRIPTION"

# With AZ_RESOURCE_GROUP set we deploy into that group and never create or delete the group itself.
if [ -n "$AZ_RESOURCE_GROUP" ]; then
  az group show -n "$AZ_RESOURCE_GROUP" >/dev/null 2>&1 || die "Resource group '$AZ_RESOURCE_GROUP' not found in this subscription."
  AZ_LOCATION="${AZ_LOCATION:-$(az group show -n "$AZ_RESOURCE_GROUP" --query location -o tsv)}"
else
  AZ_LOCATION="${AZ_LOCATION:-centralindia}"
fi

# Secrets and generated names live here (gitignored, readable only by you).
mkdir -p "$STATE_DIR"
chmod 700 "$STATE_DIR"
touch "$STATE_FILE"
chmod 600 "$STATE_FILE"

state_get() { grep -E "^$1=" "$STATE_FILE" 2>/dev/null | head -1 | cut -d= -f2- || true; }
state_set() {
  grep -vE "^$1=" "$STATE_FILE" > "$STATE_FILE.tmp" 2>/dev/null || true
  printf '%s=%s\n' "$1" "$2" >> "$STATE_FILE.tmp"
  mv "$STATE_FILE.tmp" "$STATE_FILE"
  chmod 600 "$STATE_FILE"
}
state_default() { # state_default KEY command... : keep the stored value, or generate once
  local key="$1"; shift
  local value; value="$(state_get "$key")"
  if [ -z "$value" ]; then value="$("$@")"; state_set "$key" "$value"; fi
  printf '%s' "$value"
}

SUFFIX="$(state_default SUFFIX sh -c 'LC_ALL=C tr -dc a-z0-9 </dev/urandom | head -c 5')"

# The database can sit in another region when yours is closed to new PostgreSQL servers.
PG_LOCATION="${PG_LOCATION:-$AZ_LOCATION}"
RG="${AZ_RESOURCE_GROUP:-${NAME_PREFIX}-sandbox-rg}"
LOGS="${NAME_PREFIX}-${SUFFIX}-logs"
ACR="${NAME_PREFIX}${SUFFIX}acr"              # letters and digits only
SA="${NAME_PREFIX}${SUFFIX}store"             # letters and digits only, 3-24 characters
PG="${NAME_PREFIX}-${SUFFIX}-pg"
PGDB="nirman"
PGUSER="nirmanadmin"
CAE="${CAE_NAME:-${NAME_PREFIX}-sandbox-env}"   # some labs only allow one fixed name
API_APP="${NAME_PREFIX}-api"
WORKER_APP="${NAME_PREFIX}-worker"
WEB_APP="${NAME_PREFIX}-web"
MIGRATE_JOB="${NAME_PREFIX}-migrate"
SEED_JOB="${NAME_PREFIX}-seed"
MAIL_APP="${NAME_PREFIX}-mail"
MAIL_UI_USER="mail"
CONTAINER="nirman-uploads"

[ "${#SA}" -le 24 ] || die "NAME_PREFIX is too long: the storage account name '$SA' is over 24 characters."
[ "${#ACR}" -le 50 ] || die "NAME_PREFIX is too long for the registry name."

# Passwords and keys, generated once. Letters, digits and one of each class so Azure accepts them,
# and nothing that needs escaping in a URL.
PG_PASSWORD="$(state_default PG_PASSWORD sh -c 'printf "Aa1%s" "$(openssl rand -hex 14)"')"
AUTH_SECRET="$(state_default AUTH_SECRET sh -c 'openssl rand -hex 32')"
MAIL_UI_PASS="$(state_default MAIL_UI_PASS sh -c 'openssl rand -hex 12')"

pg_host() { echo "${PG}.postgres.database.azure.com"; }
database_url() {
  echo "postgresql://${PGUSER}:${PG_PASSWORD}@$(pg_host):5432/${PGDB}?schema=public&sslmode=require"
}
registry_server() { echo "${ACR}.azurecr.io"; }
acr_user() { az acr credential show -n "$ACR" --query username -o tsv; }
acr_pass() { az acr credential show -n "$ACR" --query 'passwords[0].value' -o tsv; }
storage_conn() { az storage account show-connection-string -g "$RG" -n "$SA" --query connectionString -o tsv; }
env_domain() { az containerapp env show -g "$RG" -n "$CAE" --query properties.defaultDomain -o tsv; }
mail_url() { echo "https://${MAIL_APP}.$(env_domain)"; }
api_url() { echo "https://${API_APP}.$(env_domain)"; }
internal_api_url() { echo "https://${API_APP}.internal.$(env_domain)"; }
web_url() { echo "https://${WEB_APP}.$(env_domain)"; }
current_tag() { state_get IMAGE_TAG; }

app_exists() { az containerapp show -g "$RG" -n "$1" >/dev/null 2>&1; }
job_exists() { az containerapp job show -g "$RG" -n "$1" >/dev/null 2>&1; }

# Start a manual job and wait for it. Prints how to read the log if it fails.
run_job() {
  local job="$1" name status
  name="$(az containerapp job start -g "$RG" -n "$job" --query name -o tsv)"
  echo "Started $job ($name). Waiting..."
  for _ in $(seq 1 90); do
    status="$(az containerapp job execution show -g "$RG" -n "$job" --job-execution-name "$name" --query properties.status -o tsv 2>/dev/null || echo Unknown)"
    case "$status" in
      Succeeded) echo "$job: succeeded"; return 0 ;;
      Failed|Stopped|Degraded)
        echo "$job: $status. Log:" >&2
        az containerapp job logs show -g "$RG" -n "$job" --execution "$name" --container "$job" --format text 2>&1 | tail -40 >&2 || true
        die "$job did not succeed. See the log above, or the Log Analytics workspace of $CAE."
        ;;
    esac
    sleep 10
  done
  die "$job is still running after 15 minutes. Check it in the Azure portal (Container Apps jobs > $job > Execution history)."
}
