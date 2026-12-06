#!/bin/sh
# Personal Mac: after unzipping the new code over the project folder, run
#   npm run release -- "what changed"
# It installs any new packages, commits, pushes to GitHub, then builds and publishes the site.
set -e
npm install --no-audit --no-fund
git add -A
git commit -m "${1:-Update}" || echo "(nothing new to commit)"
git push -u origin HEAD
npm run build
npm run deploy
echo "Published. The site updates in about a minute."
