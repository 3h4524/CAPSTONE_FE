#!/usr/bin/env bash
cd /home/nhat/fpt/CAPSTONE_FE || exit 1
remaining() {
  local n=0
  while IFS= read -r f; do
    grep -q "useTranslation\|i18n\.t(" "$f" && continue
    grep -qE ">[[:space:]]*[A-Z][a-z]+[a-z ,.'!?]*<|\"[A-Z][a-z]+ [a-z][^\"]{3,}\"" "$f" && n=$((n+1))
  done < <(find "$@" -name '*.tsx' ! -name '*.test.tsx')
  echo $n
}
while true; do
  sleep 600
  a=$(remaining src/components/workflows/config-panel src/components/workflows/media)
  b=$(remaining src/components/workflows/run src/components/workflows/nodes src/components/workflows/toolbar src/components/workflows/canvas src/components/workflows/steps src/components/workflows/palette src/components/shop src/components/market-insights src/components/features src/components/landing src/components/auth src/components/batch-jobs src/components/batch-setup src/components/batch-config src/components/commons)
  changed=$(git status --porcelain | grep -c "\.tsx\?$")
  reports=$(ls /home/nhat/fpt/plans/app-i18n/reports/claude-*.md 2>/dev/null | xargs -r -n1 basename | tr '\n' ' ')
  echo "STATUS $(date +%H:%M) agentA_remaining=$a/33 agentB_remaining=$b/~59 files_changed=$changed reports=[$reports]"
done
