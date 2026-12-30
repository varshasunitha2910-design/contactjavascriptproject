// Tags, duplicates, import and export
function showTags() {
  const input = el("input", { placeholder: "New tag name", ariaLabel: "New tag name" });
  const done = () => { save(); render(); showTags(); };
  const change = (oldName, newName) => {
    tags = [...new Set(tags.map(t => t === oldName ? newName : t))].filter(Boolean);
    contacts.forEach(c => c.tags = [...new Set(c.tags.map(t => t === oldName ? newName : t))].filter(Boolean));
    if (group === oldName) group = "All";
    done();
  };
  openBox("Manage Tags",
    el("div", { className: "bar" }, input, button("Create", () => {
      const name = input.value.trim();
      if (name && !tags.includes(name)) tags.push(name);
      done();
    })),
    ...tags.map(t => el("div", { className: "bar" }, el("span", { textContent: t }),
      button("Rename", () => { const name = prompt("New name", t)?.trim(); if (name) change(t, name); }, "light"),
      button("Delete", () => { if (confirm(`Delete tag ${t}?`)) change(t, ""); }, "danger"))));
}

// Number of letter changes needed to turn one name into another
function distance(a, b) {
  let prev = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(prev[j] + 1, next[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = next;
  }
  return prev[b.length];
}

function isDuplicate(a, b) {
  const numbers = a.phones.map(p => normalisePhone(p.number));
  const x = fullName(a).toLowerCase(), y = fullName(b).toLowerCase();
  return b.phones.some(p => numbers.includes(normalisePhone(p.number))) || x === y || (x.length > 4 && distance(x, y) <= 2);
}

function mergeContacts(a, b) {
  const union = (x, y, key) => [...new Map([...y, ...x].map(item => [key(item), item])).values()];
  const merged = { ...a };
  for (const k in b) if (!merged[k]) merged[k] = b[k];
  // keep both values when single fields differ, so nothing is lost
  const lost = ["firstName", "lastName", "nickname", "company", "title", "address", "birthday"]
    .filter(k => b[k] && a[k] && a[k] !== b[k]).map(k => `Also ${k}: ${b[k]}`);
  merged.phones = union(a.phones, b.phones, p => normalisePhone(p.number));
  merged.emails = union(a.emails, b.emails, e => e.address.toLowerCase());
  merged.tags = [...new Set([...a.tags, ...b.tags])];
  merged.notes = [...new Set([a.notes, b.notes, ...lost].filter(Boolean))].join("\n");
  merged.favourite = a.favourite || b.favourite;
  return merged;
}

const describe = c => [fullName(c), ...c.phones.map(p => p.number), ...c.emails.map(e => e.address), c.company, c.tags.join(", ")].filter(Boolean).join("\n");

function showDuplicates() {
  const pairs = [];
  contacts.forEach((a, i) => contacts.slice(i + 1).forEach(b => { if (isDuplicate(a, b)) pairs.push([a, b]); }));
  openBox("Possible Duplicates", ...(pairs.length ? pairs.map(([a, b]) => el("div", {},
    el("table", {}, el("tr", {}, ...[a, b].map(c => el("td", { textContent: describe(c), style: "white-space:pre-line;width:50%" })))),
    button("Merge these two", () => {
      contacts = contacts.filter(c => c.id !== b.id).map(c => c.id === a.id ? mergeContacts(a, b) : c);
      save(); render(); showDuplicates();
    }))) : [el("p", { textContent: "No duplicates found." })]));
}

const FIELDS = ["firstName", "lastName", "phone", "email", "company", "title", "address", "birthday", "tags", "notes"];
const csvCell = value => {
  let text = String(value);
  if (/^[=@\-]|^\+(?![\d\s]+$)/.test(text)) text = "'" + text; // stops spreadsheet formulas
  return `"${text.replace(/"/g, '""')}"`;
};
function toCSV(list) {
  const rows = list.map(c => FIELDS.map(f => csvCell(
    f === "phone" ? c.phones.map(p => p.number).join(";") :
    f === "email" ? c.emails.map(e => e.address).join(";") :
    f === "tags" ? c.tags.join(";") : c[f])).join(","));
  return [FIELDS.join(","), ...rows].join("\r\n");
}

function parseCSV(text) {
  const rows = [[""]];
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i], row = rows[rows.length - 1];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { row[row.length - 1] += '"'; i++; }
      else if (ch === '"') quoted = false;
      else row[row.length - 1] += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") row.push("");
    else if (ch === "\n") rows.push([""]);
    else if (ch !== "\r") row[row.length - 1] += ch;
  }
  return rows.filter(r => r.some(cell => cell.trim()));
}

