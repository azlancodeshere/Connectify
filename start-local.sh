#!/usr/bin/env bash



set -e
ROOT="$(cd "$(dirname "$0")" && pwd)"


for PORT in 5000 5173; do
  PID=$(lsof -ti tcp:"$PORT" || true)
  [ -n "$PID" ] && kill $PID 2>/dev/null || true
done

cd "$ROOT/backend"
if [ -f .env ] && grep -q '^MONGO_URI=' .env && ! grep -q '<user>\|<password>\|<cluster>' .env; then
  echo "Using MongoDB URI from backend/.env"
  BACKEND_CMD="dev"
else
  echo "No MongoDB URI configured — using temporary in-memory database"
  BACKEND_CMD="dev:local"
fi
nohup npm run "$BACKEND_CMD" > /tmp/connectify-backend.log 2>&1 < /dev/null & disown

cd "$ROOT/frontend"
nohup npm run dev > /tmp/connectify-frontend.log 2>&1 < /dev/null & disown

sleep 4
echo "Backend:  http://localhost:5000/api/health  (log: /tmp/connectify-backend.log)"
echo "Frontend: http://localhost:5173/           (log: /tmp/connectify-frontend.log)"
curl -s --max-time 5 http://localhost:5000/api/health || true
echo
curl -s -o /dev/null -w "Frontend HTTP %{http_code}\n" --max-time 5 http://localhost:5173/ || true
