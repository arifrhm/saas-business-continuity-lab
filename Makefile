.PHONY: all build up down test bench reset logs

all: up

build:
	docker compose build

up:
	docker compose up -d --build

down:
	docker compose down

logs:
	docker compose logs -f

test:
	cd backend && go test -v ./tests/...

bench:
	cd backend && go test -v -bench=. ./tests/...

reset:
	curl -s -X POST http://localhost:8080/api/v1/demo/reset | jq .
