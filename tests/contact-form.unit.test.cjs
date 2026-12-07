const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const {
  CONTACT_MESSAGES,
  createContactFormController,
  initContactForm,
} = require("../contact-form.js");

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
}

function createFixture({ valid = true } = {}) {
  const email = { value: "reader@example.com", disabled: false };
  const message = { value: "请分析下一期 NVDA 财报。", disabled: false };
  const status = { textContent: "", dataset: {} };
  const button = { disabled: false, textContent: "发送" };
  const attributes = new Map();
  const listeners = new Map();
  let reportValidityCalls = 0;
  let resetCalls = 0;

  const form = {
    action: "https://formspree.io/f/xwpbgzna",
    method: "post",
    elements: { email, message },
    checkValidity: () => valid,
    reportValidity: () => {
      reportValidityCalls += 1;
      return valid;
    },
    reset: () => {
      resetCalls += 1;
      email.value = "";
      message.value = "";
    },
    querySelector: (selector) => {
      if (selector === 'button[type="submit"]') return button;
      if (selector === "[data-contact-status]") return status;
      return null;
    },
    addEventListener: (type, listener) => {
      const current = listeners.get(type) || [];
      listeners.set(type, [...current, listener]);
    },
    setAttribute: (name, value) => attributes.set(name, String(value)),
    getAttribute: (name) => attributes.get(name) ?? null,
  };

  return {
    form,
    email,
    message,
    status,
    button,
    listeners,
    get reportValidityCalls() { return reportValidityCalls; },
    get resetCalls() { return resetCalls; },
  };
}

function submitEvent() {
  let prevented = false;
  return {
    preventDefault: () => { prevented = true; },
    get prevented() { return prevented; },
  };
}

function fakeFormData(form) {
  return new Map([
    ["email", form.elements.email.value],
    ["message", form.elements.message.value],
  ]);
}

test("invalid input uses native validation and makes no request", async () => {
  const fixture = createFixture({ valid: false });
  let requests = 0;
  const controller = createContactFormController({
    form: fixture.form,
    fetchImpl: async () => { requests += 1; },
    createFormData: fakeFormData,
  });
  const event = submitEvent();

  await controller.submit(event);

  assert.equal(event.prevented, true);
  assert.equal(fixture.reportValidityCalls, 1);
  assert.equal(requests, 0);
  assert.equal(fixture.button.disabled, false);
});

test("successful submission sends FormData, prevents duplicates, and resets", async () => {
  const fixture = createFixture();
  const gate = deferred();
  const requests = [];
  const controller = createContactFormController({
    form: fixture.form,
    fetchImpl: (url, options) => {
      requests.push({ url, options });
      return gate.promise;
    },
    createFormData: fakeFormData,
  });

  const first = controller.submit(submitEvent());
  const second = controller.submit(submitEvent());
  await Promise.resolve();

  assert.equal(requests.length, 1);
  assert.equal(fixture.button.disabled, true);
  assert.equal(fixture.email.disabled, true);
  assert.equal(fixture.message.disabled, true);
  assert.equal(fixture.button.textContent, CONTACT_MESSAGES.sendingButton);
  assert.equal(fixture.form.getAttribute("aria-busy"), "true");
  assert.equal(requests[0].url, fixture.form.action);
  assert.equal(requests[0].options.method, "POST");
  assert.deepEqual(requests[0].options.headers, { Accept: "application/json" });
  assert.equal(requests[0].options.body.get("email"), "reader@example.com");
  assert.equal(requests[0].options.body.get("message"), "请分析下一期 NVDA 财报。");
  assert.equal(Object.hasOwn(requests[0].options.headers, "Content-Type"), false);

  gate.resolve({ ok: true });
  await Promise.all([first, second]);

  assert.equal(fixture.resetCalls, 1);
  assert.equal(fixture.status.textContent, CONTACT_MESSAGES.success);
  assert.equal(fixture.status.dataset.state, "success");
  assert.equal(fixture.email.value, "");
  assert.equal(fixture.message.value, "");
  assert.equal(fixture.button.disabled, false);
  assert.equal(fixture.email.disabled, false);
  assert.equal(fixture.message.disabled, false);
  assert.equal(fixture.button.textContent, "发送");
  assert.equal(fixture.form.getAttribute("aria-busy"), "false");
});

for (const [name, fetchImpl] of [
  ["HTTP failure", async () => ({ ok: false, status: 500 })],
  ["network failure", async () => { throw new Error("private provider detail"); }],
]) {
  test(`${name} shows a generic message and preserves user input`, async () => {
    const fixture = createFixture();
    const controller = createContactFormController({
      form: fixture.form,
      fetchImpl,
      createFormData: fakeFormData,
    });

    await controller.submit(submitEvent());

    assert.equal(fixture.status.textContent, CONTACT_MESSAGES.failure);
    assert.equal(fixture.status.textContent.includes("private provider detail"), false);
    assert.equal(fixture.status.dataset.state, "error");
    assert.equal(fixture.email.value, "reader@example.com");
    assert.equal(fixture.message.value, "请分析下一期 NVDA 财报。");
    assert.equal(fixture.resetCalls, 0);
    assert.equal(fixture.button.disabled, false);
    assert.equal(fixture.button.textContent, "发送");
    assert.equal(fixture.form.getAttribute("aria-busy"), "false");
  });
}

