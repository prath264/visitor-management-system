#!/usr/bin/env sh
# Run project checks. Prints one line per step; full output ONLY for failing steps (last 60 lines).
# Usage: scripts/check.sh [all|frontend|backend|fe-lint|fe-build|be-lint|be-test]...
# be-test needs VAMS_TEST_DATABASE_URL (db name ending in _test), e.g.
#   postgresql+psycopg://vams:vams-local-dev@localhost:5434/vams_test
# Set SKIP_DB_TESTS=1 to skip be-test (it then reports SKIP, never PASS).
cd "$(dirname "$0")/.." || exit 2
ROOT=$(pwd); FAIL=0; LOG=$(mktemp)

step() { # name dir command...
  name=$1; dir=$2; shift 2
  if (cd "$ROOT/$dir" && "$@") >"$LOG" 2>&1; then echo "PASS $name"
  else echo "FAIL $name"; tail -n 60 "$LOG" | sed 's/^/  /'; FAIL=1; fi
}
be_test() {
  if [ -n "$SKIP_DB_TESTS" ]; then echo "SKIP be-test (SKIP_DB_TESTS set)"; return; fi
  if [ -z "$VAMS_TEST_DATABASE_URL" ]; then echo "FAIL be-test: VAMS_TEST_DATABASE_URL not set"; FAIL=1; return; fi
  step be-test backend uv run pytest -q --tb=line --no-header -p no:cacheprovider
}
run() {
  case $1 in
    fe-lint)  step fe-lint frontend npm run --silent lint -- --max-warnings=0 ;;
    fe-build) step fe-build frontend npm run --silent build ;;
    be-lint)  step be-lint backend uv run ruff check --output-format=concise . ;;
    be-test)  be_test ;;
    frontend) run fe-lint; run fe-build ;;
    backend)  run be-lint; run be-test ;;
    all)      run frontend; run backend ;;
    *) echo "unknown step: $1"; FAIL=1 ;;
  esac
}
[ $# -eq 0 ] && set -- all
for s in "$@"; do run "$s"; done
rm -f "$LOG"; exit $FAIL
