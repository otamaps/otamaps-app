const assert = require("node:assert/strict");
const test = require("node:test");
const {
  notificationTarget,
} = require("../.expo/notification-target-test-build/notificationTarget.js");

test("one new message opens that message", () => {
  assert.deepEqual(notificationTarget({ kind: "wilma-message", messageId: 7 }), {
    pathname: "/wilma/message",
    params: { id: "7" },
  });
});

test("a message without a usable ID opens the inbox", () => {
  for (const messageId of [undefined, 0, -1, "../me"]) {
    assert.deepEqual(notificationTarget({ kind: "wilma-message", messageId }), {
      pathname: "/wilma/messages",
    });
  }
});

test("several messages open the inbox, and a refused password the login", () => {
  assert.equal(notificationTarget({ kind: "wilma-messages" }).pathname, "/wilma/messages");
  assert.equal(notificationTarget({ kind: "wilma-password" }).pathname, "/home");
});

test("a lunch notification opens the menu at its week", () => {
  assert.deepEqual(notificationTarget({ kind: "lunch-menu", date: "2027-01-11" }), {
    pathname: "/me/lunch",
    params: { date: "2027-01-11" },
  });
  assert.deepEqual(notificationTarget({ kind: "lunch-menu" }), { pathname: "/me/lunch", params: {} });
});

test("anything else only opens the app", () => {
  for (const data of [null, undefined, "x", {}, { kind: "later-version" }]) {
    assert.equal(notificationTarget(data), null);
  }
});
