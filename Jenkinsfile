// Multibranch pipeline: every branch runs lint/test/build. Each stage prints only failing output
// (scripts/check.sh). The agent needs node 20+, uv, and VAMS_TEST_DATABASE_URL pointing at a
// throwaway Postgres database whose name ends in _test (set it as an agent/global env var).
pipeline {
  agent any
  options { timestamps(); disableConcurrentBuilds() }
  environment { HUSKY = '0'; CI = 'true' }

  stages {
    stage('Install') {
      steps {
        dir('frontend') { sh 'npm ci --silent --no-audit --no-fund >/dev/null' }
        dir('backend')  { sh 'uv sync --frozen --quiet' }
      }
    }
    stage('Frontend lint')  { steps { sh 'sh scripts/check.sh fe-lint' } }
    stage('Frontend build') { steps { sh 'sh scripts/check.sh fe-build' } }
    stage('Backend lint')   { steps { sh 'sh scripts/check.sh be-lint' } }
    stage('Backend test')   { steps { sh 'sh scripts/check.sh be-test' } }

    stage('Build & push images') {
      when { branch 'main' }
      steps { echo 'TODO: build frontend/backend images and push to the registry' }
    }
    stage('Deploy') {
      when { branch 'main' }
      steps { echo 'TODO: bump image tags in k8s/overlays/<env>; Argo CD syncs' }
    }
  }
}
