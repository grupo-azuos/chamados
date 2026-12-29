#!/bin/sh
# Confere todo commit que ainda não está no remoto, inclusive o criado sem os hooks.
set -eu
here=$(dirname "$0")
while read -r _ sha _ _; do
  [ -n "$(printf '%s' "$sha" | tr -d 0)" ] || continue
  sh "$here/commit-title.sh" range "$sha" --not "--remotes=$1" </dev/null
done
