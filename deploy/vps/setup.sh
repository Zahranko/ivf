#!/bin/bash
# One-time VPS setup for the IVF portal: nginny apps "ivf-api" and "ivf-web".
# Run as root from a folder holding this deploy/vps folder's files plus the two
# public deploy keys:
#   setup.sh  ivf-api/{app.conf,nginx-site.conf}  ivf-web/{app.conf,nginx-site.conf}
#   ivf-api.pub  ivf-web.pub
# stdin: the database password for login "ivf_app" (the same one that is in the
# GitHub secret IVF_DB_CONNECTION_STRING).
#
#   printf '%s\n' '<db password>' | sudo bash setup.sh
#
# Before running: DNS A records ivfportal.alamalhospitaljo.com and ivfapi.alamalhospitaljo.com
# must point at this VPS (certbot proves the domain over HTTP).
# Safe to re-run: every step checks before it changes anything.
set -euo pipefail
cd "$(dirname "$0")"
log() { echo "[$(date -u +%H:%M:%S)] $*"; }
die() { echo "ERROR: $*" >&2; exit 1; }

[[ $EUID -eq 0 ]] || die "run as root"
for f in ivf-api/app.conf ivf-api/nginx-site.conf ivf-web/app.conf ivf-web/nginx-site.conf ivf-api.pub ivf-web.pub; do
  [[ -f $f ]] || die "missing $f"
  if grep -q $'\r' "$f"; then die "$f has CRLF line endings (save it with LF)"; fi
done
# The storage app's setup added DATA_DIR support to nginny-deploy; ivf-api needs it.
grep -q 'DATA_DIR' /usr/local/sbin/nginny-deploy || die "nginny-deploy has no DATA_DIR support yet: install the current one from the nginny project first"

# 1. Database "IVF" on the shared SQL Server, login "ivf_app" (db_owner of IVF only).
#    The API applies its migrations itself when a new container starts.
IFS= read -r DB_PASSWORD || true
[[ "$DB_PASSWORD" =~ ^[A-Za-z0-9_-]{16,128}$ ]] || die "expected the database password on stdin ([A-Za-z0-9_-], 16+ chars)"
# shellcheck source=/dev/null
source /opt/mssql/sa.env
sq() { docker exec -i -e SQLCMDPASSWORD="$MSSQL_SA_PASSWORD" mssql /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa -C -b "$@"; }
sq <<SQL
IF DB_ID(N'IVF') IS NULL CREATE DATABASE [IVF];
GO
-- SQL Server Express turns AUTO_CLOSE on for new databases; keep it off.
ALTER DATABASE [IVF] SET AUTO_CLOSE OFF;
GO
IF SUSER_ID(N'ivf_app') IS NULL
  CREATE LOGIN [ivf_app] WITH PASSWORD = N'$DB_PASSWORD', CHECK_POLICY = ON, DEFAULT_DATABASE = [IVF];
ELSE
  ALTER LOGIN [ivf_app] WITH PASSWORD = N'$DB_PASSWORD';
GO
USE [IVF];
IF USER_ID(N'ivf_app') IS NULL CREATE USER [ivf_app] FOR LOGIN [ivf_app];
ALTER ROLE db_owner ADD MEMBER [ivf_app];
GO
SQL
unset DB_PASSWORD MSSQL_SA_PASSWORD
log "database IVF and login ivf_app ready"

for APP in ivf-api ivf-web; do
  # shellcheck source=/dev/null
  DOMAIN=$(. "$APP/app.conf"; echo "$DOMAIN")
  PORT_BLUE=$(. "$APP/app.conf"; echo "$PORT_BLUE")
  UP=${APP//-/_}

  # 2. App folder and config. app.env is written by nginny-deploy from the GitHub secrets.
  install -d -m 700 -o root -g root "/opt/apps/$APP"
  install -m 644 -o root -g root "$APP/app.conf" "/opt/apps/$APP/app.conf"

  # 3. TLS certificate (webroot; the catch-all site already answers the ACME path).
  if [[ ! -d /etc/letsencrypt/live/$DOMAIN ]]; then
    /snap/bin/certbot certonly --webroot -w /var/www/letsencrypt -d "$DOMAIN" \
      --non-interactive --agree-tos --no-eff-email --keep-until-expiring
    log "certificate issued for $DOMAIN"
  fi

  # 4. nginx: placeholder upstream and (for the API) proxy snippet, which nginny-deploy
  #    rewrites on every release; then the site, tested before it goes live.
  up=/etc/nginx/conf.d/$APP-upstream.conf
  [[ -f $up ]] || printf 'upstream %s {\n    server 127.0.0.1:%s;\n    keepalive 32;\n}\n' "$UP" "$PORT_BLUE" > "$up"
  snip=/etc/nginx/snippets/$APP-proxy.conf
  if grep -q "include snippets/$APP-proxy.conf" "$APP/nginx-site.conf" && [[ ! -f $snip ]]; then
    printf '# placeholder until the first deploy writes the real one\nproxy_http_version 1.1;\nproxy_set_header Host $host;\nproxy_set_header X-Forwarded-For $remote_addr;\nproxy_set_header X-Forwarded-Proto https;\n' > "$snip"
    chmod 600 "$snip"
  fi
  install -m 644 -o root -g root "$APP/nginx-site.conf" "/etc/nginx/sites-available/$APP"
  ln -sfn "/etc/nginx/sites-available/$APP" "/etc/nginx/sites-enabled/$APP"
  if nginx -t -q 2>/dev/null; then
    systemctl reload nginx
    log "nginx site $APP enabled"
  else
    nginx -t || true
    rm -f "/etc/nginx/sites-enabled/$APP"
    die "nginx test failed for $APP; its site is disabled again"
  fi

  # 5. Deploy key for GitHub Actions: may only run "deploy/rollback/status <app>".
  keybody=$(cut -d' ' -f2 "$APP.pub")
  if ! grep -qF "$keybody" ~deployer/.ssh/authorized_keys; then
    printf 'restrict,command="/usr/local/bin/nginny-deploy-gate %s" %s\n' "$APP" "$(cat "$APP.pub")" >> ~deployer/.ssh/authorized_keys
    log "deploy key added for $APP"
  fi
done

log "done. Next: the GitHub secrets, then run the two workflows (API first)."
