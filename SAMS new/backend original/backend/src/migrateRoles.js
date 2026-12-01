/**
 * One-time migration: converts prototype roles to the new role + department model
 * and makes sure the Departments collection exists.
 *
 *   npm run migrate:roles
 *
 * Safe to run more than once. Nothing is deleted.
 */
require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("./config/db");
const User = require("./models/User");
const Department = require("./models/Department");
const { DEPARTMENTS } = require("./config/departments");
const { LEGACY_ROLE_MAP } = require("./config/roles");

const run = async () => {
  await connectDB();

  // 1. Departments
  for (const d of DEPARTMENTS) {
    await Department.updateOne({ code: d.code }, { $setOnInsert: d }, { upsert: true });
  }
  console.log(`Departments ready: ${DEPARTMENTS.map((d) => d.code).join(", ")}`);

  // 2. Users with old roles
  let changed = 0;
  for (const [oldRole, next] of Object.entries(LEGACY_ROLE_MAP)) {
    const r = await User.updateMany({ role: oldRole }, { $set: { role: next.role, department: next.department } });
    if (r.modifiedCount) {
      console.log(`  ${oldRole.padEnd(19)} -> ${next.role}${next.department ? ` (${next.department})` : ""}: ${r.modifiedCount}`);
      changed += r.modifiedCount;
    }
  }

  // 3. Users created before the "active" field existed
  const act = await User.updateMany({ active: { $exists: false } }, { $set: { active: true } });

  console.log(`Done. Roles converted: ${changed}. Marked active: ${act.modifiedCount}.`);
  await mongoose.disconnect();
};

run().catch(async (err) => {
  console.error("Migration failed:", err.message);
  await mongoose.disconnect();
  process.exit(1);
});