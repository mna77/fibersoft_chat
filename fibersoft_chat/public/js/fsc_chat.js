/* FiberTalk — core: state, realtime, shell, chat list and conversation */
(function () {
	"use strict";
	if (window.FSC) return;
	const FSC = (window.FSC = {});
	const esc = (s) => frappe.utils.escape_html(s == null ? "" : String(s));
	const call = (m, args) => frappe.xcall("fibersoft_chat.api." + m, args || {});
	const store = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || "null"); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } };
	FSC.esc = esc; FSC.call = call; FSC.store = store;

	// ---------- icons ----------
	const P = Object.assign({}, window.FSC_ICONS || {});
	FSC.P = P;
	const I = (n, s) => `<svg class="fsc-i" width="${s || 19}" height="${s || 19}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${P[n] || ""}</svg>`;
	FSC.I = I;

	// ---------- formatting ----------
	const sysTZ = () => (frappe.boot.time_zone && frappe.boot.time_zone.system) || null;
	const toM = (at) => { if (!at) return null; const s = String(at).slice(0, 19); try { return frappe.datetime.convert_to_user_tz(s, false); } catch (e) { return moment(s); } };
	const nowSys = () => { const m = sysTZ() && moment.tz ? moment().tz(sysTZ()) : moment(); return m.format("YYYY-MM-DD HH:mm:ss.SSS") + "999"; };
	const hm = (at) => { const m = toM(at); return m ? m.format(FSC.h24 ? "HH:mm" : "h:mm A") : ""; };
	const dayLabel = (at) => {
		const m = toM(at); if (!m) return "";
		const t = moment().startOf("day"), d = m.clone().startOf("day"), diff = t.diff(d, "days");
		if (diff === 0) return __("Today"); if (diff === 1) return __("Yesterday");
		if (diff < 7) return m.format("dddd"); return m.format("D MMMM YYYY");
	};
	const listTime = (at) => {
		const m = toM(at); if (!m) return "";
		const diff = moment().startOf("day").diff(m.clone().startOf("day"), "days");
		if (diff === 0) return m.format(FSC.h24 ? "HH:mm" : "h:mm A"); if (diff === 1) return __("Yesterday"); if (diff < 7) return m.format("dddd"); return m.format("DD/MM/YYYY");
	};
	const lastSeen = (p) => {
		if (!p) return "";
		if (p.online) return __("online");
		if (!p.last_seen) return "";
		const m = toM(p.last_seen), diff = moment().startOf("day").diff(m.clone().startOf("day"), "days");
		if (diff === 0) return __("last seen today at {0}", [m.format("h:mm A")]);
		if (diff === 1) return __("last seen yesterday at {0}", [m.format("h:mm A")]);
		return __("last seen {0}", [m.format("DD/MM/YYYY")]);
	};
	const dur = (s) => { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
	const size = (b) => { b = +b || 0; if (b < 1024) return b + " B"; if (b < 1048576) return (b / 1024).toFixed(0) + " KB"; return (b / 1048576).toFixed(1) + " MB"; };
	const EMOJI_RE = /^(?:\p{Extended_Pictographic}|\p{Emoji_Component}|‍|️|\s)+$/u;
	const fmt = (txt, members) => {
		let s = esc(txt || "");
		const codes = [];
		s = s.replace(/```([\s\S]+?)```/g, (m, c) => { codes.push(`<pre class="fsc-code">${c}</pre>`); return `\u0000${codes.length - 1}\u0000`; });
		s = s.replace(/`([^`\n]+)`/g, (m, c) => { codes.push(`<code>${c}</code>`); return `\u0000${codes.length - 1}\u0000`; });
		s = s.replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])/g, (u) => {
			const d = u.match(FSC.deskRe);
			if (d && u.indexOf(location.host) > -1) { const dt = d[1].replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()); let dn = d[2]; try { dn = decodeURIComponent(d[2].replace(/&amp;/g, "&")); } catch (e) { /* malformed link */ } return `<a class="fsc-erplink" href="${u}">${I("erp", 13)}<span>${esc(dt)}</span><b>${esc(dn)}</b></a>`; }
			return `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`;
		});
		s = s.replace(/(^|[\s(>])\*([^*\n]+)\*(?=[\s).,!?<]|$)/g, "$1<b>$2</b>").replace(/(^|[\s(>])_([^_\n]+)_(?=[\s).,!?<]|$)/g, "$1<i>$2</i>").replace(/(^|[\s(>])~([^~\n]+)~(?=[\s).,!?<]|$)/g, "$1<s>$2</s>");
		(members || []).forEach((m) => { if (!m.full_name) return; const n = esc(m.full_name); s = s.split("@" + n).join(`<span class="fsc-mention" data-user="${esc(m.user)}">@${n}</span>`); });
		s = s.replace(/\n/g, "<br>").replace(/\u0000(\d+)\u0000/g, (m, i) => codes[+i]);
		return s;
	};
	const bigEmoji = (t) => { t = (t || "").trim(); if (!t || t.length > 24 || !EMOJI_RE.test(t)) return 0; const n = Array.from(t.replace(/\s|️|‍/g, "")).length; return n <= 3 ? n : 0; };
	const COLORS = ["#e5484d", "#f76b15", "#ad7f58", "#46a758", "#12a594", "#0090ff", "#3e63dd", "#8e4ec6", "#d6409f", "#e54666", "#978365", "#29a383"];
	const hue = (s) => { let h = 0; for (const c of String(s || "")) h = (h * 31 + c.charCodeAt(0)) >>> 0; return COLORS[h % COLORS.length]; };
	const initials = (n) => (String(n || "?").trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("") || "?").toUpperCase();
	const avatar = (o, sz, cls) => {
		sz = sz || 40;
		const img = o && o.image, name = (o && (o.full_name || o.title)) || "?";
		if (o && o.type === "Group" && !img) { const h = hue(o.name || name); return `<span class="fsc-av grp ${cls || ""}" style="width:${sz}px;height:${sz}px;background:linear-gradient(145deg,${h},color-mix(in srgb,${h} 70%,#0f172a))">${I("users", Math.round(sz * 0.5))}</span>`; }
		if (img) return `<span class="fsc-av ${cls || ""}" style="width:${sz}px;height:${sz}px"><img src="${esc(img)}" alt="" loading="lazy"></span>`;
		return `<span class="fsc-av ${cls || ""}" style="width:${sz}px;height:${sz}px;background:${hue(o && (o.user || o.name || name))};font-size:${Math.round(sz * 0.38)}px">${esc(initials(name))}</span>`;
	};
	FSC.brand = () => Object.assign({ title: "FiberTalk", logo: "/assets/fibersoft_chat/images/fibersoft-erp.png", accent: "#171717", launcher: "Automatic", theme: "neutral", size: "Large" }, (frappe.boot.fsc && frappe.boot.fsc.settings && frappe.boot.fsc.settings.brand) || {});
	FSC.slug = (x) => String(x || "").toLowerCase().replace(/\s+/g, "-");
	FSC.dotCls = (st) => ({ Busy: "busy", Away: "away", "In a meeting": "meet", "On leave": "leave" })[st] || "";
	FSC.launchIcon = (sz) => FSC.brand().icon === "chat" ? I("chat", sz) : `<img class="fsc-logo-ic" src="${esc(FSC.brand().logo)}" alt="" style="width:${sz + 4}px;height:${sz + 4}px">`;
	FSC.formUrl = (dt, dn) => { try { return frappe.utils.get_form_link(dt, dn); } catch (e) { return `${(frappe.boot.fsc && frappe.boot.fsc.desk) || "/app"}/${frappe.router.slug(dt)}/${encodeURIComponent(dn)}`; } };
	FSC.deskRe = /^https?:\/\/[^/]+\/(?:app|desk)\/([a-z0-9-]+)\/([^\s?#<]+)/i;
	Object.assign(FSC, { toM, hm, dayLabel, listTime, lastSeen, dur, size, fmt, bigEmoji, hue, avatar, initials, nowSys });

	const typeIcon = { Image: "image", Video: "video", Audio: "headphones", Voice: "mic", File: "file", Document: "erp", Poll: "poll" };
	const typeLabel = (t) => ({ Image: __("Photo"), Video: __("Video"), Audio: __("Audio"), Voice: __("Voice message"), File: __("Document"), Document: __("Document"), Poll: __("Poll") })[t] || "";
	FSC.typeIcon = typeIcon; FSC.typeLabel = typeLabel;

	// ---------- the app ----------
	class App {
		constructor() {
			this.S = { rooms: new Map(), msgs: new Map(), typing: new Map(), pres: new Map(), cur: null, filter: "all", archived: false, q: "", drafts: new Map(), sel: new Set() };
			this.ready = false;
			this.open = false;
			this.root = document.createElement("div");
			this.root.className = "fsc-app";
			this.root.innerHTML = this.shellHTML();
			this.$ = (k) => this.root.querySelector(`[data-k="${k}"]`);
			this.bindShell();
		}
		get me() { return this.meInfo ? this.meInfo.user : frappe.session.user; }
		shellHTML() {
			const B = FSC.brand();
			const rail = [["chats", "chat", __("Chats")], ["mentions", "at", __("Mentions")], ["starred", "star", __("Starred")], ["scheduled", "schedule", __("Scheduled")], ["archived", "archive", __("Archived")]];
			return `<nav class="fsc-rail" data-k="rail"><div class="fsc-rail-logo" title="${esc(B.title)}"><img src="${esc(B.logo)}" alt=""></div>
	${rail.map(([k, ic, t]) => `<button class="fsc-rb ${k === "chats" ? "on" : ""}" data-a="view" data-v="${k}" title="${t}">${I(ic, 19)}<i class="fsc-rbadge" data-k="rb-${k}"></i><span>${t}</span></button>`).join("")}
	<button class="fsc-rb" data-a="view" data-v="insights" data-k="rb-ins" title="${__("Insights")}" hidden>${I("chart", 19)}<span>${__("Insights")}</span></button>
	<span class="fsc-sp"></span>
	<button class="fsc-rb" data-a="theme" title="${__("Light / dark")}" data-k="themebtn">${I("moon", 18)}</button>
	<button class="fsc-rb" data-a="profile" title="${__("Settings")}" data-k="setbtn">${I("settings", 18)}</button>
	<button class="fsc-me" data-a="status" title="${__("Status")}" data-k="meav"></button></nav>
<aside class="fsc-side">
	<header class="fsc-side-hd"><div class="fsc-side-t"><b data-k="viewtitle">${__("Chats")}</b><small data-k="viewsub"></small></div><span class="fsc-sp"></span>
		<button class="fsc-ib" data-a="newchat" title="${__("New chat")} (Ctrl+Alt+N)">${I("newchat", 18)}</button><button class="fsc-ib" data-a="sidemenu" title="${__("Menu")}">${I("more")}</button></header>
	<div class="fsc-search"><span>${I("search", 17)}</span><input data-k="q" placeholder="${__("Search or start a new chat")}" autocomplete="off"><button class="fsc-ib sm" data-a="clearq" hidden>${I("x", 16)}</button></div>
	<div class="fsc-chips" data-k="chips"></div>
	<div class="fsc-list" data-k="list"></div>
	<div class="fsc-drawer" data-k="ldrawer"></div>
</aside>
<main class="fsc-main" data-k="main">
	<div class="fsc-welcome" data-k="welcome"><div class="fsc-wl-art"><img src="${esc(B.logo)}" alt=""><span>${I("chat", 28)}</span></div><h2>${esc(B.title)}</h2><p>${__("Send messages, voice notes, photos, files and ERP documents to your team — right inside Fibersoft ERP.")}</p><div class="fsc-wl-acts"><button class="fsc-wl-a" data-a="newchat">${I("edit", 20)}<b>${__("New chat")}</b><small>Ctrl+Alt+N</small></button><button class="fsc-wl-a" data-a="newgroup">${I("users", 20)}<b>${__("New group")}</b><small>${__("Team rooms")}</small></button><button class="fsc-wl-a" data-a="broadcastnew">${I("broadcast", 20)}<b>${__("Broadcast")}</b><small>${__("One message, many people")}</small></button><button class="fsc-wl-a" data-a="jumper">${I("bolt", 20)}<b>${__("Quick switch")}</b><small>Ctrl+Alt+K</small></button></div><div class="fsc-wl-k"><span>${I("lock", 14)} ${__("Private to your company")}</span><span>${I("shield", 14)} ${__("Stays inside your ERP")}</span></div></div>
	<section class="fsc-conv" data-k="conv" hidden></section>
</main>
<aside class="fsc-info" data-k="info"></aside>
<div class="fsc-layer" data-k="layer"></div>`;
		}
		bindShell() {
			this.root.addEventListener("click", (e) => {
				const a = e.target.closest("[data-a]");
				if (!a || !this.root.contains(a)) return;
				const fn = this["a_" + a.dataset.a];
				if (fn) { e.preventDefault(); fn.call(this, a, e); }
			});
			const q = this.$("q");
			q.addEventListener("input", () => { this.S.q = q.value.trim(); this.root.querySelector('[data-a="clearq"]').hidden = !q.value; clearTimeout(this._qt); this._qt = setTimeout(() => this.renderList(), 160); });
			q.addEventListener("keydown", (e) => { if (e.key === "Escape") this.a_clearq(); if (e.key === "Enter") { const f = this.$("list").querySelector(".fsc-item"); if (f) f.click(); } });
			this.$("list").addEventListener("contextmenu", (e) => { const it = e.target.closest(".fsc-item[data-room]"); if (it) { e.preventDefault(); this.roomMenu(it.dataset.room, e); } });
		}
		a_clearq() { const q = this.$("q"); q.value = ""; this.S.q = ""; this.root.querySelector('[data-a="clearq"]').hidden = true; this.renderList(); }

		// ---------- boot ----------
		async boot() {
			const b = await call("bootstrap");
			this.meInfo = b.me; this.settings = b.settings; this.canGroup = b.can_group; this.isAdmin = b.is_admin; this.hidden = new Set(b.hidden || []);
			if (b.settings.brand && frappe.boot.fsc) frappe.boot.fsc.settings.brand = b.settings.brand;
			this.$("rb-ins").hidden = !b.is_admin;
			this.applyLook && this.applyLook();
			this.S.rooms.clear();
			b.rooms.forEach((r) => this.S.rooms.set(r.name, r));
			b.rooms.forEach((r) => r.members.forEach((m) => this.S.pres.set(m.user, { online: m.online, last_seen: m.last_seen, status: m.status })));
			this.ready = true;
			this.paintMe();
			this.applyWallpaper();
			this.renderChips(); this.renderList(); this.updateBadge();
			if (this.S.cur && this.S.rooms.has(this.S.cur)) this.openRoom(this.S.cur, { keep: true });
			call("mark_delivered").catch(() => {});
		}
		applyWallpaper() { let w = (this.meInfo && this.meInfo.wallpaper) || "aurora"; if (w === "doodle") w = "aurora"; this.root.dataset.wall = w; }
		paintMe() { const st = (this.meInfo && this.meInfo.status) || "Available"; this.$("meav").innerHTML = avatar(this.meInfo, 30) + `<i class="fsc-st st-${FSC.slug(st)}"></i>`; }

		// ---------- chat list ----------
		renderChips() {
			const f = this.S.filter, n = this.unreadChats();
			const labels = new Set(); this.S.rooms.forEach((r) => (r.labels || []).forEach((l) => labels.add(l)));
			const chips = [["all", __("All")], ["unread", __("Unread") + (n ? ` <i>${n}</i>` : "")], ["direct", __("People")], ["groups", __("Groups")]].concat(Array.from(labels).sort().map((l) => ["label:" + l, `${I("label", 12)} ${esc(l)}`]));
			this.$("chips").innerHTML = chips.map(([k, l]) => `<button class="fsc-chip ${f === k ? "on" : ""}" data-a="chip" data-v="${k}">${l}</button>`).join("");
		}
		a_chip(b) { this.S.filter = b.dataset.v; this.S.archived = false; this.renderChips(); this.renderList(); }
		unreadChats() { let n = 0; this.S.rooms.forEach((r) => { if (!r.archived && (r.unread || r.mark_unread)) n++; }); return n; }
		muted(r) { return r.muted_until && r.muted_until > nowSys(); }
		sortedRooms() {
			const arr = Array.from(this.S.rooms.values());
			arr.sort((a, b) => (b.pinned - a.pinned) || (b.pinned && a.pinned ? String(b.pinned_at).localeCompare(String(a.pinned_at)) : 0) || String(b.last_at || "").localeCompare(String(a.last_at || "")));
			return arr;
		}
		previewHTML(r) {
			const ty = this.S.typing.get(r.name);
			const live = ty && Object.entries(ty).filter(([, v]) => Date.now() - v.t < 6500);
			if (live && live.length) {
				const [u, v] = live[0], who = r.type === "Group" ? esc(this.uname(u, r).split(" ")[0]) + " " : "";
				return `<span class="fsc-typing">${who}${v.state === "recording" ? __("is recording audio…") : __("is typing…")}</span>`;
			}
			const d = this.S.drafts.get(r.name);
			if (d && d.trim() && r.name !== this.S.cur) return `<span class="fsc-draft">${__("Draft")}:</span> ${esc(d.slice(0, 60))}`;
			const l = r.last;
			if (!l) return r.type === "Group" ? `<span class="fsc-muted">${r.left ? __("You're no longer a member") : esc(r.description || __("Group created"))}</span>` : `<span class="fsc-muted">${esc(r.about || "")}</span>`;
			if (l.deleted) return `<span class="fsc-muted">${I("ban", 14)} ${l.sender === this.me ? __("You deleted this message") : __("This message was deleted")}</span>`;
			let pre = "";
			if (l.type !== "System") {
				if (l.sender === this.me) pre = this.ticks({ sender: this.me, at: l.at, id: l.id }, r, 16) + " ";
				else if (r.type === "Group") pre = `<span class="fsc-who">${esc(this.uname(l.sender, r).split(" ")[0])}:</span> `;
			}
			let body = esc(l.text || "");
			if (typeIcon[l.type]) body = `${I(typeIcon[l.type], 15)} ${l.type === "Voice" ? dur(l.dur) : esc(l.text || l.fname || typeLabel(l.type))}`;
			return pre + body;
		}
		itemHTML(r) {
			const p = r.type === "Direct" ? this.S.pres.get(r.peer) : null;
			const un = r.unread || (r.mark_unread ? "" : 0);
			const act = r.name === this.S.cur ? "on" : "";
			return `<div class="fsc-item ${act} ${r.unread || r.mark_unread ? "un" : ""}" data-room="${esc(r.name)}" data-a="open">
	<div class="fsc-av-w">${avatar(r, 42)}${p && p.online ? `<i class="fsc-dot ${FSC.dotCls(p.status)}"></i>` : ""}</div>
	<div class="fsc-it-b"><div class="fsc-it-r1"><b>${esc(r.title || __("Group"))}</b>${(r.labels || []).slice(0, 2).map((l) => `<em class="fsc-lbl" style="--lc:${hue(l)}">${esc(l)}</em>`).join("")}<time>${esc(listTime(r.last && r.last.at ? r.last.at : r.last_at))}</time></div>
	<div class="fsc-it-r2"><span class="fsc-pv">${this.previewHTML(r)}</span><span class="fsc-it-ic">${this.muted(r) ? I("bellx", 15) : ""}${r.mention ? `<i class="fsc-at">@</i>` : ""}${r.pinned ? I("pin", 15) : ""}${un || r.mark_unread ? `<i class="fsc-badge ${this.muted(r) ? "m" : ""}">${un || ""}</i>` : ""}<button class="fsc-it-menu" data-a="itemmenu" title="${__("Menu")}">${I("chevd", 18)}</button></span></div></div></div>`;
		}
		renderList() {
			if (!this.ready) return;
			const box = this.$("list"), q = this.S.q.toLowerCase();
			if (q) return this.renderSearch(box, q);
			let rooms = this.sortedRooms();
			const arch = rooms.filter((r) => r.archived);
			if (this.S.archived) rooms = arch;
			else {
				rooms = rooms.filter((r) => !r.archived);
				const f = this.S.filter;
				if (f === "unread") rooms = rooms.filter((r) => r.unread || r.mark_unread || r.name === this.S.cur);
				if (f === "groups") rooms = rooms.filter((r) => r.type === "Group");
				if (f === "pinned") rooms = rooms.filter((r) => r.pinned);
				if (f === "direct") rooms = rooms.filter((r) => r.type === "Direct");
				if (f === "mentions") rooms = rooms.filter((r) => r.mention);
				if (f.startsWith("label:")) rooms = rooms.filter((r) => (r.labels || []).includes(f.slice(6)));
			}
			let h = "";
			if (this.S.archived) h += `<div class="fsc-arch-hd"><button class="fsc-ib" data-a="archback">${I("chevl")}</button><b>${__("Archived")}</b></div>`;
			else if (arch.length && this.S.filter === "all") { const au = arch.reduce((a, r) => a + (r.unread ? 1 : 0), 0); h += `<div class="fsc-item fsc-arch" data-a="archived"><div class="fsc-av-w"><span class="fsc-av ic">${I("archive", 22)}</span></div><div class="fsc-it-b"><div class="fsc-it-r1"><b>${__("Archived")}</b><time>${au ? `<i class="fsc-badge m">${au}</i>` : arch.length}</time></div></div></div>`; }
			h += rooms.map((r) => this.itemHTML(r)).join("");
			if (!rooms.length) h += `<div class="fsc-empty-l">${I("chat", 36)}<b>${this.S.archived ? __("No archived chats") : this.S.filter === "all" ? __("No chats yet") : __("Nothing here")}</b>${this.S.filter === "all" && !this.S.archived ? `<button class="fsc-btn pri" data-a="newchat">${I("plus", 16)} ${__("Start a chat")}</button>` : ""}</div>`;
			box.innerHTML = h;
		}
		a_archived() { this.S.archived = true; this.renderList(); }
		a_archback() { this.S.archived = false; this.renderList(); }
		async renderSearch(box, q) {
			const rooms = this.sortedRooms().filter((r) => (r.title || "").toLowerCase().includes(q));
			if (!this._contacts) this._contacts = await call("get_contacts");
			const roomPeers = new Set(rooms.filter((r) => r.type === "Direct").map((r) => r.peer));
			const contacts = this._contacts.filter((c) => !roomPeers.has(c.user) && ((c.full_name || "").toLowerCase().includes(q) || c.user.toLowerCase().includes(q))).slice(0, 12);
			let h = "";
			if (rooms.length) h += `<div class="fsc-sec-t">${__("Chats")}</div>` + rooms.map((r) => this.itemHTML(r)).join("");
			if (contacts.length) h += `<div class="fsc-sec-t">${__("Contacts")}</div>` + contacts.map((c) => this.contactHTML(c)).join("");
			h += `<div class="fsc-sec-t">${__("Messages")}</div><div data-k="msearch"><div class="fsc-loading">${__("Searching…")}</div></div>`;
			box.innerHTML = h;
			const my = (this._sq = q);
			const res = q.length >= 2 ? await call("search", { txt: q }) : [];
			if (my !== this._sq) return;
			const ms = box.querySelector('[data-k="msearch"]');
			if (ms) ms.innerHTML = res.length ? res.map((m) => this.searchHit(m, q)).join("") : `<div class="fsc-empty-s">${__("No messages found")}</div>`;
		}
		contactHTML(c, extra) {
			const p = this.S.pres.get(c.user) || c;
			return `<div class="fsc-item fsc-contact" data-a="${extra || "dm"}" data-user="${esc(c.user)}"><div class="fsc-av-w">${avatar(c, 38)}${p.online ? '<i class="fsc-dot"></i>' : ""}</div><div class="fsc-it-b"><div class="fsc-it-r1"><b>${esc(c.full_name)}</b></div><div class="fsc-it-r2"><span class="fsc-pv fsc-muted">${esc(c.about || c.user)}</span></div></div></div>`;
		}
		searchHit(m, q) {
			const r = this.S.rooms.get(m.room) || {};
			let t = esc(m.content || m.file_name || (m.poll && m.poll.q) || "");
			const i = t.toLowerCase().indexOf(esc(q).toLowerCase());
			if (i >= 0) t = (i > 30 ? "…" + t.slice(i - 30, i) : t.slice(0, i)) + "<mark>" + t.slice(i, i + q.length) + "</mark>" + t.slice(i + q.length, i + q.length + 60);
			return `<div class="fsc-hit" data-a="jump" data-room="${esc(m.room)}" data-id="${esc(m.id)}"><div class="fsc-it-r1"><b>${esc(r.title || "")}</b><time>${esc(listTime(m.at))}</time></div><div class="fsc-pv">${m.sender === this.me ? __("You") + ": " : r.type === "Group" ? esc(this.uname(m.sender, r).split(" ")[0]) + ": " : ""}${t}</div></div>`;
		}
		async a_dm(el) { const r = await call("open_direct", { user: el.dataset.user }); this.upsertRoom(r); this.closeDrawer(); this.a_clearq(); this.openRoom(r.name); }
		a_open(el, e) { if (e.target.closest('[data-a="itemmenu"]')) return; this.openRoom(el.dataset.room); }
		a_itemmenu(el, e) { e.stopPropagation(); this.roomMenu(el.closest(".fsc-item").dataset.room, e); }
		a_jump(el) { this.openRoom(el.dataset.room, { around: el.dataset.id }); }

		roomMenu(name, e) {
			const r = this.S.rooms.get(name); if (!r) return;
			const items = [
				[r.archived ? __("Unarchive chat") : __("Archive chat"), "archive", () => this.roomAct(name, r.archived ? "unarchive" : "archive")],
				this.muted(r) ? [__("Unmute notifications"), "bell", () => this.roomAct(name, "unmute")] : [__("Mute notifications"), "bellx", () => this.muteMenu(name, e)],
				[r.pinned ? __("Unpin chat") : __("Pin chat"), "pin", () => this.roomAct(name, r.pinned ? "unpin" : "pin")],
				r.unread || r.mark_unread ? [__("Mark as read"), "check2", () => this.roomAct(name, "mark_read")] : [__("Mark as unread"), "unread", () => this.roomAct(name, "mark_unread")],
				"-",
				r.type === "Group" && !r.left ? [__("Exit group"), "exit", () => this.exitGroup(name), "danger"] : [__("Delete chat"), "trash", () => this.deleteChat(name), "danger"],
			];
			this.menu(e, items);
		}
		muteMenu(name, e) { this.menu(e, [[__("8 hours"), "clock", () => this.roomAct(name, "mute", 8)], [__("1 week"), "clock", () => this.roomAct(name, "mute", 168)], [__("Always"), "bellx", () => this.roomAct(name, "mute", -1)]], __("Mute notifications for…")); }
		async roomAct(name, action, value) {
			const r = await call("room_action", { room: name, action, value });
			if (action === "mark_read") { const x = this.S.rooms.get(name); if (x) { x.unread = 0; x.mark_unread = 0; x.mention = 0; } }
			else if (r && r.name) this.upsertRoom(r);
			this.renderChips(); this.renderList(); this.updateBadge();
			if (name === this.S.cur) this.renderHeader();
			const t = { archive: __("Chat archived"), unarchive: __("Chat unarchived"), mute: __("Notifications muted"), unmute: __("Notifications unmuted"), pin: __("Chat pinned"), unpin: __("Chat unpinned") }[action];
			if (t) this.toast(t);
		}
		deleteChat(name) {
			const r = this.S.rooms.get(name);
			this.confirm(__("Delete this chat?"), __("Messages will be removed from this device only. {0} can still see them.", [esc(r.title)]), __("Delete chat"), async () => {
				await call("room_action", { room: name, action: "delete" });
				this.removeRoom(name);
			});
		}
		exitGroup(name) {
			const r = this.S.rooms.get(name);
			this.confirm(__("Exit “{0}”?", [esc(r.title)]), __("You will stop receiving messages from this group."), __("Exit group"), async () => { this.upsertRoom(await call("leave_group", { room: name })); this.renderList(); if (name === this.S.cur) this.renderConv(); });
		}
		removeRoom(name) {
			this.S.rooms.delete(name); this.S.msgs.delete(name);
			if (this.S.cur === name) this.closeRoom();
			this.renderList(); this.renderChips(); this.updateBadge();
		}
		upsertRoom(r) {
			const old = this.S.rooms.get(r.name);
			this.S.rooms.set(r.name, r);
			r.members.forEach((m) => { const p = this.S.pres.get(m.user) || {}; this.S.pres.set(m.user, { online: p.online != null && old ? p.online : m.online, last_seen: m.last_seen || p.last_seen, status: m.status || p.status }); });
			return r;
		}
		uname(u, r) {
			if (u === this.me) return __("You");
			const m = r && r.members && r.members.find((x) => x.user === u);
			if (m) return m.full_name || u;
			for (const x of this.S.rooms.values()) { const mm = x.members.find((y) => y.user === u); if (mm) return mm.full_name; }
			return (frappe.user_info && frappe.user_info(u).fullname) || u;
		}
		member(u, r) { return (r && r.members.find((x) => x.user === u)) || { user: u, full_name: this.uname(u, r) }; }

		// ---------- open a chat ----------
		async openRoom(name, opt) {
			opt = opt || {};
			if (!this.S.rooms.has(name)) { try { this.upsertRoom(await call("get_room", { room: name })); } catch (e) { return; } }
			const prev = this.S.cur;
			if (prev && prev !== name) this.saveDraft();
			this.S.cur = name;
			this.S.sel.clear(); this.selecting = false; this.reply = null; this.editing = null;
			this.root.classList.add("has-conv");
			this.$("welcome").hidden = true;
			const conv = this.$("conv"); conv.hidden = false;
			if (prev !== name || !opt.keep) this.renderConv();
			const cache = this.S.msgs.get(name);
			if (opt.around) { await this.loadAround(name, opt.around); }
			else if (!cache || !cache.loaded) { await this.loadMsgs(name); }
			else { this.renderMsgs({ bottom: true }); this.loadNewer(name); }
			this.renderList();
			this.markRead();
			if (this.infoMode && this.infoRoom !== name) this.closeInfo();
			if (!opt.nofocus) setTimeout(() => this.focusComposer(), 30);
		}
		closeRoom() {
			this.saveDraft();
			this.S.cur = null; this.root.classList.remove("has-conv");
			this.$("conv").hidden = true; this.$("welcome").hidden = false;
			this.closeInfo(); this.renderList();
		}
		get room() { return this.S.rooms.get(this.S.cur); }
		renderConv() {
			const r = this.room; if (!r) return;
			const conv = this.$("conv");
			conv.innerHTML = `<header class="fsc-conv-hd" data-k="chd"></header><div class="fsc-pinbar" data-k="pinbar" hidden></div>
<div class="fsc-msgs-w"><div class="fsc-msgs" data-k="msgs"></div><button class="fsc-fab" data-a="tobottom" data-k="fab" hidden>${I("chevd", 22)}<i data-k="fabn"></i></button><div class="fsc-drop" data-k="drop"><div>${I("clip", 34)}<b>${__("Drop files to send")}</b></div></div></div>
<footer class="fsc-foot" data-k="foot"></footer>`;
			this.renderHeader(); this.renderPinbar(); this.renderComposer();
			const box = this.$("msgs");
			box.addEventListener("scroll", () => this.onScroll());
			box.addEventListener("click", (e) => this.onMsgClick(e));
			box.addEventListener("dblclick", (e) => { const b = e.target.closest(".fsc-msg[data-id]"); if (b && !e.target.closest("a,button,audio,video,input,.fsc-voice") && !this.selecting) { window.getSelection && window.getSelection().removeAllRanges(); this.startReply(b.dataset.id); } });
			box.addEventListener("contextmenu", (e) => { const b = e.target.closest(".fsc-msg[data-id]"); if (b && !e.target.closest("a")) { e.preventDefault(); this.msgMenu(b.dataset.id, e); } });
			this.bindDrop(conv.querySelector(".fsc-msgs-w"));
		}
		renderHeader() {
			const r = this.room, hd = this.$("chd"); if (!r || !hd) return;
			let sub = "";
			const ty = this.S.typing.get(r.name), live = ty && Object.entries(ty).filter(([, v]) => Date.now() - v.t < 6500);
			if (live && live.length) {
				sub = `<span class="fsc-typing">${r.type === "Group" ? esc(this.uname(live[0][0], r).split(" ")[0]) + " " : ""}${live[0][1].state === "recording" ? __("is recording audio…") : __("is typing…")}</span>`;
			} else if (r.type === "Direct") {
				const pp = this.S.pres.get(r.peer);
				sub = r.blocked ? __("Blocked") : pp && pp.online && pp.status && pp.status !== "Available" ? `<span class="fsc-stx st-${FSC.slug(pp.status)}">${esc(__(pp.status))}</span>` : esc(lastSeen(pp));
			} else {
				sub = esc(r.members.map((m) => (m.user === this.me ? __("You") : m.full_name)).sort((a, b) => (a === __("You")) - (b === __("You"))).join(", "));
			}
			hd.innerHTML = `<button class="fsc-ib fsc-back" data-a="closeroom" title="${__("Back")}">${I("chevl")}</button><div class="fsc-hd-who" data-a="info">${avatar(r, 40)}<div><b>${esc(r.title)}</b><small>${sub || (r.type === "Direct" ? esc(r.about || "") : "")}</small></div></div><span class="fsc-sp"></span>
${r.disappearing && r.disappearing !== "Off" ? `<span class="fsc-tag" title="${__("Disappearing messages")}">${I("timer", 15)} ${esc(__(r.disappearing))}</span>` : ""}
<button class="fsc-ib" data-a="convsearch" title="${__("Search in chat")}">${I("search")}</button><button class="fsc-ib" data-a="convmenu" title="${__("Menu")}">${I("more")}</button>`;
		}
		a_closeroom() { this.closeRoom(); }
		a_info() { this.openInfo("room"); }
		a_convsearch() { this.openInfo("search"); }
		a_convmenu(el, e) {
			const r = this.room;
			const items = [
				[r.type === "Group" ? __("Group info") : __("Contact info"), "info", () => this.openInfo("room")],
				[__("Select messages"), "select", () => this.startSelect()],
				this.muted(r) ? [__("Unmute notifications"), "bell", () => this.roomAct(r.name, "unmute")] : [__("Mute notifications"), "bellx", () => this.muteMenu(r.name, e)],
				this.settings.allow_disappearing ? [__("Disappearing messages"), "timer", () => this.disappearDialog()] : null,
				[__("Starred messages"), "star", () => this.openInfo("starred")],
				[__("Media, links and docs"), "image", () => this.openInfo("media")],
				"-",
				[__("Clear chat"), "x", () => this.confirm(__("Clear this chat?"), __("All messages will be removed for you."), __("Clear chat"), () => this.roomAct(r.name, "clear").then(() => { this.S.msgs.set(r.name, { list: [], loaded: true, more: false }); this.renderMsgs(); }))],
				r.type === "Group" && !r.left ? [__("Exit group"), "exit", () => this.exitGroup(r.name), "danger"] : [__("Delete chat"), "trash", () => this.deleteChat(r.name), "danger"],
			].filter(Boolean);
			this.menu(e, items);
		}
		renderPinbar() {
			const r = this.room, bar = this.$("pinbar"); if (!r || !bar) return;
			if (!r.pinned_msgs || !r.pinned_msgs.length) { bar.hidden = true; return; }
			call("get_pinned", { room: r.name }).then((list) => {
				if (!list.length) { bar.hidden = true; return; }
				this._pins = list; this._pinI = (this._pinI || 0) % list.length;
				const m = list[this._pinI];
				bar.hidden = false;
				bar.innerHTML = `<span class="fsc-pin-ix">${list.map((_, i) => `<i class="${i === this._pinI ? "on" : ""}"></i>`).join("")}</span>${I("pin", 16)}<div class="fsc-pin-t" data-a="pinjump" data-id="${esc(m.id)}"><b>${esc(this.uname(m.sender, r))}</b><span>${typeIcon[m.type] ? I(typeIcon[m.type], 13) + " " : ""}${esc(m.content || m.file_name || (m.poll && m.poll.q) || typeLabel(m.type))}</span></div><button class="fsc-ib sm" data-a="unpin" data-id="${esc(m.id)}" title="${__("Unpin")}">${I("x", 16)}</button>`;
			});
		}
		a_pinjump(el) { this.jumpTo(el.dataset.id); if (this._pins && this._pins.length > 1) { this._pinI = (this._pinI + 1) % this._pins.length; this.renderPinbar(); } }
		async a_unpin(el) { await call("pin_message", { id: el.dataset.id, on: 0 }); }

		// ---------- messages: load ----------
		cache(name) { let c = this.S.msgs.get(name || this.S.cur); if (!c) { c = { list: [], loaded: false, more: true, newer: false }; this.S.msgs.set(name || this.S.cur, c); } return c; }
		async loadMsgs(name) {
			const box = this.$("msgs"); if (box) box.innerHTML = `<div class="fsc-loading big">${I("chat", 26)}</div>`;
			const res = await call("get_messages", { room: name, limit: 50 });
			const c = this.cache(name);
			c.list = this.mergePending(name, res.messages); c.loaded = true; c.more = res.has_more; c.newer = false;
			if (name === this.S.cur) this.renderMsgs({ bottom: true, unreadMark: true });
		}
		mergePending(name, list) { const c = this.S.msgs.get(name); const pend = c ? c.list.filter((m) => m.pending || m.failed) : []; const ids = new Set(list.map((m) => m.client_id).filter(Boolean)); return list.concat(pend.filter((p) => !ids.has(p.client_id))); }
		async loadOlder() {
			const name = this.S.cur, c = this.cache(name);
			if (!c.more || this._loadingOld) return;
			const first = c.list.find((m) => !m.pending);
			if (!first) return;
			this._loadingOld = true;
			const box = this.$("msgs"), h0 = box.scrollHeight, t0 = box.scrollTop;
			try {
				const res = await call("get_messages", { room: name, before: first.at, limit: 50 });
				if (name !== this.S.cur) return;
				const ids = new Set(c.list.map((m) => m.id));
				c.list = res.messages.filter((m) => !ids.has(m.id)).concat(c.list); c.more = res.has_more;
				this.renderMsgs();
				box.scrollTop = box.scrollHeight - h0 + t0;
			} finally { this._loadingOld = false; }
		}
		async loadNewer(name) {
			const c = this.cache(name), last = [...c.list].reverse().find((m) => !m.pending);
			if (!last) return;
			const res = await call("get_messages", { room: name, after: last.at, limit: 200 });
			if (!res.messages.length) return;
			const ids = new Set(c.list.map((m) => m.id));
			res.messages.forEach((m) => { if (!ids.has(m.id)) this.insertMsg(c, m); });
			if (name === this.S.cur) this.renderMsgs({ bottom: this.atBottom() });
		}
		async loadAround(name, id) {
			const res = await call("get_messages", { room: name, around: id });
			const c = this.cache(name);
			c.list = res.messages; c.loaded = true; c.more = res.has_more; c.newer = res.has_newer;
			this.renderMsgs();
			this.flash(id);
		}
		async jumpTo(id) {
			const c = this.cache();
			if (c.list.find((m) => m.id === id)) return this.flash(id);
			await this.loadAround(this.S.cur, id);
		}
		flash(id) {
			const el = this.$("msgs").querySelector(`.fsc-msg[data-id="${CSS.escape(id)}"]`);
			if (!el) return;
			el.scrollIntoView({ block: "center", behavior: "smooth" });
			el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash");
		}
		insertMsg(c, m) {
			let i = c.list.length;
			while (i > 0 && (c.list[i - 1].pending || String(c.list[i - 1].at) > String(m.at))) i--;
			c.list.splice(i, 0, m);
		}
		atBottom() { const b = this.$("msgs"); return !b || b.scrollHeight - b.scrollTop - b.clientHeight < 80; }
		scrollBottom(smooth) { const b = this.$("msgs"); if (b) b.scrollTo({ top: b.scrollHeight, behavior: smooth ? "smooth" : "auto" }); }
		onScroll() {
			const b = this.$("msgs");
			if (b.scrollTop < 120) this.loadOlder();
			const c = this.cache();
			if (c.newer && b.scrollHeight - b.scrollTop - b.clientHeight < 120 && !this._loadingNew) { this._loadingNew = true; this.loadNewer(this.S.cur).finally(() => { this._loadingNew = false; c.newer = false; }); }
			const fab = this.$("fab");
			const show = !this.atBottom();
			fab.hidden = !show;
			if (!show) { this.$("fabn").textContent = ""; this._fabN = 0; if (this.visible()) this.markRead(); }
		}
		a_tobottom() {
			const c = this.cache();
			if (c.newer) { this.loadMsgs(this.S.cur); return; }
			this.scrollBottom(true);
		}

		// ---------- messages: render ----------
		renderMsgs(opt) {
			opt = opt || {};
			const box = this.$("msgs"), r = this.room; if (!box || !r) return;
			const c = this.cache(), wasBottom = this.atBottom();
			let h = c.more ? `<div class="fsc-loading sm">${__("Loading older messages…")}</div>` : `<div class="fsc-e2e">${I("lock", 13)} ${r.type === "Group" ? __("Messages in this group are private to its members and stay inside Fibersoft ERP.") : __("Messages in this chat are private to the two of you and stay inside Fibersoft ERP.")}</div>`;
			let day = "", unreadAt = null;
			if (opt.unreadMark && r.unread) {
				const mine = this.member(this.me, r);
				unreadAt = mine.read_at || "";
			}
			let unreadDone = false;
			const list = c.list;
			for (let i = 0; i < list.length; i++) {
				const m = list[i], prev = list[i - 1], next = list[i + 1];
				const d = toM(m.at); const dk = d ? d.format("YYYY-MM-DD") : "";
				if (dk !== day) { day = dk; h += `<div class="fsc-day"><span>${esc(dayLabel(m.at))}</span></div>`; }
				if (unreadAt !== null && !unreadDone && m.sender !== this.me && String(m.at) > unreadAt && m.type !== "System") { unreadDone = true; h += `<div class="fsc-unread-sep" data-k="unsep"><span>${__("{0} unread messages", [r.unread])}</span></div>`; }
				h += this.msgHTML(m, prev, next, r);
			}
			box.innerHTML = h;
			if (opt.unreadMark && unreadDone) { const s = box.querySelector('[data-k="unsep"]'); if (s) { s.scrollIntoView({ block: "center" }); return; } }
			if (opt.bottom || (wasBottom && !opt.keepScroll)) this.scrollBottom();
		}
		updateMsg(m) {
			const c = this.cache(m.room), i = c.list.findIndex((x) => x.id === m.id || (m.client_id && x.client_id === m.client_id));
			if (i < 0) return false;
			const old = c.list[i];
			m.starred = m.starred != null && m.starred !== 0 ? m.starred : old.starred;
			c.list[i] = Object.assign({}, old, m, { pending: 0, failed: 0 });
			if (m.room === this.S.cur) {
				const el = this.$("msgs").querySelector(`.fsc-msg[data-id="${CSS.escape(old.id)}"]`);
				if (el) { const t = document.createElement("div"); t.innerHTML = this.msgHTML(c.list[i], c.list[i - 1], c.list[i + 1], this.room); el.replaceWith(t.firstElementChild); }
				else this.renderMsgs();
			}
			return true;
		}
		ticks(m, r, sz) {
			if (m.sender !== this.me) return "";
			if (m.failed) return `<span class="fsc-tick fail" title="${__("Not sent — tap to retry")}">!</span>`;
			if (m.pending) return `<span class="fsc-tick">${I("clock", (sz || 16) - 2)}</span>`;
			const others = r.members.filter((x) => x.user !== this.me);
			if (!others.length) return `<span class="fsc-tick read">${I("check2", sz || 16)}</span>`;
			const at = String(m.at);
			if (others.every((x) => x.read_at && String(x.read_at) >= at)) return `<span class="fsc-tick read" title="${__("Read")}">${I("check2", sz || 16)}</span>`;
			if (others.every((x) => (x.delivered_at && String(x.delivered_at) >= at) || (x.read_at && String(x.read_at) >= at))) return `<span class="fsc-tick" title="${__("Delivered")}">${I("check2", sz || 16)}</span>`;
			return `<span class="fsc-tick" title="${__("Sent")}">${I("check", sz || 16)}</span>`;
		}
		msgHTML(m, prev, next, r) {
			if (m.type === "System") return `<div class="fsc-sys" data-id="${esc(m.id)}"><span>${esc(m.content)}</span></div>`;
			const mine = m.sender === this.me;
			const near = (a, b) => a && b && a.type !== "System" && a.sender === b.sender && Math.abs(toM(b.at).diff(toM(a.at), "minutes")) < 6 && toM(a.at).format("YYYYMMDD") === toM(b.at).format("YYYYMMDD");
			const first = !near(prev, m), last = !near(m, next);
			const sel = this.selecting ? `<label class="fsc-selbox"><input type="checkbox" data-sel="${esc(m.id)}" ${this.S.sel.has(m.id) ? "checked" : ""}><i>${I("check", 14)}</i></label>` : "";
			const name = r.type === "Group" && !mine && first ? `<div class="fsc-sender" style="color:${hue(m.sender)}">${esc(this.uname(m.sender, r))}</div>` : "";
			const cls = ["fsc-msg", mine ? "out" : "in", first ? "first" : "", last ? "last" : "", this.S.sel.has(m.id) ? "sel" : "", m.pending ? "pend" : ""].join(" ");
			let body = "", media = false, bare = false;
			const meta = `<span class="fsc-meta">${m.starred && !m.deleted ? I("star", 12) : ""}${m.edited && !m.deleted ? `<em>${__("Edited")}</em>` : ""}${m.expires ? I("timer", 12) : ""}<time>${hm(m.at)}</time>${this.ticks(m, r, 16)}</span>`;
			const reply = m.reply ? this.replyHTML(m.reply, r) : "";
			const fwd = m.fwd ? `<div class="fsc-fwd">${I("forward", 13)} ${__("Forwarded")}</div>` : "";
			if (m.deleted) body = `<div class="fsc-text del">${I("ban", 15)} ${mine ? __("You deleted this message") : __("This message was deleted")}${meta}</div>`;
			else if (m.type === "Text") {
				const big = !m.reply && !m.fwd && bigEmoji(m.content);
				if (big) { bare = true; body = `<div class="fsc-text big b${big}">${esc(m.content)}${meta}</div>`; }
				else body = `<div class="fsc-text">${fmt(m.content, r.members)}<span class="fsc-meta-sp"></span>${meta}</div>`;
			} else if (m.type === "Image" || m.type === "Video") {
				media = true;
				const w = m.width || 320, hgt = m.height || 240, ratio = Math.max(0.45, Math.min(1.6, hgt / w));
				const src = m.local || m.file_url;
				const up = m.pending && m.progress != null ? `<div class="fsc-prog"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15" pathLength="100" stroke-dasharray="${Math.round(m.progress * 100)} 100"/></svg></div>` : "";
				body = `<div class="fsc-media ${m.type === "Video" ? "vid" : ""}" data-a="lightbox" data-id="${esc(m.id)}" style="aspect-ratio:${(1 / ratio).toFixed(3)}">${m.type === "Video" ? `<video src="${esc(src)}#t=0.1" preload="metadata" muted playsinline></video><span class="fsc-play">${I("play", 26)}</span>${m.duration ? `<span class="fsc-vdur">${I("video", 13)} ${dur(m.duration)}</span>` : ""}` : `<img src="${esc(src)}" alt="" loading="lazy">`}${up}${m.content ? "" : `<span class="fsc-meta on-media">${meta.replace('<span class="fsc-meta">', "").replace(/<\/span>$/, "")}</span>`}</div>${m.content ? `<div class="fsc-text cap">${fmt(m.content, r.members)}<span class="fsc-meta-sp"></span>${meta}</div>` : ""}`;
			} else if (m.type === "Voice" || m.type === "Audio") {
				body = this.voiceHTML(m, r) + (m.content ? `<div class="fsc-text cap">${fmt(m.content, r.members)}</div>` : "") + `<div class="fsc-voice-meta">${meta}</div>`;
			} else if (m.type === "File") {
				const ext = (m.file_name || "").split(".").pop().toUpperCase().slice(0, 4);
				const up = m.pending && m.progress != null ? ` · ${Math.round(m.progress * 100)}%` : "";
				body = `<a class="fsc-filecard" ${m.pending ? "" : `href="${esc(m.file_url)}" target="_blank" download="${esc(m.file_name)}"`}><span class="fsc-ext e-${esc(ext.toLowerCase())}">${esc(ext || "FILE")}</span><div><b>${esc(m.file_name)}</b><small>${esc(size(m.file_size))} · ${esc(ext)}${up}</small></div><span class="fsc-dl">${I("download", 18)}</span></a>${m.content ? `<div class="fsc-text cap">${fmt(m.content, r.members)}<span class="fsc-meta-sp"></span>${meta}</div>` : `<div class="fsc-voice-meta">${meta}</div>`}`;
			} else if (m.type === "Document") {
				const ref = m.ref || {};
				body = `<a class="fsc-doccard" href="${esc(FSC.formUrl(ref.doctype || "", ref.name || ""))}" data-a="opendoc" data-dt="${esc(ref.doctype)}" data-dn="${esc(ref.name)}"><span class="fsc-doc-ic">${I("erp", 22)}</span><div><small>${esc(__(ref.doctype || ""))}</small><b>${esc(ref.title || ref.name)}</b>${ref.title && ref.title !== ref.name ? `<span>${esc(ref.name)}</span>` : ""}</div><span class="fsc-doc-open">${__("Open")} ${I("chevr", 14)}</span></a>${m.content ? `<div class="fsc-text cap">${fmt(m.content, r.members)}<span class="fsc-meta-sp"></span>${meta}</div>` : `<div class="fsc-voice-meta">${meta}</div>`}`;
			} else if (m.type === "Poll") {
				body = this.pollHTML(m, r) + `<div class="fsc-voice-meta">${meta}</div>`;
			}
			const rx = m.reactions && Object.keys(m.reactions).length ? `<div class="fsc-rx" data-a="rxinfo" data-id="${esc(m.id)}">${Object.entries(m.reactions).sort((a, b) => b[1].length - a[1].length).slice(0, 4).map(([e, us]) => `<span class="${us.includes(this.me) ? "mine" : ""}">${esc(e)}</span>`).join("")}${Object.values(m.reactions).reduce((a, u) => a + u.length, 0) > 1 ? `<b>${Object.values(m.reactions).reduce((a, u) => a + u.length, 0)}</b>` : ""}</div>` : "";
			const tools = m.pending || this.selecting ? "" : `<div class="fsc-tools"><button data-a="quickreact" data-id="${esc(m.id)}" title="${__("React")}">${I("smile", 18)}</button></div><button class="fsc-mchev" data-a="msgmenu" data-id="${esc(m.id)}">${I("chevd", 18)}</button>`;
			const gav = r.type === "Group" && !mine ? `<span class="fsc-mav">${first ? avatar(this.member(m.sender, r), 30) : ""}</span>` : "";
			return `<div class="${cls} ${gav ? "grp" : ""}" data-id="${esc(m.id)}" ${m.failed ? 'data-a="retry"' : ""}>${sel}${gav}<div class="fsc-bub ${media ? "ismedia" : ""} ${bare ? "bare" : ""} t-${m.type.toLowerCase()} ${rx ? "has-rx" : ""}">${name}${fwd}${reply}${body}${tools}${rx}</div></div>`;
		}
		replyHTML(q, r) {
			const who = q.sender === this.me ? __("You") : this.uname(q.sender, r);
			const txt = q.deleted ? __("This message was deleted") : esc(q.text || q.fname || typeLabel(q.type));
			return `<div class="fsc-quote" data-a="jumpq" data-id="${esc(q.id)}" style="--qc:${q.sender === this.me ? "#0f9d76" : hue(q.sender)}"><div><b>${esc(who)}</b><span>${typeIcon[q.type] ? I(typeIcon[q.type], 13) + " " : ""}${q.type === "Voice" ? dur(q.dur) : txt}</span></div>${q.thumb ? `<img src="${esc(q.thumb)}" alt="">` : ""}</div>`;
		}
		a_jumpq(el, e) { e.stopPropagation(); this.jumpTo(el.dataset.id); }
		a_opendoc(el, e) { e.preventDefault(); frappe.set_route("Form", el.dataset.dt, el.dataset.dn); if (this.mode === "float" && window.innerWidth < 900) this.hide(); }
		voiceHTML(m, r) {
			const wf = m.waveform && m.waveform.length ? m.waveform : Array.from({ length: 40 }, (_, i) => 20 + ((i * 37) % 60));
			const bars = this.resample(wf, 40);
			const p = FSC.player, on = p && p.id === m.id;
			const pct = on && p.dur ? (p.t / p.dur) * 100 : 0;
			const mine = m.sender === this.me, played = !mine && m.played && m.played.includes(this.me);
			const listenedByAll = mine && r.members.filter((x) => x.user !== this.me).every((x) => (m.played || []).includes(x.user));
			const av = this.member(m.sender, r);
			return `<div class="fsc-voice ${on && p.playing ? "playing" : ""} ${m.type === "Audio" ? "audio" : ""}" data-voice="${esc(m.id)}">
	<button class="fsc-vplay" data-a="vplay" data-id="${esc(m.id)}">${m.pending ? `<span class="fsc-spin"></span>` : I(on && p.playing ? "pause" : "play", 22)}</button>
	<div class="fsc-vbody"><div class="fsc-wave" data-a="vseek" data-id="${esc(m.id)}" style="--p:${pct.toFixed(1)}%">${bars.map((v, i) => `<i style="height:${Math.max(12, v)}%" class="${(i / bars.length) * 100 < pct ? "on" : ""}"></i>`).join("")}<span class="fsc-knob" style="left:${pct.toFixed(1)}%"></span></div>
	<div class="fsc-vrow"><span class="fsc-vt">${on ? dur(p.t) : dur(m.duration)}</span>${on ? `<button class="fsc-vspeed" data-a="vspeed">${p.rate}×</button>` : ""}${m.type === "Audio" ? `<span class="fsc-vname">${esc(m.file_name || "")}</span>` : ""}</div></div>
	${m.type === "Voice" ? `<div class="fsc-vav">${avatar(av, 46)}<i class="fsc-vmic ${played || listenedByAll ? "played" : ""}">${I("mic", 13)}</i></div>` : `<div class="fsc-vav"><span class="fsc-av ic aud">${I("headphones", 22)}</span></div>`}
</div>`;
		}
		resample(a, n) { if (!a.length) return Array(n).fill(30); const out = []; for (let i = 0; i < n; i++) { const s = Math.floor((i * a.length) / n), e = Math.max(s + 1, Math.floor(((i + 1) * a.length) / n)); let mx = 0; for (let j = s; j < e; j++) mx = Math.max(mx, a[j] || 0); out.push(mx); } return out; }
		pollHTML(m, r) {
			const p = m.poll || { opts: [], votes: {} }, votes = p.votes || {};
			const counts = p.opts.map((_, i) => Object.values(votes).filter((v) => v.includes(i)).length);
			const voters = Object.keys(votes).length, mx = Math.max(1, ...counts);
			const mineV = votes[this.me] || [];
			return `<div class="fsc-poll" data-id="${esc(m.id)}"><b class="fsc-poll-q">${esc(p.q)}</b><small>${p.multi ? __("Select one or more") : __("Select one")}</small>
${p.opts.map((o, i) => `<button class="fsc-popt ${mineV.includes(i) ? "on" : ""}" data-a="vote" data-id="${esc(m.id)}" data-i="${i}"><span class="fsc-pchk ${p.multi ? "sq" : ""}">${I("check", 13)}</span><span class="fsc-ptxt">${esc(o)}</span><span class="fsc-pvoters">${Object.entries(votes).filter(([, v]) => v.includes(i)).slice(0, 3).map(([u]) => avatar(this.member(u, r), 18)).join("")}</span><b>${counts[i] || ""}</b><span class="fsc-pbar"><i style="width:${((counts[i] / mx) * 100).toFixed(0)}%"></i></span></button>`).join("")}
<button class="fsc-poll-v" data-a="pollvotes" data-id="${esc(m.id)}">${voters ? __("{0} voted · View votes", [voters]) : __("No votes yet")}</button></div>`;
		}

		// ---------- message clicks ----------
		onMsgClick(e) {
			const cb = e.target.closest("input[data-sel]");
			if (cb) { const id = cb.dataset.sel; if (cb.checked) this.S.sel.add(id); else this.S.sel.delete(id); cb.closest(".fsc-msg").classList.toggle("sel", cb.checked); this.renderSelectBar(); return; }
			if (this.selecting && !e.target.closest("a,button")) { const b = e.target.closest(".fsc-msg[data-id]"); if (b && !b.classList.contains("pend")) { const i = b.querySelector("input[data-sel]"); if (i) { i.checked = !i.checked; i.dispatchEvent(new Event("click", { bubbles: true })); } } }
			const mention = e.target.closest(".fsc-mention");
			if (mention && mention.dataset.user !== this.me) { call("open_direct", { user: mention.dataset.user }).then((r) => { this.upsertRoom(r); this.openRoom(r.name); }); }
		}
		a_retry(el) { const m = this.cache().list.find((x) => x.id === el.dataset.id); if (m && m.failed) this.resend(m); }

		// ---------- read / delivery ----------
		visible() { return this.open && document.visibilityState === "visible" && !!this.S.cur; }
		markRead() {
			const r = this.room;
			if (!r || !this.visible() || !this.atBottom()) return;
			if (!r.unread && !r.mark_unread && !r.mention && r.last && r.last.sender === this.me) return;
			const mine = this.member(this.me, r);
			if (!r.unread && !r.mark_unread && !r.mention && r.last && mine.read_at && String(mine.read_at) >= String(r.last.at)) return;
			clearTimeout(this._mr);
			this._mr = setTimeout(() => {
				r.unread = 0; r.mark_unread = 0; r.mention = 0;
				this.renderChips(); this.updateBadge();
				const it = this.$("list").querySelector(`.fsc-item[data-room="${CSS.escape(r.name)}"]`);
				if (it) { it.classList.remove("un"); const b = it.querySelector(".fsc-badge"); if (b) b.remove(); const a = it.querySelector(".fsc-at"); if (a) a.remove(); }
				call("mark_read", { room: r.name }).then((x) => { if (mine) mine.read_at = x.read_at; }).catch(() => {});
			}, 250);
		}
		deliverSoon(room) { (this._dlv = this._dlv || new Set()).add(room); clearTimeout(this._dt); this._dt = setTimeout(() => { const rooms = Array.from(this._dlv); this._dlv.clear(); call("mark_delivered", { rooms }).catch(() => {}); }, 600); }

		// ---------- realtime ----------
		onEvent(d) {
			if (!this.ready || !d) return;
			const fn = this["ev_" + d.t];
			if (fn) fn.call(this, d);
		}
		async ev_msg(d) {
			let r = this.S.rooms.get(d.room);
			if (!r) { try { r = this.upsertRoom(await call("get_room", { room: d.room })); } catch (e) { return; } }
			const m = d.msg, c = this.S.msgs.get(d.room);
			const mine = m.sender === this.me;
			if (c && c.loaded && !c.newer) {
				if (!this.updateMsg(m)) { this.insertMsg(c, m); if (d.room === this.S.cur) this.appendRendered(m, mine); }
			}
			r.last = d.last; r.last_at = d.last.at;
			if (mine) { const me = this.member(this.me, r); me.read_at = m.at; me.delivered_at = m.at; }
			r.archived = r.archived && !mine ? r.archived : r.archived;
			if (this.S.typing.has(d.room)) delete this.S.typing.get(d.room)[m.sender];
			if (!mine && m.type !== "System") {
				const here = d.room === this.S.cur && this.visible() && this.atBottom();
				if (!here) { r.unread = (r.unread || 0) + 1; if ((m.mentions || []).includes(this.me)) r.mention = (r.mention || 0) + 1; }
				else this.markRead();
				this.deliverSoon(d.room);
				if (!here) this.notify(r, m);
				if (d.room === this.S.cur && !this.atBottom()) { this._fabN = (this._fabN || 0) + 1; const n = this.$("fabn"); if (n) n.textContent = this._fabN; }
			}
			this.renderList(); this.renderChips(); this.updateBadge();
			if (d.room === this.S.cur) this.renderHeader();
		}
		appendRendered(m, mine) {
			const atB = this.atBottom();
			this.renderMsgs({ keepScroll: true });
			if (atB || mine) this.scrollBottom(true);
		}
		ev_upd(d) {
			const m = d.msg;
			const c = this.S.msgs.get(d.room);
			if (c) { const old = c.list.find((x) => x.id === m.id); if (old) m.starred = old.starred; this.updateMsg(m); }
			const r = this.S.rooms.get(d.room);
			if (r && r.last && r.last.id === m.id) { r.last = Object.assign({}, r.last, { text: (m.content || "").slice(0, 140), deleted: m.deleted }); this.renderList(); }
		}
		ev_hide(d) {
			const c = this.S.msgs.get(d.room);
			if (c) { c.list = c.list.filter((x) => x.id !== d.id); if (d.room === this.S.cur) this.renderMsgs({ keepScroll: true }); }
		}
		ev_rcpt(d) {
			const r = this.S.rooms.get(d.room); if (!r) return;
			const mm = r.members.find((x) => x.user === d.user);
			if (mm) { if (d.read_at) mm.read_at = d.read_at; if (d.delivered_at) mm.delivered_at = d.delivered_at; }
			if (d.self) { r.unread = 0; r.mark_unread = 0; r.mention = 0; this.renderChips(); this.updateBadge(); }
			this.renderList();
			if (d.room === this.S.cur) this.refreshTicks();
		}
		refreshTicks() {
			const r = this.room, box = this.$("msgs"); if (!r || !box) return;
			const c = this.cache();
			box.querySelectorAll(".fsc-msg.out").forEach((el) => {
				const m = c.list.find((x) => x.id === el.dataset.id);
				const t = el.querySelector(".fsc-tick");
				if (m && t) { const n = document.createElement("span"); n.innerHTML = this.ticks(m, r, 16); if (n.firstElementChild) t.replaceWith(n.firstElementChild); }
			});
		}
		ev_typ(d) {
			let t = this.S.typing.get(d.room);
			if (!t) this.S.typing.set(d.room, (t = {}));
			if (d.state) t[d.user] = { state: d.state, t: Date.now() }; else delete t[d.user];
			this.paintTyping(d.room);
			clearTimeout(this["_ty" + d.room]);
			this["_ty" + d.room] = setTimeout(() => { if (t[d.user] && Date.now() - t[d.user].t > 6000) { delete t[d.user]; this.paintTyping(d.room); } }, 6600);
		}
		paintTyping(room) {
			const r = this.S.rooms.get(room); if (!r) return;
			const it = this.$("list").querySelector(`.fsc-item[data-room="${CSS.escape(room)}"] .fsc-pv`);
			if (it) it.innerHTML = this.previewHTML(r);
			if (room === this.S.cur) this.renderHeader();
		}
		ev_pres(d) {
			const p = this.S.pres.get(d.user) || {};
			this.S.pres.set(d.user, { online: d.online, last_seen: d.last_seen || p.last_seen, status: d.status || p.status });
			if (d.user === this.me && d.status && this.meInfo) { this.meInfo.status = d.status; this.paintMe(); }
			this.S.rooms.forEach((r) => { const mm = r.members.find((x) => x.user === d.user); if (mm) { mm.online = d.online; if (d.last_seen) mm.last_seen = d.last_seen; } });
			this.renderList();
			if (this.room && this.room.peer === d.user) this.renderHeader();
		}
		async ev_room(d) {
			try {
				const r = this.upsertRoom(await call("get_room", { room: d.room }));
				this.renderList(); this.renderChips(); this.updateBadge();
				if (d.room === this.S.cur) { this.renderHeader(); this.renderPinbar(); this.renderComposer(true); }
				if (this.infoMode && this.infoRoom === d.room && this.infoMode === "room") this.openInfo("room", true);
				return r;
			} catch (e) { this.removeRoom(d.room); }
		}
		ev_newroom(d) { return this.ev_room(d); }
		ev_gone(d) { this.removeRoom(d.room); }
		ev_settings() { this.boot(); }

		// ---------- badge + notifications ----------
		updateBadge() {
			let n = 0;
			this.S.rooms.forEach((r) => { if (!this.muted(r) && !r.archived) n += r.unread || (r.mark_unread ? 1 : 0); });
			this.total = n;
			document.querySelectorAll(".fsc-nav-badge").forEach((b) => { b.textContent = n > 99 ? "99+" : n || ""; b.hidden = !n; });
			const rb = this.$("rb-chats"); if (rb) rb.textContent = n ? (n > 99 ? "99+" : n) : "";
			let men = 0; this.S.rooms.forEach((r) => (men += r.mention || 0)); const rm = this.$("rb-mentions"); if (rm) rm.textContent = men || "";
			FSC.setTitle(n);
		}
		notify(r, m) {
			if (this.muted(r)) return;
			const prof = this.meInfo || {};
			if (prof.status === "Busy" && !(m.mentions || []).includes(this.me)) return;
			const who = this.uname(m.sender, r);
			const txt = m.deleted ? __("This message was deleted") : m.type === "Text" ? m.content : (m.type === "Voice" ? "🎤 " : "") + (m.content || m.file_name || (m.poll && m.poll.q) || typeLabel(m.type));
			if (prof.sound) FSC.beep();
			if (prof.desktop_notify && document.visibilityState !== "visible" && window.Notification && Notification.permission === "granted") {
				try {
					const n = new Notification(r.type === "Group" ? `${r.title}` : who, { body: (r.type === "Group" ? who + ": " : "") + (txt || ""), icon: FSC.brand().logo, tag: "fsc-" + r.name });
					n.onclick = () => { window.focus(); this.show(); this.openRoom(r.name); n.close(); };
				} catch (e) { /* not allowed */ }
			}
			if (!this.open && document.visibilityState === "visible") FSC.peek(r, who, txt, m);
		}

		// ---------- generic UI helpers ----------
		toast(t) { const el = document.createElement("div"); el.className = "fsc-toast"; el.textContent = t; this.root.appendChild(el); setTimeout(() => el.classList.add("on"), 10); setTimeout(() => { el.classList.remove("on"); setTimeout(() => el.remove(), 300); }, 2200); }
		menu(e, items, title) {
			this.closeMenu();
			const m = document.createElement("div");
			m.className = "fsc-menu";
			m.innerHTML = (title ? `<div class="fsc-menu-t">${esc(title)}</div>` : "") + items.map((it, i) => (it === "-" ? '<hr>' : `<button data-i="${i}" class="${it[3] || ""}">${it[1] ? I(it[1], 17) : ""}<span>${esc(it[0])}</span>${it[4] ? `<kbd>${esc(it[4])}</kbd>` : ""}</button>`)).join("");
			this.root.appendChild(m);
			const rr = this.root.getBoundingClientRect();
			const tgt = e && e.target && e.target.closest ? e.target.closest("button,[data-a]") : null;
			let x = e && e.clientX != null && e.type === "contextmenu" ? e.clientX : tgt ? tgt.getBoundingClientRect().right - 8 : rr.left + 100;
			let y = e && e.clientY != null && e.type === "contextmenu" ? e.clientY : tgt ? tgt.getBoundingClientRect().bottom + 4 : rr.top + 100;
			const w = m.offsetWidth, h = m.offsetHeight;
			if (e && e.type !== "contextmenu" && tgt) x -= w - 8;
			x = Math.max(rr.left + 6, Math.min(x, rr.right - w - 6)); if (y + h > rr.bottom - 6) y = Math.max(rr.top + 6, (tgt ? tgt.getBoundingClientRect().top : y) - h - 4);
			m.style.left = x - rr.left + "px"; m.style.top = y - rr.top + "px";
			m.addEventListener("click", (ev) => { const b = ev.target.closest("[data-i]"); if (!b) return; const it = items[+b.dataset.i]; this.closeMenu(); it[2](ev); });
			setTimeout(() => { this._mclose = (ev) => { if (!m.contains(ev.target)) this.closeMenu(); }; document.addEventListener("pointerdown", this._mclose, true); }, 0);
			this._menu = m;
		}
		closeMenu() { if (this._menu) { this._menu.remove(); this._menu = null; } if (this._mclose) { document.removeEventListener("pointerdown", this._mclose, true); this._mclose = null; } }
		confirm(title, text, ok, fn, opts) {
			const l = this.$("layer");
			l.innerHTML = `<div class="fsc-modal sm"><h3>${title}</h3><p>${text || ""}</p><div class="fsc-mbtns">${(opts && opts.extra) || ""}<button class="fsc-btn ghost" data-m="x">${__("Cancel")}</button><button class="fsc-btn ${opts && opts.safe ? "pri" : "danger"}" data-m="ok">${esc(ok)}</button></div></div>`;
			l.classList.add("on");
			l.onclick = (e) => { const b = e.target.closest("[data-m]"); if (e.target === l || (b && b.dataset.m === "x")) this.closeLayer(); else if (b && b.dataset.m === "ok") { this.closeLayer(); fn(); } else if (b && opts && opts.on) { this.closeLayer(); opts.on(b.dataset.m); } };
		}
		closeLayer() { const l = this.$("layer"); l.classList.remove("on"); l.innerHTML = ""; l.onclick = null; if (this._layerClose) { this._layerClose(); this._layerClose = null; } }

		// ---------- mount ----------
		show(room) {
			if (FSC.pageHost) { if (room) this.openRoom(room); return; }
			FSC.float.classList.add("on");
			this.open = true; this.mode = "float";
			if (!FSC.float.contains(this.root)) FSC.float.querySelector(".fsc-float-body").appendChild(this.root);
			document.body.classList.add("fsc-open");
			if (room) this.openRoom(room);
			else { this.markRead(); if (!this.S.cur) setTimeout(() => this.$("q").focus(), 50); }
		}
		hide() { if (FSC.pageHost) return; FSC.float.classList.remove("on"); this.open = false; document.body.classList.remove("fsc-open"); this.closeMenu(); }
	}
	FSC.App = App;

	// ---------- sounds & title ----------
	FSC.beep = function () {
		try {
			const C = (FSC._ac = FSC._ac || new (window.AudioContext || window.webkitAudioContext)());
			const t = C.currentTime;
			[[880, 0], [1320, 0.11]].forEach(([f, d]) => { const o = C.createOscillator(), g = C.createGain(); o.type = "sine"; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.12, t + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.16); o.connect(g).connect(C.destination); o.start(t + d); o.stop(t + d + 0.18); });
		} catch (e) { /* no audio */ }
	};
	FSC.setTitle = function (n) {
		const t = document.title.replace(/^\(\d+\+?\)\s*/, "");
		document.title = n ? `(${n > 99 ? "99+" : n}) ${t}` : t;
	};
	FSC.peek = function (r, who, txt, m) {
		let box = document.querySelector(".fsc-peeks");
		if (!box) { box = document.createElement("div"); box.className = "fsc-peeks"; document.body.appendChild(box); }
		const el = document.createElement("div");
		el.className = "fsc-peek";
		el.innerHTML = `${avatar(r.type === "Group" ? r : FSC.app.member(m.sender, r), 40)}<div><b>${esc(r.type === "Group" ? r.title : who)}</b><span>${r.type === "Group" ? esc(who.split(" ")[0]) + ": " : ""}${esc((txt || "").slice(0, 90))}</span></div><button class="fsc-ib sm">${I("x", 15)}</button>`;
		el.addEventListener("click", (e) => { if (e.target.closest("button")) { el.remove(); return; } el.remove(); FSC.app.show(r.name); });
		box.appendChild(el);
		while (box.children.length > 3) box.firstElementChild.remove();
		setTimeout(() => el.classList.add("on"), 10);
		setTimeout(() => { el.classList.remove("on"); setTimeout(() => el.remove(), 300); }, 6000);
	};

	// ---------- page mount ----------
	FSC.mountPage = function (host) {
		FSC.ensure();
		FSC.pageHost = host;
		FSC.float.classList.remove("on");
		document.body.classList.remove("fsc-open");
		host.appendChild(FSC.app.root);
		FSC.app.open = true; FSC.app.mode = "page";
		FSC.app.root.classList.add("in-page");
		FSC.app.root.classList.remove("compact");
		const q = frappe.get_route()[1];
		if (q) FSC.app.openRoom(decodeURIComponent(q));
		else FSC.app.markRead();
	};
	FSC.unmountPage = function () {
		if (!FSC.app) return;
		FSC.pageHost = null;
		FSC.app.open = false;
		FSC.app.root.classList.remove("in-page");
		FSC.app.root.classList.toggle("compact", FSC.float.classList.contains("compact"));
		FSC.float.querySelector(".fsc-float-body").appendChild(FSC.app.root);
	};

	// ---------- bootstrap into the desk ----------
	FSC.ensure = function () {
		if (FSC.app) return FSC.app;
		const f = (FSC.float = document.createElement("div"));
		f.className = "fsc-float";
		const B = FSC.brand();
		f.innerHTML = `<div class="fsc-float-bar" title=""><span class="fsc-fb-logo"><img src="${esc(B.logo)}" alt=""></span><b>${esc(B.title)}</b><small>${esc(__("by Fibersoft ERP"))}</small><span class="fsc-sp"></span><button class="fsc-ib sm" data-f="set" title="${__("Settings")}">${I("sliders", 16)}</button><button class="fsc-ib sm" data-f="size"></button><span class="fsc-fb-sep"></span><button class="fsc-ib sm x" data-f="close" title="${__("Close")} (Esc)">${I("x", 17)}</button></div><div class="fsc-float-body"></div>`;
		document.body.appendChild(f);
		const sizeBtn = f.querySelector('[data-f="size"]');
		const setSize = (c, save) => {
			f.classList.toggle("compact", c);
			if (FSC.app) FSC.app.root.classList.toggle("compact", c);
			sizeBtn.innerHTML = I(c ? "expand" : "compact", 16);
			sizeBtn.title = c ? __("Expand window") : __("Collapse window");
			sizeBtn.setAttribute("aria-label", sizeBtn.title);
			if (save) store("fsc-size", c ? "compact" : "large");
		};
		FSC.setWindowSize = setSize;
		setSize((store("fsc-size") || (B.size === "Compact" ? "compact" : "large")) === "compact");
		sizeBtn.addEventListener("click", () => setSize(!f.classList.contains("compact"), true));
		f.querySelector('[data-f="close"]').addEventListener("click", () => FSC.app.hide());
		f.querySelector('[data-f="set"]').addEventListener("click", () => FSC.app.openSettings ? FSC.app.openSettings("appearance") : FSC.app.a_profile());
		f.querySelector(".fsc-float-bar").addEventListener("dblclick", (e) => { if (!e.target.closest("button")) FSC.openFull(); });
		FSC.openFull = () => { FSC.app.hide(); frappe.set_route("fibertalk-chat", FSC.app.S.cur || undefined); };
		FSC.app = new App();
		FSC.app.root.classList.toggle("compact", f.classList.contains("compact"));
		f.querySelector(".fsc-float-body").appendChild(FSC.app.root);
		FSC.app.boot().catch((e) => console.error(e));
		return FSC.app;
	};
	const toggle = () => { const a = FSC.ensure(); if (FSC.pageHost) return; a.open ? a.hide() : a.show(); };
	function navIcon() {
		if (document.querySelector(".fsc-nav")) return true;
		const nav = document.querySelector(".navbar .navbar-collapse .navbar-nav") || document.querySelector("header.navbar .navbar-nav:last-child");
		if (!nav) return false;
		const li = document.createElement("li");
		li.className = "nav-item fsc-nav";
		li.innerHTML = `<button class="btn-reset nav-link text-muted fsc-nav-btn" title="${esc(FSC.brand().title)}">${FSC.launchIcon(20)}<span class="fsc-nav-badge" hidden></span></button>`;
		const ref = nav.querySelector(".dropdown-notifications");
		nav.insertBefore(li, ref || nav.firstChild);
		li.querySelector("button").addEventListener("click", toggle);
		return true;
	}
	function sidebarItem() {
		const band = document.querySelector(".body-sidebar .standard-items-band");
		if (!band) return false;
		if (band.querySelector(".fsc-sb")) return true;
		const el = document.createElement("div");
		el.className = "sidebar-item-container fsc-sb";
		el.innerHTML = `<div class="standard-sidebar-item"><a class="item-anchor fsc-nav-btn" href="#" role="button"><span class="sidebar-item-icon">${FSC.launchIcon(16)}</span><span class="sidebar-item-label">${esc(FSC.brand().title)}</span><span class="sidebar-item-suffix"><span class="fsc-nav-badge" hidden></span></span></a></div>`;
		const notif = band.querySelector(".sidebar-notification");
		const host = notif ? notif.closest(".sidebar-item-container") : null;
		if (host && host.nextSibling) band.insertBefore(el, host.nextSibling); else band.appendChild(el);
		el.querySelector("a").addEventListener("click", (e) => { e.preventDefault(); toggle(); });
		return true;
	}
	function dockItem() {
		const util = document.querySelector(".dock:not(.hidden) .dock-utilities");
		if (!util) return false;
		if (!util.querySelector(".fsc-dock")) {
			const b = document.createElement("button");
			b.className = "dock-item fsc-dock fsc-nav-btn";
			b.setAttribute("aria-label", FSC.brand().title);
			b.title = FSC.brand().title;
			b.innerHTML = `<span class="dock-item-icon">${FSC.launchIcon(18)}</span><span class="fsc-nav-badge" hidden></span>`;
			b.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); toggle(); });
			util.appendChild(b);
		}
		document.querySelectorAll(".fsc-sb").forEach((x) => x.remove());
		return true;
	}
	function deskBar() {
		const n = document.querySelector(".desktop-navbar .desktop-notifications");
		if (!n) return false;
		if (!n.parentElement.querySelector(".fsc-desk")) {
			const d = document.createElement("div");
			d.className = "fsc-desk";
			d.innerHTML = `<button class="btn-reset nav-link text-muted fsc-nav-btn" title="${esc(FSC.brand().title)}">${FSC.launchIcon(20)}<span class="fsc-nav-badge" hidden></span></button>`;
			d.querySelector("button").addEventListener("click", toggle);
			n.parentElement.insertBefore(d, n);
		}
		return true;
	}
	function fab() {
		if (document.querySelector(".fsc-fab-launch")) return;
		const b = document.createElement("button");
		b.className = "fsc-fab-launch";
		b.title = FSC.brand().title;
		b.innerHTML = `${FSC.launchIcon(26)}<span class="fsc-nav-badge" hidden></span>`;
		b.addEventListener("click", toggle);
		document.body.appendChild(b);
	}
	FSC.placeLauncher = function () {
		const mode = FSC.brand().launcher;
		let placed = false;
		if (mode !== "Floating button") {
			placed = navIcon();
			if (!placed) {
				const a = deskBar(), b = dockItem() || sidebarItem();
				placed = a || b;
			}
		}
		if (mode === "Floating button" || mode === "Both" || (!placed && mode === "Automatic" && FSC._launchTries > 20)) fab();
		if (FSC.app) FSC.app.updateBadge();
		return placed;
	};
	function start() {
		if (FSC._started) return;
		if (!frappe.boot || !frappe.boot.fsc || frappe.session.user === "Guest") return;
		FSC._started = 1;
		FSC._launchTries = 0;
		const app = FSC.ensure();
		const tryPlace = () => { FSC._launchTries++; FSC.placeLauncher(); };
		tryPlace();
		const mo = new MutationObserver(() => { clearTimeout(FSC._mo); FSC._mo = setTimeout(tryPlace, 250); });
		mo.observe(document.body, { childList: true, subtree: true });
		setTimeout(() => { FSC._launchTries = 99; tryPlace(); }, 4000);
		frappe.realtime.on("fsc", (d) => app.onEvent(d));
		const beat = () => frappe.xcall("fibersoft_chat.api.heartbeat").catch(() => {});
		beat(); setInterval(beat, 45000);
		document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { beat(); app.markRead(); } });
		window.addEventListener("pagehide", () => { try { fetch("/api/method/fibersoft_chat.api.go_offline", { method: "POST", keepalive: true, headers: { "X-Frappe-CSRF-Token": frappe.csrf_token } }); } catch (e) { /* closing */ } });
		setInterval(() => { if (app.ready) { const users = new Set(); app.S.rooms.forEach((r) => r.type === "Direct" && users.add(r.peer)); if (users.size) frappe.xcall("fibersoft_chat.api.presence", { users: Array.from(users) }).then((p) => { Object.entries(p).forEach(([u, v]) => app.S.pres.set(u, v)); app.renderList(); if (app.room) app.renderHeader(); }).catch(() => {}); } }, 90000);
		frappe.realtime.socket && frappe.realtime.socket.on && frappe.realtime.socket.on("connect", () => { if (app.ready) { app.boot(); } });
		document.addEventListener("keydown", (e) => {
			if (e.key === "Escape" && app.open && app.mode === "float" && (!FSC.escCloses || FSC.escCloses()) && !document.querySelector(".modal.show") && !app.root.querySelector(".fsc-layer.on, .fsc-drawer.on, .fsc-menu, .fsc-pop") && !app.reply && !app.editing && !app.selecting && !app.infoMode && !app.recording) app.hide();
			if ((e.ctrlKey || e.metaKey) && e.altKey && (e.key === "n" || e.key === "N")) { e.preventDefault(); app.show(); app.a_newchat(); }
		});
		$(document).on("form-refresh", (e, frm) => {
			if (!frm || !frm.doc || frm.doc.__islocal || !app.settings || !app.settings.allow_documents || frm._fsc) return;
			frm._fsc = 1;
			frm.page.add_menu_item(__("Send in chat"), () => app.shareDoc(frm.doctype, frm.docname));
		});
	}
	$(document).on("app_ready", start);
	if (window.frappe && frappe.boot && frappe.boot.fsc && document.readyState !== "loading" && frappe.app) setTimeout(start, 0);
})();
