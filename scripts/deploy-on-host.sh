#!/usr/bin/env bash
# Production deploy, run on the host. The GitHub workflow (.github/workflows/deploy-docker.yml)
# starts it detached from its SSH session, so a cancelled run or a dropped connection does not
# stop it halfway. By hand, on the host:  bash scripts/deploy-on-host.sh
#
# Everything slow happens while the old stack is still serving players. Order:
#   1. lock, git fetch, continue with the version of this script that belongs to the new commit
#   2. check tools and disk, build the new images as `:next` from an export of the new commit
#   3. copy data/ while it is in use
#   4. 60 s player countdown
#   5. stop the stack, bring the copy up to date, switch checkout + images, migrate, start
#   6. wait for the game to answer, then compress the copy into backups/
# The checkout, the `:latest` images and data/ are untouched until step 5.
#
# If step 5 fails before the switch, the old containers are started again. If it fails after the
# switch, the previous commit and images are started again on the CURRENT data. data/ is never
# restored automatically: rewinding the payout queue could pay a claim twice.
# See docs/deploy-github-docker.md.

# Everything is inside main(), so bash has read the whole file before `git reset` replaces it.
main() {
  set -Eeuo pipefail
  # Non-interactive SSH often has a minimal PATH; Docker is usually under /usr/bin.
  export PATH="${PATH:+$PATH:}/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
  export LC_ALL=C

  cd "${DEPLOY_ROOT:-/opt/nspace}"
  mkdir -p .deploy backups
  if [ -z "${DEPLOY_LOCKED_SHA:-}" ]; then
    take_lock_and_reexec
  fi

  load_env
  ROOT="$PWD"
  WORK="$ROOT/.deploy"
  STAGE="$WORK/staging/data"
  BUILD_DIR="$WORK/build"
  NEW_SHA="$DEPLOY_LOCKED_SHA"
  NEXT_IMAGES=
  BACKUP=
  PHASE=online # online -> stopped -> switched -> finished; decides what on_exit has to undo
  trap on_exit EXIT
  trap 'exit 129' HUP
  trap 'exit 130' INT
  trap 'exit 143' TERM
  echo $$ > "$WORK/pid"

  check_host
  remember_running_version
  build_new_images
  # The build may have used the space measured before it.
  require_free_mb $((DATA_MB + 2048)) "a copy of data/"
  copy_data_while_running
  notify_players

  stop_and_finish_copy
  switch_version
  wait_until_healthy || die "the new version did not become healthy."
  PHASE=finished
  log "The game answers again after about $((SECONDS - STOPPED_AT)) s offline."

  compress_backup
  docker image prune -f
  check_sidecars
  log "Deployed $NEW_SHA."
}

log() { echo "[$(date -u +%H:%M:%S)] $*"; }
die() {
  echo "ERROR: $*"
  exit 1
}

# One deploy at a time. The lock is on fd 9, which survives the exec.
take_lock_and_reexec() {
  command -v flock >/dev/null || die "flock not found (install util-linux)."
  exec 9>>.deploy/lock
  if ! flock -n 9; then
    log "Another deploy is running on this host; waiting for it (up to 30 min)…"
    flock -w 1800 9 || die "timed out waiting for the other deploy. Nothing was changed."
  fi
  git fetch origin main
  DEPLOY_LOCKED_SHA="$(git rev-parse --verify 'FETCH_HEAD^{commit}')"
  export DEPLOY_LOCKED_SHA
  git show "$DEPLOY_LOCKED_SHA:scripts/deploy-on-host.sh" > .deploy/run.sh.tmp
  mv .deploy/run.sh.tmp .deploy/run.sh
  exec bash .deploy/run.sh
}

