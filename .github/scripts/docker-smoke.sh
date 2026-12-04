#!/usr/bin/env bash
set -Eeuo pipefail

build_image() {
  docker build --platform linux/amd64 \
    --label "org.opencontainers.image.source=${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}" \
    --label "org.opencontainers.image.version=${IMAGE_VERSION}" \
    --label "org.opencontainers.image.revision=${GITHUB_SHA}" \
    --tag "$SMOKE_IMAGE" "$@" .
}

start_service() {
  docker compose up --detach --no-build --pull never --wait --wait-timeout 75 "$@" issuel
}

container_id() {
  docker compose ps --quiet issuel
}

verify_container() {
  local phase=$1 id health mount image
  id=$(container_id)
  health=$(docker inspect --format '{{with .State.Health}}{{.Status}}{{end}}' "$id")
  if [[ $health != healthy ]]; then
    echo "::error::Container health check did not report healthy"
    exit 1
  fi
  mount=$(docker inspect --format '{{range .Mounts}}{{if eq .Destination "/app/data"}}{{.Type}} {{.Name}} {{.RW}}{{end}}{{end}}' "$id")
  if [[ $mount != "volume ${COMPOSE_PROJECT_NAME}_issuel-data true" ]]; then
    echo "::error::SQLite directory is not on the expected writable Compose volume"
    exit 1
  fi
  image=$(docker inspect --format '{{.Image}}' "$id")
  if [[ $image != "$(docker image inspect --format '{{.Id}}' "$SMOKE_IMAGE")" ]]; then
    echo "::error::Compose is not running the image built by this job"
    exit 1
  fi
  docker compose exec -T issuel sh -ec '
    for notice in /app/LICENSE /app/THIRD_PARTY_NOTICES.md \
      /app/node_modules/hono/LICENSE /app/node_modules/@hono/node-server/LICENSE \
      /usr/local/LICENSE /usr/local/lib/node_modules/npm/LICENSE \
      "/opt/yarn-v$YARN_VERSION/LICENSE" /usr/share/doc/base-files/copyright \
      /usr/share/common-licenses/GPL-2; do
      if [ ! -s "$notice" ]; then
        echo "Missing license file: $notice" >&2
        exit 1
      fi
    done
  '
  docker compose exec -T issuel node --input-type=module - "$phase" < .github/scripts/smoke-sqlite.mjs
}

phase='build'
trap 'echo "::error::Docker smoke failed during ${phase}"' ERR
echo 'Building production image'
build_image

phase='Compose startup and HTTP checks'
echo "Checking ${phase}"
start_service
node .github/scripts/smoke-http.mjs
verify_container startup
initial_id=$(container_id)

phase='SQLite persistence after restart'
echo "Checking ${phase}"
docker compose restart issuel
start_service --no-recreate
[[ $(container_id) == "$initial_id" ]]
verify_container restart

phase='SQLite persistence after forced recreation'
echo "Checking ${phase}"
start_service --force-recreate
recreated_id=$(container_id)
[[ $recreated_id != "$initial_id" ]]
verify_container recreate

phase='SQLite persistence after image rebuild and recreation'
echo "Checking ${phase}"
build_image --no-cache
start_service --force-recreate
[[ $(container_id) != "$recreated_id" ]]
verify_container rebuild
node .github/scripts/smoke-http.mjs
