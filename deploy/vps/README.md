# IVF on the VPS

Two nginny apps on the Hostinger VPS (`187.126.1.126`), next to the other hospital apps, in Docker
behind nginx, released blue/green by `nginny-deploy`:

| | ivf-api | ivf-web |
|---|---|---|
| URL | https://ivfapi.alamalhospitaljo.com | https://ivfportal.alamalhospitaljo.com |
| Image | `ghcr.io/zahranko/ivf-api` | `ghcr.io/zahranko/ivf-web` |
| Ports (blue/green) | 5191 / 5192 | 5201 / 5202 |
| Health | `/health/ready` (database included) | `/api/health` |
| Data | database `IVF` (login `ivf_app`), volume `ivf-api-data` (uploads) | none |
| Workflow | `.github/workflows/deploy-api.yml` (`backend/**`) | `.github/workflows/deploy-web.yml` (`web/**`) |

The web app calls the API by its public name, through nginx. It signs the visitor's IP with
`API_PROXY_SECRET`, and the API (and its nginx) trust that IP only when the secret matches.

## First-time setup

1. **DNS**: add A records `ivfportal` and `ivfapi` → `187.126.1.126` for `alamalhospitaljo.com`.
2. **GitHub secrets** (Settings → Secrets and variables → Actions → *Secrets*). The values are
   in `~/.ssh/ivf-secrets.txt` on the IT PC.

   | Secret | Value |
   |---|---|
   | `IVF_DB_CONNECTION_STRING` | `Server=mssql,1433;Database=IVF;User Id=ivf_app;Password=…;Encrypt=True;TrustServerCertificate=True` |
   | `IVF_JWT_KEY` | 64+ random characters |
   | `IVF_PROXY_SECRET` | 32+ random characters (letters and digits) |
   | `IVF_WHATSAPP_API_KEY` | an API key from the WhatsApp platform (WhatsApp → API keys) |
   | `IVF_API_DEPLOY_KEY` | the whole private key file `~/.ssh/ivf_api_github_deploy` |
   | `IVF_WEB_DEPLOY_KEY` | the whole private key file `~/.ssh/ivf_web_github_deploy` |

3. **VPS** (as root): copy this folder and the two public keys up, then run `setup.sh`. It creates
   the database and login, installs both `app.conf`s, gets the certificates, enables the nginx sites,
   and adds the deploy keys (each one can only deploy its own app).

   ```bash
   # from the IT PC (Git Bash), in the repo root
   scp -r deploy/vps root@187.126.1.126:/root/ivf-setup
   scp ~/.ssh/ivf_api_github_deploy.pub root@187.126.1.126:/root/ivf-setup/ivf-api.pub
   scp ~/.ssh/ivf_web_github_deploy.pub root@187.126.1.126:/root/ivf-setup/ivf-web.pub
   # on the VPS
   printf '%s\n' '<DB_PASSWORD_FOR_SETUP from ivf-secrets.txt>' | bash /root/ivf-setup/setup.sh
   ```

4. **First deploy**: Actions → *Deploy API to VPS* → *Run workflow*. Then do the same for *Deploy web to VPS*.
   The API applies its migrations and seeds the lists on first start.
5. **Turn on deploy-on-push**: Settings → Secrets and variables → Actions → *Variables* →
   `VPS_DEPLOY` = `true`. Before that, a push only builds and pushes the images.
6. **First admin** (on the VPS):

   ```bash
   docker exec -e IVF_ADMIN_PASSWORD='<password>' ivf-api-$(cat /opt/apps/ivf-api/active) \
     dotnet IVF.Api.dll create-admin --username admin --name "IVF Admin"
   ```

   Then sign in at https://ivfportal.alamalhospitaljo.com/staff/login and upload the consent PDF
   (Settings → General).

## Everyday use

```bash
ssh -i ~/.ssh/ivf_api_github_deploy deployer@187.126.1.126 "status ivf-api"
ssh -i ~/.ssh/ivf_api_github_deploy deployer@187.126.1.126 "rollback ivf-api"
ssh -i ~/.ssh/ivf_web_github_deploy deployer@187.126.1.126 "rollback ivf-web"
docker logs --tail 100 ivf-api-$(cat /opt/apps/ivf-api/active)       # on the VPS
```

- Rollback restarts the previous image. It does not undo migrations, so keep migrations additive.
- **Changing a secret:** update it in GitHub, then re-run the workflow. Every deploy rewrites `/opt/apps/<app>/app.env` from the secrets.
- **Backups:** the nightly `mssql-backup` covers the `IVF` database. Patient files are in the Docker volume
  `ivf-api-data` (`docker volume inspect ivf-api-data` gives its path). Back that up too: the database
  only records where each file is.
