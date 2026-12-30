// Entry point: connects the buttons and starts the app
// Same data as data/seed.json, kept here so it also works by double-clicking index.html
const SAMPLES = [{"firstName":"Anita","lastName":"Rao","phones":[{"type":"mobile","number":"98400 12345"}],"emails":[{"type":"personal","address":"anita@example.com"}],"company":"Zoho","tags":["College"],"favourite":true},{"firstName":"Bala","lastName":"Kumar","phones":[{"type":"mobile","number":"90030 45678"}],"emails":[{"type":"personal","address":"bala@example.com"}],"company":"","tags":["Family"],"favourite":false},{"firstName":"Divya","lastName":"Menon","phones":[{"type":"mobile","number":"87540 98765"}],"emails":[{"type":"personal","address":"divya@example.com"}],"company":"TCS","tags":["Work"],"favourite":false},{"firstName":"Karthik","lastName":"Raj","phones":[{"type":"mobile","number":"99520 11223"}],"emails":[{"type":"personal","address":"karthik@example.com"}],"company":"","tags":["College"],"favourite":true}];

function loadSamples() {
  contacts = SAMPLES.map(makeContact);
  save(); render();
}
$("add-btn").addEventListener("click", () => showForm());
$("tags-btn").addEventListener("click", showTags);
$("dup-btn").addEventListener("click", showDuplicates);
$("import-btn").addEventListener("click", showTransfer);
$("search").addEventListener("input", render);
$("sort").addEventListener("change", render);
render();
