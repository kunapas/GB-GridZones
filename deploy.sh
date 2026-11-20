#!/bin/bash
# Rebuilds the page and publishes it to Vercel as https://<name>.vercel.app
# Usage: ./deploy.sh <project-name>     e.g. ./deploy.sh dfszones
# Only index.html is uploaded. The folder name is what Vercel uses as the
# project name, and deploy/<name>/.vercel remembers the link for next time.
set -euo pipefail
NAME="${1:?usage: ./deploy.sh <project-name>   e.g. ./deploy.sh dfszones}"
cd "$(dirname "$0")"
node build.js
mkdir -p "deploy/$NAME"
cp index.html "deploy/$NAME/index.html"
cd "deploy/$NAME"
npx --yes vercel@latest deploy --prod --yes
