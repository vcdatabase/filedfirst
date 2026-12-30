# Waits up to 100 minutes for the owner to choose Settings > Pages > Source: GitHub Actions.
for turn in $(seq 1 300); do
  if [ "$(gh api "repos/$GITHUB_REPOSITORY/pages" --jq .build_type 2>/dev/null)" = workflow ]; then exit 0; fi
  if [ "$turn" = 1 ]; then echo "::warning::Open https://github.com/$GITHUB_REPOSITORY/settings/pages and choose GitHub Actions under Source. This run then goes on by itself."; fi
  sleep "${PAUSE:-20}"
done
echo "::error::The website is still switched off. Choose GitHub Actions under Source in Settings > Pages, then press Re-run jobs here."
exit 1
