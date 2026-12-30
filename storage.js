// Saving and loading data with localStorage
const load = (key, fallback) => {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return Array.isArray(value) ? value : fallback;
  } catch (error) {
    return fallback;
  }
};
let contacts = load("cb:contacts", []);
let tags = load("cb:tags", ["Family", "Work", "College"]);

function save() {
  try {
    localStorage.setItem("cb:contacts", JSON.stringify(contacts));
    localStorage.setItem("cb:tags", JSON.stringify(tags));
  } catch (error) {
    alert("Your changes could not be saved in the browser.");
  }
}

// Phone helpers: keep only digits and remove +91 or 0 at the start
const normalisePhone = raw => String(raw).replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
// Indian mobile (starts 6-9) or landline with STD code (starts 0)
function isValidPhone(raw) {
  const text = String(raw).trim();
  if (!/^\+?[\d\s()-]+$/.test(text)) return false;
  const digits = text.replace(/\D/g, "");
  return /^[6-9]\d{9}$/.test(normalisePhone(text)) || /^0[1-5]\d{9}$/.test(digits);
}
const isValidEmail = text => /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(text);
const fullName = c => `${c.firstName} ${c.lastName}`.trim();
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// Builds a complete, safe contact object from partial data
function makeContact(data) {
  const text = key => String(data[key] || "").trim();
  const contact = { id: data.id || newId(), favourite: data.favourite === true, photo: "" };
  ["firstName", "lastName", "nickname", "company", "title", "address", "birthday", "notes"]
    .forEach(key => contact[key] = text(key));
  if (/^data:image\//.test(data.photo)) contact.photo = data.photo;
  contact.phones = (data.phones || []).filter(p => p.number);
  contact.emails = (data.emails || []).filter(e => e.address);
  contact.tags = [...new Set(data.tags || [])].filter(Boolean);
  return contact;
}

// Returns a list of error messages (empty list means valid)
function validate(c) {
  const errors = [];
  if (!c.firstName) errors.push("First name is required.");
  if (!c.phones.length && !c.emails.length) errors.push("Add at least one phone number or email.");
  c.phones.forEach(p => { if (!isValidPhone(p.number)) errors.push(`Invalid phone number: ${p.number}`); });
  c.emails.forEach(e => { if (!isValidEmail(e.address)) errors.push(`Invalid email: ${e.address}`); });
  if (c.birthday && (isNaN(Date.parse(c.birthday)) || new Date(c.birthday) > new Date()))
    errors.push("Birthday must be a valid date, not in the future.");
  return errors;
}
