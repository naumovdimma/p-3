#!/bin/sh
set -eu

base=${1:-${API_BASE:-http://127.0.0.1:${PORT:-8000}}}
base=${base%/}

check_status() {
  path=$1
  expected=$2
  method=${3:-GET}
  actual=$(curl -sS -X "$method" -o /dev/null -w '%{http_code}' "$base$path")
  if [ "$actual" != "$expected" ]; then
    echo "FAIL $path: expected $expected, got $actual" >&2
    exit 1
  fi
  echo "PASS $path -> $actual"
}

check_status /api/health 200
check_status /api/auth/me 401
check_status /api/finance-plan 401
check_status /api/project 401
check_status /api/monthly-project 401
check_status /api/monthly-service-cycle 401
check_status /api/comment 401
check_status /api/file/contract-pair 401 POST
check_status /api/chat/conversations 401
check_status /api/notifications 401
check_status /api/legal-entity 401
check_status /api/checklist-template 401
check_status /api/checklist-item 401
check_status /api/document-template 401
check_status /api/integrations/v1/maintenance/employees 401
check_status '/api/integrations/v1/maintenance/objects?q=ab' 401
check_status '/api/integrations/v1/maintenance/objects?responsible_employee_id=42&limit=30&offset=0' 401
check_status '/api/integrations/v1/maintenance/objects/335/updates' 401 POST
check_status '/api/integrations/v1/maintenance/objects/335/contacts' 401 PATCH
echo 'PASS unauthenticated API baseline'
