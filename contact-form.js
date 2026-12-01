(function exposeContactForm(root, factory) {
  "use strict";

  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.LemonContactForm = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function contactFormFactory() {
  "use strict";

  const CONTACT_MESSAGES = Object.freeze({
    sendingButton: "发送中…",
    sendingStatus: "正在安全发送留言…",
    success: "留言已发送，谢谢！我会通过邮件查看。",
    failure: "暂时无法发送，请稍后再试或直接发送邮件。",
  });
  const initializedForms = new WeakMap();
  const DEFAULT_TIMEOUT_MS = 10000;

  function createContactFormController({
    form,
    fetchImpl,
    createFormData,
    setTimer = setTimeout,
    clearTimer = clearTimeout,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    createAbortController = () => new AbortController(),
  }) {
    const button = form?.querySelector('button[type="submit"]');
    const status = form?.querySelector("[data-contact-status]");
    if (!form || !button || !status || typeof fetchImpl !== "function" || typeof createFormData !== "function") return null;

    const controls = [form.elements?.email, form.elements?.message].filter(Boolean);
    const idleButtonText = button.textContent;
    let isSubmitting = false;

    function setStatus(message, state) {
      status.textContent = message;
      status.dataset.state = state;
    }

    function setPending(pending) {
      button.disabled = pending;
      button.textContent = pending ? CONTACT_MESSAGES.sendingButton : idleButtonText;
      for (const control of controls) control.disabled = pending;
      form.setAttribute("aria-busy", String(pending));
    }

    async function submit(event) {
      event.preventDefault();
      if (isSubmitting) return;
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }

      isSubmitting = true;
      setStatus(CONTACT_MESSAGES.sendingStatus, "pending");
      let timeoutId = null;

      try {
        const body = createFormData(form);
        const abortController = createAbortController();
        setPending(true);
        timeoutId = setTimer(() => abortController.abort(), timeoutMs);
        const response = await fetchImpl(form.action, {
          method: "POST",
          body,
          headers: { Accept: "application/json" },
          signal: abortController.signal,
        });
        if (!response.ok) throw new Error("Contact request failed");
        form.reset();
        setStatus(CONTACT_MESSAGES.success, "success");
      } catch (_error) {
        setStatus(CONTACT_MESSAGES.failure, "error");
      } finally {
        if (timeoutId !== null) clearTimer(timeoutId);
        isSubmitting = false;
        setPending(false);
      }
    }

    return Object.freeze({ submit });
  }

  function initContactForm({ root, fetchImpl, createFormData } = {}) {
    const pageRoot = root || (typeof document !== "undefined" ? document : null);
    const form = pageRoot?.querySelector("#contact-form");
    if (!form) return null;
    if (initializedForms.has(form)) return initializedForms.get(form);

    const request = fetchImpl || (typeof fetch === "function" ? fetch.bind(globalThis) : null);
    const makeFormData = createFormData || ((target) => new FormData(target));
    const controller = createContactFormController({ form, fetchImpl: request, createFormData: makeFormData });
    if (!controller) return null;
    form.addEventListener("submit", controller.submit);
    initializedForms.set(form, controller);
    return controller;
  }

  return Object.freeze({ CONTACT_MESSAGES, createContactFormController, initContactForm });
});
