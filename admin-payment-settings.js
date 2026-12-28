(() => {
  const auth = firebase.auth();
  const nav = document.querySelector(".tabs");
  if (!nav || document.querySelector('[data-tab="payment-settings"]')) return;
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.tab = "payment-settings";
  button.textContent = "Payment settings";
  nav.appendChild(button);

  let active = false;
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  async function load(user) {
    const token = await user.getIdToken();
    const response = await fetch("/api/admin/payment-settings", {headers:{Authorization:"Bearer " + token}});
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Unable to load payment settings.");
    return data.settings;
  }
  async function render(user) {
    const view = document.querySelector("#view");
    const title = document.querySelector("#title");
    title.innerHTML = "Payment <em>details.</em>";
    view.innerHTML = '<div class="card empty">Loading payment settings…</div>';
    try {
      const settings = await load(user);
      view.innerHTML = '<div class="card"><h2>Customer bank-transfer destination</h2><p class="muted">These details appear at checkout. Only the master admin can save changes.</p><form id="paymentSettingsForm" style="display:grid"><label>Bank / payment provider</label><input name="bankName" maxlength="60" required value="' + esc(settings.bankName) + '"><label>Account number</label><input name="accountNumber" inputmode="numeric" maxlength="20" required value="' + esc(settings.accountNumber) + '"><label>Account name</label><input name="accountName" maxlength="100" required value="' + esc(settings.accountName) + '"><label>Currency</label><input name="currency" maxlength="3" required value="' + esc(settings.currency) + '"><button class="dark" type="submit">Save payment details</button></form></div>';
      document.querySelector("#paymentSettingsForm").addEventListener("submit", async event => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const body = Object.fromEntries(form.entries());
        const token = await user.getIdToken();
        const response = await fetch("/api/admin/payment-settings", {method:"PATCH",headers:{"Content-Type":"application/json",Authorization:"Bearer " + token},body:JSON.stringify(body)});
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not save payment details.");
        const message = document.querySelector("#message");
        message.textContent = "Payment details saved.";
        message.classList.remove("hidden");
      });
    } catch (error) {
      view.innerHTML = '<div class="card empty">' + esc(error.message) + '</div>';
    }
  }
  nav.addEventListener("click", event => {
    if (event.target !== button) return;
    event.stopPropagation();
    active = true;
    nav.querySelectorAll("[data-tab]").forEach(item => item.classList.toggle("on", item === button));
    render(auth.currentUser);
  });
  document.addEventListener("click", event => {
    if (event.target.closest("[data-tab]") && event.target !== button) active = false;
  });
})();