load_env() {
  if [ -f .env ]; then
    set +u
    set -a
    # shellcheck source=/dev/null
    . ./.env
    set +a
    set -u
  fi
  GAME_URL="${DEPLOY_GAME_URL:-http://127.0.0.1:3001}"
  # payment-intent sits behind the `payment` Compose profile. Without the profile, `build`/`up`
  # skip it and production keeps an old image (e.g. "Unknown featureKind: nspace.cosmetic.unlock").
  # Enable the profile whenever the sidecar is configured or already running.
  if [ -n "${PAYMENT_INTENT_API_SECRET:-}" ] || [ -n "$(docker compose --profile payment ps -a -q payment-intent 2>/dev/null)" ]; then
    case ",${COMPOSE_PROFILES:-}," in
      *,payment,*) ;;
      *) export COMPOSE_PROFILES="${COMPOSE_PROFILES:+${COMPOSE_PROFILES},}payment" ;;
    esac
    echo "Compose profiles: ${COMPOSE_PROFILES} (payment-intent is rebuilt with the stack)."
  fi
}

check_host() {
  local tool unreadable memory_mb
  for tool in docker git curl tar gzip find sort comm cmp cut sed xargs awk sync du df nice ionice; do
    command -v "$tool" >/dev/null || die "$tool not found."
  done
  docker compose version >/dev/null || die "Docker Compose v2 plugin not found."

  # Left over from a run that was killed outright.
  rm -rf "$WORK/staging" "$BUILD_DIR"

  DATA_MB=0
  if [ -d "$ROOT/data" ]; then
    # `test -e` skips files that vanished while find looked at them.
    unreadable="$(find "$ROOT/data/" ! -readable -exec test -e {} \; -print -quit 2>/dev/null || true)"
    [ -z "$unreadable" ] || die "cannot read $unreadable, so data/ cannot be backed up."
    # Files can come and go while du runs.
    DATA_MB="$( (du -sm --apparent-size "$ROOT/data/" 2>/dev/null || true) | cut -f1)"
    DATA_MB="${DATA_MB:-0}"
  fi
  # The build needs about 1 GB on top of the running stack. Never risk the kernel killing the game or
  # a payout for it.
  memory_mb="$(awk '/^(MemAvailable|SwapFree):/ { kb += $2 } END { print int(kb / 1024) }' /proc/meminfo)"
  log "data/ is ${DATA_MB} MB; free: $(free_mb) MB disk, ${memory_mb} MB memory (with swap)."
  [ "$memory_mb" -ge 1536 ] \
    || die "only ${memory_mb} MB memory free, need 1536 MB to build next to the running game. Free some or add swap."
  # The game keeps writing to this disk during the build, so never let it run full.
  require_free_mb $((DATA_MB + 5120)) "the new images and a copy of data/"
}

require_free_mb() {
  local free
  free="$(free_mb)"
  [ "$free" -ge "$1" ] \
    || die "only ${free} MB free, need $1 MB for $2. Move old archives out of backups/ and deploy again."
}

free_mb() { df -Pm "$ROOT" | awk 'NR == 2 { print $4 }'; }

# What to go back to: the commit, the running containers, and the images they really run.
remember_running_version() {
  local id name image
  OLD_SHA="$(git rev-parse HEAD)"
  OLD_CONTAINERS="$(docker compose ps -q --status running)"
  OLD_IMAGES=
  for id in $(docker compose ps -a -q); do
    name="$(docker inspect -f '{{.Config.Image}}' "$id")"
    image="$(docker inspect -f '{{.Image}}' "$id")"
    case "$name" in
      *:latest)
        name="${name%:latest}"
        docker tag "$image" "$name:previous"
        OLD_IMAGES="$OLD_IMAGES $name"
        ;;
    esac
  done
  log "Deploying $NEW_SHA over $OLD_SHA."
}

# Compose on the new commit, with its images tagged `:next`.
compose_next() {
  local env_file=()
  [ ! -f "$ROOT/.env" ] || env_file=(--env-file "$ROOT/.env")
  NSPACE_IMAGE_TAG=next docker compose "${env_file[@]}" \
    --project-directory "$BUILD_DIR" -f "$BUILD_DIR/docker-compose.yml" "$@"
}

