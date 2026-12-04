# Windows version of scripts/check.sh. Prints only failing output (last 60 lines).
# Usage: .\scripts\check.ps1 [all|frontend|backend|fe-lint|fe-build|be-lint|be-test]...
param([string[]]$Steps = @('all'))
$Root = Split-Path -Parent $PSScriptRoot
$script:Fail = 0
function Step($Name, $Dir, [string]$Cmd) {
  Push-Location (Join-Path $Root $Dir)
  $out = cmd /c "$Cmd 2>&1"; $code = $LASTEXITCODE
  Pop-Location
  if ($code -eq 0) { "PASS $Name" } else { "FAIL $Name"; $out | Select-Object -Last 60 | ForEach-Object { "  $_" }; $script:Fail = 1 }
}
function Run($s) {
  switch ($s) {
    'fe-lint'  { Step fe-lint frontend 'npm run --silent lint -- --max-warnings=0' }
    'fe-build' { Step fe-build frontend 'npm run --silent build' }
    'be-lint'  { Step be-lint backend 'uv run ruff check --output-format=concise .' }
    'be-test'  {
      if ($env:SKIP_DB_TESTS) { 'SKIP be-test (SKIP_DB_TESTS set)' }
      elseif (-not $env:VAMS_TEST_DATABASE_URL) { 'FAIL be-test: VAMS_TEST_DATABASE_URL not set'; $script:Fail = 1 }
      else { Step be-test backend 'uv run pytest -q --tb=line --no-header -p no:cacheprovider' } }
    'frontend' { Run fe-lint; Run fe-build }
    'backend'  { Run be-lint; Run be-test }
    'all'      { Run frontend; Run backend }
    default    { "unknown step: $s"; $script:Fail = 1 }
  }
}
foreach ($s in $Steps) { Run $s }
exit $script:Fail