test("initContactForm safely returns null when the page has no contact form", () => {
  const controller = initContactForm({
    root: { querySelector: () => null },
    fetchImpl: async () => ({ ok: true }),
    createFormData: fakeFormData,
  });

  assert.equal(controller, null);
});

test("initContactForm wires the submit listener without using global fetch", async () => {
  const fixture = createFixture();
  let requests = 0;
  const controller = initContactForm({
    root: { querySelector: (selector) => selector === "#contact-form" ? fixture.form : null },
    fetchImpl: async () => {
      requests += 1;
      return { ok: true };
    },
    createFormData: fakeFormData,
  });

  assert.ok(controller);
  assert.equal(fixture.listeners.get("submit").length, 1);
  assert.equal(typeof fixture.listeners.get("submit")[0], "function");
  await fixture.listeners.get("submit")[0](submitEvent());
  assert.equal(requests, 1);
});

test("controller rejects incomplete dependencies", async (context) => {
  const fixture = createFixture();
  const validDependencies = {
    form: fixture.form,
    fetchImpl: async () => ({ ok: true }),
    createFormData: fakeFormData,
  };
  const cases = [
    ["form", { ...validDependencies, form: null }],
    ["submit button", { ...validDependencies, form: { ...fixture.form, querySelector: () => null } }],
    ["fetch", { ...validDependencies, fetchImpl: null }],
    ["FormData factory", { ...validDependencies, createFormData: null }],
  ];

  for (const [name, dependencies] of cases) {
    await context.test(name, () => {
      assert.equal(createContactFormController(dependencies), null);
    });
  }
});

test("empty form method safely falls back to POST", async () => {
  const fixture = createFixture();
  fixture.form.method = "";
  let requestOptions;
  const controller = createContactFormController({
    form: fixture.form,
    fetchImpl: async (_url, options) => {
      requestOptions = options;
      return { ok: true };
    },
    createFormData: fakeFormData,
  });

  await controller.submit(submitEvent());
  assert.equal(requestOptions.method, "POST");
});

test("default initialization is safe without a browser document", () => {
  assert.equal(initContactForm(), null);
});

test("browser script exposes the controller without CommonJS", () => {
  const source = fs.readFileSync(path.resolve(__dirname, "..", "contact-form.js"), "utf8");
  const sandbox = {};
  sandbox.globalThis = sandbox;
  vm.runInNewContext(source, sandbox, { filename: "contact-form.browser.js" });

  assert.equal(typeof sandbox.LemonContactForm.initContactForm, "function");
  assert.equal(Object.isFrozen(sandbox.LemonContactForm), true);
});

test("initializing the same form twice registers only one listener", () => {
  const fixture = createFixture();
  const options = {
    root: { querySelector: (selector) => selector === "#contact-form" ? fixture.form : null },
    fetchImpl: async () => ({ ok: true }),
    createFormData: fakeFormData,
  };

  const first = initContactForm(options);
  const second = initContactForm(options);

  assert.strictEqual(second, first);
  assert.equal(fixture.listeners.get("submit").length, 1);
});

test("a timed-out request aborts and restores the complete form", async () => {
  const fixture = createFixture();
  let fireTimeout;
  let clearedTimer = false;
  const controller = createContactFormController({
    form: fixture.form,
    fetchImpl: (_url, options) => new Promise((_resolve, reject) => {
      options.signal.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
    }),
    createFormData: fakeFormData,
    setTimer: (callback) => {
      fireTimeout = callback;
      return 7;
    },
    clearTimer: (timer) => {
      assert.equal(timer, 7);
      clearedTimer = true;
    },
    timeoutMs: 10000,
  });

  const submission = controller.submit(submitEvent());
  assert.equal(fixture.email.disabled, true);
  assert.equal(fixture.message.disabled, true);
  fireTimeout();
  await submission;

  assert.equal(clearedTimer, true);
  assert.equal(fixture.status.textContent, CONTACT_MESSAGES.failure);
  assert.equal(fixture.email.disabled, false);
  assert.equal(fixture.message.disabled, false);
  assert.equal(fixture.button.disabled, false);
});

test("uses English status messages and restores translated submit label when LemonI18n is in English mode", async () => {
  const fixture = createFixture();
  fixture.button.textContent = "Send Message";
  fixture.button.dataset = { i18n: "Send Message", i18nZh: "发送留言" };
  let english = true;
  const previousI18n = globalThis.LemonI18n;
  globalThis.LemonI18n = { isEn: () => english };
  try {
    const gate = deferred();
    const controller = createContactFormController({
      form: fixture.form,
      fetchImpl: () => gate.promise,
      createFormData: fakeFormData,
    });
    const pending = controller.submit(submitEvent());
    assert.equal(fixture.button.textContent, "Sending…");
    assert.match(fixture.status.textContent, /Sending your message/);
    gate.resolve({ ok: true });
    await pending;
    assert.match(fixture.status.textContent, /Message sent/);
    assert.equal(fixture.button.textContent, "Send Message");

    english = false;
    const second = controller.submit(submitEvent());
    await second;
    assert.equal(fixture.button.textContent, "发送留言");
  } finally {
    if (previousI18n === undefined) delete globalThis.LemonI18n;
    else globalThis.LemonI18n = previousI18n;
  }
});
