# All checks print only failing output. Windows without make: .\scripts\check.ps1
.PHONY: check check-frontend check-backend test-db
check:          ; @sh scripts/check.sh all
check-frontend: ; @sh scripts/check.sh frontend
check-backend:  ; @sh scripts/check.sh backend
# Start the dev Postgres (port 5434 via the local override) and create vams_test once.
test-db:
	cd backend && docker compose up -d db
	cd backend && docker compose exec -T db psql -U vams -tc "SELECT 1 FROM pg_database WHERE datname='vams_test'" | grep -q 1 || \
	  docker compose exec -T db createdb -U vams vams_test
