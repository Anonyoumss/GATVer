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
