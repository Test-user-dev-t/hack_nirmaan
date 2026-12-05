# Deploying to the Azure VM

Production runs a single Azure VM with Docker Compose (`deploy/docker-compose.prod.yml`) and Caddy (`deploy/Caddyfile`) for automatic HTTPS.

## 1. One-time VM setup

1. Open ports `80` and `443` in the Azure Network Security Group.
2. Install Docker Engine + Docker Compose plugin on the VM.
3. Create `/opt/nirman/.env` (never committed to git) with:
   - `POSTGRES_USER=nirman`
   - `POSTGRES_PASSWORD=<strong-random-password>`
   - `POSTGRES_DB=nirman`
   - `DATABASE_URL=postgresql://nirman:<strong-random-password>@db:5432/nirman?schema=public`
   - `BETTER_AUTH_SECRET=<32+-char-random-secret>`
   - `BETTER_AUTH_URL=https://<your-domain>`
   - `NEXT_PUBLIC_APP_URL=https://<your-domain>`
   - `APP_DOMAIN=<your-domain>`
   - `AZURE_STORAGE_EMULATOR=false`
   - `AZURE_STORAGE_CONTAINER=nirman-uploads`
   - `AZURE_STORAGE_CONNECTION_STRING=<your-azure-blob-connection-string>`

## 2. GitHub `production` environment setup

In **Settings -> Environments -> production**:
- Add variable `AZURE_VM_DEPLOY_ENABLED=true`
- Add secrets:
  - `AZURE_VM_HOST`: VM public IP or hostname
  - `AZURE_VM_USER`: SSH user with Docker access
  - `AZURE_VM_SSH_KEY`: Private SSH key for deployment

Merging a PR into `main` runs `.github/workflows/deploy.yml`, builds and pushes the image to GHCR, deploys via Docker Compose, and verifies `/api/health` returns `200`.
