# Shared helpers for backup-db.sh and restore-db.sh. Not run on its own.
#
# pg_dump and pg_restore must be the same version as the database server, or newer.
# If the tools on this computer are older, we run them from the official postgres Docker
# image of the right version instead. Nothing is installed on the computer.

host_of() { printf '%s' "$1" | sed 's/.*@//; s/[/?].*//'; }

# Major version of the database server, for example 18.
server_major() {
  local num
  num=$(psql "$1" -tAc "show server_version_num" 2>/dev/null) || return 1
  echo $((num / 10000))
}

local_major() { pg_dump --version | sed -E 's/[^0-9]*([0-9]+).*/\1/'; }

# Sets USE_DOCKER=1 when the local tools are too old for this server.
choose_tools() {
  local url="$1" server local_v
  server=$(server_major "$url") || { echo "Cannot reach the database. Check the address and try again." >&2; exit 1; }
  local_v=$(local_major)
  PG_IMAGE="postgres:${server}"
  USE_DOCKER=0
  if [ "$local_v" -lt "$server" ]; then
    command -v docker >/dev/null || { echo "pg_dump $local_v is older than the server ($server) and Docker is not installed." >&2; exit 1; }
    USE_DOCKER=1
    echo "Local pg_dump is version $local_v, the server is $server: using Docker image $PG_IMAGE."
  else
    echo "Using local pg_dump version $local_v (server $server)."
  fi
}