build_new_images() {
  local service services image
  mkdir -p "$BUILD_DIR"
  git archive "$NEW_SHA" | tar -x -C "$BUILD_DIR"
  services="$(compose_next config --services)"
  NEXT_IMAGES="$(compose_next config --images | sort -u | grep ':next$')" \
    || die "docker-compose.yml has no images tagged \${NSPACE_IMAGE_TAG}."
  log "Building the new images while the game keeps running…"
  # One service at a time: the game shares this host's memory and CPU with the build.
  for service in $services; do
    compose_next build --pull "$service"
  done
  for image in $NEXT_IMAGES; do
    docker image inspect "$image" >/dev/null || die "$image was not built."
  done
}

# List data/ (or the copy) as sorted NUL-separated records.
#   state: every attribute that changes when a file does. ctime cannot be set from user space,
#          so it also catches writes that keep size and mtime.
#   shape: type, size and path only, comparable between data/ and the copy.
list_files() {
  local kind="$1" dir="$2" file='f %s\t%p\0'
  [ "$kind" = shape ] || file='f %s %T@ %C@ %i\t%p\0'
  (cd "$dir" && find . -mindepth 1 \
    \( -type d -printf 'd\t%p\0' \) -o \( -type l -printf 'l %l\t%p\0' \) -o \( -type f -printf "$file" \)) \
    | sort -z
}

# Bring the copy up to date with data/. `live`: files may change meanwhile, a later pass picks that
# up. `final`: everything is stopped, any difference is an error.
#
# Why unchanged files can be skipped: the listing is taken at least one second before the copy
# starts, so anything written after a file was read has a later ctime than the listed one, and the
# next pass copies that file again. SQLite files (incl. -wal and -shm, where shared-memory writes
# need not update timestamps) are copied every time.
sync_data() {
  local mode="$1" lists="$WORK/staging" slow=() pace=() status
  mkdir -p "$STAGE"
  [ -f "$lists/state" ] || : > "$lists/state"
  # In a live pass files can vanish while find runs.
  list_files state "$ROOT/data" > "$lists/state.new" || [ "$mode" = live ]
  list_files shape "$ROOT/data" > "$lists/shape.src" || [ "$mode" = live ]
  list_files shape "$STAGE" > "$lists/shape.copy"
  [ "$mode" != live ] || sleep 1

  # In the copy but no longer in data/ (or there with another type or size).
  comm -z -23 "$lists/shape.copy" "$lists/shape.src" | cut -z -f2- \
    | (cd "$STAGE" && xargs -0 -r rm -rf --)
  {
    comm -z -13 "$lists/state" "$lists/state.new" | cut -z -f2-
    comm -z -13 "$lists/shape.copy" "$lists/shape.src" | cut -z -f2-
    (cd "$ROOT/data" && find . -type f \
      \( -name '*.sqlite*' -o -name '*.db' -o -name '*.db-*' -o -name '*-wal' -o -name '*-shm' \) -print0) \
      || [ "$mode" = live ]
  } | sort -zu > "$lists/copy"

  if [ "$PHASE" = online ]; then
    slow=(nice -n 19 ionice -c 3)
    # Pause and flush every 32 MB (about 50 MB/s). At full speed the copy fills the write cache, and
    # the running game waits for its own small writes.
    pace=(--checkpoint=3200 --checkpoint-action=exec='sync -f .; sleep 0.5')
  fi
  set +e
  "${slow[@]}" tar -C "$ROOT/data" --no-recursion --null -T "$lists/copy" -cf - 2> "$lists/errors" \
    | "${slow[@]}" tar -C "$STAGE" "${pace[@]}" -xpf -
  status=("${PIPESTATUS[@]}")
  # Files that change or vanish while a live pass reads them are expected; nothing else is.
  [ "$mode" != live ] || sed -i -E \
    '/file changed as we read it$|File removed before we read it$|File shrank by |No such file or directory$|Exiting with failure status due to previous errors$/d' \
    "$lists/errors"
  set -e
  cat "$lists/errors"
  [ "${status[1]}" -eq 0 ] || die "could not write the copy of data/."
  [ ! -s "$lists/errors" ] || die "could not read all of data/."
  [ "$mode" = live ] || [ "${status[0]}" -eq 0 ] || die "could not read all of data/."
  mv "$lists/state.new" "$lists/state"

  [ "$mode" = final ] || return 0
  list_files state "$ROOT/data" | cmp -s - "$lists/state" || die "data/ changed although the stack is stopped."
  list_files shape "$STAGE" | cmp -s - "$lists/shape.src" || die "the copy of data/ is incomplete."
}

