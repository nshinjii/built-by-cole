#!/bin/sh
# Builds the two zips WordPress needs.
set -e
cd "$(dirname "$0")"
mkdir -p dist
rm -f dist/byco.zip dist/byco-core.zip dist/byco-core-with-drafts.zip
(cd themes && zip -qr ../dist/byco.zip byco)
(cd plugins && zip -qr ../dist/byco-core.zip byco-core -x 'byco-core/seed/private/*')
# Same plugin plus drafts that must not be shared publicly.
[ -d plugins/byco-core/seed/private ] && (cd plugins && zip -qr ../dist/byco-core-with-drafts.zip byco-core)
ls -lh dist
