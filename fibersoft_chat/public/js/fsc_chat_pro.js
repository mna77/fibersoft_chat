/* FiberTalk — pro layer: views, themes, status, scheduling, reminders, tasks, labels, export, broadcast,
   quick replies, formatting toolbar, quick switcher, insights */
(function () {
	"use strict";
	const FSC = window.FSC;
	if (!FSC || !FSC.App) return;
	const A = FSC.App.prototype;
	const { esc, call, I, avatar, hue, listTime, hm, size } = FSC;

	// ================= look: theme, accent, density, font =================
	const mix = (hex, pct) => { const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255; r = Math.round(r + (255 - r) * pct); g = Math.round(g + (255 - g) * pct); b = Math.round(b + (255 - b) * pct); return `rgb(${r},${g},${b})`; };
	A.resolvedTheme = function () {
		const pref = (this.meInfo && this.meInfo.theme) || "Default";
		const t = pref === "Default" ? FSC.brand().theme : pref;
		if (t === "Match system") return window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
		return t === "Dark" ? "dark" : "light";
	};
	A.applyLook = function () {
		const B = FSC.brand(), root = this.root;
		let ac = /^#[0-9a-f]{6}$/i.test(B.accent || "") ? B.accent : "#1e2a44";
		const theme = this.resolvedTheme();
		const dark = theme === "dark";
		[root, FSC.float].forEach((el) => { if (!el) return; el.style.setProperty("--ac", dark && ac === "#1e2a44" ? "#3b5bdb" : ac); el.style.setProperty("--ac-soft", dark ? "color-mix(in srgb, " + ac + " 30%, rgba(148,163,184,.12))" : mix(ac, 0.88)); el.style.setProperty("--ac-mid", dark ? "rgba(148,163,184,.45)" : mix(ac, 0.55)); el.dataset.theme = theme; });
		document.documentElement.style.setProperty("--fsc-ac", ac);
		const p = this.meInfo || {};
		root.dataset.density = (p.density || ((frappe.boot.fsc && frappe.boot.fsc.settings && frappe.boot.fsc.settings.layout) || {}).density || "Comfortable").toLowerCase();
		root.dataset.font = (p.font_size || "Medium").toLowerCase();
		const tb = this.$("themebtn"); if (tb) tb.innerHTML = I(theme === "dark" ? "sun" : "moon", 20);
		this.applyWallpaper();
	};
	A.a_theme = async function () {
		const next = this.resolvedTheme() === "dark" ? "Light" : "Dark";
		this.meInfo.theme = next; this.applyLook();
		this.meInfo = Object.assign(this.meInfo, await call("save_profile", { theme: next }));
	};

	// ================= status =================
	A.a_status = function (el, e) {
		const cur = (this.meInfo && this.meInfo.status) || "Available";
		const set = async (st) => { this.meInfo = Object.assign(this.meInfo, await call("save_profile", { status: st })); this.paintMe(); this.toast(__("Status: {0}", [__(st)])); };
		this.menu(e, [
			[__("Available"), "check", () => set("Available"), cur === "Available" ? "cur" : ""],
			[__("Busy — mute sounds except @mentions"), "bellx", () => set("Busy"), cur === "Busy" ? "cur" : ""],
			[__("Away"), "clock", () => set("Away"), cur === "Away" ? "cur" : ""],
			"-",
			[__("Profile & settings"), "settings", () => this.a_profile()],
		], __("Set your status"));
		const m = this._menu; if (m) m.classList.add("status");
	};

	// ================= views (rail) =================
	const VIEWS = { chats: __("Chats"), mentions: __("Mentions"), starred: __("Starred"), scheduled: __("Scheduled"), archived: __("Archived"), insights: __("Insights") };
	A.a_view = function (el) { this.setView(el.dataset.v); };
	A.setView = function (v) {
		const was = this.S.view;
		this.S.view = v;
		// Insights uses the main area on its own: the side menu stays visible, and leaving it clears the area
		this.root.classList.toggle("has-ins", v === "insights");
		if (was === "insights" && v !== "insights" && !this.S.cur) {
			this.root.classList.remove("has-conv");
			const conv = this.$("conv"); conv.hidden = true; conv.innerHTML = "";
			this.$("welcome").hidden = false;
		}
		this.S.archived = v === "archived";
		this.root.querySelectorAll(".fsc-rb[data-v]").forEach((b) => b.classList.toggle("on", b.dataset.v === v));
		this.$("viewtitle").textContent = VIEWS[v] || VIEWS.chats;
		this.$("chips").hidden = v !== "chats";
		this.root.querySelector(".fsc-search").hidden = !["chats", "archived", "mentions"].includes(v);
		if (v === "insights") this.renderInsights();
		this.renderList();
	};
	const oldRenderList = A.renderList;
	A.renderList = function () {
		if (!this.ready) return;
		const v = this.S.view || "chats", box = this.$("list");
		const sub = this.$("viewsub");
		if (v === "starred") return this.renderStarredList(box);
		if (v === "scheduled") return this.renderScheduledList(box);
		if (v === "insights") { box.innerHTML = `<div class="fsc-empty-l">${I("chart", 36)}<b>${__("Chat insights")}</b><span>${__("Usage across your company is shown on the right.")}</span></div>`; return; }
		if (v === "mentions") {
			const keep = this.S.filter; this.S.filter = "mentions";
			oldRenderList.call(this); this.S.filter = keep;
			if (!box.querySelector(".fsc-item[data-room]")) box.innerHTML = `<div class="fsc-empty-l">${I("at", 36)}<b>${__("No unread mentions")}</b><span>${__("When someone @mentions you in a group, it shows up here.")}</span></div>`;
			if (sub) sub.textContent = "";
			return;
		}
		oldRenderList.call(this);
		if (v === "chats" && !this.S.q && this.S.filter === "all") {
			const pins = this.sortedRooms().filter((r) => r.pinned && !r.archived);
			if (pins.length) {
				box.querySelectorAll(".fsc-item[data-room]").forEach((it) => { const r = this.S.rooms.get(it.dataset.room); if (r && r.pinned) it.remove(); });
				const strip = document.createElement("div");
				strip.className = "fsc-pins";
				strip.innerHTML = `<div class="fsc-sec-t">${I("pin", 12)} ${__("Pinned")}</div><div class="fsc-pins-row">${pins.map((r) => { const p = r.type === "Direct" ? this.S.pres.get(r.peer) : null; return `<button class="fsc-pin ${r.name === this.S.cur ? "on" : ""}" data-a="open" data-room="${esc(r.name)}" title="${esc(r.title)}"><span class="fsc-av-w">${avatar(r, 44)}${p && p.online ? '<i class="fsc-dot"></i>' : ""}${r.unread ? `<i class="fsc-badge">${r.unread}</i>` : ""}</span><span>${esc(r.type === "Group" ? r.title : (r.title || "").split(" ")[0])}</span></button>`; }).join("")}</div>`;
				box.insertBefore(strip, box.querySelector(".fsc-item[data-room]") || null);
				const sep = document.createElement("div"); sep.className = "fsc-sec-t"; sep.textContent = __("Recent");
				const first = box.querySelector(".fsc-item[data-room]"); if (first) box.insertBefore(sep, first);
			}
		}
		if (sub) { const n = Array.from(this.S.rooms.values()).filter((r) => !r.archived).length; sub.textContent = v === "chats" ? __("{0} conversations", [n]) : ""; }
	};
	A.renderStarredList = async function (box) {
		box.innerHTML = `<div class="fsc-loading">${__("Loading…")}</div>`;
		const list = await call("starred");
		if (this.S.view !== "starred") return;
		box.innerHTML = list.length ? list.map((m) => this.starRow(m)).join("") : `<div class="fsc-empty-l">${I("star", 36)}<b>${__("No starred messages")}</b><span>${__("Star important messages to keep them one click away.")}</span></div>`;
		this.$("viewsub").textContent = list.length ? __("{0} messages", [list.length]) : "";
	};
	A.renderScheduledList = async function (box) {
		box.innerHTML = `<div class="fsc-loading">${__("Loading…")}</div>`;
		const list = await call("list_scheduled");
		if (this.S.view !== "scheduled") return;
		this.$("viewsub").textContent = list.length ? __("{0} pending", [list.length]) : "";
		box.innerHTML = list.length ? list.map((s) => { const r = this.S.rooms.get(s.room) || { title: "" }; return `<div class="fsc-sch" data-room="${esc(s.room)}">${avatar(r, 38)}<div class="fsc-sch-b"><div class="fsc-it-r1"><b>${esc(r.title)}</b><em class="fsc-kind ${s.kind === "Reminder" ? "rem" : ""}">${s.kind === "Reminder" ? I("bell2", 12) + " " + __("Reminder") : I("schedule", 12) + " " + __("Message")}</em></div><span class="fsc-sch-t">${esc(s.kind === "Reminder" ? (s.content ? s.content + " — " : "") + s.preview : s.content)}</span><small>${I("clock", 12)} ${esc(listTime(s.send_at))} ${esc(hm(s.send_at))}</small></div><div class="fsc-sch-a">${s.kind === "Message" ? `<button class="fsc-ib sm" data-a="schnow" data-n="${esc(s.name)}" title="${__("Send now")}">${I("send", 16)}</button>` : ""}<button class="fsc-ib sm danger" data-a="schx" data-n="${esc(s.name)}" title="${__("Cancel")}">${I("x", 16)}</button></div></div>`; }).join("") : `<div class="fsc-empty-l">${I("schedule", 36)}<b>${__("Nothing scheduled")}</b><span>${__("Schedule a message from the send button, or set a reminder on any message.")}</span></div>`;
		box.querySelectorAll(".fsc-sch").forEach((el) => el.addEventListener("click", (e) => { if (!e.target.closest("button")) this.openRoom(el.dataset.room); }));
	};
	A.a_schx = async function (el) { await call("cancel_scheduled", { name: el.dataset.n }); this.toast(__("Cancelled")); this.renderList(); };
	A.a_schnow = async function (el) { await call("send_scheduled_now", { name: el.dataset.n }); this.toast(__("Sent")); this.renderList(); };
	const oldBoot = A.boot;
	A.boot = async function () {
		await oldBoot.call(this);
		this.S.view = this.S.view || "chats";
		this.applyLook();
		if (window.matchMedia) matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => this.applyLook());
	};

	// ================= scheduling =================
	const nextAt = (kind) => {
		const m = moment();
		if (kind === "1h") return m.add(1, "hour");
		if (kind === "3h") return m.add(3, "hours");
		if (kind === "eve") return m.hour() < 18 ? m.hour(18).minute(0).second(0) : m.add(1, "day").hour(18).minute(0).second(0);
		if (kind === "tom") return m.add(1, "day").hour(9).minute(0).second(0);
		if (kind === "mon") return m.add(((8 - m.isoWeekday()) % 7) || 7, "days").hour(9).minute(0).second(0);
		return m;
	};
	const toSys = (m) => { try { return frappe.datetime.convert_to_system_tz(m.format("YYYY-MM-DD HH:mm:ss"), false).format("YYYY-MM-DD HH:mm:ss"); } catch (e) { return m.format("YYYY-MM-DD HH:mm:ss"); } };
	A.timeDialog = function (title, subtitle, withNote, cb) {
		const l = this.$("layer");
		const quick = [["1h", __("In 1 hour")], ["3h", __("In 3 hours")], ["eve", __("This evening, 6 PM")], ["tom", __("Tomorrow, 9 AM")], ["mon", __("Next Monday, 9 AM")]];
		l.innerHTML = `<div class="fsc-modal"><div class="fsc-mh">${I("schedule", 22)}<div><h3>${esc(title)}</h3><p>${esc(subtitle || "")}</p></div></div>
<div class="fsc-quicktimes">${quick.map(([k, t]) => `<button data-q="${k}"><b>${t}</b><small>${esc(nextAt(k).format("ddd D MMM, h:mm A"))}</small></button>`).join("")}</div>
<label class="fsc-fld"><span>${__("Or pick a date and time")}</span><input type="datetime-local" data-k="dt" value="${nextAt("tom").format("YYYY-MM-DDTHH:mm")}" min="${moment().format("YYYY-MM-DDTHH:mm")}"></label>
${withNote ? `<label class="fsc-fld"><span>${__("Note (optional)")}</span><input data-k="note" maxlength="200" placeholder="${__("e.g. Follow up with the buyer")}"></label>` : ""}
<div class="fsc-mbtns"><button class="fsc-btn ghost" data-m="x">${__("Cancel")}</button><button class="fsc-btn pri" data-m="ok">${I("check", 16)} ${__("Schedule")}</button></div></div>`;
		l.classList.add("on");
		const done = (m) => { const note = l.querySelector('[data-k="note"]'); this.closeLayer(); cb(toSys(m), m, note ? note.value : ""); };
		l.onclick = (e) => {
			const q = e.target.closest("[data-q]"); if (q) return done(nextAt(q.dataset.q));
			const b = e.target.closest("[data-m]");
			if (e.target === l || (b && b.dataset.m === "x")) this.closeLayer();
			if (b && b.dataset.m === "ok") { const v = l.querySelector('[data-k="dt"]').value; if (!v) return; const m = moment(v); if (m.isBefore(moment())) { frappe.show_alert({ message: __("Pick a time in the future"), indicator: "orange" }); return; } done(m); }
		};
	};
	A.scheduleSend = function () {
		const ta = this.$("txt"), txt = ta && ta.value.trim();
		if (!txt) { frappe.show_alert({ message: __("Type a message first, then schedule it"), indicator: "orange" }); return; }
		this.timeDialog(__("Schedule message"), __("It will be sent automatically, even if you're offline."), false, async (at, m) => {
			await call("schedule_message", { room: this.S.cur, content: txt, send_at: at, reply_to: this.reply ? this.reply.id : null });
			ta.value = ""; this.S.drafts.delete(this.S.cur); this.autosize(); this.updateSendBtn(); this.reply = null; this.renderCtx();
			this.toast(__("Scheduled for {0}", [m.format("ddd D MMM, h:mm A")]));
			this.refreshSchedBar();
		});
	};
	A.refreshSchedBar = async function () {
		const r = this.room; if (!r || !this.settings.allow_scheduled) return;
		const list = await call("list_scheduled", { room: r.name });
		const n = list.filter((x) => x.kind === "Message").length;
		const bar = this.$("schbar"); if (!bar) return;
		bar.hidden = !n;
		bar.innerHTML = n ? `${I("schedule", 15)} <span>${__("{0} scheduled message(s) in this chat", [n])}</span><button data-a="view" data-v="scheduled">${__("View")}</button>` : "";
	};
	A.remindDialog = function (id) {
		this.timeDialog(__("Remind me about this message"), __("You'll get a pop-up and a notification at that time."), true, async (at, m, note) => {
			await call("remind", { id, send_at: at, note });
			this.toast(__("Reminder set for {0}", [m.format("ddd D MMM, h:mm A")]));
		});
	};
	A.ev_rem = function (d) {
		FSC.beep();
		const r = this.S.rooms.get(d.room) || { title: d.title };
		let box = document.querySelector(".fsc-peeks");
		if (!box) { box = document.createElement("div"); box.className = "fsc-peeks"; document.body.appendChild(box); }
		const el = document.createElement("div");
		el.className = "fsc-peek rem";
		el.innerHTML = `<span class="fsc-rem-ic">${I("bell2", 20)}</span><div><b>${esc(d.note || __("Reminder"))}</b><span>${esc(r.title || "")}: ${esc(d.text || "")}</span></div><button class="fsc-ib sm">${I("x", 15)}</button>`;
		el.addEventListener("click", (e) => { el.remove(); if (e.target.closest("button")) return; this.show(); this.openRoom(d.room, d.id ? { around: d.id } : {}); });
		box.appendChild(el); setTimeout(() => el.classList.add("on"), 10);
		if (window.Notification && Notification.permission === "granted" && document.visibilityState !== "visible") { try { new Notification(__("Reminder") + ": " + (d.note || r.title || ""), { body: d.text || "", icon: FSC.brand().logo }); } catch (e) { /* blocked */ } }
		if (this.S.view === "scheduled") this.renderList();
	};

	// ================= tasks =================
	A.taskDialog = function (id) {
		const m = this.findMsg(id), r = this.room; if (!m) return;
		const members = r.members.map((x) => ({ value: x.user, label: x.user === this.me ? __("Me") : x.full_name }));
		const d = new frappe.ui.Dialog({
			title: __("Create a task from this message"),
			fields: [
				{ fieldtype: "HTML", fieldname: "pv", options: `<div class="fsc-task-pv"><b>${esc(this.uname(m.sender, r))}</b><span>${esc((m.content || m.file_name || "").slice(0, 200))}</span></div>` },
				{ fieldname: "assign_to", fieldtype: "Select", label: __("Assign to"), options: members, default: r.type === "Direct" ? r.peer : this.me, reqd: 1 },
				{ fieldname: "date", fieldtype: "Date", label: __("Due date") },
				{ fieldname: "note", fieldtype: "Small Text", label: __("Instructions (optional)") },
			],
			primary_action_label: __("Create task"),
			primary_action: async (v) => { d.hide(); const res = await call("create_task", { id, assign_to: v.assign_to, date: v.date, note: v.note }); frappe.show_alert({ message: __("Task {0} created", [res.todo]), indicator: "green" }); },
		});
		d.show();
	};

	// ================= message & chat menus: new items =================
	const oldMsgMenu = A.msgMenu;
	A.msgMenu = function (id, e) {
		oldMsgMenu.call(this, id, e);
		const menu = this._menu, m = this.findMsg(id);
		if (!menu || !m || m.deleted) return;
		const extra = [];
		if (this.settings.allow_reminders) extra.push([__("Remind me"), "bell2", () => this.remindDialog(id)]);
		if (this.settings.allow_tasks && !this.room.left) extra.push([__("Create task"), "task", () => this.taskDialog(id)]);
		if (!extra.length) return;
		const del = menu.querySelector("button.danger");
		extra.forEach((it) => {
			const b = document.createElement("button");
			b.innerHTML = `${I(it[1], 17)}<span>${esc(it[0])}</span>`;
			b.addEventListener("click", () => { this.closeMenu(); it[2](); });
			const hr = menu.querySelector("hr");
			menu.insertBefore(b, hr || del);
		});
	};
	const oldRoomMenu = A.roomMenu;
	A.roomMenu = function (name, e) {
		oldRoomMenu.call(this, name, e);
		const menu = this._menu; if (!menu) return;
		const b = document.createElement("button");
		b.innerHTML = `${I("label", 17)}<span>${esc(__("Labels…"))}</span>`;
		b.addEventListener("click", () => { this.closeMenu(); this.labelDialog(name); });
		menu.insertBefore(b, menu.querySelector("hr"));
	};
	const oldConvMenu = A.a_convmenu;
	A.a_convmenu = function (el, e) {
		oldConvMenu.call(this, el, e);
		const menu = this._menu, r = this.room; if (!menu) return;
		const add = (label, ic, fn) => { const b = document.createElement("button"); b.innerHTML = `${I(ic, 17)}<span>${esc(label)}</span>`; b.addEventListener("click", () => { this.closeMenu(); fn(); }); menu.insertBefore(b, menu.querySelector("hr")); };
		add(__("Labels…"), "label", () => this.labelDialog(r.name));
		if (this.settings.allow_export) add(__("Export chat"), "export", () => this.exportChat());
	};
	A.labelDialog = function (name) {
		const r = this.S.rooms.get(name); if (!r) return;
		const all = new Set(["Customer", "Urgent", "Follow up", "Supplier", "Team"]);
		this.S.rooms.forEach((x) => (x.labels || []).forEach((l) => all.add(l)));
		const cur = new Set(r.labels || []);
		const l = this.$("layer");
		const paint = () => { l.querySelector(".fsc-lbls").innerHTML = Array.from(all).map((x) => `<button class="fsc-lblpick ${cur.has(x) ? "on" : ""}" data-l="${esc(x)}" style="--lc:${hue(x)}"><i></i>${esc(x)}</button>`).join(""); };
		l.innerHTML = `<div class="fsc-modal sm"><div class="fsc-mh">${I("label", 22)}<div><h3>${__("Labels")}</h3><p>${esc(r.title)} — ${__("only you see these")}</p></div></div><div class="fsc-lbls"></div><div class="fsc-lbl-new"><input placeholder="${__("New label")}" maxlength="24"><button class="fsc-btn ghost" data-m="add">${I("plus", 15)}</button></div><div class="fsc-mbtns"><button class="fsc-btn ghost" data-m="x">${__("Cancel")}</button><button class="fsc-btn pri" data-m="ok">${__("Save")}</button></div></div>`;
		l.classList.add("on"); paint();
		const inp = l.querySelector(".fsc-lbl-new input");
		const addNew = () => { const v = inp.value.trim(); if (v) { all.add(v); cur.add(v); inp.value = ""; paint(); } };
		inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); addNew(); } });
		l.onclick = async (e) => {
			const p = e.target.closest("[data-l]"); if (p) { const v = p.dataset.l; cur.has(v) ? cur.delete(v) : cur.add(v); paint(); return; }
			const b = e.target.closest("[data-m]");
			if (e.target === l || (b && b.dataset.m === "x")) this.closeLayer();
			if (b && b.dataset.m === "add") addNew();
			if (b && b.dataset.m === "ok") { if (cur.size > 8) { frappe.show_alert({ message: __("Up to 8 labels per chat"), indicator: "orange" }); return; } this.closeLayer(); this.upsertRoom(await call("room_action", { room: name, action: "labels", value: JSON.stringify(Array.from(cur)) })); this.renderChips(); this.renderList(); }
		};
	};
	A.exportChat = async function () {
		const res = await call("export_chat", { room: this.S.cur });
		const blob = new Blob([res.text], { type: "text/plain;charset=utf-8" });
		const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = res.filename; a.click();
		setTimeout(() => URL.revokeObjectURL(a.href), 2000);
		this.toast(__("Chat exported"));
	};

	// ================= broadcast =================
	A.a_broadcastnew = async function () {
		if (!this.settings.allow_broadcast) return;
		const contacts = this._contacts = await call("get_contacts");
		const picked = new Set();
		const l = this.$("layer");
		l.innerHTML = `<div class="fsc-modal pick"><div class="fsc-mh" style="padding:0 22px">${I("broadcast", 22)}<div><h3>${__("Broadcast")}</h3><p>${__("Each person gets it as a private message.")}</p></div></div><div class="fsc-search in"><span>${I("search", 17)}</span><input placeholder="${__("Search people")}"></div><div class="fsc-pick-list">${contacts.map((c) => `<label class="fsc-pick"><input type="checkbox" data-u="${esc(c.user)}">${avatar(c, 38)}<div><b>${esc(c.full_name)}</b><small>${esc(c.about || "")}</small></div><i>${I("check", 14)}</i></label>`).join("")}</div><div style="padding:8px 22px 0"><textarea class="fsc-bc-txt" rows="3" placeholder="${__("Write your announcement…")}"></textarea></div><div class="fsc-mbtns"><span class="fsc-pick-n"></span><button class="fsc-btn ghost" data-m="x">${__("Cancel")}</button><button class="fsc-btn pri" data-m="ok">${I("send", 16)} ${__("Send")}</button></div></div>`;
		l.classList.add("on");
		const n = l.querySelector(".fsc-pick-n");
		l.querySelector(".fsc-pick-list").addEventListener("change", (e) => { const u = e.target.dataset.u; e.target.checked ? picked.add(u) : picked.delete(u); e.target.closest(".fsc-pick").classList.toggle("on", e.target.checked); n.textContent = picked.size ? __("{0} recipients", [picked.size]) : ""; });
		const q = l.querySelector(".fsc-search input");
		q.addEventListener("input", () => { const t = q.value.toLowerCase(); l.querySelectorAll(".fsc-pick").forEach((p) => (p.hidden = !p.textContent.toLowerCase().includes(t))); });
		l.onclick = async (e) => {
			const b = e.target.closest("[data-m]");
			if (e.target === l || (b && b.dataset.m === "x")) this.closeLayer();
			if (b && b.dataset.m === "ok") {
				const txt = l.querySelector(".fsc-bc-txt").value.trim();
				if (!picked.size || !txt) { frappe.show_alert({ message: __("Pick recipients and write a message"), indicator: "orange" }); return; }
				b.disabled = true;
				const res = await call("broadcast", { users: JSON.stringify(Array.from(picked)), content: txt });
				this.closeLayer(); await this.boot(); this.toast(__("Sent to {0} people", [res.sent]));
			}
		};
	};
	const oldSide = A.a_sidemenu;
	A.a_sidemenu = function (el, e) {
		oldSide.call(this, el, e);
		const menu = this._menu; if (!menu) return;
		const add = (label, ic, fn, k) => { const b = document.createElement("button"); b.innerHTML = `${I(ic, 17)}<span>${esc(label)}</span>${k ? `<kbd>${k}</kbd>` : ""}`; b.addEventListener("click", () => { this.closeMenu(); fn(); }); menu.insertBefore(b, menu.children[1] || null); };
		if (this.settings.allow_broadcast) add(__("New broadcast"), "broadcast", () => this.a_broadcastnew());
		add(__("Quick switch"), "bolt", () => this.a_jumper(), "Ctrl+Alt+K");
	};

	// ================= composer: format bar, quick replies, schedule =================
	const oldComposer = A.renderComposer;
	A.renderComposer = function (keep) {
		const had = keep && this.$("txt");
		oldComposer.call(this, keep);
		if (had) return;
		const comp = this.$("comp"); if (!comp || comp.classList.contains("rec")) return;
		const inp = comp.querySelector(".fsc-inp");
		const tools = document.createElement("div");
		tools.className = "fsc-fmt";
		tools.innerHTML = [["b", "*", "*", "<b>B</b>", __("Bold")], ["i", "_", "_", "<i>I</i>", __("Italic")], ["s", "~", "~", "<s>S</s>", __("Strikethrough")], ["c", "`", "`", "&lt;/&gt;", __("Code")], ["l", "\n• ", "", "•", __("List")]].map(([k, a, b, t, title]) => `<button data-f="${k}" data-a1="${esc(a)}" data-a2="${esc(b)}" title="${title}">${t}</button>`).join("") + (this.meInfo && this.meInfo.snippets ? `<button data-f="snip" title="${__("Quick replies")} (/)">${I("quick", 15)}</button>` : "");
		inp.insertBefore(tools, inp.firstChild);
		inp.classList.add("has-fmt");
		const fbtn = document.createElement("button");
		fbtn.className = "fsc-ib"; fbtn.dataset.a = "fmttoggle"; fbtn.title = __("Formatting"); fbtn.innerHTML = I("format", 20);
		comp.insertBefore(fbtn, inp);
		tools.addEventListener("mousedown", (e) => e.preventDefault());
		tools.addEventListener("click", (e) => {
			const b = e.target.closest("[data-f]"); if (!b) return;
			if (b.dataset.f === "snip") return this.snippetPop(b);
			const ta = this.$("txt"), s = ta.selectionStart, en = ta.selectionEnd, sel = ta.value.slice(s, en);
			ta.value = ta.value.slice(0, s) + b.dataset.a1 + sel + b.dataset.a2 + ta.value.slice(en);
			const p = s + b.dataset.a1.length + sel.length; ta.setSelectionRange(sel ? p + b.dataset.a2.length : p, sel ? p + b.dataset.a2.length : p); ta.focus();
			this.autosize(); this.updateSendBtn(); this.S.drafts.set(this.S.cur, ta.value);
		});
		const send = this.$("sendbtn");
		if (send && this.settings.allow_scheduled) {
			send.addEventListener("contextmenu", (e) => { e.preventDefault(); this.scheduleSend(); });
			const sb = document.createElement("button");
			sb.className = "fsc-ib fsc-schbtn"; sb.dataset.a = "schedulesend"; sb.title = __("Schedule message"); sb.innerHTML = I("schedule", 20);
			comp.insertBefore(sb, send);
		}
		const ta = this.$("txt");
		if (ta) ta.addEventListener("input", () => { const v = ta.value; if (/^\/[\w-]*$/.test(v) && this.meInfo.snippets && this.meInfo.snippets.length) this.snippetPop(null, v.slice(1)); else if (this._snip) this.closeSnip(); });
		const foot = this.$("foot");
		if (foot && !this.$("schbar")) { const bar = document.createElement("div"); bar.className = "fsc-schbar"; bar.dataset.k = "schbar"; bar.hidden = true; foot.insertBefore(bar, foot.firstChild); }
		this.refreshSchedBar();
		this.updateSendBtn();
	};
	A.a_fmttoggle = function () { const i = this.root.querySelector(".fsc-inp"); if (i) i.classList.toggle("fmt-on"); this.$("txt").focus(); };
	A.a_schedulesend = function () { this.scheduleSend(); };
	const oldUpdateSend = A.updateSendBtn;
	A.updateSendBtn = function () { oldUpdateSend.call(this); const sb = this.root.querySelector(".fsc-schbtn"); const ta = this.$("txt"); if (sb && ta) sb.hidden = !ta.value.trim() || !!this.editing; };
	A.snippetPop = function (anchor, q) {
		const list = (this.meInfo.snippets || []).filter((s) => !q || s.k.startsWith(q.toLowerCase()) || s.t.toLowerCase().includes(q.toLowerCase()));
		this.closeSnip();
		if (!list.length) return;
		const pop = (this._snip = document.createElement("div"));
		pop.className = "fsc-mpop fsc-snippop";
		pop.innerHTML = `<div class="fsc-snip-h">${I("quick", 14)} ${__("Quick replies")}<a href="#" data-e>${__("Manage")}</a></div>` + list.map((s, i) => `<button data-i="${i}" class="${i === 0 ? "on" : ""}"><code>/${esc(s.k)}</code><span>${esc(s.t)}</span></button>`).join("");
		this.$("foot").appendChild(pop);
		pop.addEventListener("mousedown", (e) => {
			e.preventDefault();
			if (e.target.closest("[data-e]")) { this.closeSnip(); this.snippetManager(); return; }
			const b = e.target.closest("[data-i]"); if (!b) return;
			const ta = this.$("txt"), s = list[+b.dataset.i];
			ta.value = /^\/[\w-]*$/.test(ta.value) ? s.t : ta.value + (ta.value && !/\s$/.test(ta.value) ? " " : "") + s.t;
			this.closeSnip(); this.autosize(); this.updateSendBtn(); ta.focus();
		});
	};
	A.closeSnip = function () { if (this._snip) { this._snip.remove(); this._snip = null; } };
	const oldOnKey = A.onKey;
	A.onKey = function (e) {
		if (this._snip && (e.key === "Enter" || e.key === "Tab")) { const b = this._snip.querySelector("button.on"); if (b) { e.preventDefault(); b.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })); return; } }
		if (this._snip && e.key === "Escape") { this.closeSnip(); return; }
		return oldOnKey.call(this, e);
	};
	A.snippetManager = function () {
		const sn = JSON.parse(JSON.stringify(this.meInfo.snippets || []));
		const l = this.$("layer");
		const paint = () => { l.querySelector(".fsc-snips").innerHTML = sn.map((s, i) => `<div class="fsc-snip"><input data-k="k" data-i="${i}" value="${esc(s.k)}" placeholder="shortcut"><textarea data-k="t" data-i="${i}" rows="2" placeholder="${__("Reply text")}">${esc(s.t)}</textarea><button class="fsc-ib sm danger" data-rm="${i}">${I("trash", 15)}</button></div>`).join(""); };
		l.innerHTML = `<div class="fsc-modal"><div class="fsc-mh">${I("quick", 22)}<div><h3>${__("Quick replies")}</h3><p>${__("Type / in the message box to insert one.")}</p></div></div><div class="fsc-snips"></div><button class="fsc-btn ghost" data-m="add" style="align-self:flex-start;margin-top:8px">${I("plus", 15)} ${__("Add quick reply")}</button><div class="fsc-mbtns"><button class="fsc-btn ghost" data-m="x">${__("Cancel")}</button><button class="fsc-btn pri" data-m="ok">${__("Save")}</button></div></div>`;
		l.classList.add("on"); paint();
		l.addEventListener("input", (e) => { const i = e.target.dataset.i; if (i != null) sn[+i][e.target.dataset.k] = e.target.value; });
		l.onclick = async (e) => {
			const rm = e.target.closest("[data-rm]"); if (rm) { sn.splice(+rm.dataset.rm, 1); paint(); return; }
			const b = e.target.closest("[data-m]");
			if (e.target === l || (b && b.dataset.m === "x")) this.closeLayer();
			if (b && b.dataset.m === "add") { sn.push({ k: "", t: "" }); paint(); }
			if (b && b.dataset.m === "ok") { this.closeLayer(); this.meInfo = Object.assign(this.meInfo, await call("save_profile", { snippets: JSON.stringify(sn.filter((x) => x.t.trim())) })); this.toast(__("Quick replies saved")); this.renderComposer(); }
		};
	};

	// ================= quick switcher =================
	A.a_jumper = function () {
		const l = this.$("layer");
		l.innerHTML = `<div class="fsc-modal jump"><div class="fsc-search in big"><span>${I("bolt", 18)}</span><input placeholder="${__("Jump to a chat or person…")}"></div><div class="fsc-jump-list"></div><div class="fsc-jump-k"><span><kbd>↑</kbd><kbd>↓</kbd> ${__("navigate")}</span><span><kbd>Enter</kbd> ${__("open")}</span><span><kbd>Esc</kbd> ${__("close")}</span></div></div>`;
		l.classList.add("on");
		const inp = l.querySelector("input"), out = l.querySelector(".fsc-jump-list");
		let items = [], i = 0;
		const paint = async () => {
			const q = inp.value.trim().toLowerCase();
			const rooms = this.sortedRooms().filter((r) => !q || (r.title || "").toLowerCase().includes(q)).slice(0, 8).map((r) => ({ kind: "r", o: r, t: r.title, s: r.type === "Group" ? __("Group") : (this.S.pres.get(r.peer) || {}).online ? __("online") : __("Chat") }));
			if (!this._contacts) this._contacts = await call("get_contacts");
			const peers = new Set(this.sortedRooms().map((r) => r.peer));
			const people = this._contacts.filter((c) => !peers.has(c.user) && (!q || c.full_name.toLowerCase().includes(q))).slice(0, 5).map((c) => ({ kind: "u", o: c, t: c.full_name, s: __("Start a chat") }));
			items = rooms.concat(people); i = Math.min(i, Math.max(0, items.length - 1));
			out.innerHTML = items.map((x, j) => `<button class="${j === i ? "on" : ""}" data-j="${j}">${avatar(x.o, 32)}<b>${esc(x.t)}</b><small>${esc(x.s)}</small>${x.o.unread ? `<i class="fsc-badge">${x.o.unread}</i>` : ""}</button>`).join("") || `<div class="fsc-empty-s">${__("No matches")}</div>`;
		};
		const go = async (x) => { this.closeLayer(); if (!x) return; if (x.kind === "r") this.openRoom(x.o.name); else { const r = await call("open_direct", { user: x.o.user }); this.upsertRoom(r); this.openRoom(r.name); } };
		inp.addEventListener("input", () => { i = 0; paint(); });
		inp.addEventListener("keydown", (e) => {
			if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); i = (i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % Math.max(1, items.length); out.querySelectorAll("button").forEach((b, j) => b.classList.toggle("on", j === i)); }
			if (e.key === "Enter") { e.preventDefault(); go(items[i]); }
			if (e.key === "Escape") { e.stopPropagation(); this.closeLayer(); }
		});
		out.addEventListener("click", (e) => { const b = e.target.closest("[data-j]"); if (b) go(items[+b.dataset.j]); });
		l.onclick = (e) => { if (e.target === l) this.closeLayer(); };
		inp.focus(); paint();
	};
	document.addEventListener("keydown", (e) => {
		if ((e.ctrlKey || e.metaKey) && e.altKey && (e.key === "k" || e.key === "K") && FSC.app && FSC.app.ready) { e.preventDefault(); FSC.app.show(); FSC.app.a_jumper(); }
	});

	// ================= insights (admins) =================
	A.renderInsights = async function () {
		if (this.S.cur) this.saveDraft && this.saveDraft();
		this.S.cur = null; this.root.classList.remove("has-conv"); this.root.classList.add("has-ins");
		if (this.infoMode) this.closeInfo();
		this.$("welcome").hidden = true;
		const conv = this.$("conv"); conv.hidden = false;
		conv.innerHTML = `<div class="fsc-ins"><div class="fsc-loading big">${I("chart", 26)}</div></div>`;
		const d = await call("insights", { days: this._insDays || 14 });
		const c = d.cards, mx = Math.max(1, ...d.per_day.map((x) => x.n)), tt = d.by_type.reduce((a, x) => a + x.n, 0) || 1;
		const days = []; for (let k = d.days - 1; k >= 0; k--) days.push(moment().subtract(k, "days").format("YYYY-MM-DD"));
		const map = Object.fromEntries(d.per_day.map((x) => [x.d, x.n]));
		const card = (ic, v, t, s, tone) => `<div class="fsc-kpi ${tone || ""}"><span>${I(ic, 18)}</span><b>${esc(v)}</b><small>${t}</small>${s ? `<em>${s}</em>` : ""}</div>`;
		const tcol = { Text: "#6366f1", Image: "#10b981", Video: "#f59e0b", Voice: "#ec4899", Audio: "#f97316", File: "#0ea5e9", Document: "#1e2a44", Poll: "#8b5cf6" };
		if (this.S.view !== "insights") return;
		conv.innerHTML = `<div class="fsc-ins"><header><button class="fsc-ib fsc-ins-back" data-a="view" data-v="chats" title="${__("Back to chats")}">${I("chevl", 20)}</button><div><h2>${I("chart", 22)} ${__("Chat insights")}</h2><p>${__("Company-wide usage of {0}. Message contents are never shown here.", [esc(FSC.brand().title)])}</p></div><div class="fsc-seg">${[7, 14, 30, 90].map((n) => `<button data-a="insdays" data-n="${n}" class="${n === d.days ? "on" : ""}">${n}d</button>`).join("")}</div></header>
<div class="fsc-kpis">${card("chat", c.today, __("Messages today"), "", "a")}${card("bolt", c.period, __("Messages · {0} days", [d.days]))}${card("users", `${c.active}/${c.users}`, __("Active people"), c.users ? Math.round((c.active / c.users) * 100) + "% " + __("adoption") : "")}${card("users", c.groups, __("Groups"))}${card("mic", c.voice, __("Voice notes"))}${card("file", c.files, __("Files shared"), size(c.storage))}${card("schedule", c.scheduled, __("Scheduled"))}</div>
<div class="fsc-ins-grid"><section class="fsc-panel wide"><h4>${__("Messages per day")}</h4><div class="fsc-bars">${days.map((k) => { const n = map[k] || 0; return `<div title="${esc(moment(k).format("ddd D MMM"))}: ${n}"><i style="height:${Math.max(2, (n / mx) * 100)}%"></i><span>${moment(k).format(d.days > 30 ? "D" : "dd D")}</span></div>`; }).join("")}</div></section>
<section class="fsc-panel"><h4>${__("By type")}</h4><div class="fsc-stack">${d.by_type.map((x) => `<i style="flex:${x.n};background:${tcol[x.t] || "#94a3b8"}" title="${esc(__(x.t))}: ${x.n}"></i>`).join("")}</div>${d.by_type.map((x) => `<div class="fsc-leg"><i style="background:${tcol[x.t] || "#94a3b8"}"></i><span>${esc(__(x.t))}</span><b>${x.n}</b><small>${Math.round((x.n / tt) * 100)}%</small></div>`).join("") || `<div class="fsc-empty-s">—</div>`}</section>
<section class="fsc-panel"><h4>${__("Busiest chats")}</h4>${d.top_chats.map((x, k) => `<div class="fsc-rank"><em>${k + 1}</em><span>${esc(x.title)}</span><b>${x.n}</b><i style="width:${(x.n / (d.top_chats[0].n || 1)) * 100}%"></i></div>`).join("") || `<div class="fsc-empty-s">—</div>`}</section>
<section class="fsc-panel"><h4>${__("Most active people")}</h4>${d.top_senders.map((x, k) => `<div class="fsc-rank"><em>${k + 1}</em><span>${esc(x.name)}</span><b>${x.n}</b><i style="width:${(x.n / (d.top_senders[0].n || 1)) * 100}%"></i></div>`).join("") || `<div class="fsc-empty-s">—</div>`}</section></div></div>`;
	};
	A.a_insdays = function (el) { this._insDays = +el.dataset.n; this.renderInsights(); };
	const oldOpen = A.openRoom;
	A.openRoom = function (name, opt) {
		if (this.S.view === "insights") this.setView("chats");
		return oldOpen.call(this, name, opt).then((x) => { this.refreshSchedBar(); return x; });
	};

	// ================= profile drawer: appearance & quick replies =================
	const oldProfile = A.a_profile;
	A.a_profile = function () {
		oldProfile.call(this);
		const d = this.$("ldrawer"), body = d.querySelector(".fsc-dbody"); if (!body) return;
		const p = this.meInfo;
		const seg = (k, opts, cur) => `<div class="fsc-seg full" data-pk="${k}">${opts.map(([v, t]) => `<button data-v="${v}" class="${cur === v ? "on" : ""}">${t}</button>`).join("")}</div>`;
		const box = document.createElement("div");
		box.innerHTML = `<h4>${__("Appearance")}</h4>
<div class="fsc-fld"><span>${__("Theme")}</span>${seg("theme", [["Default", __("Default")], ["Light", I("sun", 14) + " " + __("Light")], ["Dark", I("moon", 14) + " " + __("Dark")], ["Match system", __("System")]], p.theme || "Default")}</div>
<div class="fsc-fld"><span>${__("Message density")}</span>${seg("density", [["Comfortable", __("Comfortable")], ["Compact", __("Compact")]], p.density || "Comfortable")}</div>
<div class="fsc-fld"><span>${__("Text size")}</span>${seg("font_size", [["Small", "A−"], ["Medium", "A"], ["Large", "A+"]], p.font_size || "Medium")}</div>
<h4>${__("Productivity")}</h4><button class="fsc-row-btn" data-pa="snips">${I("quick", 18)}<span><b>${__("Quick replies")}</b><small>${__("{0} saved · type / to use", [(p.snippets || []).length])}</small></span>${I("chevr", 16)}</button>
<button class="fsc-row-btn" data-pa="keys">${I("keyboard", 18)}<span><b>${__("Keyboard shortcuts")}</b><small>Ctrl+Alt+K · Ctrl+Alt+N</small></span>${I("chevr", 16)}</button>`;
		const firstH = body.querySelector("h4");
		Array.from(box.children).forEach((c) => body.insertBefore(c, firstH));
		body.querySelectorAll("[data-pk] button").forEach((b) => b.addEventListener("click", async () => {
			const k = b.closest("[data-pk]").dataset.pk;
			b.parentElement.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
			this.meInfo[k] = b.dataset.v; this.applyLook();
			this.meInfo = Object.assign(this.meInfo, await call("save_profile", { [k]: b.dataset.v }));
		}));
		body.querySelector('[data-pa="snips"]').addEventListener("click", () => this.snippetManager());
		body.querySelector('[data-pa="keys"]').addEventListener("click", () => this.shortcuts());
		const walls = body.querySelector(".fsc-walls");
		if (walls) {
			const W = [["aurora", __("Aurora")], ["plain", __("Plain")], ["mesh", __("Mesh")], ["linen", __("Linen")], ["slate", __("Slate")], ["navy", __("Midnight")]];
			walls.innerHTML = W.map(([k, t]) => `<button class="w-${k} ${(p.wallpaper || "aurora") === k ? "on" : ""}" data-w="${k}"><i></i><span>${t}</span></button>`).join("");
			walls.querySelectorAll("[data-w]").forEach((b) => b.addEventListener("click", async () => { walls.querySelectorAll("[data-w]").forEach((x) => x.classList.toggle("on", x === b)); this.meInfo.wallpaper = b.dataset.w; this.applyWallpaper(); this.meInfo = Object.assign(this.meInfo, await call("save_profile", { wallpaper: b.dataset.w })); }));
		}
		const st = d.querySelector(".fsc-prof");
		if (st) st.insertAdjacentHTML("beforeend", `<button class="fsc-stpill st-${(p.status || "Available").toLowerCase()}" data-pa="status"><i></i>${esc(__(p.status || "Available"))} ${I("chevd", 14)}</button>`);
		const sp = d.querySelector('[data-pa="status"]'); if (sp) sp.addEventListener("click", (e) => this.a_status(sp, e));
	};

	// ================= search filters (in-chat) =================
	const oldOpenInfo = A.openInfo;
	A.openInfo = async function (mode, keep, arg) {
		await oldOpenInfo.call(this, mode, keep, arg);
		if (mode === "room" && this.room && this.room.type === "Direct") {
			const p = this.S.pres.get(this.room.peer) || {};
			const hero = this.$("info").querySelector(".fsc-ihero small");
			if (hero && p.status && p.status !== "Available") hero.insertAdjacentHTML("afterend", `<span class="fsc-stx st-${FSC.slug(p.status)}">${esc(__(p.status))}</span>`);
		}
	};
	const oldShortcuts = A.shortcuts;
	A.shortcuts = function () {
		oldShortcuts.call(this);
		const k = this.root.querySelector(".fsc-keys");
		if (k) k.insertAdjacentHTML("beforeend", [["Ctrl + Alt + K", __("Quick switch to any chat")], ["/", __("Insert a quick reply")], [__("Right-click send"), __("Schedule the message")]].map(([a, b]) => `<div><span>${b}</span><kbd>${esc(a)}</kbd></div>`).join(""));
	};
})();
