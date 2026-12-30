// Sends the planner's reminders to the phone lock screen.
// Runs from a GitHub Actions schedule. Reads users/{uid}/push/{device}: the device's notification
// token and its list of upcoming reminders (q), written by the app. Each reminder whose time has
// come is sent once, then marked in "sent" so it is never sent twice.
"use strict";

const LATE = 30 * 60 * 1000;          // skip reminders more than 30 minutes late (Actions can be slow)
const KEEP = 2 * 24 * 60 * 60 * 1000; // forget "sent" marks after 2 days
const MAX_PER_DEVICE = 5;

async function run({ db, messaging, FieldValue, now = Date.now(), log = console }) {
  const snap = await db.collectionGroup("push").get();
  let sentCount = 0, devices = 0;
  for (const doc of snap.docs) {
    const d = doc.data() || {};
    if (!d.token || !Array.isArray(d.q)) continue;
    devices++;
    const sent = d.sent || {};
    const due = d.q
      .filter((x) => x && x.id && typeof x.at === "number" && x.at <= now && x.at > now - LATE && !sent[x.id])
      .slice(0, MAX_PER_DEVICE);
    const upd = {};
    let dead = false;
    for (const x of due) {
      try {
        await messaging.send({
          token: d.token,
          data: { title: String(x.t || "Kerima Planner"), body: String(x.b || ""), tag: String(x.id), kind: String(x.k || "rem") },
          webpush: { headers: { Urgency: "high", TTL: "1800" } },
        });
        upd["sent." + x.id] = now;
        sentCount++;
      } catch (e) {
        const c = String((e && (e.code || e.errorInfo && e.errorInfo.code)) || "");
        if (c.includes("registration-token-not-registered") || c.includes("invalid-registration-token")) { dead = true; break; }
        log.error("send failed:", c);
      }
    }
    for (const k of Object.keys(sent)) if (sent[k] < now - KEEP) upd["sent." + k] = FieldValue.delete();
    if (dead) upd.token = FieldValue.delete();
    if (Object.keys(upd).length) await doc.ref.update(upd);
  }
  log.log("devices:", devices, "sent:", sentCount);
  return { devices, sent: sentCount };
}

async function main() {
  const raw = process.env.FIREBASE_SA;
  if (!raw) { console.error("FIREBASE_SA secret is missing"); process.exit(1); }
  let key;
  try { key = JSON.parse(raw); } catch (e) { console.error("FIREBASE_SA is not valid JSON"); process.exit(1); }
  const admin = require("firebase-admin");
  admin.initializeApp({ credential: admin.credential.cert(key) });
  await run({ db: admin.firestore(), messaging: admin.messaging(), FieldValue: admin.firestore.FieldValue });
}

if (require.main === module) main().catch((e) => { console.error("failed:", (e && e.code) || (e && e.message) || e); process.exit(1); });

module.exports = { run };