const vEscape = t => String(t).replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1");
const vUnescape = t => t.replace(/\\(.)/g, (m, ch) => ch === "n" ? "\n" : ch);
function toVCard(list) {
  return list.map(c => ["BEGIN:VCARD", "VERSION:3.0",
    `N:${vEscape(c.lastName)};${vEscape(c.firstName)};;;`, `FN:${vEscape(fullName(c))}`,
    ...c.phones.map(p => `TEL;TYPE=${p.type}:${p.number}`),
    ...c.emails.map(e => `EMAIL;TYPE=${e.type}:${e.address}`),
    c.company && `ORG:${vEscape(c.company)}`, c.title && `TITLE:${vEscape(c.title)}`,
    c.address && `ADR:;;${vEscape(c.address)};;;;`, c.birthday && `BDAY:${c.birthday}`,
    c.notes && `NOTE:${vEscape(c.notes)}`, "END:VCARD"].filter(Boolean).join("\r\n")).join("\r\n");
}
function parseVCard(text) {
  return text.replace(/\r?\n[ \t]/g, "").split(/BEGIN:VCARD/i).slice(1).map(card => {
    const data = { phones: [], emails: [] };
    card.split(/\r?\n/).forEach(line => {
      const at = line.indexOf(":");
      if (at < 0) return;
      const key = line.slice(0, at).split(";")[0].replace(/^.*\./, "").toUpperCase();
      const value = line.slice(at + 1);
      const parts = value.split(/(?<!\\);/).map(vUnescape);
      if (key === "N") [data.lastName, data.firstName] = parts;
      if (key === "FN") data.fn = vUnescape(value);
      if (key === "TEL") data.phones.push({ type: "mobile", number: value });
      if (key === "EMAIL") data.emails.push({ type: "personal", address: value });
      if (key === "ORG") data.company = parts[0];
      if (key === "TITLE") data.title = vUnescape(value);
      if (key === "ADR") data.address = parts.filter(Boolean).join(", ");
      if (key === "BDAY") data.birthday = value;
      if (key === "NOTE") data.notes = vUnescape(value);
    });
    data.firstName ||= data.fn;
    return makeContact(data);
  });
}

// Show every row with its errors before anything is imported
function preview(list, holder) {
  const skip = el("input", { type: "checkbox", checked: true });
  const seen = [...contacts];
  const checked = list.map(c => {
    const errors = validate(c);
    const duplicate = seen.some(x => isDuplicate(x, c));
    if (!errors.length) seen.push(c);
    return { c, errors, duplicate };
  });
  const table = el("table", {}, el("tr", {}, el("th", { textContent: "Contact" }), el("th", { textContent: "Status" })),
    ...checked.map(r => el("tr", {}, el("td", { textContent: fullName(r.c) }),
      el("td", { textContent: r.errors.join(" ") || (r.duplicate ? "Duplicate" : "OK") }))));
  holder.replaceChildren(el("div", { className: "scroll" }, table), el("label", {}, skip, " Skip duplicates"),
    button("Import valid rows", () => {
      const good = checked.filter(r => !r.errors.length && !(skip.checked && r.duplicate)).map(r => r.c);
      contacts.push(...good);
      tags = [...new Set([...tags, ...good.flatMap(c => c.tags)])];
      save(); render(); box.close(); alert(`${good.length} contact(s) imported.`);
    }));
}

// Let the user choose which CSV column goes into which field
function mapColumns(rows, holder) {
  const [head, ...body] = rows;
  const selects = FIELDS.map(field => {
    const s = el("select", {}, el("option", { value: "-1", textContent: "(none)" }),
      ...head.map((h, i) => el("option", { value: i, textContent: h })));
    s.value = head.findIndex(h => h.trim().toLowerCase() === field.toLowerCase());
    return s;
  });
  const result = el("div");
  const show = () => preview(body.map(r => {
    const get = f => (r[selects[FIELDS.indexOf(f)].value] || "").replace(/^'/, "").trim();
    const many = f => get(f).split(";").map(x => x.trim()).filter(Boolean);
    const data = Object.fromEntries(FIELDS.map(f => [f, get(f)]));
    data.phones = many("phone").map(number => ({ type: "mobile", number }));
    data.emails = many("email").map(address => ({ type: "personal", address }));
    data.tags = many("tags");
    return makeContact(data);
  }), result);
  holder.replaceChildren(...FIELDS.map((f, i) => el("div", { className: "bar" }, el("span", { textContent: f }), selects[i])),
    button("Preview", show), result);
}

function download(name, text, type) {
  const a = el("a", { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function restore(text) {
  try {
    const data = JSON.parse(text);
    if (data.version !== 1 || !Array.isArray(data.contacts)) throw new Error("Wrong version");
    const list = data.contacts.map(makeContact);
    if (!confirm("Replace all current contacts with this backup?")) return;
    contacts = list;
    tags = Array.isArray(data.tags) ? data.tags.map(String) : tags;
    save(); render(); box.close();
  } catch (error) {
    alert("This is not a valid backup file.");
  }
}

function showTransfer() {
  const holder = el("div");
  const file = el("input", { type: "file", accept: ".csv,.vcf,.json" });
  file.onchange = async () => {
    const chosen = file.files[0];
    if (!chosen) return;
    const text = (await chosen.text()).replace(/^\uFEFF/, "");
    const name = chosen.name.toLowerCase();
    if (name.endsWith(".json")) restore(text);
    else if (name.endsWith(".vcf")) preview(parseVCard(text), holder);
    else {
      const rows = parseCSV(text);
      if (rows.length < 2) holder.textContent = "The CSV file has no data rows."; else mapColumns(rows, holder);
    }
  };
  openBox("Import / Export",
    el("div", { className: "bar" },
      button("Export CSV", () => download("contacts.csv", toCSV(contacts), "text/csv")),
      button("Export vCard", () => download("contacts.vcf", toVCard(contacts), "text/vcard")),
      button("Backup / Export JSON", () => download("contacts-backup.json", JSON.stringify({ version: 1, contacts, tags }, null, 2), "application/json"))),
    el("label", {}, "Import CSV or vCard, or restore a JSON backup: ", file), holder);
}
