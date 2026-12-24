const assert = require("node:assert/strict");
const test = require("node:test");
const {
  WILMA_NETWORK_ERROR_TEXT,
  isWilmaSessionExpired,
  wilmaErrorText,
  wilmaSendFailure,
} = require("../.expo/wilma-error-text-test-build/wilma/wilmaErrorText.js");

const FALLBACK = "Tiedotteiden lataaminen epäonnistui.";

function authError(message) {
  const error = new Error(message);
  error.name = "WilmaAuthenticationError";
  return error;
}

test("an expired session has no text, so the page sends the student to log in", () => {
  assert.equal(wilmaErrorText(authError("Wilma-istunto on vanhentunut"), FALLBACK), null);
  // The server's own message, which does not say UNAUTHENTICATED.
  assert.equal(wilmaErrorText(authError("Not logged in"), FALLBACK), null);
  assert.equal(isWilmaSessionExpired(authError("x")), true);
});

test("other errors are not taken for an expired session", () => {
  assert.equal(isWilmaSessionExpired(new Error("UNAUTHENTICATED")), false);
  assert.equal(isWilmaSessionExpired(null), false);
  assert.equal(isWilmaSessionExpired("WilmaAuthenticationError"), false);
});

test("React Native's offline error becomes the Finnish network sentence", () => {
  assert.equal(
    wilmaErrorText(new TypeError("Network request failed"), FALLBACK),
    WILMA_NETWORK_ERROR_TEXT,
  );
});

test("a timeout and a nested transport code count as network failures", () => {
  const timeout = Object.assign(new Error("Pyyntö aikakatkaistiin"), { code: "ETIMEDOUT" });
  assert.equal(wilmaErrorText(timeout, FALLBACK), WILMA_NETWORK_ERROR_TEXT);
  const nested = new Error("request failed", {
    cause: Object.assign(new Error("x"), { code: "ENOTFOUND" }),
  });
  assert.equal(wilmaErrorText(nested, FALLBACK), WILMA_NETWORK_ERROR_TEXT);
});

test("a server message in English is replaced by the page's own sentence", () => {
  assert.equal(wilmaErrorText(new Error("Internal server error"), FALLBACK), FALLBACK);
  assert.equal(wilmaErrorText(new Error("GraphQL-pyyntö epäonnistui (HTTP 500)"), FALLBACK), FALLBACK);
});

test("values that are not errors fall back too", () => {
  assert.equal(wilmaErrorText(undefined, FALLBACK), FALLBACK);
  assert.equal(wilmaErrorText({ message: 42 }, FALLBACK), FALLBACK);
  assert.equal(wilmaErrorText("Network request failed", FALLBACK), WILMA_NETWORK_ERROR_TEXT);
});

test("a send with no answer does not say it failed, and says where to look", () => {
  const timeout = Object.assign(new Error("Pyyntö aikakatkaistiin"), { code: "ETIMEDOUT" });
  for (const error of [
    timeout,
    new TypeError("Network request failed"),
    new Error("The network connection was lost."),
    new Error("Palvelin palautti virheellisen vastauksen (HTTP 502)"),
  ]) {
    const { title, message } = wilmaSendFailure(error);
    assert.equal(title, "Lähetystä ei voitu vahvistaa");
    assert.match(message, /Lähetetyt/);
  }
});

test("a send the server refused did fail, but Lähetetyt is still checked first", () => {
  // The second is Android's text for a dropped connection, which is not
  // recognised as one: the message may have gone.
  for (const text of ["Wilma message could not be sent", "Software caused connection abort"]) {
    const { title, message } = wilmaSendFailure(new Error(text));
    assert.equal(title, "Lähetys epäonnistui");
    assert.match(message, /Lähetetyt/);
  }
  assert.match(wilmaSendFailure(authError("Not authenticated")).message, /Kirjaudu uudelleen/);
});
