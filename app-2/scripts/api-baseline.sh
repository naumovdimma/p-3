#!/bin/sh
set -eu

base=${API_BASE:?Set API_BASE to the Backend development URL}
base=${base%/}

check_status() {
  path=$1
  expected=$2
  actual=$(curl -sS -o /dev/null -w '%{http_code}' "$base$path")
  if [ "$actual" != "$expected" ]; then
    echo "FAIL $path: expected $expected, got $actual" >&2
    exit 1
  fi
  echo "PASS $path -> $actual"
}

check_status /api/health 200
check_status /api/auth/me 401
check_status /api/project 401
check_status /api/monthly-project 401
check_status /api/monthly-service-cycle 401
check_status /api/comment 401
check_status /api/chat/conversations 401
check_status /api/notifications 401
check_status /api/legal-entity 401
check_status /api/checklist-template 401
check_status /api/checklist-item 401
check_status /api/document-template 401
echo 'PASS unauthenticated API baseline'
