import { MongoClient } from "mongodb";

let client;
let db;
let connecting;

function buildUriFromParts() {
  const user = process.env.MONGODB_USER?.trim();
  const password = process.env.MONGODB_PASSWORD?.trim();
  if (!user || !password) return null;

  const host = process.env.MONGODB_HOST?.trim() || "arkmaester.1qat0ux.mongodb.net";
  const dbName = process.env.MONGODB_DB?.trim() || "arkmaester";

  const u = encodeURIComponent(user);
  const p = encodeURIComponent(password);
  return `mongodb+srv://${u}:${p}@${host}/${dbName}?retryWrites=true&w=majority&authSource=admin&appName=ARKMAESTER`;
}

function getUri() {
  const fromParts = buildUriFromParts();
  if (fromParts) return fromParts;

  const user = process.env.MONGODB_USER?.trim();
  const password = process.env.MONGODB_PASSWORD?.trim();
  if (user && !password) {
    throw new Error(
      `MONGODB_PASSWORD is empty in .env. Atlas → Database Access → user "${user}" → Edit → reset password → paste it on the MONGODB_PASSWORD= line in .env (not .env.example), save the file, then restart.`
    );
  }

  let uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    throw new Error(
      "Add your Atlas password to .env: MONGODB_PASSWORD=yourPassword (see .env.example)."
    );
  }

  if (uri.startsWith("MONGODB_URI=")) {
    uri = uri.slice("MONGODB_URI=".length).trim();
  }

  if (!/^mongodb(\+srv)?:\/\//i.test(uri)) {
    throw new Error(
      'MONGODB_URI must start with "mongodb://" or "mongodb+srv://". Check for a duplicate MONGODB_URI= prefix.'
    );
  }

  if (!/authSource=/i.test(uri)) {
    const sep = uri.includes("?") ? "&" : "?";
    uri += `${sep}authSource=admin`;
  }

  return uri;
}

export async function connectDb() {
  if (db) return db;
  // Reuse an in-flight connection attempt (several requests can arrive at once)
  if (!connecting) {
    connecting = openDb().finally(() => { connecting = undefined; });
  }
  return connecting;
}

async function openDb() {
  const uri = getUri();
  client = new MongoClient(uri, { serverSelectionTimeoutMS: 8000, maxPoolSize: 10 });
  try {
    await client.connect();
  } catch (err) {
    if (err?.code === 8000 || /bad auth|authentication failed/i.test(err.message)) {
      throw new Error(
        "MongoDB authentication failed. In Atlas: Database Access → confirm the username, reset the password, paste into .env as MONGODB_PASSWORD (no URL encoding needed). Check Network Access allows your IP."
      );
    }
    throw err;
  }
  const database = client.db();
  const coll = database.collection("appdata");
  // Each user has their own copy of every key. The old index (key only)
  // made all users share one copy, so it is removed.
  await coll.dropIndex("key_1").catch(() => {});
  await coll.createIndex({ userId: 1, key: 1 }, { unique: true });
  await database.collection("users").createIndex({ email: 1 }, { unique: true });
  await database.collection("users").createIndex({ orgId: 1 });
  await database.collection("orgs").createIndex({ code: 1 }, { unique: true });
  for (const by of ["week", "month"]) await database.collection("ranks").createIndex({ [`${by}Key`]: 1, [`${by}.points`]: -1 }).catch((e) => console.error("[arkmaester] ranks index:", e.message));
  await database.collection("groups").createIndex({ code: 1 }, { unique: true }).catch((e) => console.error("[arkmaester] groups index:", e.message));
  await database.collection("groups").createIndex({ members: 1 }).catch(() => {});
  await database.collection("push_subs").createIndex({ userId: 1 }).catch(() => {});
  await database.collection("resets").createIndex({ expireAt: 1 }, { expireAfterSeconds: 0 }).catch((e) => console.error("[arkmaester] resets index:", e.message));
  await database.collection("ratelimits").createIndex({ expireAt: 1 }, { expireAfterSeconds: 0 }).catch((e) => console.error("[arkmaester] ratelimits index:", e.message));
  db = database;
  console.log(`MongoDB connected (database: ${db.databaseName})`);
  return db;
}

export function getDb() {
  if (!db) throw new Error("Database not connected. Call connectDb() first.");
  return db;
}

export async function closeDb() {
  if (client) {
    await client.close();
    client = undefined;
    db = undefined;
  }
}
