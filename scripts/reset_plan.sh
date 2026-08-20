#!/usr/bin/env bash
#
# reset_plan.sh — откат плана к сид-состоянию (6 задач + зависимости).
#
# Полезно после демо/ручных правок: сносит ВСЕ задачи текущего плана и
# пересоздаёт эталонный сид (T-1..T-6) с зависимостями для стрелок на ганте.
#
# Использование:
#   ./scripts/reset_plan.sh                       # снаружи, через https-домен
#   BASE_URL=http://localhost:8000 ./scripts/reset_plan.sh   # прямо на VM
#
# Требуется: curl, python3 (для JSON).

set -euo pipefail

BASE_URL="${BASE_URL:-https://fstack.born-in-july.ru}"
API="$BASE_URL/api/plan"

json() { python3 -c 'import json,sys; print(json.dumps(json.load(sys.stdin)))'; }

echo "== План: $API =="

# 1. Прочитать текущий план и удалить все задачи (безопасно: по id).
echo "-- Читаю текущий план --"
tasks_json="$(curl -sS --fail "$API" -m 30)"
ids="$(echo "$tasks_json" | python3 -c 'import json,sys; print("\n".join(t["id"] for t in json.load(sys.stdin)["tasks"]))')"
count="$(echo "$ids" | grep -c . || true)"
echo "   задач сейчас: $count"
if [ "$count" -gt 0 ]; then
  echo "-- Удаляю задачи --"
  for id in $ids; do
    code="$(curl -sS -o /dev/null -w '%{http_code}' -X DELETE "$API/tasks/$id" -m 30)"
    echo "   DELETE $id -> $code"
  done
fi

# 2. Пересоздать сид. start/end фиксированы (forward-schedule при импорте не нужен).
create() { # name assignee start end
  curl -sS --fail -X POST "$API/tasks" -m 30 \
    -H 'content-type: application/json' \
    -d "$(python3 -c 'import json,sys; n,a,s,e=sys.argv[1:]; print(json.dumps({"name":n,"assignee":a,"start":s,"end":e}))' "$1" "$2" "$3" "$4")" \
    | python3 -c 'import json,sys; print(json.load(sys.stdin)["id"])'
}

patch_deps() { # id deps-json
  curl -sS --fail -X PATCH "$API/tasks/$1" -m 30 \
    -H 'content-type: application/json' \
    -d "$(python3 -c 'import json,sys; print(json.dumps({"dependencies":json.loads(sys.argv[1])}))' "$2")" \
    >/dev/null
}

echo "-- Создаю сид-задачи --"
T1="$(create "Сбор требований" "Аня" "2026-08-01" "2026-08-03")"
T2="$(create "Дизайн прототипа" "Вера" "2026-08-04" "2026-08-08")"
T3="$(create "Бэкенд API" "Борис" "2026-08-04" "2026-08-10")"
T4="$(create "Фронтенд гант" "Гоша" "2026-08-11" "2026-08-17")"
T5="$(create "Чат-агент" "Борис" "2026-08-11" "2026-08-15")"
T6="$(create "Интеграция и тесты" "Аня" "2026-08-18" "2026-08-20")"

echo "-- Проставляю зависимости --"
patch_deps "$T2" '["'"$T1"'"]'
patch_deps "$T3" '["'"$T1"'"]'
patch_deps "$T4" '["'"$T2"'"]'
patch_deps "$T5" '["'"$T3"'"]'
patch_deps "$T6" "[\"$T4\",\"$T5\"]"

# 3. Итог.
echo "-- Итоговый план --"
curl -sS --fail "$API" -m 30 | python3 -c '
import json,sys
for t in json.load(sys.stdin)["tasks"]:
    print("{} {:<18} {} -> {}  deps={}".format(t["id"], t["name"], t["start"], t["end"], t["dependencies"]))
'
echo "== Готово =="