copy_data_while_running() {
  if [ ! -d "$ROOT/data" ]; then
    echo "WARNING: $ROOT/data not found — skipping pre-deploy backup (first deploy?)."
    return 0
  fi
  log "Copying data/ while the game keeps running…"
  sync_data live
  # Otherwise the kernel writes the copy to disk while the stack is stopped, and everything waits.
  sync -f "$STAGE"
}

# Optional 60 s in-game countdown (DEPLOY_RESTART_HOOK_SECRET in .env). Called only once the images
# and the copy are ready, so the announced restart really follows.
notify_players() {
  local code
  if [ -z "${DEPLOY_RESTART_HOOK_SECRET:-}" ]; then
    echo "DEPLOY_RESTART_HOOK_SECRET not set in .env — skipping pre-stop player notice."
    return 0
  fi
  log "Notifying connected players (60s) via pre-deploy hook…"
  # No curl -f: 404 means the running server has no hook or no secret. Deploy must still succeed.
  code="$(curl -sS --max-time 25 -o /dev/null -w '%{http_code}' -X POST \
    "$GAME_URL/api/hooks/pre-deploy-restart" \
    -H "Content-Type: application/json" \
    -H "Authorization: Bearer ${DEPLOY_RESTART_HOOK_SECRET}" \
    --data-binary '{"etaSeconds":60,"message":"Deploying a new version - brief disconnect ahead."}' \
    2>/dev/null)" || true
  if [ "$code" = 200 ]; then
    log "Hook OK (HTTP 200). Waiting for the countdown…"
    # At 60 s the server exits by itself and Docker would restart it. Stop it just before that.
    sleep 58
  else
    echo "WARN: pre-deploy hook HTTP ${code:-000} (old server build, hook disabled, or server down). Continuing in 5s…"
    sleep 5
  fi
}

stop_and_finish_copy() {
  local stop_pid game
  game="$(docker compose ps -q nspace 2>/dev/null || true)"
  PHASE=stopped
  STOPPED_AT=$SECONDS
  log "Stopping the stack…"
  # nspace gets SIGTERM and flushes; payout is stopped after it, with its full grace period. Do not
  # reorder or shorten this: a payout may be in flight, and new claims must have stopped by then.
  docker compose stop &
  stop_pid=$!
  if [ -d "$STAGE" ]; then
    # The sidecars take up to 10 s. Use that time to copy what the game wrote on its way out.
    while kill -0 "$stop_pid" 2>/dev/null && [ -n "$game" ] \
      && [ "$(docker inspect -f '{{.State.Running}}' "$game" 2>/dev/null)" = true ]; do
      sleep 0.2
    done
    sync_data live
  fi
  wait "$stop_pid" || die "docker compose stop failed."
  [ -z "$(docker compose ps -q --status running)" ] || die "some containers are still running."

  if [ -d "$STAGE" ]; then
    log "Everything is stopped. Final sync of data/…"
    sync_data final
    BACKUP="$ROOT/backups/nspace-data-$(date -u +%Y%m%dT%H%M%SZ)"
    mkdir "$BACKUP"
    mv "$STAGE" "$BACKUP/data"
  fi
}

switch_version() {
  local image
  PHASE=switched
  git reset --hard "$NEW_SHA"
  for image in $NEXT_IMAGES; do
    docker tag "$image" "${image%:next}:latest"
  done
  log "Migrating legacy payout data into data/payout-service/ (idempotent)…"
  bash "$ROOT/scripts/migrate-payout-data-on-host.sh" "$ROOT"
  docker compose up -d --no-build --remove-orphans
}

