#!/usr/bin/env bash
# Clones the Pushee SDK mirrors that are not on a public registry yet into .sdks/
# and builds the npm ones, so demos can reference them by path.
# ponytail: delete an entry once its package is live on npm / Maven Central / NuGet.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p .sdks

clone() { # name tag
  local dir=".sdks/pushee-$1"
  if [ -d "$dir/.git" ]; then
    git -C "$dir" fetch -q --tags && git -C "$dir" checkout -q "$2"
  else
    git -c advice.detachedHead=false clone -q --depth 1 --branch "$2" "https://github.com/pusheedotio/pushee-$1.git" "$dir"
  fi
  echo "pushee-$1 @ $2"
}

clone node v1.1.0
clone react-native v1.2.0
clone capacitor v1.3.0
clone android v1.2.0
clone dotnet v2.0.0

for p in node react-native capacitor; do
  (cd ".sdks/pushee-$p" && npm ci --silent && npm run build --silent)
done
echo "done"
