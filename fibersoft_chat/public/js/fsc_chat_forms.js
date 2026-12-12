/* FiberTalk — modern form dialogs (poll, task, share document, group name / description) */
(function () {
	"use strict";
	const FSC = window.FSC;
	if (!FSC || !FSC.App) return;
	const A = FSC.App.prototype;
	const { esc, call, I, avatar } = FSC;
	let uid = 0;

	// ---------- generic form ----------
	// fields: {type, key, label, hint, placeholder, value, required, max, rows, options, quick, min, source, autofocus}
	A.form = function (cfg) {
		const l = this.$("layer"), id = "fscf" + ++uid;
		const F = cfg.fields || [];
		const fieldHTML = (f) => {
			const lab = f.label ? `<label class="fsc-f-lab" for="${id}-${f.key}">${esc(f.label)}${f.required ? ` <em>*</em>` : ""}${f.max && (f.type === "text" || f.type === "textarea") ? `<span class="fsc-f-count" data-c="${f.key}">0/${f.max}</span>` : ""}</label>` : "";
			const hint = f.hint ? `<small class="fsc-f-hint">${esc(f.hint)}</small>` : "";
			const err = `<small class="fsc-f-err" data-e="${f.key}"></small>`;
			const v = f.value == null ? "" : f.value;
			let ctl = "";
			if (f.type === "html") return `<div class="fsc-f-row">${f.html}</div>`;
			if (f.type === "text") ctl = `<div class="fsc-f-in">${f.icon ? I(f.icon, 16) : ""}<input id="${id}-${f.key}" data-f="${f.key}" value="${esc(v)}" placeholder="${esc(f.placeholder || "")}" ${f.max ? `maxlength="${f.max}"` : ""} autocomplete="off"></div>`;
			if (f.type === "textarea") ctl = `<div class="fsc-f-in ta"><textarea id="${id}-${f.key}" data-f="${f.key}" rows="${f.rows || 3}" placeholder="${esc(f.placeholder || "")}" ${f.max ? `maxlength="${f.max}"` : ""}>${esc(v)}</textarea></div>`;
			if (f.type === "toggle") return `<label class="fsc-f-tog"><div><b>${esc(f.label)}</b>${f.hint ? `<small>${esc(f.hint)}</small>` : ""}</div><input type="checkbox" data-f="${f.key}" ${v ? "checked" : ""}><span class="sw"></span></label>`;
			if (f.type === "people") ctl = `<div class="fsc-f-people" data-f="${f.key}" role="radiogroup">${(f.options || []).map((o) => `<button type="button" role="radio" data-v="${esc(o.value)}" class="${o.value === v ? "on" : ""}">${avatar(o, 26)}<span>${esc(o.label)}</span>${I("check", 14)}</button>`).join("")}</div>`;
			if (f.type === "date") ctl = `<div class="fsc-f-date"><div class="fsc-f-chips">${(f.quick || []).map(([k, t]) => `<button type="button" data-q="${esc(k)}">${esc(t)}</button>`).join("")}</div><div class="fsc-f-in">${I("calendar", 16)}<input type="date" id="${id}-${f.key}" data-f="${f.key}" value="${esc(v)}"></div></div>`;
			if (f.type === "options") ctl = `<div class="fsc-f-opts" data-f="${f.key}"></div><button type="button" class="fsc-f-add" data-add="${f.key}">${I("plus", 15)} ${__("Add option")}</button>`;
			if (f.type === "search") ctl = `<div class="fsc-f-search"><div class="fsc-f-in">${I(f.icon || "search", 16)}<input id="${id}-${f.key}" data-f="${f.key}" placeholder="${esc(f.placeholder || "")}" value="${esc(f.display || v)}" autocomplete="off" role="combobox" aria-expanded="false"><button type="button" class="fsc-f-clear" data-clear="${f.key}" ${v ? "" : "hidden"} title="${__("Clear")}">${I("x", 14)}</button></div><div class="fsc-f-drop" data-drop="${f.key}" hidden></div></div>`;
			return `<div class="fsc-f-row" data-row="${f.key}">${lab}${ctl}${hint}${err}</div>`;
		};
		l.innerHTML = `<form class="fsc-modal fsc-form ${cfg.size || ""}" novalidate role="dialog" aria-labelledby="${id}-t">
<header class="fsc-f-hd"><span class="fsc-f-ic ${cfg.tone || ""}">${I(cfg.icon || "edit", 20)}</span><div><h3 id="${id}-t">${esc(cfg.title)}</h3>${cfg.subtitle ? `<p>${esc(cfg.subtitle)}</p>` : ""}</div><button type="button" class="fsc-ib sm" data-x title="${__("Close")} (Esc)">${I("x", 17)}</button></header>
<div class="fsc-f-body">${F.map(fieldHTML).join("")}</div>
<footer class="fsc-f-ft">${cfg.footNote ? `<small>${esc(cfg.footNote)}</small>` : "<span></span>"}<div><button type="button" class="fsc-btn ghost" data-x>${__("Cancel")}</button><button type="submit" class="fsc-btn pri" data-ok>${I(cfg.submitIcon || "check", 16)}<span>${esc(cfg.submitLabel || __("Save"))}</span></button></div></footer></form>`;
		l.classList.add("on");
		const form = l.querySelector("form"), vals = {};
		F.forEach((f) => { if (f.key) vals[f.key] = f.value == null ? (f.type === "options" ? [] : f.type === "toggle" ? 0 : "") : f.value; });
		const close = () => { this.closeLayer(); };
		l.onclick = (e) => { if (e.target === l) close(); };
		form.querySelectorAll("[data-x]").forEach((b) => b.addEventListener("click", close));
		const keyEsc = (e) => { if (e.key === "Escape" && l.contains(form)) { const d = form.querySelector(".fsc-f-drop:not([hidden])"); if (d) { d.hidden = true; e.stopPropagation(); return; } e.stopPropagation(); close(); } };
		document.addEventListener("keydown", keyEsc, true);
		this._layerClose = () => document.removeEventListener("keydown", keyEsc, true);
		const setErr = (k, msg) => { const e = form.querySelector(`[data-e="${k}"]`); const r = form.querySelector(`[data-row="${k}"]`); if (e) e.textContent = msg || ""; if (r) r.classList.toggle("bad", !!msg); };
		const counter = (k) => { const c = form.querySelector(`[data-c="${k}"]`), inp = form.querySelector(`[data-f="${k}"]`); if (c && inp) c.textContent = `${inp.value.length}/${inp.maxLength}`; };
		// text / textarea
		form.querySelectorAll("input[data-f]:not([type=checkbox]):not([type=date]), textarea[data-f]").forEach((inp) => {
			const f = F.find((x) => x.key === inp.dataset.f); if (!f || f.type === "search") return;
			counter(f.key);
			inp.addEventListener("input", () => { vals[f.key] = inp.value; counter(f.key); setErr(f.key, ""); });
			if (inp.tagName === "TEXTAREA") inp.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); form.requestSubmit(); } });
		});
		form.querySelectorAll("input[type=checkbox][data-f]").forEach((c) => c.addEventListener("change", () => (vals[c.dataset.f] = c.checked ? 1 : 0)));
		// people (single choice)
		form.querySelectorAll(".fsc-f-people").forEach((g) => g.addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (!b) return; g.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); vals[g.dataset.f] = b.dataset.v; setErr(g.dataset.f, ""); }));
		// dates with quick picks
		F.filter((f) => f.type === "date").forEach((f) => {
			const inp = form.querySelector(`[data-f="${f.key}"]`), chips = inp.closest(".fsc-f-date").querySelectorAll("[data-q]");
			const mark = () => chips.forEach((c) => c.classList.toggle("on", f.resolve && f.resolve(c.dataset.q) === inp.value));
			inp.addEventListener("change", () => { vals[f.key] = inp.value; mark(); });
			chips.forEach((c) => c.addEventListener("click", () => { const v = f.resolve(c.dataset.q); inp.value = v === inp.value ? "" : v; vals[f.key] = inp.value; mark(); }));
			mark();
		});
		// dynamic option rows
		F.filter((f) => f.type === "options").forEach((f) => {
			const box = form.querySelector(`.fsc-f-opts[data-f="${f.key}"]`), addBtn = form.querySelector(`[data-add="${f.key}"]`);
			let list = (f.value && f.value.length ? f.value.slice() : Array.from({ length: f.min || 2 }, () => ""));
			const paint = (focus) => {
				box.innerHTML = list.map((o, i) => `<div class="fsc-f-opt"><span class="n">${i + 1}</span><input data-o="${i}" value="${esc(o)}" maxlength="100" placeholder="${__("Option {0}", [i + 1])}"><button type="button" class="fsc-ib sm" data-rm="${i}" title="${__("Remove")}" ${list.length <= (f.min || 2) ? "disabled" : ""}>${I("x", 14)}</button></div>`).join("");
				addBtn.hidden = list.length >= (f.max || 12);
				vals[f.key] = list;
				if (focus != null) { const t = box.querySelector(`[data-o="${focus}"]`); if (t) t.focus(); }
			};
			box.addEventListener("input", (e) => { const i = e.target.dataset.o; if (i == null) return; list[+i] = e.target.value; setErr(f.key, ""); });
			box.addEventListener("keydown", (e) => {
				const i = e.target.dataset.o; if (i == null) return;
				if (e.key === "Enter") { e.preventDefault(); if (+i === list.length - 1 && list.length < (f.max || 12)) { list.push(""); paint(list.length - 1); } else { const n = box.querySelector(`[data-o="${+i + 1}"]`); if (n) n.focus(); } }
				if (e.key === "Backspace" && !e.target.value && list.length > (f.min || 2)) { e.preventDefault(); list.splice(+i, 1); paint(Math.max(0, +i - 1)); }
			});
			box.addEventListener("click", (e) => { const b = e.target.closest("[data-rm]"); if (!b) return; list.splice(+b.dataset.rm, 1); paint(); });
			addBtn.addEventListener("click", () => { list.push(""); paint(list.length - 1); });
			paint();
		});
		// search with suggestions
		F.filter((f) => f.type === "search").forEach((f) => {
			const inp = form.querySelector(`[data-f="${f.key}"]`), drop = form.querySelector(`[data-drop="${f.key}"]`), clr = form.querySelector(`[data-clear="${f.key}"]`);
			let items = [], idx = 0, tmr;
			const pick = (it) => { vals[f.key] = it.value; inp.value = it.label || it.value; drop.hidden = true; form.classList.remove("dropping"); inp.setAttribute("aria-expanded", "false"); clr.hidden = false; setErr(f.key, ""); f.onPick && f.onPick(it, vals, form); };
			const render = () => {
				drop.hidden = !items.length; inp.setAttribute("aria-expanded", String(!!items.length)); form.classList.toggle("dropping", !!items.length);
				drop.innerHTML = items.map((it, i) => `<button type="button" data-i="${i}" class="${i === idx ? "on" : ""}">${I(f.itemIcon || "file", 15)}<div><b>${esc(it.label || it.value)}</b>${it.desc ? `<small>${esc(it.desc)}</small>` : ""}</div></button>`).join("");
			};
			const load = async () => { try { items = (await f.source(inp.value.trim(), vals)) || []; } catch (e) { items = []; } idx = 0; render(); };
			inp.addEventListener("input", () => { vals[f.key] = ""; clr.hidden = !inp.value; clearTimeout(tmr); tmr = setTimeout(load, 180); });
			inp.addEventListener("focus", () => { if (!vals[f.key]) load(); });
			inp.addEventListener("blur", () => setTimeout(() => { drop.hidden = true; form.classList.remove("dropping"); }, 160));
			inp.addEventListener("keydown", (e) => {
				if (drop.hidden) return;
				if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); idx = (idx + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length; render(); }
				if (e.key === "Enter" && items[idx]) { e.preventDefault(); pick(items[idx]); }
			});
			drop.addEventListener("mousedown", (e) => { e.preventDefault(); const b = e.target.closest("[data-i]"); if (b) pick(items[+b.dataset.i]); });
			clr.addEventListener("click", () => { inp.value = ""; vals[f.key] = ""; clr.hidden = true; f.onClear && f.onClear(vals, form); inp.focus(); });
			f._reset = () => { inp.value = ""; vals[f.key] = ""; clr.hidden = true; };
		});
		const first = F.find((f) => f.autofocus) || F.find((f) => ["text", "textarea", "search"].includes(f.type));
		if (first) { const el = form.querySelector(`[data-f="${first.key}"]`) || form.querySelector(`.fsc-f-opts input`); if (el) { el.focus({ preventScroll: true }); if (el.value && el.select && el.tagName === "INPUT") el.select(); } }
		form.addEventListener("submit", async (e) => {
			e.preventDefault();
			let ok = true;
			F.forEach((f) => {
				if (!f.key) return;
				let v = vals[f.key];
				if (typeof v === "string") v = v.trim();
				if (f.required && (!v || (Array.isArray(v) && !v.filter((x) => String(x).trim()).length))) { setErr(f.key, f.requiredMsg || __("This is required")); ok = false; }
				else if (f.validate) { const m = f.validate(v, vals); if (m) { setErr(f.key, m); ok = false; } }
			});
			if (!ok) { const b = form.querySelector(".fsc-f-row.bad input, .fsc-f-row.bad textarea"); if (b) b.focus(); form.classList.remove("shake"); void form.offsetWidth; form.classList.add("shake"); return; }
			const btn = form.querySelector("[data-ok]"); btn.disabled = true; btn.classList.add("busy");
			try { const keep = await cfg.onSubmit(Object.assign({}, vals), form, { setErr }); if (keep !== true) close(); else { btn.disabled = false; btn.classList.remove("busy"); } }
			catch (err) { btn.disabled = false; btn.classList.remove("busy"); }
		});
		return form;
	};

	// ---------- poll ----------
	A.pollDialog = function () {
		this.form({
			icon: "poll", title: __("Create poll"), subtitle: __("Ask the chat and see answers live."), submitLabel: __("Send poll"), submitIcon: "send",
			fields: [
				{ type: "text", key: "q", label: __("Question"), placeholder: __("e.g. Which collar for the new order?"), required: true, max: 300 },
				{ type: "options", key: "opts", label: __("Options"), min: 2, max: 12, validate: (v) => { const n = (v || []).map((x) => String(x).trim()).filter(Boolean); return n.length < 2 ? __("Add at least 2 options") : new Set(n.map((x) => x.toLowerCase())).size !== n.length ? __("Options must be different") : ""; } },
				{ type: "toggle", key: "multi", label: __("Allow multiple answers"), hint: __("People can tick more than one option") },
			],
			footNote: __("Enter adds the next option"),
			onSubmit: (v) => { const opts = v.opts.map((x) => String(x).trim()).filter(Boolean); this.sendNow({ message_type: "Poll", content: "", poll: { q: v.q.trim(), opts, multi: v.multi ? 1 : 0, votes: {} } }); },
		});
	};

	// ---------- task ----------
	A.taskDialog = function (id) {
		const m = this.findMsg(id), r = this.room; if (!m) return;
		const people = r.members.filter((x) => !(this.hidden && this.hidden.has(x.user) && x.user !== this.me)).map((x) => Object.assign({}, x, { value: x.user, label: x.user === this.me ? __("Me") : x.full_name }));
		const today = moment();
		const resolve = (k) => (k === "today" ? today.format("YYYY-MM-DD") : k === "tom" ? moment().add(1, "day").format("YYYY-MM-DD") : k === "fri" ? moment().isoWeekday() < 5 ? moment().isoWeekday(5).format("YYYY-MM-DD") : moment().add(1, "week").isoWeekday(5).format("YYYY-MM-DD") : moment().add(1, "week").format("YYYY-MM-DD"));
		this.form({
			icon: "task", title: __("Create a task"), subtitle: __("Adds a ToDo in Fibersoft ERP linked to this chat."), submitLabel: __("Create task"),
			fields: [
				{ type: "html", html: `<div class="fsc-f-quote"><b>${esc(this.uname(m.sender, r))}</b><span>${esc((m.content || m.file_name || (m.poll && m.poll.q) || "").slice(0, 220))}</span></div>` },
				{ type: "people", key: "assign_to", label: __("Assign to"), options: people, value: r.type === "Direct" && r.peer ? r.peer : this.me, required: true },
				{ type: "date", key: "date", label: __("Due date"), quick: [["today", __("Today")], ["tom", __("Tomorrow")], ["fri", __("Friday")], ["week", __("In a week")]], resolve },
				{ type: "textarea", key: "note", label: __("Instructions"), placeholder: __("Optional — what needs to be done?"), rows: 3, max: 1000 },
			],
			onSubmit: async (v) => { const res = await call("create_task", { id, assign_to: v.assign_to, date: v.date || null, note: v.note }); this.toast(__("Task {0} created", [res.todo])); },
		});
	};

	// ---------- share a document ----------
	const searchLink = (doctype, txt, filters) => frappe.xcall("frappe.desk.search.search_link", { doctype, txt: txt || "", filters: filters || {}, page_length: 8 }).then((r) => (r || []).map((x) => {
		const desc = x.description ? String(x.description).replace(/<[^>]+>/g, "").trim().slice(0, 80) : "";
		// random IDs (e.g. "njmr1hqhu1") read better with the title first
		if (desc && /^[a-z0-9]{8,12}$/.test(x.value) && !x.label) return { value: x.value, label: desc.split(",")[0], desc: x.value };
		return { value: x.value, label: x.label || x.value, desc };
	}));
	A.shareDoc = function (doctype, name) {
		if (doctype && name) { this.show(); this.pickRooms(__("Send {0} to…", [`${__(doctype)} ${name}`]), (rooms) => rooms.forEach((rm) => { this.openRoom(rm, { nofocus: true }).then(() => this.sendNow({ message_type: "Document", ref_doctype: doctype, ref_name: name, content: "", ref: { doctype, name, title: name } })); })); return; }
		const room = this.S.cur, fields = [];
		const dt = { type: "search", key: "dt", label: __("Document type"), placeholder: __("Sales Order, Customer, Item…"), icon: "erp", itemIcon: "erp", required: true, value: doctype || "", display: doctype ? __(doctype) : "",
			source: (t) => searchLink("DocType", t, { istable: 0, issingle: 0 }).then((l) => l.map((x) => Object.assign(x, { label: __(x.value), desc: "" }))),
			onPick: () => { const dn = fields[1]; if (dn._reset) dn._reset(); setTimeout(() => { const i = document.querySelector('.fsc-form [data-f="dn"]'); if (i) i.focus(); }, 30); },
			onClear: () => { const dn = fields[1]; if (dn._reset) dn._reset(); } };
		const dn = { type: "search", key: "dn", label: __("Document"), placeholder: __("Search by name or title"), itemIcon: "doc", required: true, value: name || "",
			source: (t, v) => (v.dt ? searchLink(v.dt, t) : Promise.resolve([])) };
		fields.push(dt, dn, { type: "textarea", key: "msg", label: __("Message"), placeholder: __("Optional note for the chat"), rows: 2, max: 1000 });
		this.form({
			icon: "erp", title: __("Share an ERP document"), subtitle: __("People without access to it will see a locked card."), submitLabel: __("Send"), submitIcon: "send", fields,
			onSubmit: async (v, form, ui) => {
				const card = await call("doc_card", { doctype: v.dt, name: v.dn });
				if (!card.allowed) { ui.setErr("dn", __("You don't have access to this document.")); return true; }
				this.openRoom(room, { nofocus: true }).then(() => this.sendNow({ message_type: "Document", ref_doctype: v.dt, ref_name: v.dn, content: v.msg || "", ref: { doctype: v.dt, name: v.dn, title: card.title || v.dn } }));
			},
		});
	};

	// ---------- group name & description ----------
	A.a_gname = function () {
		const r = this.room;
		this.form({
			icon: "users", title: __("Group name"), size: "sm", submitLabel: __("Save"),
			fields: [{ type: "text", key: "n", label: __("Name"), value: r.title, required: true, max: 100 }],
			onSubmit: async (v) => { this.upsertRoom(await call("update_group", { room: r.name, room_name: v.n.trim() })); this.renderHeader(); this.renderList(); this.openInfo("room"); },
		});
	};
	A.a_gdesc = function () {
		const r = this.room;
		this.form({
			icon: "info", title: __("Group description"), size: "sm", submitLabel: __("Save"),
			fields: [{ type: "textarea", key: "d", label: __("Description"), value: r.description || "", rows: 4, max: 500, placeholder: __("What is this group for?") }],
			onSubmit: async (v) => { this.upsertRoom(await call("update_group", { room: r.name, description: (v.d || "").trim() })); this.openInfo("room"); },
		});
	};
})();
