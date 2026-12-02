#!/usr/bin/env bash
# Copia os arquivos compartilhados (_shared) para a pasta assets/ de cada story.
set -euo pipefail
cd "$(dirname "$0")"
for s in s1-gancho s2-como-joga s3-lutadores s4-quiz s5-link; do
  mkdir -p "$s/assets"
  cp -r _shared/. "$s/assets/"
done
