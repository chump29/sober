#!/usr/bin/env -S bash -e

export DB_FILE=sober.test.db

export JWT_KEY="${JWT_KEY:-test-jwt-secret-key-for-ci-only-32chars}"
export OTP_KEY="${OTP_KEY:-test-otp-secret-key-for-ci-only-32chars}"
export MAILJET_PUBLIC="${MAILJET_PUBLIC:-test-mailjet-public-key}"
export MAILJET_PRIVATE="${MAILJET_PRIVATE:-test-mailjet-private-key}"

_quiet=false

while getopts "q" flag; do
  case ${flag} in
    q)
      _quiet=true
      ;;
    *)
      echo "Usage: $0 [-q]" >&2
      exit 1
      ;;
  esac
done

if $_quiet; then
  uv run --module behave --stop --format null --no-summary
else
  rm -f .coverage*

  uv run coverage run --module behave --stop
  echo
  uv run coverage report
  uv run coverage json
fi
