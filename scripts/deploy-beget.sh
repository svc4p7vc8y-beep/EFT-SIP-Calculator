#!/usr/bin/env bash
# Beget restricts each key to rrsync -wo -no-del within its own public_html.
set -euo pipefail
[[ ${GITHUB_REF:-} == refs/heads/main ]] || { echo 'Deployments require main' >&2; exit 1; }
: "${DEPLOY_ACCOUNT:?Missing BEGET_DEPLOY_ACCOUNT}"
: "${DEPLOY_KEY:?Missing Beget deployment key}"
[[ $DEPLOY_ACCOUNT =~ ^[a-z0-9_]+@[a-z0-9.-]+\.beget\.tech$ ]] || exit 1

options=(-rtz --checksum --delay-updates --omit-dir-times --no-perms --no-owner --no-group
         --exclude='/.htpasswd' --exclude='*.local.php' --exclude='*.local.php.*'
         --exclude='*.map' --exclude='/.git' --exclude='/.env*')
case "$1" in
  calculator)
    source=dist/ target=./
    test -s dist/build-info.json && cmp dist/index.html dist/react.html || exit 1
    options+=(--exclude='/.htaccess' --exclude='/api/' --exclude='/site-assets/')
    ;;
  site)
    source=dist-public/ target=./
    test -s dist-public/index.html
    options+=(--exclude='/.htaccess' --exclude='/api/')
    ;;
  api)
    source=server/beget-api/ target=./api/
    test -s server/beget-api/api.php
    ;;
  *) exit 1 ;;
esac

# A workflow-only edit should not run a database migration or publish unrelated site content.
if [[ $1 != calculator && ${GITHUB_EVENT_NAME:-} == push && -n ${BEFORE_SHA:-} ]] &&
   git diff --quiet "$BEFORE_SHA" "$GITHUB_SHA" -- . ':(exclude).github/workflows/**' ':(exclude)scripts/deploy-beget.sh' ':(exclude)tests/beget-deploy.test.js'; then
  echo 'Checking restricted transfer without changing the website or database.'
  options+=(--dry-run)
  echo 'dry_run=true' >> "$GITHUB_OUTPUT"
fi

umask 077
ssh_dir="$(mktemp -d)"
trap 'rm -f "$ssh_dir/key" "$ssh_dir/hosts"; rmdir "$ssh_dir"' EXIT
printf '%s\n' "$DEPLOY_KEY" > "$ssh_dir/key"
unset DEPLOY_KEY
ssh-keygen -y -P '' -f "$ssh_dir/key" >/dev/null
printf '%s\n' 'beget-eft ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIONWddl2kG74qFfy6osIrbmXlgAg2MCOlD1vT8EuVhN0' > "$ssh_dir/hosts"
transport="ssh -F /dev/null -i $ssh_dir/key -o IdentitiesOnly=yes -o BatchMode=yes -o PreferredAuthentications=publickey"
transport+=" -o HostKeyAlias=beget-eft -o HostKeyAlgorithms=ssh-ed25519 -o StrictHostKeyChecking=yes -o UserKnownHostsFile=$ssh_dir/hosts"
transport+=" -o ConnectTimeout=20 -o ServerAliveInterval=15 -o ServerAliveCountMax=2"
rsync "${options[@]}" --stats -e "$transport" "$source" "$DEPLOY_ACCOUNT:$target"
