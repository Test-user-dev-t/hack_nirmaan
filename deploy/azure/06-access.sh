#!/usr/bin/env bash
# Writes .state/ACCESS.md: the addresses and passwords of the deployed sandbox, in one private file.
. "$(dirname "$0")/lib.sh"
OUT="$STATE_DIR/ACCESS.md"
cat > "$OUT" <<EOM
# Nirmaan Azure sandbox: access details

> Private file in \`deploy/azure/.state/\` (git ignores it). It contains passwords. Do not share it.

## Addresses

| What | Address |
| --- | --- |
$(app_exists "$WEB_APP" && echo "| Web app | $(web_url) |")
| API | $([ "$API_INGRESS" = "internal" ] && echo "Internal to Container Apps environment" || echo "$(api_url)") |
| Swagger docs (click through every route) | $([ "$API_INGRESS" = "internal" ] && echo "$(web_url)/api/docs/" || echo "$(api_url)/api/docs/") |
$([ "${MAIL_CATCHER:-false}" = "true" ] && echo "| Mail inbox (fake mail server) | $(mail_url) |")

## Demo logins

Password for all demo accounts: \`$ADMIN_SEED_PASSWORD\`

| Role | Email |
| --- | --- |
| Admin | admin@nirman.org |
| Partnership manager | partnership@nirman.org |
| Ops manager | ops@nirman.org |
| Field agent | field.hadapsar@nirman.org, field.wagholi@nirman.org |
| Funder contact | donor.sahyog@example.org, donor.lakshya@example.org |
EOM
if [ "${MAIL_CATCHER:-false}" = "true" ]; then
cat >> "$OUT" <<EOM

## Mail inbox sign-in

- User: \`$MAIL_UI_USER\`
- Password: \`$MAIL_UI_PASS\`
- Opens directly: https://$MAIL_UI_USER:$MAIL_UI_PASS@${MAIL_APP}.$(env_domain)
EOM
fi
cat >> "$OUT" <<EOM

## Try it (about 2 minutes)

1. In the Swagger docs run \`POST /api/auth/sign-in/email\` with
   \`{"email":"donor.sahyog@example.org","password":"$ADMIN_SEED_PASSWORD"}\`.
2. \`GET /api/donor/reports\`, copy an \`id\`.
3. \`POST /api/donor/reports/{snapshotId}/messages\` with that id and \`{"body":"Test question"}\`.
4. After about 30 seconds the mail inbox shows "A funder asked about a report" for partnership and admin.

## Commands (run from \`deploy/azure\`)

\`\`\`
./05-status.sh          # apps, health check, addresses
./05-status.sh --logs   # recent API and worker logs
./04-deploy.sh          # redeploy after changing sandbox.env
./07-web.sh             # rebuild and redeploy the web app
./90-destroy.sh         # delete everything we created (asks first)
\`\`\`

Stop the database when idle to save money: \`az postgres flexible-server stop -g $RG -n $PG\`
EOM
chmod 600 "$OUT"
echo "Wrote $OUT"
