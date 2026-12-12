/* FiberTalk v3 — themes, fonts, text size, message styles, settings center, statuses,
   notification tones, quiet hours, drafts, chat sorting, @all mentions, hidden directory users */
(function () {
	"use strict";
	const FSC = window.FSC;
	if (!FSC || !FSC.App) return;
	const A = FSC.App.prototype;
	const { esc, call, store, I, avatar } = FSC;

	// ================= catalogues =================
	// [key, label, dark, [background, panel, line, incoming]]
	const THEMES = [
		["neutral", __("Neutral (v16)"), 0, ["#f8f8f8", "#ffffff", "#ececec"]],
		["pearl", __("Pearl"), 0, ["#f5f7fb", "#ffffff", "#e7eaf1"]],
		["snow", __("Snow"), 0, ["#fbfbfc", "#ffffff", "#ececef"]],
		["sand", __("Sand"), 0, ["#f6f1e8", "#fffdf9", "#ebe2d2"]],
		["mint", __("Mint"), 0, ["#edf6f2", "#ffffff", "#d9eae2"]],
		["lavender", __("Lavender"), 0, ["#f3f1fb", "#ffffff", "#e5e1f4"]],
		["sky", __("Sky"), 0, ["#edf4fb", "#ffffff", "#dbe6f1"]],
		["graphite", __("Graphite"), 1, ["#121214", "#1b1b1e", "#2a2a2f"]],
		["midnight", __("Midnight"), 1, ["#0b1120", "#111827", "#1f2937"]],
		["ocean", __("Deep Ocean"), 1, ["#06161f", "#0b212d", "#14394a"]],
	];
	const TH = Object.fromEntries(THEMES.map((t) => [t[0], t]));
	const FONTS = ["Inter", "Plus Jakarta Sans", "Manrope", "DM Sans", "Poppins", "Nunito", "Roboto", "Outfit"];
	const fontStack = (f) => (f && f !== "Inter" ? `"FS ${f}",` : "") + `"InterVariable","Inter",var(--font-stack,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif)`;
	const SIZES = [["xs", __("Extra small")], ["s", __("Small")], ["m", __("Default")], ["l", __("Large")], ["xl", __("Extra large")]];
	const BUBBLES = [["modern", __("Modern")], ["solid", __("Solid")], ["soft", __("Soft")], ["classic", __("Classic")]];
	const STATUSES = [["Available", __("Available"), "check"], ["Busy", __("Busy"), "bellx"], ["Away", __("Away"), "clock"], ["In a meeting", __("In a meeting"), "calendar"], ["On leave", __("On leave"), "plane"]];
	const DND = ["Busy", "In a meeting", "On leave"];
	const TONES = [["chime", __("Chime")], ["pop", __("Pop")], ["glass", __("Glass")], ["soft", __("Soft")], ["ping", __("Ping")], ["marimba", __("Marimba")]];
	const WALLS = [["aurora", __("Aurora")], ["plain", __("Plain")], ["mesh", __("Mesh")], ["linen", __("Linen")], ["slate", __("Slate")], ["navy", __("Midnight")]];
	const CST_SUG = [["📅", __("In a meeting"), 60], ["🏭", __("At the factory"), 240], ["🚗", __("Commuting"), 30], ["🍽️", __("Lunch break"), 60], ["🏠", __("Working remotely"), -1], ["🤒", __("Out sick"), -1], ["🌴", __("On vacation"), -2]];
	FSC.THEMES = THEMES; FSC.FONTS = FONTS;

	const LEGACY_THEME = { Default: "", Light: "pearl", Dark: "graphite", "Match system": "auto" };
	const LEGACY_SIZE = { Small: "s", Medium: "m", Large: "l" };
	const mix = (hex, pct) => { const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255; r = Math.round(r + (255 - r) * pct); g = Math.round(g + (255 - g) * pct); b = Math.round(b + (255 - b) * pct); return `rgb(${r},${g},${b})`; };
	const sysDark = () => !!(window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches);

	// ================= preferences =================
	A.pref = function (k, d) { const p = (this.meInfo && this.meInfo.prefs) || {}; return p[k] === undefined || p[k] === null || p[k] === "" ? d : p[k]; };
	A.lookVal = function (k) {
		const me = this.meInfo || {}, B = FSC.brand();
		if (k === "theme") { let t = me.theme; if (t in LEGACY_THEME) t = LEGACY_THEME[t]; return t || B.theme || "neutral"; }
		if (k === "size") { let s = me.font_size; if (s in LEGACY_SIZE) s = LEGACY_SIZE[s]; return s || B.font_size || "m"; }
		if (k === "font") return me.font_family || B.font || "Inter";
		if (k === "bubble") return me.bubble || B.bubble || "modern";
		return null;
	};
	A.resolvedPal = function () {
		let t = this.lookVal("theme");
		if (t === "auto") t = sysDark() ? this.pref("last_dark", "graphite") : this.pref("last_light", "neutral");
		return TH[t] ? t : "neutral";
	};
	if (window.matchMedia) { try { matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { const a = FSC.app; if (a && a.ready && a.lookVal("theme") === "auto") a.applyLook(); }); } catch (e) { /* old browser */ } }
	A.resolvedTheme = function () { return TH[this.resolvedPal()][2] ? "dark" : "light"; };
	A.applyLook = function () {
		const B = FSC.brand(), pal = this.resolvedPal(), dark = !!TH[pal][2];
		const ac = /^#[0-9a-f]{6}$/i.test(B.accent || "") ? B.accent : "#171717";
		const acUse = dark && ["#1e2a44", "#374151", "#171717"].includes(ac.toLowerCase()) ? (pal === "ocean" ? "#0ea5e9" : "#4f6bed") : ac;
		const size = this.lookVal("size"), font = this.lookVal("font");
		[this.root, FSC.float].forEach((el) => {
			if (!el) return;
			el.style.setProperty("--ac", acUse);
			el.style.setProperty("--ac-soft", dark ? `color-mix(in srgb, ${acUse} 24%, transparent)` : mix(ac, 0.9));
			el.style.setProperty("--ac-mid", dark ? "rgba(148,163,184,.45)" : mix(ac, 0.55));
			el.style.setProperty("--ff", fontStack(font));
			el.dataset.theme = dark ? "dark" : "light";
			el.dataset.pal = pal;
			el.dataset.fs = size;
		});
		document.documentElement.style.setProperty("--fsc-ac", ac);
		const me = this.meInfo || {};
		this.root.dataset.density = (me.density || ((frappe.boot.fsc && frappe.boot.fsc.settings && frappe.boot.fsc.settings.layout) || {}).density || "Comfortable").toLowerCase();
		this.root.dataset.bubble = this.lookVal("bubble");
		this.root.dataset.rail = cint(this.pref("rail_labels", ((frappe.boot.fsc && frappe.boot.fsc.settings && frappe.boot.fsc.settings.layout) || {}).labels === 0 ? 0 : 1)) ? "labels" : "icons";
		delete this.root.dataset.font;
		FSC.h24 = !!cint(this.pref("clock24", 0));
		const tb = this.$("themebtn"); if (tb) { tb.innerHTML = I(dark ? "sun" : "moon", 18); tb.title = dark ? __("Switch to light") : __("Switch to dark"); }
		const ta = this.$("txt"); if (ta) ta.spellcheck = !!cint(this.pref("spell", 1));
		this.applyWallpaper();
	};
	const cint = (v) => parseInt(v, 10) || 0;
	A.saveProf = async function (vals, quiet) {
		const r = await call("save_profile", vals);
		this.meInfo = Object.assign(this.meInfo || {}, r);
		this.applyLook();
		if (!quiet) this.flashSaved();
		return r;
	};
	A.setPref = function (k, v) {
		this.meInfo.prefs = Object.assign({}, this.meInfo.prefs || {}, { [k]: v });
		this.applyLook();
		return this.saveProf({ prefs: JSON.stringify({ [k]: v }) });
	};
	A.setLook = function (field, v) {
		this.meInfo[field] = v;
		this.applyLook();
		const extra = {};
		if (field === "theme" && TH[v]) extra.prefs = JSON.stringify({ [TH[v][2] ? "last_dark" : "last_light"]: v });
		if (extra.prefs) this.meInfo.prefs = Object.assign({}, this.meInfo.prefs || {}, JSON.parse(extra.prefs));
		return this.saveProf(Object.assign({ [field]: v }, extra));
	};
	A.flashSaved = function () {
		const s = this.root.querySelector('.fsc-set [data-s="saved"]'); if (!s) return;
		s.classList.add("on"); clearTimeout(this._svt); this._svt = setTimeout(() => s.classList.remove("on"), 1400);
	};
	A.a_theme = function () {
		const dark = this.resolvedTheme() === "dark";
		return this.setLook("theme", dark ? this.pref("last_light", "neutral") : this.pref("last_dark", "graphite"));
	};

	// ================= status =================
	A.paintMe = function () {
		const st = (this.meInfo && this.meInfo.status) || "Available", c = this.meInfo && this.meInfo.cstatus;
		const el = this.$("meav"); if (!el) return;
		el.innerHTML = avatar(this.meInfo, 30) + `<i class="fsc-st st-${FSC.slug(st)}"></i>`;
		el.title = __(st) + (c ? ` · ${c.emoji || ""} ${c.text || ""}` : "");
	};
	A.setStatus = async function (st) {
		await this.saveProf({ status: st }, true);
		this.paintMe(); this.toast(__("Status: {0}", [__(st)]));
	};
	A.a_status = function (el, e) {
		const me = this.meInfo || {}, cur = me.status || "Available", c = me.cstatus;
		const items = STATUSES.map(([k, t, ic]) => [t, ic, () => this.setStatus(k), cur === k ? "cur" : ""]);
		items.push("-");
		if (this.settings.allow_custom_status) {
			items.push([c ? `${c.emoji || ""} ${c.text || __("Custom status")}` : __("Set a custom status…"), "emojistatus", () => this.openSettings("profile")]);
			if (c) items.push([__("Clear custom status"), "x", () => this.saveCustom({ emoji: "", text: "" })]);
		}
		items.push([__("Settings"), "settings", () => this.openSettings()]);
		this.menu(e, items, __("Your status"));
		if (this._menu) this._menu.classList.add("status");
	};
	A.saveCustom = async function (c) {
		await this.saveProf({ cstatus: JSON.stringify(c) }, true);
		this.paintMe();
		this.toast(c.text || c.emoji ? __("Custom status set") : __("Custom status cleared"));
	};
	const untilMinutes = (v) => {
		if (v === "today") return Math.max(1, moment().endOf("day").diff(moment(), "minutes"));
		if (v === "week") return Math.max(1, moment().endOf("isoWeek").diff(moment(), "minutes"));
		return cint(v);
	};

	// ================= presence & custom status in the list / header =================
	const oldBoot = A.boot;
	A.boot = async function () {
		try { await oldBoot.call(this); }
		catch (e) {
			console.error("FiberTalk start-up", e);
			// keep the rest of the app usable and tell the user how to recover
			try { this.ready = true; this.paintMe(); this.renderChips(); this.renderList(); } catch (e2) { /* ignore */ }
			if (!this._bootWarned) { this._bootWarned = 1; frappe.show_alert({ message: __("FiberTalk didn't load completely. Press Ctrl+Shift+R to reload."), indicator: "orange" }, 8); }
			return;
		}
		this.S.rooms.forEach((r) => r.members.forEach((m) => { const p = this.S.pres.get(m.user); if (p && m.cstatus !== undefined) p.cstatus = m.cstatus; }));
		this.S.rooms.forEach((r) => { if (r.type === "Direct" && r.peer) { const p = this.S.pres.get(r.peer); if (p) p.cstatus = r.cstatus || p.cstatus || null; } });
		this.loadDrafts();
		this.applyLook(); this.paintMe(); this.renderChips(); this.renderList();
	};
	const oldPres = A.ev_pres;
	A.ev_pres = function (d) {
		oldPres.call(this, d);
		if ("cstatus" in d) {
			const p = this.S.pres.get(d.user); if (p) p.cstatus = d.cstatus;
			if (d.user === this.me && this.meInfo) { this.meInfo.cstatus = d.cstatus; this.paintMe(); }
			this.renderList(); if (this.room && this.room.peer === d.user) this.renderHeader();
		}
	};
	const cstHTML = (c) => (c && (c.emoji || c.text) ? `<em class="fsc-cst" title="${esc(c.text || "")}">${esc(c.emoji || "💬")}</em>` : "");
	const oldHeader = A.renderHeader;
	A.renderHeader = function () {
		oldHeader.call(this);
		const r = this.room; if (!r || r.type !== "Direct") return;
		const p = this.S.pres.get(r.peer) || {}, c = p.cstatus;
		const hd = this.root.querySelector(".fsc-conv-hd .fsc-hd-who");
		if (!hd || !c) return;
		const b = hd.querySelector("b"); if (b && !b.querySelector(".fsc-cst")) b.insertAdjacentHTML("beforeend", cstHTML(c));
		const sm = hd.querySelector("small");
		if (sm && c.text && !sm.querySelector(".fsc-typing")) sm.innerHTML = `<span class="fsc-cst-line">${esc(c.emoji || "")} ${esc(c.text)}${p.online ? " · " + esc(__("online")) : ""}</span>`;
	};

	// ================= drafts that survive a reload =================
	A.loadDrafts = function () {
		if (this._draftsWrapped) return;
		this._draftsWrapped = 1;
		const key = "fsc-drafts:" + this.me, D = this.S.drafts;
		const saved = store(key) || {};
		Object.entries(saved).forEach(([k, v]) => { if (v && !D.has(k)) Map.prototype.set.call(D, k, v); });
		const persist = () => { clearTimeout(this._dft); this._dft = setTimeout(() => { const o = {}; D.forEach((v, k) => { if (v && v.trim() && !k.includes(":")) o[k] = v.slice(0, 4000); }); store(key, o); }, 400); };
		D.set = function (k, v) { const r = Map.prototype.set.call(this, k, v); persist(); return r; };
		D.delete = function (k) { const r = Map.prototype.delete.call(this, k); persist(); return r; };
		D.clear = function () { Map.prototype.clear.call(this); persist(); };
	};
	A.draftRooms = function () { const out = []; this.S.drafts.forEach((v, k) => { if (v && v.trim() && !k.includes(":") && this.S.rooms.has(k) && k !== this.S.cur) out.push(k); }); return out; };

	// ================= chips, sorting, list decorations =================
	const oldChips = A.renderChips;
	A.renderChips = function () {
		oldChips.call(this);
		const box = this.$("chips"); if (!box) return;
		const n = this.draftRooms().length;
		if (n) box.insertAdjacentHTML("beforeend", `<button class="fsc-chip ${this.S.filter === "drafts" ? "on" : ""}" data-a="chip" data-v="drafts">${I("draft", 12)} ${__("Drafts")} <i>${n}</i></button>`);
		else if (this.S.filter === "drafts") this.S.filter = "all";
	};
	const oldSorted = A.sortedRooms;
	A.sortedRooms = function () {
		let arr = oldSorted.call(this);
		const mode = this.pref("sort", "recent");
		const pin = (a, b) => (b.pinned - a.pinned);
		if (mode === "unread") arr.sort((a, b) => pin(a, b) || ((b.unread || b.mark_unread ? 1 : 0) - (a.unread || a.mark_unread ? 1 : 0)) || String(b.last_at || "").localeCompare(String(a.last_at || "")));
		if (mode === "name") arr.sort((a, b) => pin(a, b) || String(a.title || "").localeCompare(String(b.title || "")));
		if (this._listing && this.S.filter === "drafts") { const d = new Set(this.draftRooms()); arr = arr.filter((r) => d.has(r.name)); }
		return arr;
	};
	const oldList = A.renderList;
	A.renderList = function () {
		this._listing = true;
		try { oldList.call(this); } finally { this._listing = false; }
		const box = this.$("list"); if (!box) return;
		box.querySelectorAll(".fsc-item[data-room]").forEach((it) => {
			const r = this.S.rooms.get(it.dataset.room);
			if (!r || r.type !== "Direct") return;
			const p = this.S.pres.get(r.peer);
			const c = p && p.cstatus;
			const b = it.querySelector(".fsc-it-r1 b");
			if (c && b && !it.querySelector(".fsc-cst")) b.insertAdjacentHTML("beforeend", cstHTML(c));
		});
	};
	// ================= @mentions with @all =================
	A.mentionCheck = function () {
		const r = this.room, ta = this.$("txt");
		if (!r || r.type !== "Group" || !ta) return this.closeMention();
		const pos = ta.selectionStart, before = ta.value.slice(0, pos), m = before.match(/(^|\s)@([^\s@]{0,30})$/);
		if (!m) return this.closeMention();
		const q = m[2].toLowerCase();
		const hidden = this.hidden || new Set();
		let list = r.members.filter((x) => x.user !== this.me && !hidden.has(x.user) && (x.full_name || "").toLowerCase().includes(q)).slice(0, 8);
		if (this.settings.allow_mention_all && ("all".startsWith(q) || "everyone".startsWith(q))) list = [{ user: "__all", full_name: "all", about: __("Notify everyone in this group"), all: 1 }].concat(list);
		if (!list.length) return this.closeMention();
		this._mq = { start: pos - m[2].length - 1, end: pos, list, i: 0 };
		let pop = this._mpop;
		if (!pop) { pop = this._mpop = document.createElement("div"); pop.className = "fsc-mpop"; this.$("foot").appendChild(pop); pop.addEventListener("mousedown", (e) => { e.preventDefault(); const b = e.target.closest("[data-i]"); if (b) this.pickMention(+b.dataset.i); }); }
		pop.innerHTML = list.map((x, i) => `<button data-i="${i}" class="${i === 0 ? "on" : ""}">${x.all ? `<span class="fsc-all">@</span>` : avatar(x, 28)}<b>${x.all ? "@all" : esc(x.full_name)}</b><small>${esc(x.about || "")}</small></button>`).join("");
	};

	// ================= notifications: tones, quiet hours, privacy =================
	FSC.tone = function (name, vol) {
		if (name === "none") return;
		const v = Math.max(0, Math.min(1, (vol == null ? 70 : vol) / 100)) * 0.18;
		if (!v) return;
		const N = {
			chime: [["sine", 880, 0, 0.16], ["sine", 1320, 0.11, 0.18]],
			pop: [["triangle", 620, 0, 0.07], ["triangle", 930, 0.05, 0.08]],
			glass: [["sine", 1568, 0, 0.35], ["sine", 2093, 0.08, 0.45]],
			soft: [["sine", 523, 0, 0.22], ["sine", 659, 0.13, 0.28]],
			ping: [["sine", 1760, 0, 0.22]],
			marimba: [["triangle", 784, 0, 0.12], ["triangle", 988, 0.09, 0.12], ["triangle", 1175, 0.18, 0.18]],
		}[name || "chime"] || [];
		try {
			const C = (FSC._ac = FSC._ac || new (window.AudioContext || window.webkitAudioContext)());
			const t = C.currentTime;
			N.forEach(([type, f, d, len]) => { const o = C.createOscillator(), g = C.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(v, t + d + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + d + len); o.connect(g).connect(C.destination); o.start(t + d); o.stop(t + d + len + 0.02); });
		} catch (e) { /* no audio */ }
	};
	FSC.beep = function () { const a = FSC.app; FSC.tone(a ? a.pref("tone", "chime") : "chime", a ? cint(a.pref("volume", 70)) : 70); };
	A.inQuiet = function () {
		if (!cint(this.pref("quiet_on", 0))) return false;
		const f = this.pref("quiet_from", "21:00"), t = this.pref("quiet_to", "08:00");
		const now = moment().format("HH:mm");
		return f <= t ? now >= f && now < t : now >= f || now < t;
	};
	A.notify = function (r, m) {
		const prof = this.meInfo || {}, mentioned = (m.mentions || []).includes(this.me);
		if (this.muted(r) && !mentioned) return;
		if ((DND.includes(prof.status) || this.inQuiet()) && !mentioned) return;
		if (cint(this.pref("notify_mentions_only", 0)) && r.type === "Group" && !mentioned) return;
		const who = this.uname(m.sender, r);
		let txt = m.deleted ? __("This message was deleted") : m.type === "Text" ? m.content : (m.type === "Voice" ? "🎤 " : "") + (m.content || m.file_name || (m.poll && m.poll.q) || FSC.typeLabel(m.type));
		if (cint(this.pref("hide_preview", 0))) txt = mentioned ? __("Mentioned you") : __("New message");
		if (prof.sound) FSC.beep();
		if (prof.desktop_notify && document.visibilityState !== "visible" && window.Notification && Notification.permission === "granted") {
			try {
				const n = new Notification(r.type === "Group" ? `${r.title}` : who, { body: (r.type === "Group" ? who + ": " : "") + (txt || ""), icon: FSC.brand().logo, tag: "fsc-" + r.name });
				n.onclick = () => { window.focus(); this.show(); this.openRoom(r.name); n.close(); };
			} catch (e) { /* not allowed */ }
		}
		if (!this.open && document.visibilityState === "visible") FSC.peek(r, who, txt, m);
	};
	A.markAllRead = async function () {
		await call("mark_all_read");
		this.S.rooms.forEach((r) => { r.unread = 0; r.mark_unread = 0; r.mention = 0; });
		this.renderList(); this.renderChips(); this.updateBadge(); this.toast(__("All chats marked as read"));
	};

	// ================= settings center =================
	const TABS = [["profile", "user", __("Profile")], ["appearance", "palette", __("Appearance")], ["window", "layout", __("Window & layout")], ["notifications", "bell", __("Notifications")], ["chats", "chat", __("Chats")], ["privacy", "lock", __("Privacy")], ["replies", "quick", __("Quick replies")], ["shortcuts", "keyboard", __("Shortcuts")]];
	A.a_profile = function () { this.openSettings("profile"); };
	A.a_settings = function () { this.openSettings("appearance"); };
	A.openSettings = function (tab) {
		this.closeMenu && this.closeMenu();
		const me = this.meInfo || {}, l = this.$("layer");
		l.innerHTML = `<div class="fsc-modal fsc-set" role="dialog" aria-label="${__("Settings")}"><nav class="fsc-set-nav"><div class="fsc-set-me">${avatar(me, 36)}<div><b>${esc(me.full_name || "")}</b><small data-s="mest"></small></div></div>
${TABS.map(([k, ic, t]) => `<button data-t="${k}">${I(ic, 17)}<span>${t}</span></button>`).join("")}<span class="fsc-sp"></span>
${this.isAdmin ? `<button data-t="company">${I("shield", 17)}<span>${__("Company settings")}</span></button>` : ""}</nav>
<div class="fsc-set-main"><div class="fsc-set-hd"><b data-s="title"></b><span class="fsc-set-saved" data-s="saved">${I("check", 13)} ${__("Saved")}</span><button class="fsc-ib sm" data-s="close" title="${__("Close")} (Esc)">${I("x", 17)}</button></div><div class="fsc-set-body" data-s="body"></div></div></div>`;
		l.classList.add("on");
		const modal = l.querySelector(".fsc-set");
		if (this.root.getBoundingClientRect().width < 760) modal.classList.add("narrow");
		l.onclick = (e) => { if (e.target === l) this.closeLayer(); };
		modal.querySelector('[data-s="close"]').addEventListener("click", () => this.closeLayer());
		modal.querySelector(".fsc-set-nav").addEventListener("click", (e) => {
			const b = e.target.closest("[data-t]"); if (!b) return;
			if (b.dataset.t === "company") { this.closeLayer(); this.hide(); frappe.set_route("Form", "FiberTalk Settings"); return; }
			this.setTab(b.dataset.t);
		});
		const esc_ = (e) => { if (e.key === "Escape" && l.querySelector(".fsc-set") && !this.root.querySelector(".fsc-pop")) { e.stopPropagation(); this.closeLayer(); } };
		document.addEventListener("keydown", esc_, true);
		this._layerClose = () => document.removeEventListener("keydown", esc_, true);
		this.setTab(tab || "profile");
	};
	A.setTab = function (t) {
		const modal = this.root.querySelector(".fsc-set"); if (!modal) return;
		this._setTab = t;
		modal.querySelectorAll(".fsc-set-nav [data-t]").forEach((b) => b.classList.toggle("on", b.dataset.t === t));
		const tab = TABS.find((x) => x[0] === t) || TABS[0];
		modal.querySelector('[data-s="title"]').textContent = tab[2];
		const me = this.meInfo || {}, c = me.cstatus;
		modal.querySelector('[data-s="mest"]').textContent = __(me.status || "Available") + (c && c.text ? ` · ${c.text}` : "");
		const body = modal.querySelector('[data-s="body"]');
		body.scrollTop = 0;
		this["setTab_" + t](body, me);
	};
	const tg = (k, t, s, on, kind) => `<label class="fsc-toggle"><input type="checkbox" data-${kind || "p"}="${k}" ${on ? "checked" : ""}><span class="sw"></span><div><b>${t}</b>${s ? `<small>${s}</small>` : ""}</div></label>`;
	A.bindToggles = function (body) {
		body.querySelectorAll("input[data-p]").forEach((i) => i.addEventListener("change", () => {
			this.saveProf({ [i.dataset.p]: i.checked ? 1 : 0 });
			if (i.dataset.p === "desktop_notify" && i.checked && window.Notification && Notification.permission === "default") Notification.requestPermission();
		}));
		body.querySelectorAll("input[data-x]").forEach((i) => i.addEventListener("change", () => this.setPref(i.dataset.x, i.checked ? 1 : 0)));
	};

	// ---- profile ----
	A.setTab_profile = function (body, me) {
		const st = me.status || "Available", c = me.cstatus || {};
		body.innerHTML = `<div class="fsc-set-prof">${avatar(me, 64)}<div><b>${esc(me.full_name || "")}</b><small>${esc(me.user || "")}</small><span><button class="fsc-btn ghost" data-s="photo" style="padding:4px 10px;margin-top:6px">${I("camera", 14)} ${__("Change photo")}</button></span></div></div>
<h5>${__("Status")}</h5><div class="fsc-stgrid">${STATUSES.map(([k, t]) => `<button class="fsc-stbtn st-${FSC.slug(k)} ${st === k ? "on" : ""}" data-st="${esc(k)}"><i></i>${t}</button>`).join("")}</div>
<div class="fsc-set-note">${I("info")}${__("Busy, In a meeting and On leave silence sounds and pop-ups — only @mentions get through.")}</div>
${this.settings.allow_custom_status ? `<h5>${__("Custom status")}</h5><div class="fsc-cst-ed"><button class="fsc-cst-em" data-s="cem" title="${__("Pick an emoji")}">${c.emoji ? esc(c.emoji) : I("emojistatus", 18)}</button><input data-s="ctx" maxlength="80" placeholder="${__("What's your status?")}" value="${esc(c.text || "")}"><select data-s="cuntil"><option value="0">${__("Don't clear")}</option><option value="30">${__("30 minutes")}</option><option value="60">${__("1 hour")}</option><option value="240">${__("4 hours")}</option><option value="today">${__("Today")}</option><option value="week">${__("This week")}</option></select><button class="fsc-btn pri" data-s="csave" style="padding:6px 12px">${__("Set")}</button>${c.text || c.emoji ? `<button class="fsc-ib sm" data-s="cclear" title="${__("Clear")}">${I("x", 15)}</button>` : ""}</div>
${c.until ? `<small class="fsc-muted" style="display:block;margin-top:6px">${__("Clears {0}", [esc(FSC.listTime(c.until) + " " + FSC.hm(c.until))])}</small>` : ""}
<div class="fsc-cst-sug">${CST_SUG.map(([e, t, mins], i) => `<button data-sg="${i}">${e} ${esc(t)}</button>`).join("")}</div>` : ""}
<h5>${__("About")}</h5><div class="fsc-cst-ed"><input data-s="about" maxlength="140" value="${esc(me.about || "")}" placeholder="${__("A line about you")}"></div>
<div class="fsc-cst-sug">${[__("Available"), __("At the factory"), __("Urgent calls only"), __("Working on reports")].map((t) => `<button data-ab="${esc(t)}">${esc(t)}</button>`).join("")}</div>`;
		body.querySelector('[data-s="photo"]').addEventListener("click", () => { this.closeLayer(); this.hide(); frappe.set_route("Form", "User", me.user); });
		body.querySelectorAll("[data-st]").forEach((b) => b.addEventListener("click", async () => { await this.setStatus(b.dataset.st); this.setTab("profile"); }));
		const ctx = body.querySelector('[data-s="ctx"]');
		if (ctx) {
			let em = c.emoji || "";
			const saveC = async (emoji, text, until) => { await this.saveCustom({ emoji, text, minutes: untilMinutes(until) }); this.setTab("profile"); };
			body.querySelector('[data-s="cem"]').addEventListener("click", (e) => this.emojiPicker(e.currentTarget, (x) => { em = x; body.querySelector('[data-s="cem"]').textContent = x; }, { close: true }));
			body.querySelector('[data-s="csave"]').addEventListener("click", () => saveC(em, ctx.value.trim(), body.querySelector('[data-s="cuntil"]').value));
			ctx.addEventListener("keydown", (e) => { if (e.key === "Enter") saveC(em, ctx.value.trim(), body.querySelector('[data-s="cuntil"]').value); });
			const cl = body.querySelector('[data-s="cclear"]'); if (cl) cl.addEventListener("click", () => saveC("", "", 0));
			body.querySelectorAll("[data-sg]").forEach((b) => b.addEventListener("click", () => { const [e, t, mins] = CST_SUG[+b.dataset.sg]; saveC(e, t, mins === -1 ? "today" : mins === -2 ? "week" : mins); }));
		}
		const ab = body.querySelector('[data-s="about"]');
		ab.addEventListener("change", () => this.saveProf({ about: ab.value }));
		body.querySelectorAll("[data-ab]").forEach((b) => b.addEventListener("click", () => { ab.value = b.dataset.ab; this.saveProf({ about: ab.value }); }));
	};

	// ---- appearance ----
	A.setTab_appearance = function (body, me) {
		const pal = this.lookVal("theme"), font = this.lookVal("font"), size = this.lookVal("size"), bub = this.lookVal("bubble"), wall = me.wallpaper || "aurora";
		const B = FSC.brand();
		const art = (c) => `<span class="fsc-th-art" style="background:${c[0]}"><i style="background:${c[1]}"></i><span><b style="background:${c[1]};border:1px solid ${c[2]}"></b><b style="background:var(--ac)"></b></span></span>`;
		body.innerHTML = `<div class="fsc-preview"><div class="fsc-pv-hd">${avatar({ full_name: "Ayesha Malik", user: "ayesha" }, 26)}<span>Ayesha Malik</span><small>${__("online")}</small></div><div class="fsc-msgs">
<div class="fsc-msg in first"><div class="fsc-bub"><div class="fsc-text">${__("Line 3 is at 640 pcs, on track for today's target")} 💪<span class="fsc-meta-sp"></span><span class="fsc-meta">${esc(FSC.h24 ? "10:24" : "10:24 AM")}</span></div></div></div>
<div class="fsc-msg out first"><div class="fsc-bub"><div class="fsc-text">${__("Great work! Please share the QC report")} <span class="fsc-mention">@Ayesha</span><span class="fsc-meta-sp"></span><span class="fsc-meta">${esc(FSC.h24 ? "10:25" : "10:25 AM")} <span class="fsc-tick read">${I("check2", 15)}</span></span></div></div></div></div></div>
<h5>${__("Theme")}</h5><div class="fsc-thgrid">${THEMES.map(([k, t, d, c]) => `<button class="fsc-th ${pal === k ? "on" : ""}" data-th="${k}">${art(c)}<span>${t}</span></button>`).join("")}<button class="fsc-th fsc-th-auto ${pal === "auto" ? "on" : ""}" data-th="auto"><span class="fsc-th-art"></span><span>${__("Match system")}</span></button></div>
<h5>${__("Font")}</h5><div class="fsc-fontgrid">${FONTS.map((f) => `<button class="fsc-font ${font === f ? "on" : ""}" data-ff="${esc(f)}" style="font-family:${esc(fontStack(f))}"><big>Aa</big><small>${esc(f === "Inter" ? f + " · " + __("default") : f)}</small></button>`).join("")}</div>
<h5>${__("Text size")}</h5><div class="fsc-sizes"><span class="a1">A</span><div class="fsc-steps">${SIZES.map(([k, t]) => `<button class="${size === k ? "on" : ""}" data-sz="${k}" title="${t}"><i></i><span>${t}</span></button>`).join("")}</div><span class="a2">A</span></div>
<h5 style="margin-top:30px">${__("Message style")}</h5><div class="fsc-bgrid">${BUBBLES.map(([k, t]) => `<button class="fsc-bs b-${k} ${bub === k ? "on" : ""}" data-bs="${k}"><em></em><em></em><span>${t}</span></button>`).join("")}</div>
<h5>${__("Chat wallpaper")}</h5><div class="fsc-walls">${WALLS.map(([k, t]) => `<button class="w-${k} ${wall === k ? "on" : ""}" data-w="${k}"><i></i><span>${t}</span></button>`).join("")}</div>
<div class="fsc-set-note">${I("palette")}<span>${__("The accent colour, logo and company defaults are set by your administrator.")}${this.isAdmin ? ` <a data-s="co">${__("Open company settings")}</a>` : ""}</span></div>`;
		const pick = (sel, attr, fn) => body.querySelectorAll(sel).forEach((b) => b.addEventListener("click", () => { body.querySelectorAll(sel).forEach((x) => x.classList.toggle("on", x === b)); fn(b.dataset[attr]); }));
		pick("[data-th]", "th", (v) => this.setLook("theme", v));
		pick("[data-ff]", "ff", (v) => this.setLook("font_family", v));
		pick("[data-sz]", "sz", (v) => this.setLook("font_size", v));
		pick("[data-bs]", "bs", (v) => this.setLook("bubble", v));
		pick("[data-w]", "w", (v) => { this.meInfo.wallpaper = v; this.applyWallpaper(); this.saveProf({ wallpaper: v }); });
		this.bindToggles(body);
		const co = body.querySelector('[data-s="co"]'); if (co) co.addEventListener("click", () => { this.closeLayer(); this.hide(); frappe.set_route("Form", "FiberTalk Settings"); });
		void B;
	};

	// ---- notifications ----
	A.setTab_notifications = function (body, me) {
		const tone = this.pref("tone", "chime"), vol = cint(this.pref("volume", 70)), qOn = cint(this.pref("quiet_on", 0));
		const denied = window.Notification && Notification.permission === "denied";
		body.innerHTML = `<h5>${__("Alerts")}</h5><div class="fsc-set-card">
${tg("sound", __("Sounds"), __("Play a tone for new messages"), me.sound)}
${tg("desktop_notify", __("Desktop notifications"), denied ? __("Blocked by the browser — allow notifications for this site") : __("Show a pop-up when the tab is in the background"), me.desktop_notify)}
${tg("notify_mentions_only", __("Groups: only when I'm @mentioned"), __("Direct chats still alert you as usual"), cint(this.pref("notify_mentions_only", 0)), "x")}
${tg("hide_preview", __("Hide message text in pop-ups"), __("Show only who wrote — useful on shared screens"), cint(this.pref("hide_preview", 0)), "x")}</div>
<h5>${__("Tone")}</h5><div class="fsc-tones">${TONES.map(([k, t]) => `<button class="fsc-tone ${tone === k ? "on" : ""}" data-tone="${k}">${I("volume", 15)}${t}</button>`).join("")}</div>
<div class="fsc-set-card" style="margin-top:10px"><div class="fsc-set-row"><div><b>${__("Volume")}</b><small data-s="volv">${vol}%</small></div><input class="fsc-range" type="range" min="0" max="100" step="5" value="${vol}" data-s="vol"></div></div>
<h5>${__("Quiet hours")}</h5><div class="fsc-set-card">${tg("quiet_on", __("Mute alerts on a schedule"), __("@mentions still get through"), qOn, "x")}
<div class="fsc-set-row"><div><b>${__("From – to")}</b><small>${__("Every day, in your local time")}</small></div><div class="fsc-quiet"><input type="time" data-q="quiet_from" value="${esc(this.pref("quiet_from", "21:00"))}"><span>${__("to")}</span><input type="time" data-q="quiet_to" value="${esc(this.pref("quiet_to", "08:00"))}"></div></div></div>
${this.inQuiet() ? `<div class="fsc-set-note">${I("quiet")}${__("Quiet hours are on right now.")}</div>` : ""}`;
		this.bindToggles(body);
		body.querySelectorAll("[data-tone]").forEach((b) => b.addEventListener("click", () => { body.querySelectorAll("[data-tone]").forEach((x) => x.classList.toggle("on", x === b)); FSC.tone(b.dataset.tone, cint(this.pref("volume", 70))); this.setPref("tone", b.dataset.tone); }));
		const v = body.querySelector('[data-s="vol"]');
		v.addEventListener("input", () => { body.querySelector('[data-s="volv"]').textContent = v.value + "%"; });
		v.addEventListener("change", () => { this.setPref("volume", cint(v.value)); FSC.tone(this.pref("tone", "chime"), cint(v.value)); });
		body.querySelectorAll("[data-q]").forEach((i) => i.addEventListener("change", () => { if (/^\d\d:\d\d$/.test(i.value)) this.setPref(i.dataset.q, i.value); }));
	};

	// ---- chats ----
	A.setTab_chats = function (body, me) {
		const sort = this.pref("sort", "recent"), size = FSC.float && FSC.float.classList.contains("compact") ? "compact" : "large";
		body.innerHTML = `<h5>${__("Typing")}</h5><div class="fsc-set-card">
${tg("enter_to_send", __("Enter is send"), __("Shift+Enter always adds a new line"), me.enter_to_send)}
${tg("spell", __("Spell check"), __("Underline spelling mistakes while you type"), cint(this.pref("spell", 1)), "x")}</div>
<h5>${__("Chat list")}</h5><div class="fsc-set-card"><div class="fsc-set-row"><div><b>${__("Sort chats by")}</b><small>${__("Pinned chats always stay on top")}</small></div><select data-s="sort"><option value="recent" ${sort === "recent" ? "selected" : ""}>${__("Most recent")}</option><option value="unread" ${sort === "unread" ? "selected" : ""}>${__("Unread first")}</option><option value="name" ${sort === "name" ? "selected" : ""}>${__("Name (A–Z)")}</option></select></div>
${tg("clock24", __("24-hour clock"), __("Show 14:30 instead of 2:30 PM"), cint(this.pref("clock24", 0)), "x")}
<div class="fsc-set-row"><div><b>${__("Chat window size")}</b><small>${__("Size of the pop-up window")}</small></div><div class="fsc-seg" data-s="wsize"><button data-v="large" class="${size === "large" ? "on" : ""}">${__("Large")}</button><button data-v="compact" class="${size === "compact" ? "on" : ""}">${__("Compact")}</button></div></div></div>
<h5>${__("Tidy up")}</h5><div class="fsc-set-card"><div class="fsc-set-row"><div><b>${__("Mark all chats as read")}</b><small>${__("Clears every unread badge")}</small></div><button class="fsc-btn ghost" data-s="allread">${I("markread", 15)} ${__("Mark read")}</button></div>
<div class="fsc-set-row"><div><b>${__("Unsent drafts")}</b><small>${__("{0} chats have a draft", [this.draftRooms().length])}</small></div><button class="fsc-btn ghost" data-s="cleardrafts" ${this.draftRooms().length ? "" : "disabled"}>${I("trash", 15)} ${__("Clear drafts")}</button></div></div>`;
		this.bindToggles(body);
		body.querySelector('[data-s="sort"]').addEventListener("change", (e) => { this.setPref("sort", e.target.value).then(() => this.renderList()); this.renderList(); });
		body.querySelectorAll('[data-s="wsize"] button').forEach((b) => b.addEventListener("click", () => {
			b.parentElement.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
			if (FSC.setWindowSize) FSC.setWindowSize(b.dataset.v === "compact", true);
			this.flashSaved();
		}));
		body.querySelector('[data-s="allread"]').addEventListener("click", () => this.markAllRead());
		body.querySelector('[data-s="cleardrafts"]').addEventListener("click", () => { this.draftRooms().forEach((k) => this.S.drafts.delete(k)); this.renderChips(); this.renderList(); this.setTab("chats"); this.flashSaved(); });
		const ck = body.querySelector('[data-x="clock24"]'); if (ck) ck.addEventListener("change", () => setTimeout(() => { this.renderList(); if (this.S.cur) this.openRoom(this.S.cur, { keep: true }); }, 50));
	};

	// ---- privacy ----
	A.setTab_privacy = function (body, me) {
		const names = {}; this.S.rooms.forEach((r) => r.members.forEach((m) => (names[m.user] = m.full_name)));
		const bl = me.blocked || [];
		body.innerHTML = `<h5>${__("Visibility")}</h5><div class="fsc-set-card">
${tg("show_last_seen", __("Last seen & online"), __("If off, you won't see others' last seen either"), me.show_last_seen)}
${tg("send_read_receipts", __("Read receipts"), __("If off, people won't see blue ticks from you"), me.send_read_receipts)}</div>
<h5>${__("Blocked contacts")}</h5><div class="fsc-set-card">${bl.length ? bl.map((u) => `<div class="fsc-blk">${avatar({ user: u, full_name: names[u] || u }, 30)}<b>${esc(names[u] || u)}</b><button class="fsc-btn ghost" data-ub="${esc(u)}" style="padding:4px 10px">${__("Unblock")}</button></div>`).join("") : `<div class="fsc-set-row"><div><small>${__("You haven't blocked anyone.")}</small></div></div>`}</div>
<div class="fsc-set-note">${I("lock")}${__("Chats and files are visible only to the people in them, and stay inside your company's ERP.")}</div>`;
		this.bindToggles(body);
		body.querySelectorAll("[data-ub]").forEach((b) => b.addEventListener("click", async () => { await call("block", { user: b.dataset.ub, on: 0 }); this.meInfo.blocked = (this.meInfo.blocked || []).filter((x) => x !== b.dataset.ub); this.flashSaved(); this.setTab("privacy"); }));
	};

	// ---- quick replies ----
	A.setTab_replies = function (body, me) {
		const sn = me.snippets || [];
		body.innerHTML = `<div class="fsc-set-note" style="margin-top:14px">${I("quick")}${__("Type / in the message box to insert a quick reply.")}</div>
<h5>${__("Your quick replies")} (${sn.length})</h5><div class="fsc-snl">${sn.map((s) => `<div><code>/${esc(s.k)}</code><span>${esc(s.t)}</span></div>`).join("") || `<small class="fsc-muted">${__("No quick replies yet.")}</small>`}</div>
<button class="fsc-btn pri" data-s="man" style="margin-top:14px">${I("edit", 15)} ${__("Add or edit quick replies")}</button>`;
		body.querySelector('[data-s="man"]').addEventListener("click", () => { this.closeLayer(); this.snippetManager(); });
	};

	// ---- shortcuts ----
	A.setTab_shortcuts = function (body) {
		const rows = [["Ctrl + Alt + N", __("New chat")], ["Ctrl + Alt + K", __("Quick switch to any chat")], ["Enter", __("Send message")], ["Shift + Enter", __("New line")], ["↑", __("Edit your last message")], ["Esc", __("Cancel reply / close window")], ["/", __("Insert a quick reply")], ["@", __("Mention someone (@all for everyone)")], [__("Double-click"), __("Reply to a message")], [__("Right-click"), __("Message or chat menu")], ["*bold*", __("Bold")], ["_italic_", __("Italic")], ["~strike~", __("Strikethrough")], ["`code`", __("Code")]];
		body.innerHTML = `<h5>${__("Keyboard and formatting")}</h5><div class="fsc-keys2">${rows.map(([k, t]) => `<div><span>${t}</span><kbd>${esc(k)}</kbd></div>`).join("")}</div>`;
	};
	A.shortcuts = function () { this.openSettings("shortcuts"); };

	// ================= side menu =================
	const oldSide = A.a_sidemenu;
	A.a_sidemenu = function (el, e) {
		oldSide.call(this, el, e);
		const m = this._menu; if (!m) return;
		m.querySelectorAll("button").forEach((b) => {
			const t = b.textContent.trim();
			if (t === __("FiberTalk Settings (admin)")) b.querySelector("span").textContent = __("Company settings");
			if (t === __("Select chats to mark read")) b.querySelector("span").textContent = __("Mark all as read");
		});
		const add = (label, ic, fn) => { const b = document.createElement("button"); b.innerHTML = `${I(ic, 16)}<span>${esc(label)}</span>`; b.addEventListener("click", () => { this.closeMenu(); fn(); }); m.appendChild(b); };
		add(__("Appearance"), "palette", () => this.openSettings("appearance"));
		if (!FSC.pageHost && FSC.openFull) add(__("Open full screen"), "expand", () => FSC.openFull());
	};

})();
