# The owner updates the whole project by uploading one file, filedfirst.zip. The workflow has already unpacked it over the old files.
set -e
set -- filedfirst*.zip # a second download is called "filedfirst (1).zip"
if [ ! -f "$1" ]; then exit 0; fi
# What the nightly runs have collected since then is newer than the file, so it stays.
for file in store/filings.jsonl store/coverage.json store/panel; do git checkout -q HEAD -- "$file" 2>/dev/null || true; done
rm -- "$@"
sh ci/save.sh 'Unpack filedfirst.zip' .
