/* FiberTalk v4 — old address redirect, launcher placement & mobile rules, public channels,
   document discussions (Discuss button on every form), linked-document and channel chips. */
(function () {
	"use strict";
	const FSC = window.FSC;
	if (!FSC || !FSC.App) return;
	const A = FSC.App.prototype;
	const { esc, call, I, avatar } = FSC;
	const S = () => (frappe.boot && frappe.boot.fsc && frappe.boot.fsc.settings) || {};
	const LAUNCH = () => S().launch || {};
	const int = (v, d) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : d; };
	const dhead = (t) => `<header class="fsc-dhd"><button class="fsc-ib" data-a="dclose">${I("chevl")}</button><b>${t}</b></header>`;
	const desk = () => (frappe.boot.fsc && frappe.boot.fsc.desk) || "/app";

	// ================= old addresses -> FiberTalk =================
	// earlier versions: /fibersoft-chat (Chat Studio 3.x), /fiberchat-inbox and the /fiberchat workspace (FiberChat 4.1)
	const OLD = { "fibersoft-chat": "fibertalk-chat", "fiberchat-inbox": "fibertalk-chat", fiberchat: "fibertalk" };
	function redirect() {
		try {
			const r = frappe.get_route && frappe.get_route();
			if (Array.isArray(r) && OLD[r[0]]) frappe.set_route([OLD[r[0]]].concat(r.slice(1)));
		} catch (e) {
			/* router not ready */
		}
	}
	// catch an old address before the desk tries to draw it (that would show "Page not found")
	if (frappe.router && typeof frappe.router.render === "function" && !frappe.router.__fc) {
		const render = frappe.router.render;
		frappe.router.render = function () {
			const r = this.current_route || [];
			if (OLD[r[0]]) {
				setTimeout(() => frappe.set_route([OLD[r[0]]].concat(r.slice(1))), 0);
				return;
			}
			return render.apply(this, arguments);
		};
		frappe.router.__fc = 1;
	}

	// ================= launcher: position, size, mobile, screens, stacking =================
	const norm = (x) => {
		let v = String(x || "");
		try { v = decodeURIComponent(v); } catch (e) { /* raw */ }
		return v.trim().toLowerCase().replace(/^\/?((app|desk)\/)?/, "").replace(/\s+/g, "-");
	};
	function here() {
		let r = "";
		try { const x = frappe.get_route && frappe.get_route(); if (Array.isArray(x)) r = x.filter((v) => v != null).join("/"); } catch (e) { /* ignore */ }
		return [norm(window.location.pathname), norm(r)];
	}
	function launchHidden() {
		const l = LAUNCH();
		const small = window.innerWidth < int(l.bp, 768);
		if (small && int(l.mobile, 1) === 0) return true;
		if (FSC.launchExtraHidden && FSC.launchExtraHidden()) return true;
		const at = here();
		return (l.hide_on || []).map(norm).filter(Boolean).some((h) => at.some((r) => r === h || r.startsWith(h)));
	}
	const SIZES = { Small: 46, Medium: 56, Large: 64 };
	function placeFab() {
		const b = document.querySelector(".fsc-fab-launch");
		if (!b) return;
		const l = LAUNCH(), small = window.innerWidth < int(l.bp, 768);
		const pos = l.position || "Bottom Right";
		let side = pos.includes("Left") ? "left" : pos.includes("Center") ? "center" : "right";
		let vert = pos.startsWith("Top") ? "top" : pos.startsWith("Middle") ? "middle" : "bottom";
		const px = small ? Math.min(SIZES[l.size] || 56, 50) : SIZES[l.size] || 56;
		let ox = small ? 14 : int(l.x, 22), oy = small ? 14 : int(l.y, 22);
		// a spot the user dragged the button to (Window & Launcher → Users can drag the floating button)
		const mine = FSC.fabSaved && FSC.fabSaved();
		if (mine) { side = mine.side; vert = "bottom"; oy = mine.b; ox = int(l.x, 22); }
		const st = { position: "fixed", top: "auto", bottom: "auto", left: "auto", right: "auto", transform: "none", width: px + "px", height: px + "px", margin: "0" };
		if (side === "center") { st.left = "50%"; st.transform = "translateX(-50%)"; } else st[side] = ox + "px";
		if (vert === "middle") { st.top = "50%"; st.transform = side === "center" ? "translate(-50%,-50%)" : "translateY(-50%)"; } else st[vert] = oy + "px";
		Object.entries(st).forEach(([k, v]) => b.style.setProperty(k, v, "important"));
		b.classList.toggle("fsc-fab-sq", l.style === "Rounded Square");
		b.dataset.side = side;
		b.dataset.vert = vert;
		// stack clear of the HelpDesk and Fibersoft AI buttons sitting in the same spot
		if (int(l.avoid, 1) !== 1 || vert === "middle") return;
		for (let i = 0; i < 4; i++) {
			const me = b.getBoundingClientRect();
			const hit = [...document.querySelectorAll(".fhd-fab, .fai-launcher")].find((o) => {
				const cs = getComputedStyle(o);
				if (cs.display === "none" || cs.visibility === "hidden" || cs.opacity === "0") return false;
				const r = o.getBoundingClientRect();
				return r.width && !(r.right < me.left - 6 || r.left > me.right + 6 || r.bottom < me.top - 6 || r.top > me.bottom + 6);
			});
			if (!hit) break;
			const r = hit.getBoundingClientRect();
			b.style.setProperty(vert, (vert === "bottom" ? window.innerHeight - r.top + 12 : r.bottom + 12) + "px", "important");
		}
	}
	function applyLaunch() {
		if (!frappe.boot || !frappe.boot.fsc) return;
		document.body.classList.toggle("fsc-launch-off", launchHidden());
		placeFab();
	}
	FSC.applyLaunch = applyLaunch;
	const oldPlace = FSC.placeLauncher;
	if (oldPlace) {
		FSC.placeLauncher = function () {
			const r = oldPlace.apply(this, arguments);
			try { applyLaunch(); } catch (e) { /* never break the desk */ }
			return r;
		};
	}

	// ================= public channels =================
	A.a_channels = async function () {
		if (!S().allow_channels) return;
		const d = this.drawer(`${dhead(__("Browse channels"))}<div class="fsc-search in"><span>${I("search", 17)}</span><input data-k="chq" placeholder="${__("Search channels")}"></div>
<p class="fsc-ft-hint">${I("globe", 14)}<span>${__("Public channels are open groups. Join any of them; the history is visible after you join.")}</span></p>
<div class="fsc-dbody" data-k="chlist"><div class="fsc-loading">${__("Loading…")}</div></div>`);
		const box = d.querySelector('[data-k="chlist"]');
		let seq = 0;
		const paint = async (q) => {
			const my = ++seq;
			let list;
			try { list = await call("list_channels", { q: q || "" }); } catch (e) { box.innerHTML = `<div class="fsc-empty-s">${__("Could not load channels")}</div>`; return; }
			if (my !== seq) return;
			if (!list.length) {
				box.innerHTML = `<div class="fsc-ft-empty">${I("hash", 30)}<b>${q ? __("No channel matches") : __("No public channels yet")}</b><small>${__("Group admins can make a group public in Group info → Public channel.")}</small></div>`;
				return;
			}
			box.innerHTML = list.map((c) => `<div class="fsc-item fsc-ft-ch" data-room="${esc(c.name)}">
				<div class="fsc-av-w">${c.image ? avatar({ title: c.title, image: c.image, type: "Group" }, 44) : `<span class="fsc-av ic fsc-ft-hash">${I("hash", 20)}</span>`}</div>
				<div class="fsc-it-b"><div class="fsc-it-r1"><b>${esc(c.title)}</b></div>
				<div class="fsc-it-r2"><span class="fsc-pv fsc-muted">${esc(c.description || "")}</span></div>
				<div class="fsc-ft-meta">${I("users", 12)} ${__("{0} members", [c.members])}</div></div>
				${c.joined ? `<button class="fsc-ft-btn" data-open="${esc(c.name)}">${__("Open")}</button>` : `<button class="fsc-ft-btn pri" data-join="${esc(c.name)}">${I("plus", 13)}${__("Join")}</button>`}
			</div>`).join("");
		};
		box.addEventListener("click", async (e) => {
			const j = e.target.closest("[data-join]"), o = e.target.closest("[data-open]");
			if (j) {
				j.disabled = true;
				try {
					const r = await call("join_channel", { room: j.dataset.join });
					this.upsertRoom(r); this.closeDrawer(); this.renderList(); this.openRoom(r.name);
					this.toast && this.toast(__("You joined {0}", [r.title]));
				} catch (err) { j.disabled = false; }
			} else if (o) {
				this.closeDrawer(); this.openRoom(o.dataset.open);
			}
		});
		const q = d.querySelector('[data-k="chq"]');
		q.addEventListener("input", frappe.utils.debounce(() => paint(q.value.trim()), 250));
		paint("");
		setTimeout(() => q.focus(), 60);
	};
	const oldNew = A.a_newchat;
	A.a_newchat = async function () {
		const r = await oldNew.apply(this, arguments);
		if (S().allow_channels) {
			const d = this.$("ldrawer"), s = d && d.querySelector(".fsc-search");
			if (s && !d.querySelector(".fsc-ft-browse")) {
				s.insertAdjacentHTML("afterend", `<div class="fsc-item fsc-act fsc-ft-browse" data-a="channels"><div class="fsc-av-w"><span class="fsc-av ic fsc-ft-hash">${I("hash", 22)}</span></div><div class="fsc-it-b"><b>${__("Browse channels")}</b><div class="fsc-it-r2"><span class="fsc-pv fsc-muted">${__("Find and join public groups")}</span></div></div></div>`);
			}
		}
		return r;
	};
	const oldSide = A.a_sidemenu;
	A.a_sidemenu = function (el, e) {
		oldSide.call(this, el, e);
		const menu = this._menu;
		if (!menu || !S().allow_channels) return;
		const b = document.createElement("button");
		b.innerHTML = `${I("hash", 17)}<span>${esc(__("Browse channels"))}</span>`;
		b.addEventListener("click", () => { this.closeMenu(); this.a_channels(); });
		menu.insertBefore(b, menu.children[1] || null);
	};

	// ================= info panel: linked document, public channel switch =================
	A.a_ftopendoc = function () {
		const r = this.room;
		if (!r || !r.ref_dt) return;
		if (this.mode === "float" && window.innerWidth < 900) this.hide();
		frappe.set_route("Form", r.ref_dt, r.ref_dn);
	};
	const oldInfo = A.openInfo;
	A.openInfo = async function (mode, keep, arg) {
		const res = await oldInfo.apply(this, arguments);
		const r = this.room;
		if (mode !== "room" || !r || r.type !== "Group") return res;
		const box = this.$("info"), hero = box && box.querySelector(".fsc-ihero");
		if (!box || !hero) return res;
		if (r.ref_dt) {
			hero.insertAdjacentHTML("afterend", `<div class="fsc-icard fsc-ft-doc link" data-a="ftopendoc"><span class="fsc-ft-docic">${I("erp", 18)}</span><div><small>${__("Discussion about")}</small><b>${esc(__(r.ref_dt))} · ${esc(r.ref_dn)}</b></div>${I("chevr", 16)}</div>`);
		} else if (r.channel) {
			hero.insertAdjacentHTML("afterend", `<div class="fsc-icard fsc-ft-pub"><span class="fsc-ft-docic">${I("globe", 18)}</span><div><b>${__("Public channel")}</b><small>${__("Anyone using FiberTalk can find and join it")}</small></div></div>`);
		}
		if (S().allow_channels && r.is_admin && !r.ref_dt && !r.left) {
			const ann = box.querySelector('[data-k="gann"]');
			const card = ann ? ann.closest(".fsc-icard") : null;
			if (card && !card.querySelector('[data-k="gchan"]')) {
				card.insertAdjacentHTML("beforeend", `<label class="fsc-irow fsc-toggle in"><input type="checkbox" data-k="gchan" ${r.channel ? "checked" : ""}>${I("globe", 18)}<span>${__("Public channel")}<small>${__("Anyone using FiberTalk can find and join")}</small></span><span class="sw"></span></label>`);
				const t = card.querySelector('[data-k="gchan"]');
				t.addEventListener("change", async () => {
					try {
						this.upsertRoom(await call("set_channel", { room: r.name, is_channel: t.checked ? 1 : 0 }));
						this.renderHeader(); this.openInfo("room", true);
					} catch (e) { t.checked = !t.checked; }
				});
			}
		}
		return res;
	};
	const oldHeader = A.renderHeader;
	A.renderHeader = function () {
		oldHeader.apply(this, arguments);
		const r = this.room;
		if (!r || r.type !== "Group" || (!r.ref_dt && !r.channel)) return;
		const b = this.root.querySelector(".fsc-conv-hd .fsc-hd-who b");
		if (!b || b.querySelector(".fsc-ft-chip")) return;
		b.insertAdjacentHTML("beforeend", r.ref_dt
			? ` <span class="fsc-ft-chip" data-a="ftopendoc" title="${__("Open {0} {1}", [esc(__(r.ref_dt)), esc(r.ref_dn)])}">${I("erp", 12)}${esc(__(r.ref_dt))}</span>`
			: ` <span class="fsc-ft-chip" title="${__("Public channel")}">${I("hash", 12)}${__("Channel")}</span>`);
	};
	const oldItem = A.itemHTML;
	if (oldItem) {
		A.itemHTML = function (r) {
			const h = oldItem.apply(this, arguments);
			if (!r || r.type !== "Group" || (!r.ref_dt && !r.channel)) return h;
			return h.replace("<b>", `<b><span class="fsc-ft-li">${I(r.ref_dt ? "erp" : "hash", 13)}</span>`);
		};
	}

	// ================= Discuss button on every form =================
	const forms = new Map(); // room -> frm currently showing it
	function paintBtn(frm, info) {
		const $b = frm._ftbtn;
		if (!$b) return;
		const n = info && info.count ? `<span class="fsc-ft-n">${info.count}</span>` : "";
		const u = info && info.unread ? `<span class="fsc-ft-u">${info.unread}</span>` : "";
		$b.html(`${I("chat", 14)}<span>${__("Discuss")}</span>${u || n}`).attr("title", info && info.room ? __("Open the discussion about this document") : __("Start a discussion about this document in FiberTalk"));
	}
	async function refreshBtn(frm) {
		try {
			const info = await frappe.xcall("fibersoft_chat.api.doc_room_info", { doctype: frm.doctype, name: frm.docname });
			if (!info || !info.enabled) return;
			frm._ftroom = info.room;
			if (info.room) forms.set(info.room, frm);
			paintBtn(frm, info);
		} catch (e) { /* the button stays plain */ }
	}
	async function openDiscussion(frm) {
		const r = await call("doc_room", { doctype: frm.doctype, name: frm.docname });
		const app = FSC.ensure();
		if (!FSC.pageHost && !app.open) app.show();
		for (let i = 0; i < 50 && !app.ready; i++) await new Promise((ok) => setTimeout(ok, 100));
		app.upsertRoom(r); app.renderList(); app.openRoom(r.name);
		frm._ftroom = r.name; forms.set(r.name, frm);
		paintBtn(frm, { room: r.name, count: 0, unread: 0 });
	}
	$(document).on("form-refresh", (e, frm) => {
		try {
			const s = S();
			if (!frm || !frm.doc || frm.is_new() || !s.allow_doc_chat || !frappe.boot.fsc) return;
			if (frm.meta.issingle || frm.meta.istable || frm.doctype.startsWith("FiberTalk ")) return;
			frm._ftbtn = frm.add_custom_button(__("Discuss"), () => openDiscussion(frm).catch(() => {}));
			frm._ftbtn.addClass("fsc-ft-discuss");
			paintBtn(frm, null);
			refreshBtn(frm);
		} catch (err) {
			/* never break a form */
		}
	});

	// ================= start =================
	function start() {
		if (!frappe.boot || !frappe.boot.fsc || frappe.session.user === "Guest") return;
		redirect();
		if (frappe.router && frappe.router.on) frappe.router.on("change", () => setTimeout(() => { redirect(); applyLaunch(); }, 50));
		$(window).on("resize.fibertalk", frappe.utils.debounce(applyLaunch, 150));
		[600, 1800, 4500].forEach((ms) => setTimeout(applyLaunch, ms));
		frappe.realtime.on("fsc", (d) => {
			// a new message in a discussion whose form is open: refresh its counter
			const frm = d && d.room && forms.get(d.room);
			if (frm && frm.doc && window.cur_frm === frm && (d.t === "msg" || d.t === "room" || d.t === "read")) refreshBtn(frm);
		});
	}
	$(document).on("app_ready", start);
	if (window.frappe && frappe.boot && frappe.boot.fsc && document.readyState !== "loading" && frappe.app) setTimeout(start, 0);
})();
