// Creating elements and drawing the screen. textContent keeps typed text safe.
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}
const $ = id => document.getElementById(id);
const button = (text, action, className = "") => el("button", { type: "button", textContent: text, onclick: action, className });
const box = $("box");
let group = "All";

function openBox(title, ...content) {
  box.replaceChildren(el("h2", { textContent: title }), ...content,
    el("div", { className: "bar" }, button("Close", () => box.close(), "light")));
  if (!box.open) box.showModal();
}

const avatar = c => c.photo
  ? el("img", { className: "avatar", src: c.photo, alt: "" })
  : el("span", { className: "avatar", textContent: ((c.firstName[0] || "") + (c.lastName[0] || "")).toUpperCase() });

// Search ranking: name starts with > name contains > other fields
function search(list, query) {
  const q = query.trim().toLowerCase();
  if (!q) return list;
  const digits = /^[\d\s+()-]+$/.test(q) ? normalisePhone(q) : "";
  const has = value => String(value).toLowerCase().includes(q);
  const score = c => {
    if ([c.firstName, c.lastName, fullName(c), c.nickname].some(n => n.toLowerCase().startsWith(q))) return 100;
    if (has(fullName(c)) || has(c.nickname)) return 80;
    if (digits && c.phones.some(p => normalisePhone(p.number).includes(digits))) return 70;
    if (c.emails.some(e => has(e.address))) return 60;
    if (has(c.company)) return 50;
    if (c.tags.some(has)) return 40;
    if (has(c.notes)) return 20;
    return 0;
  };
  return list.map(c => ({ c, s: score(c) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s).map(x => x.c);
}

function row(c) {
  const star = button(c.favourite ? "★" : "☆", event => {
    event.stopPropagation();
    c.favourite = !c.favourite;
    save(); render();
  }, "star");
  star.ariaLabel = "Toggle favourite";
  const info = el("div", { className: "info" },
    el("strong", { textContent: fullName(c) }),
    el("div", { textContent: c.phones[0]?.number || c.emails[0]?.address || "" }),
    el("div", {}, ...c.tags.map(t => el("span", { className: "tag", textContent: t }))));
  const node = el("div", { className: "row", tabIndex: 0, onclick: () => showDetail(c) }, avatar(c), info, star);
  node.onkeydown = e => { if (e.key === "Enter" && e.target === node) showDetail(c); };
  return node;
}

function render() {
  const sortKey = $("sort").value === "last" ? "lastName" : "firstName";
  const query = $("search").value;
  let shown = [...contacts].sort((a, b) => (a[sortKey] || a.firstName).localeCompare(b[sortKey] || b.firstName));
  if (group === "Favourites") shown = shown.filter(c => c.favourite);
  else if (group !== "All") shown = shown.filter(c => c.tags.includes(group));
  shown = search(shown, query);

  $("count").textContent = `Showing ${shown.length} of ${contacts.length} contacts`;
  $("groups").replaceChildren(...["All", "Favourites", ...tags].map(name => {
    const total = contacts.filter(c => name === "All" || (name === "Favourites" ? c.favourite : c.tags.includes(name))).length;
    return button(`${name} (${total})`, () => { group = name; render(); }, name === group ? "light active" : "light");
  }));

  const list = $("list");
  list.replaceChildren();
  const letters = {};
  if (!contacts.length) {
    list.append(el("p", { textContent: "No contacts yet. Add your first contact!" }),
      el("div", { className: "bar" }, button("Add your first contact", () => showForm()), button("Load sample contacts", loadSamples, "light")));
  } else if (!shown.length) {
    list.append(el("p", { textContent: "No matching contacts." }));
  }
  // Favourites are pinned on top when not searching
  const pinned = !query && group === "All" ? shown.filter(c => c.favourite) : [];
  if (pinned.length) list.append(el("h3", { textContent: "★ Favourites" }), ...pinned.map(row), el("h3", { textContent: "Contacts" }));
  shown.forEach(c => {
    const node = row(c);
    const letter = (c[sortKey] || c.firstName)[0].toUpperCase();
    letters[letter] ||= node;
    list.append(node);
  });
  $("az").replaceChildren(...Object.keys(letters).sort().map(letter =>
    button(letter, () => letters[letter].scrollIntoView({ behavior: "smooth" }), "light")));
}

function copy(text) {
  navigator.clipboard.writeText(text).then(() => alert("Copied: " + text), () => alert("Copy failed."));
}

function showDetail(c) {
  const link = (text, href) => el("a", { className: "action", textContent: text, href, target: href.startsWith("http") ? "_blank" : "" });
  const phones = c.phones.map(p => {
    const d = normalisePhone(p.number);
    const items = [el("span", { textContent: `${p.type}: ${p.number}` }), link("Call", "tel:" + p.number.replace(/\s/g, "")), button("Copy", () => copy(p.number), "light")];
    if (/^[6-9]\d{9}$/.test(d)) items.push(link("WhatsApp", "https://wa.me/91" + d));
    return el("div", { className: "bar" }, ...items);
  });
  const emails = c.emails.map(e => el("div", { className: "bar" },
    el("span", { textContent: `${e.type}: ${e.address}` }), link("Email", "mailto:" + e.address), button("Copy", () => copy(e.address), "light")));
  const extra = [["Nickname", c.nickname], ["Company", c.company], ["Job title", c.title], ["Address", c.address],
    ["Birthday", c.birthday], ["Tags", c.tags.join(", ")], ["Notes", c.notes]]
    .filter(([, value]) => value).map(([label, value]) => el("p", { textContent: `${label}: ${value}` }));
  openBox(fullName(c), avatar(c), ...phones, ...emails, ...extra, el("div", { className: "bar" },
    button("Edit", () => showForm(c)),
    button("Delete", () => {
      if (!confirm(`Delete ${fullName(c)}?`)) return;
      contacts = contacts.filter(x => x.id !== c.id);
      save(); box.close(); render();
    }, "danger")));
}

// One row of the phone or email list
function pair(kind, type = "", value = "") {
  const types = kind === "phone" ? ["mobile", "home", "work"] : ["personal", "work", "other"];
  const select = el("select", { ariaLabel: kind + " type" }, ...types.map(t => el("option", { textContent: t })));
  select.value = type || types[0];
  const input = el("input", { value, placeholder: kind === "phone" ? "98400 12345" : "name@example.com", ariaLabel: kind });
  const node = el("div", { className: "pair " + kind }, select, input);
  node.append(button("Remove", () => node.remove(), "light"));
  return node;
}

function showForm(c = makeContact({})) {
  const fields = {};
  const labels = { firstName: "First name *", lastName: "Last name", nickname: "Nickname", company: "Company", title: "Job title",
    address: "Address", birthday: "Birthday", tags: "Tags (separate with commas)", notes: "Notes" };
  const form = el("form", { noValidate: true });
  for (const [key, label] of Object.entries(labels)) {
    fields[key] = el(key === "notes" ? "textarea" : "input", { name: key });
    if (key === "birthday") fields[key].type = "date";
    fields[key].value = key === "tags" ? c.tags.join(", ") : c[key];
    form.append(el("label", {}, label, fields[key]));
  }
  const phones = el("div", {}, ...(c.phones.length ? c.phones : [{}]).map(p => pair("phone", p.type, p.number)));
  const emails = el("div", {}, ...(c.emails.length ? c.emails : [{}]).map(e => pair("email", e.type, e.address)));
  const photo = el("input", { type: "file", accept: "image/*" });
  const errorBox = el("div", { className: "error", role: "alert" });
  let picture = c.photo;
  photo.onchange = () => {
    const file = photo.files[0];
    if (!file) return;
    if (file.size > 200000) { errorBox.textContent = "Photo must be under 200 KB."; photo.value = ""; return; }
    const reader = new FileReader();
    reader.onload = () => picture = reader.result;
    reader.readAsDataURL(file);
  };
  form.append(el("h3", { textContent: "Phones" }), phones, button("+ Phone", () => phones.append(pair("phone")), "light"),
    el("h3", { textContent: "Emails" }), emails, button("+ Email", () => emails.append(pair("email")), "light"),
    el("label", {}, "Photo", photo), errorBox, el("button", { textContent: "Save Contact" }));
  form.onsubmit = event => {
    event.preventDefault();
    const data = { id: c.id, favourite: c.favourite, photo: picture };
    for (const key in fields) data[key] = fields[key].value;
    data.tags = fields.tags.value.split(",").map(t => t.trim()).filter(Boolean);
    const read = (holder, key) => [...holder.children].map(n => ({ type: n.querySelector("select").value, [key]: n.querySelector("input").value.trim() }));
    data.phones = read(phones, "number");
    data.emails = read(emails, "address");
    const contact = makeContact(data);
    const errors = validate(contact);
    if (errors.length) { errorBox.textContent = errors.join(" "); return; }
    const index = contacts.findIndex(x => x.id === contact.id);
    if (index < 0) contacts.push(contact); else contacts[index] = contact;
    tags = [...new Set([...tags, ...contact.tags])];
    save(); box.close(); render();
  };
  openBox(c.firstName ? "Edit Contact" : "New Contact", form);
}
