# Saves changes in the repository. First the message, then the files and folders to save.
set -e
message=$1
shift
git config user.name 'github-actions[bot]'
git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
for path in "$@"; do if [ -e "$path" ]; then git add -A -- "$path"; fi; done
if git diff --cached --quiet; then echo 'Nothing new to save.'; exit 0; fi
git commit -qm "$message"
for turn in 1 2 3; do
  if git push -q origin "HEAD:$GITHUB_REF_NAME"; then exit 0; fi
  git pull -q --rebase origin "$GITHUB_REF_NAME" # somebody else saved something in the meantime
done
exit 1
