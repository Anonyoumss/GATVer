#!/usr/bin/env bash
# setup-backend.sh — one-shot PocketBase provisioning for GATVer.
# Downloads pinned binary, creates admin, applies JS migrations, writes .env.
# Usage: bash backend/scripts/setup-backend.sh
# Then:  cd backend/pocketbase && ./pocketbase serve --http=0.0.0.0:8090
# And set VITE_POCKETBASE_URL=http://localhost:8090 in .env.local, then rebuild.
set -euo pipefail
cd "$(dirname "$0")/.."

PB_VERSION="0.29.0"
OS="$(uname -s | tr '[:upper:]' '[:lower:]')"
ARCH="$(uname -m)"
case "$ARCH" in x86_64) ARCH="amd64";; aarch64|arm64) ARCH="arm64";; esac

mkdir -p pocketbase/pb_data pocketbase/pb_migrations
cd pocketbase

if [ ! -f pocketbase ]; then
  echo "[*] Downloading PocketBase v${PB_VERSION} (${OS}/${ARCH})…"
  curl -fL -o pb.zip "https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/pocketbase_${PB_VERSION}_${OS}_${ARCH}.zip"
  unzip -o pb.zip && rm pb.zip && chmod +x pocketbase
fi

# Initialize DB and apply JS migrations (PocketBase >=0.23 runs *.pb.js on migrate up/serve)
if [ ! -f pb_data/.initialized ]; then
  ./pocketbase migrate up --dir pb_data
  touch pb_data/.initialized
fi

# Create superuser non-interactively on first run
ADMIN_PASS="${PB_ADMIN_PASS:-$(openssl rand -hex 12)}"
if [ ! -f pb_data/.admin_created ]; then
  echo "[*] Creating admin superuser…"
  ./pocketbase superuser create "admin@gatver.local" "$ADMIN_PASS" --dir pb_data && touch pb_data/.admin_created || true
fi

cat > pb_migrations/0001_init.pb.js <<'EOF'
/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  // GATVer sync collections — keyed by an anonymous per-device id.
  // Rules are open because the app has no accounts yet; if you expose this
  // PocketBase publicly, tighten listRule/viewRule to your device id.
  const open = { listRule: "", viewRule: "", createRule: "", updateRule: "", deleteRule: "" };
  const collections = [
    { name: "gatver_attempts", fields: [
      { name: "device", type: "text", required: true },
      { name: "attempt_id", type: "text", required: true },
      { name: "payload", type: "json", required: true },
    ], ...open },
    { name: "gatver_mistakes", fields: [
      { name: "device", type: "text", required: true },
      { name: "question_id", type: "text", required: true },
      { name: "miss_count", type: "number" },
      { name: "last_missed_at", type: "text" },
      { name: "last_selected_label", type: "text" },
    ], ...open },
    { name: "gatver_plan", fields: [
      { name: "device", type: "text", required: true },
      { name: "payload", type: "json" },
    ], ...open },
    { name: "gatver_profile", fields: [
      { name: "device", type: "text", required: true },
      { name: "payload", type: "json" },
    ], ...open },
  ];
  for (const c of collections) {
    try {
      const col = new Collection({ type: "base", name: c.name });
      for (const f of c.fields) col.fields.add(new Field(f));
      col.listRule = c.listRule; col.viewRule = c.viewRule;
      col.createRule = c.createRule; col.updateRule = c.updateRule; col.deleteRule = c.deleteRule;
      app.save(col);
    } catch (e) { /* already exists */ }
  }
}, (app) => {});
EOF

cat > ../.env <<EOF
POCKETBASE_URL=http://localhost:8090
PB_ADMIN_EMAIL=admin@gatver.local
PB_ADMIN_PASS=${ADMIN_PASS}
EOF

echo "[✓] Backend ready. Run: cd backend/pocketbase && ./pocketbase serve --http=0.0.0.0:8090"
echo "[*] Then set VITE_POCKETBASE_URL in .env.local and rebuild the app."
