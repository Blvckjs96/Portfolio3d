const $ = (id) => document.getElementById(id);
const STATUSES = ["new", "approved", "replied", "archived"];
let secret = sessionStorage.getItem("admin_secret") || "";

async function api(path, opts = {}) {
  const res = await fetch(path, { ...opts, headers: { authorization: "Bearer " + secret, "content-type": "application/json" } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Request failed (" + res.status + ")");
  return data;
}
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  kids.forEach((k) => n.append(k));
  return n;
};

async function load() {
  $("err").textContent = "";
  try {
    const { leads } = await api("/api/admin/leads");
    sessionStorage.setItem("admin_secret", secret);
    render(leads);
  } catch (e) {
    sessionStorage.removeItem("admin_secret");
    $("list").replaceChildren();
    $("err").textContent = e.message;
  }
}

function render(leads) {
  if (!leads.length) { $("list").replaceChildren(el("p", { className: "muted", textContent: "No leads yet." })); return; }
  $("list").replaceChildren(...leads.map((l) => {
    const actions = el("div", { className: "actions" });
    STATUSES.filter((s) => s !== l.status).forEach((s) => {
      actions.append(el("button", {
        className: s === "approved" ? "approve" : "", textContent: "Mark " + s,
        onclick: async () => { try { await api("/api/admin/leads/" + l.id, { method: "PATCH", body: JSON.stringify({ status: s }) }); load(); } catch (e) { $("err").textContent = e.message; } },
      }));
    });
    return el("article", { className: "lead" },
      el("header", {},
        el("strong", { textContent: l.name }),
        el("span", { className: "tag " + l.status, textContent: l.status }),
      ),
      el("div", { className: "muted mono", textContent: [l.email, l.company, l.lead_type, l.created_at, "notify: " + l.notify_status].filter(Boolean).join(" · ") }),
      el("p", { textContent: l.message }),
      l.ai_draft ? el("p", { className: "muted", textContent: "AI draft (not sent): " + l.ai_draft }) : "",
      actions,
    );
  }));
}

$("login").addEventListener("submit", (e) => { e.preventDefault(); secret = $("secret").value; load(); });
if (secret) load();
