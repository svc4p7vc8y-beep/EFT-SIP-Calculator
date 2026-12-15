#!/usr/bin/env bash
# Beget forces a role-specific receiver outside public_html. No remote shell.
set -euo pipefail
[[ ${GITHUB_REF:-} == refs/heads/main ]] || { echo 'Deployments require main' >&2; exit 1; }
: "${DEPLOY_ACCOUNT:?Missing BEGET_DEPLOY_ACCOUNT}"
: "${DEPLOY_KEY:?Missing Beget deployment key}"
[[ $DEPLOY_ACCOUNT =~ ^[a-z0-9_]+@[a-z0-9.-]+\.beget\.tech$ ]] || exit 1

mode=publish
exclude=('*.map' '*/.*' '.*' '*.local.php' '*.local.php.*')
case "$1" in
  calculator)
    source=dist/
    test -s dist/build-info.json && cmp dist/index.html dist/react.html || exit 1
    exclude+=('api/*' 'site-assets/*')
    ;;
  site)
    source=dist-public/
    test -s dist-public/index.html
    exclude+=('api/*')
    ;;
  api)
    source=server/beget-api/
    test -s server/beget-api/api.php
    ;;
  *) exit 1 ;;
esac

# A workflow-only edit should not run a database migration or publish unrelated site content.
if [[ $1 != calculator && ${GITHUB_EVENT_NAME:-} == push && -n ${BEFORE_SHA:-} ]] &&
   git diff --quiet "$BEFORE_SHA" "$GITHUB_SHA" -- . ':(exclude).github/workflows/**' ':(exclude)scripts/deploy-beget.sh' ':(exclude)tests/beget-deploy.test.js' ':(exclude)scripts/beget-receiver.py' ':(exclude)tests/beget-receiver.py'; then
  echo 'Checking restricted transfer without changing the website or database.'
  mode=check
  echo 'dry_run=true' >> "$GITHUB_OUTPUT"
fi

umask 077
ssh_dir="$(mktemp -d)"
trap 'rm -f "$ssh_dir/release.zip" "$ssh_dir/key" "$ssh_dir/hosts"; rmdir "$ssh_dir"' EXIT
printf '%s\n' "$DEPLOY_KEY" > "$ssh_dir/key"
unset DEPLOY_KEY
ssh-keygen -y -P '' -f "$ssh_dir/key" >/dev/null
printf '%s\n' 'beget-eft ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIONWddl2kG74qFfy6osIrbmXlgAg2MCOlD1vT8EuVhN0' > "$ssh_dir/hosts"
(cd "$source" && zip -q -r -D "$ssh_dir/release.zip" . -x "${exclude[@]}")
checksum="$(sha256sum "$ssh_dir/release.zip" | cut -d' ' -f1)"
ssh -T -F /dev/null -i "$ssh_dir/key" -o IdentitiesOnly=yes -o BatchMode=yes -o PreferredAuthentications=publickey \
  -o HostKeyAlias=beget-eft -o HostKeyAlgorithms=ssh-ed25519 -o StrictHostKeyChecking=yes -o UserKnownHostsFile="$ssh_dir/hosts" \
  -o ConnectTimeout=20 -o ServerAliveInterval=15 -o ServerAliveCountMax=2 \
  "$DEPLOY_ACCOUNT" "$mode $1 $checksum" < "$ssh_dir/release.zip"
