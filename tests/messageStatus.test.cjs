const assert = require("node:assert/strict");
const test = require("node:test");
const { messageStatus } = require("../.expo/message-status-test-build/messageStatusCore.js");

test("a sign-up still open shows its deadline", () => {
  assert.deepEqual(messageStatus({ status: "PendingReg", extraInfo: "22.05.2026 09:00" }), {
    label: "Ilmoittaudu viim. 22.5. klo 9.00",
    tone: "action",
  });
});

test("a sign-up with no readable deadline is just open", () => {
  assert.equal(messageStatus({ status: "PendingReg", extraInfo: "" }).label, "Ilmoittautuminen auki");
});

test("Wilma's sign-up and attendance statuses are in Finnish", () => {
  assert.equal(messageStatus({ status: "Applied" }).label, "Ilmoittauduttu");
  assert.equal(messageStatus({ status: "Dismissed" }).label, "Ohitettu");
  assert.equal(messageStatus({ status: "present" }).label, "Osallistuu");
  assert.equal(messageStatus({ status: "absent" }).label, "Ei osallistu");
  assert.equal(messageStatus({ status: "unknown" }).label, "Ei vastattu");
  assert.equal(messageStatus({ status: "APPLIED" }).label, "Ilmoittauduttu");
});

test("an unknown status or none shows nothing", () => {
  assert.equal(messageStatus({ status: "SomethingNew" }), null);
  assert.equal(messageStatus(null), null);
});