wait_until_healthy() {
  local deadline=$((SECONDS + 180)) id
  while [ "$SECONDS" -lt "$deadline" ]; do
    if curl -fsS --max-time 5 -o /dev/null "$GAME_URL/api/health" 2>/dev/null; then
      return 0
    fi
    # Do not sit out the timeout when the server crashes on every start.
    id="$(docker compose ps -a -q nspace 2>/dev/null || true)"
    # Docker counts restarts from 0 for a new container and after `docker start`.
    if [ "$(docker inspect -f '{{.RestartCount}}' "$id" 2>/dev/null || echo 0)" -ge 3 ]; then
      echo "The game server keeps crashing on start:"
      docker compose logs --no-log-prefix --tail 30 nspace || true
      return 1
    fi
    sleep 0.5
  done
  return 1
}

# The game is up at this point, so a problem here must not undo the deploy.
compress_backup() {
  [ -n "$BACKUP" ] || return 0
  if [ "$(free_mb)" -lt $((DATA_MB + 2048)) ]; then
    echo "WARN: not enough free disk to compress the backup. It stays as a folder: $BACKUP"
    return 0
  fi
  log "Compressing the backup → $BACKUP.tar.gz"
  if nice -n 19 ionice -c 3 tar -C "$BACKUP" -czf "$BACKUP.tar.gz.partial" data; then
    mv "$BACKUP.tar.gz.partial" "$BACKUP.tar.gz"
    rm -rf "$BACKUP"
    ls -lh "$BACKUP.tar.gz"
  else
    echo "WARN: compressing failed. The backup stays as a folder: $BACKUP"
  fi
}

check_sidecars() {
  local id bad=
  for id in $(docker compose ps -a -q); do
    [ "$(docker inspect -f '{{.State.Status}} {{.RestartCount}}' "$id")" = "running 0" ] \
      || bad="$bad $(docker inspect -f '{{.Name}}' "$id")"
  done
  [ -z "$bad" ] || die "the game is up on the new version, but these containers are not running steadily:$bad"
}

on_exit() {
  local rc=$? image
  trap - EXIT
  trap '' HUP INT TERM
  set +e
  # A `docker compose stop` still in the background would stop what is started below.
  wait
  case "$PHASE" in
    online)
      [ "$rc" -eq 0 ] || echo "Deploy failed before the stop. The game was not touched and keeps running on $(git rev-parse HEAD)."
      ;;
    stopped)
      echo "Deploy failed while the stack was stopped. Starting the old containers again…"
      if [ -n "$OLD_CONTAINERS" ]; then
        # Stop first: a container still in its grace period would ignore the start and then exit.
        docker compose stop
        # shellcheck disable=SC2086
        docker start $OLD_CONTAINERS
        report_old_version
      fi
      ;;
    switched) roll_back ;;
  esac
  for image in $NEXT_IMAGES; do
    docker rmi "$image" > /dev/null 2>&1
  done
  rm -rf "$WORK/staging" "$BUILD_DIR" "$WORK/pid" "${BACKUP:-$WORK/none}.tar.gz.partial"
  exit "$rc"
}

roll_back() {
  local name service
  if [ -z "$OLD_IMAGES" ]; then
    echo "ERROR: there is no previous version to go back to. The stack is left as it is; see 'docker compose logs'."
    return 0
  fi
  echo "Deploy failed after the switch. Going back to $OLD_SHA and its images…"
  docker compose stop # in the usual order, game before payout; a plain `up` would replace payout first
  git reset --hard "$OLD_SHA"
  for name in $OLD_IMAGES; do
    docker tag "$name:previous" "$name:latest"
  done
  # One service that cannot start must not keep the game down.
  docker compose up -d --no-build --remove-orphans || for service in $(docker compose config --services); do
    docker compose up -d --no-build --no-deps "$service"
  done
  report_old_version
  echo "data/ was NOT restored: the new version may already have migrated files or sent payouts."
  [ -z "$BACKUP" ] || echo "State from before the deploy: $BACKUP"
}

report_old_version() {
  if wait_until_healthy; then
    log "The old version answers again after about $((SECONDS - STOPPED_AT)) s offline."
  else
    echo "ERROR: THE GAME IS DOWN. The old version does not answer either; check 'docker compose ps' and 'docker compose logs'."
  fi
}

main "$@"
