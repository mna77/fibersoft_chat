/* FiberTalk v4.2 — window & launcher
   Window styles (floating window, side panel, full page), moving and resizing the window, close rules,
   keyboard shortcut, layout options (spacing, menu labels, side menu items, chat list), launcher behaviour
   (drag to move, new-message effect, unread count, fade, hide while scrolling, hide on this device),
   and the "Window & layout" tab in each user's settings. */
(function () {
	"use strict";
	const FSC = window.FSC;
	if (!FSC || !FSC.App) return;
	const A = FSC.App.prototype;
	const { esc, I } = FSC;
	const boot = () => (frappe.boot && frappe.boot.fsc) || null;
	const S = () => (boot() && boot().settings) || {};
	const W = () => S().window || {};
	const L = () => S().layout || {};
	const LN = () => S().launch || {};
	const on = (v, d) => (v === undefined || v === null || v === "" ? !!d : !!+v);
	const who = () => (frappe.session && frappe.session.user) || "";
	const ls = {
		get(k) { try { return JSON.parse(localStorage.getItem(`fsc:${who()}:${k}`)); } catch (e) { return null; } },
		set(k, v) { try { if (v === null || v === undefined) localStorage.removeItem(`fsc:${who()}:${k}`); else localStorage.setItem(`fsc:${who()}:${k}`, JSON.stringify(v)); } catch (e) { /* private mode */ } },
	};
	// the user's own choices: from the loaded profile, or from the page load before the chat has started
	const pref = (k, d) => {
		const a = FSC.app, p = (a && a.meInfo && a.meInfo.prefs) || (boot() && boot().uprefs) || {};
		return p[k] === undefined || p[k] === null || p[k] === "" ? d : p[k];
	};
	const setPref = (k, v) => {
		const b = boot(); if (b) b.uprefs = Object.assign({}, b.uprefs || {}, { [k]: v });
		const a = FSC.app;
		if (a && a.setPref && a.meInfo) return a.setPref(k, v);
		return frappe.xcall("fibersoft_chat.api.save_profile", { prefs: JSON.stringify({ [k]: v }) }).catch(() => {});
	};
	const phone = () => window.innerWidth < (parseInt(LN().bp, 10) || 768);
	const MODES = { "Floating window": "float", "Side panel": "side", "Full page": "page" };

	// ================= window style =================
	function winMode() {
		const w = W();
		if (phone()) return w.mobile === "Full page" ? "page" : "float";
		const mine = on(w.user, 1) ? pref("win_mode", "") : "";
		return ["float", "side", "page"].includes(mine) ? mine : MODES[w.mode] || "float";
	}
	FSC.winMode = winMode;
	// place the window at x, y (or where it is), kept on screen; uses its real size, not the opening animation's
	function clamp(f, x, y) {
		const m = 8, w = f.offsetWidth, h = f.offsetHeight;
		if (x === undefined) { x = parseFloat(f.style.left); y = parseFloat(f.style.top); }
		if (!Number.isFinite(x) || !Number.isFinite(y)) return;
		x = Math.min(Math.max(m, x), Math.max(m, window.innerWidth - w - m));
		y = Math.min(Math.max(m, y), Math.max(m, window.innerHeight - h - m));
		f.style.left = x + "px"; f.style.top = y + "px"; f.style.right = "auto"; f.style.bottom = "auto";
	}
	function applyWindow() {
		const f = FSC.float; if (!f) return;
		const m = winMode(), free = m === "float" && !phone();
		const move = free && on(W().move, 1), size = free && on(W().resize, 1);
		f.classList.toggle("fsc-win-side", m === "side" && !phone());
		f.classList.toggle("fsc-win-movable", move);
		f.classList.toggle("fsc-win-resizable", size);
		["left", "top", "right", "bottom", "width", "height"].forEach((p) => f.style.removeProperty(p));
		const sz = size ? ls.get("winsize") : null, pos = move ? ls.get("winpos") : null;
		if (sz && !f.classList.contains("compact")) {
			f.style.width = Math.min(sz.w, window.innerWidth - 16) + "px";
			f.style.height = Math.min(sz.h, window.innerHeight - 16) + "px";
		}
		if (pos) clamp(f, +pos.x, +pos.y);
	}
	FSC.applyWindow = applyWindow;
	FSC.resetWindow = function () { ls.set("winpos", null); ls.set("winsize", null); applyWindow(); };

	function bindFloat() {
		const f = FSC.float; if (!f || f.__fw) return;
		f.__fw = 1;
		const bar = f.querySelector(".fsc-float-bar");
		// move: drag the title bar
		bar.addEventListener("pointerdown", (e) => {
			if (e.button !== 0 || e.target.closest("button, a, input, select") || !f.classList.contains("fsc-win-movable")) return;
			const r = f.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
			let moved = false;
			const mv = (ev) => {
				if (!moved && Math.abs(ev.clientX - e.clientX) + Math.abs(ev.clientY - e.clientY) < 5) return;
				if (!moved) { moved = true; f.classList.add("fsc-dragging"); }
				clamp(f, ev.clientX - dx, ev.clientY - dy);
			};
			const up = () => {
				document.removeEventListener("pointermove", mv); document.removeEventListener("pointerup", up);
				if (!moved) return;
				f.classList.remove("fsc-dragging");
				ls.set("winpos", { x: Math.round(parseFloat(f.style.left)), y: Math.round(parseFloat(f.style.top)) });
			};
			document.addEventListener("pointermove", mv); document.addEventListener("pointerup", up);
		});
		// resize: drag the corner grip
		const grip = document.createElement("span");
		grip.className = "fsc-win-grip"; grip.title = __("Drag to resize · double-click to reset");
		f.appendChild(grip);
		grip.addEventListener("pointerdown", (e) => {
			if (e.button !== 0) return;
			e.preventDefault();
			const r = f.getBoundingClientRect();
			f.style.left = r.left + "px"; f.style.top = r.top + "px"; f.style.right = "auto"; f.style.bottom = "auto";
			f.classList.add("fsc-dragging");
			const mv = (ev) => {
				const w = Math.max(380, Math.min(window.innerWidth - r.left - 8, r.width + ev.clientX - e.clientX));
				const h = Math.max(420, Math.min(window.innerHeight - r.top - 8, r.height + ev.clientY - e.clientY));
				f.style.width = w + "px"; f.style.height = h + "px";
				// a narrow window works best as a single pane
				if (FSC.app) FSC.app.root.classList.toggle("compact", w < 720 || f.classList.contains("compact"));
			};
			const up = () => {
				document.removeEventListener("pointermove", mv); document.removeEventListener("pointerup", up);
				f.classList.remove("fsc-dragging");
				ls.set("winsize", { w: f.offsetWidth, h: f.offsetHeight });
				ls.set("winpos", { x: Math.round(parseFloat(f.style.left)), y: Math.round(parseFloat(f.style.top)) });
			};
			document.addEventListener("pointermove", mv); document.addEventListener("pointerup", up);
		});
		grip.addEventListener("dblclick", () => FSC.resetWindow());
		// the size button (large / compact) starts from the standard size again
		if (FSC.setWindowSize && !FSC.setWindowSize.__fw) {
			const setSize = FSC.setWindowSize;
			FSC.setWindowSize = function (c, save) {
				const r = setSize.apply(this, arguments);
				if (save) ls.set("winsize", null);
				applyWindow();
				syncCompact();
				return r;
			};
			FSC.setWindowSize.__fw = 1;
			const btn = f.querySelector('[data-f="size"]');
			if (btn) {
				const fresh = btn.cloneNode(true);
				btn.replaceWith(fresh);
				fresh.addEventListener("click", () => FSC.setWindowSize(!f.classList.contains("compact"), true));
			}
		}
	}
	function syncCompact() {
		const f = FSC.float, a = FSC.app;
		if (!f || !a || FSC.pageHost) return;
		const w = parseFloat(f.style.width) || 0;
		a.root.classList.toggle("compact", f.classList.contains("compact") || (w && w < 720));
	}
	window.addEventListener("resize", () => { if (FSC.float && FSC.float.classList.contains("on")) { applyWindow(); syncCompact(); } });

	// open: window style, full page, reopen the last chat
	const oldShow = A.show;
	A.show = function (room) {
		if (!FSC.pageHost && winMode() === "page") {
			if (this.open) this.hide();
			const r = room || (on(W().last, 1) ? this.S.cur : null);
			frappe.set_route.apply(frappe, r ? ["fibertalk-chat", r] : ["fibertalk-chat"]);
			return;
		}
		bindFloat();
		applyWindow();
		const out = oldShow.call(this, room);
		syncCompact();
		if (!room && !on(W().last, 1) && this.S.cur && !FSC.pageHost) this.closeRoom();
		return out;
	};
	function toggleChat() {
		const a = FSC.ensure && FSC.ensure();
		if (!a || FSC.pageHost) return;
		a.open ? a.hide() : a.show();
	}
	FSC.toggleChat = toggleChat;

	// close rules
	FSC.escCloses = () => on(W().esc, 1);
	document.addEventListener("pointerdown", (e) => {
		const a = FSC.app;
		if (!a || !a.open || FSC.pageHost || !on(W().outside, 0)) return;
		const t = e.target;
		if (!t || !t.isConnected || !t.closest) return;
		// clicks on the launcher, pop-ups, menus and dialogs never count as "outside"
		if (t.closest('.fsc-float, .fsc-fab-launch, .fsc-nav, .fsc-dock, .fsc-desk, .fsc-sb, .fsc-peeks, .modal, .dropdown-menu, .awesomplete, [class^="fsc-"], [class*=" fsc-"]')) return;
		a.hide();
	}, true);

	// keyboard shortcut
	document.addEventListener("keydown", (e) => {
		if (e.code !== "KeyC" || !boot()) return;
		const sc = W().shortcut || "Ctrl + Alt + C";
		if (sc === "Off" || e.shiftKey) return;
		const hit = sc === "Alt + C" ? e.altKey && !e.ctrlKey && !e.metaKey : e.altKey && (e.ctrlKey || e.metaKey);
		if (!hit) return;
		e.preventDefault(); e.stopPropagation();
		toggleChat();
	}, true);

	// ================= layout =================
	const TABS = [["mentions", "m", __("Mentions"), "at"], ["starred", "s", __("Starred"), "star"], ["scheduled", "c", __("Scheduled"), "schedule"], ["archived", "a", __("Archived"), "archive"], ["insights", "i", __("Insights"), "chart"]];
	const hiddenTabs = () => (on(L().user_menu, 1) ? String(pref("hide_tabs", "") || "").split(",").filter(Boolean) : []);
	function tabOn(k, code) {
		const t = L().tabs || {};
		if (t[k] !== undefined && !+t[k]) return false;
		if (k === "scheduled" && S().allow_scheduled === 0) return false;
		return !hiddenTabs().includes(code);
	}
	function applyLayout(a) {
		if (!a || !a.root) return;
		const l = L(), root = a.root;
		root.classList.toggle("fsc-nopv", !on(l.previews, 1) || !on(pref("list_previews", 1), 1));
		root.classList.toggle("fsc-noav", !on(l.avatars, 1) || !on(pref("list_avatars", 1), 1));
		root.classList.toggle("fsc-nodots", !on(l.dots, 1));
		root.classList.toggle("fsc-notyping", !on(l.typing, 1));
		let gone = false;
		TABS.forEach(([k, code]) => {
			const b = root.querySelector(`.fsc-rb[data-v="${k}"]`);
			if (!b) return;
			const show = tabOn(k, code);
			b.classList.toggle("fsc-tab-off", !show);
			if (!show && a.S && a.S.view === k) gone = true;
		});
		if (gone && a.setView) a.setView("chats");
	}
	// extra fonts live in one stylesheet that is loaded only when someone uses them
	FSC.loadFonts = function () {
		if (document.getElementById("fsc-fonts")) return;
		const l = document.createElement("link");
		l.id = "fsc-fonts"; l.rel = "stylesheet";
		l.href = "/assets/fibersoft_chat/css/fsc_fonts.css?v=" + encodeURIComponent((boot() && boot().v) || "");
		document.head.appendChild(l);
	};
	const oldAppearance = A.setTab_appearance;
	if (oldAppearance) A.setTab_appearance = function () { FSC.loadFonts(); return oldAppearance.apply(this, arguments); };
	const oldLook = A.applyLook;
	A.applyLook = function () {
		try { const f = this.lookVal ? this.lookVal("font") : "Inter"; if (f && f !== "Inter") FSC.loadFonts(); } catch (e) { /* ignore */ }
		const r = oldLook.apply(this, arguments);
		try { applyLayout(this); } catch (e) { /* never break the chat */ }
		return r;
	};

	// ================= launcher behaviour =================
	FSC.launchExtraHidden = function () {
		if (!on(LN().user_hide, 1)) return false;
		if (ls.get("launch_off")) return true;
		return phone() && on(pref("launch_hide_phone", 0), 0);
	};
	FSC.fabSaved = function () {
		if (!on(LN().drag, 1)) return null;
		const p = ls.get("fabpos");
		if (!p || !["left", "right"].includes(p.side)) return null;
		return { side: p.side, b: Math.max(8, Math.min(window.innerHeight - 80, +p.b || 22)) };
	};
	function applyLauncherLook() {
		const ln = LN(), b = document.body;
		b.classList.toggle("fsc-nobadge", !on(ln.badge, 1));
		b.classList.toggle("fsc-fab-fade", on(ln.fade, 0));
		if (!on(ln.scroll_hide, 0)) b.classList.remove("fsc-fab-away");
		if (FSC.applyLaunch) { try { FSC.applyLaunch(); } catch (e) { /* ignore */ } }
	}
	FSC.applyLauncherLook = applyLauncherLook;

	// drag the floating button; it snaps to the nearest side
	let dragged = false;
	document.addEventListener("pointerdown", (e) => {
		const btn = e.target.closest && e.target.closest(".fsc-fab-launch");
		if (!btn || e.button !== 0 || !on(LN().drag, 1)) return;
		const r = btn.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
		let moving = false;
		const mv = (ev) => {
			if (!moving && Math.abs(ev.clientX - e.clientX) + Math.abs(ev.clientY - e.clientY) < 6) return;
			if (!moving) { moving = true; btn.classList.add("fsc-fab-dragging"); }
			const x = Math.max(4, Math.min(window.innerWidth - r.width - 4, ev.clientX - dx));
			const y = Math.max(4, Math.min(window.innerHeight - r.height - 4, ev.clientY - dy));
			["right", "bottom", "transform"].forEach((p) => btn.style.setProperty(p, p === "transform" ? "none" : "auto", "important"));
			btn.style.setProperty("left", x + "px", "important");
			btn.style.setProperty("top", y + "px", "important");
		};
		const up = () => {
			document.removeEventListener("pointermove", mv); document.removeEventListener("pointerup", up);
			if (!moving) return;
			btn.classList.remove("fsc-fab-dragging");
			const r2 = btn.getBoundingClientRect();
			ls.set("fabpos", { side: r2.left + r2.width / 2 < window.innerWidth / 2 ? "left" : "right", b: Math.round(window.innerHeight - r2.bottom) });
			dragged = true; setTimeout(() => (dragged = false), 0);
			["left", "top"].forEach((p) => btn.style.removeProperty(p));
			applyLauncherLook();
		};
		document.addEventListener("pointermove", mv); document.addEventListener("pointerup", up);
	}, true);
	document.addEventListener("click", (e) => { if (dragged && e.target.closest && e.target.closest(".fsc-fab-launch")) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);

	// effect when a new message arrives
	let last = null;
	const oldTitle = FSC.setTitle;
	FSC.setTitle = function (n) {
		const r = oldTitle.apply(this, arguments);
		document.body.classList.toggle("fsc-has-unread", n > 0);
		if (last !== null && n > last) fx();
		last = n;
		return r;
	};
	function fx() {
		const mine = pref("launch_effect", "");
		const e = String(mine || LN().effect || "pulse").toLowerCase();
		if (e === "none" || (FSC.app && FSC.app.open)) return;
		document.querySelectorAll(".fsc-fab-launch, .fsc-nav-btn").forEach((el) => {
			el.classList.remove("fsc-fx-" + e); void el.offsetWidth; el.classList.add("fsc-fx-" + e);
			setTimeout(() => el.classList.remove("fsc-fx-" + e), 2400);
		});
	}
	FSC.launchFx = fx;

	// hide the floating button while scrolling down
	const tops = new WeakMap();
	let ticking = false;
	document.addEventListener("scroll", (e) => {
		if (!on(LN().scroll_hide, 0) || ticking) return;
		ticking = true;
		requestAnimationFrame(() => {
			ticking = false;
			const t = e.target === document ? document.scrollingElement || document.documentElement : e.target;
			if (!t || t.closest && t.closest(".fsc-float, .fsc-page-host")) return;
			const y = t.scrollTop || 0, was = tops.has(t) ? tops.get(t) : 0;
			tops.set(t, y);
			if (y - was > 8) document.body.classList.add("fsc-fab-away");
			else if (was - y > 8 || y < 10) document.body.classList.remove("fsc-fab-away");
		});
	}, true);

	// ================= settings: Window & layout =================
	const tg = (k, t, s, onv, dis) => `<label class="fsc-toggle ${dis ? "dis" : ""}"><input type="checkbox" data-wx="${k}" ${onv ? "checked" : ""} ${dis ? "disabled" : ""}><span class="sw"></span><div><b>${t}</b>${s ? `<small>${s}</small>` : ""}</div></label>`;
	const seg = (k, opts, cur) => `<div class="fsc-seg fsc-wseg" data-ws="${k}">${opts.map(([v, t]) => `<button data-v="${esc(v)}" class="${String(cur) === String(v) ? "on" : ""}">${t}</button>`).join("")}</div>`;
	const row = (t, s, ctl) => `<div class="fsc-set-row"><div><b>${t}</b>${s ? `<small>${s}</small>` : ""}</div>${ctl}</div>`;
	A.setTab_window = function (body, me) {
		const w = W(), l = L(), ln = LN(), f = FSC.float;
		const SC = w.shortcut && w.shortcut !== "Off" ? w.shortcut : "";
		const mode = winMode(), mine = pref("win_mode", "");
		const compact = f && f.classList.contains("compact");
		const free = on(w.move, 1) || on(w.resize, 1);
		const effect = pref("launch_effect", "");
		const hidden = hiddenTabs();
		const tabs = TABS.filter(([k]) => (k !== "insights" || this.isAdmin) && (l.tabs || {})[k] !== 0 && !(k === "scheduled" && S().allow_scheduled === 0));
		body.innerHTML = `
<div class="fsc-wh-hero"><div class="fsc-wh-pv m-${mode}"><i class="sc"></i><i class="w"><b></b><em></em><em></em><em></em></i><i class="fb"></i></div><div><b>${__("Make FiberTalk fit the way you work")}</b><small>${__("Choose how the window opens, how much it shows, and where the launcher sits.")}</small></div></div>
<h5>${__("Window")}</h5><div class="fsc-set-card">
${on(w.user, 1) ? row(__("Open FiberTalk as"), __("Side panel uses the full height on the right"), seg("win_mode", [["", __("Default")], ["float", __("Floating")], ["side", __("Side panel")], ["page", __("Full page")]], mine)) : row(__("Open FiberTalk as"), __("Set by your administrator"), `<span class="fsc-wtag">${esc(__(w.mode || "Floating window"))}</span>`)}
${row(__("Window size"), __("Compact shows one pane at a time"), seg("size", [["large", __("Large")], ["compact", __("Compact")]], compact ? "compact" : "large"))}
${free ? row(__("Position & size"), [on(w.move, 1) ? __("Drag the title bar to move the window.") : "", on(w.resize, 1) ? __("Drag the bottom-right corner to resize it.") : ""].filter(Boolean).join(" "), `<button class="fsc-btn ghost" data-wb="resetwin">${I("rotate", 14)} ${__("Reset")}</button>`) : ""}
${SC ? `<div class="fsc-set-row"><div><b>${__("Keyboard shortcut")}</b><small>${__("Opens and closes FiberTalk from any screen")}</small></div><span class="fsc-kbd">${SC.split(" + ").map((k) => `<kbd>${esc(k)}</kbd>`).join("+")}</span></div>` : ""}
</div>
<h5>${__("Layout")}</h5><div class="fsc-set-card">
${row(__("Message spacing"), __("Compact fits more chats and messages on screen"), seg("density", [["", __("Default")], ["Comfortable", __("Comfortable")], ["Compact", __("Compact")]], me.density || ""))}
${tg("rail_labels", __("Labels under menu icons"), __("Turn off for a slimmer side menu"), on(pref("rail_labels", l.labels === 0 ? 0 : 1), 1))}
${on(l.previews, 1) ? tg("list_previews", __("Show the last message in the chat list"), __("Turn off on shared screens"), on(pref("list_previews", 1), 1)) : ""}
${on(l.avatars, 1) ? tg("list_avatars", __("Show photos in the chat list"), __("Off gives a tighter, text-only list"), on(pref("list_avatars", 1), 1)) : ""}
</div>
${on(l.user_menu, 1) && tabs.length ? `<h5>${__("Side menu")}</h5><div class="fsc-set-card fsc-wtabs">${tabs.map(([k, code, t, ic]) => `<label class="fsc-wtab ${hidden.includes(code) ? "" : "on"}"><input type="checkbox" data-tab="${code}" ${hidden.includes(code) ? "" : "checked"}>${I(ic, 18)}<span>${t}</span><i>${I("check", 13)}</i></label>`).join("")}</div>` : ""}
<h5>${__("Launcher")}</h5><div class="fsc-set-card">
${on(ln.user_hide, 1) ? tg("launch_device", __("Show the launcher on this device"), SC ? __("When hidden, open FiberTalk with {0} or from the apps screen", [SC]) : __("When hidden, open FiberTalk from the apps screen"), !ls.get("launch_off")) : ""}
${on(ln.user_hide, 1) ? tg("launch_hide_phone", __("Hide the launcher on my phone"), __("Applies on small screens only"), on(pref("launch_hide_phone", 0), 0)) : ""}
${row(__("Effect on a new message"), __("How the launcher catches your eye"), seg("launch_effect", [["", __("Default")], ["pulse", __("Pulse")], ["bounce", __("Bounce")], ["shake", __("Shake")], ["glow", __("Glow")], ["none", __("None")]], effect))}
${on(ln.drag, 1) ? row(__("Floating button position"), ls.get("fabpos") ? __("You moved it — drag it again, or go back to the company position") : __("Drag the floating button anywhere; it snaps to the nearest side"), `<button class="fsc-btn ghost" data-wb="resetfab" ${ls.get("fabpos") ? "" : "disabled"}>${I("rotate", 14)} ${__("Reset")}</button>`) : ""}
</div>
<div class="fsc-set-note">${I("sliders")}<span>${__("Window and launcher defaults for the whole company are set by your administrator.")}${this.isAdmin ? ` <a data-wb="co">${__("Open company settings")}</a>` : ""}</span></div>`;
		const repaint = () => this.setTab_window(body, this.meInfo || me);
		const done = () => { applyWindow(); syncCompact(); this.applyLook(); applyLauncherLook(); this.flashSaved && this.flashSaved(); };
		body.querySelectorAll("[data-ws] button").forEach((b) => b.addEventListener("click", async () => {
			const k = b.parentElement.dataset.ws, v = b.dataset.v;
			b.parentElement.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
			if (k === "size") { FSC.setWindowSize && FSC.setWindowSize(v === "compact", true); done(); return; }
			if (k === "density") { this.meInfo.density = v; await this.saveProf({ density: v }); done(); return; }
			if (k === "launch_effect") { await setPref(k, v); last = null; fx(); done(); return; }
			if (k === "win_mode") {
				await setPref(k, v); done(); repaint();
				if (winMode() === "page" && !FSC.pageHost) frappe.show_alert({ message: __("FiberTalk will open as a full page from now on"), indicator: "green" });
				return;
			}
		}));
		body.querySelectorAll("input[data-wx]").forEach((i) => i.addEventListener("change", async () => {
			const k = i.dataset.wx;
			if (k === "launch_device") { ls.set("launch_off", i.checked ? null : 1); done(); return; }
			await setPref(k, i.checked ? 1 : 0); done();
		}));
		body.querySelectorAll("input[data-tab]").forEach((i) => i.addEventListener("change", async () => {
			i.closest(".fsc-wtab").classList.toggle("on", i.checked);
			const off = [...body.querySelectorAll("input[data-tab]")].filter((x) => !x.checked).map((x) => x.dataset.tab);
			await setPref("hide_tabs", off.join(",")); done();
		}));
		body.querySelectorAll("[data-wb]").forEach((b) => b.addEventListener("click", () => {
			const k = b.dataset.wb;
			if (k === "resetwin") { FSC.resetWindow(); syncCompact(); frappe.show_alert({ message: __("Window position and size reset"), indicator: "green" }); }
			if (k === "resetfab") { ls.set("fabpos", null); applyLauncherLook(); repaint(); }
			if (k === "co") { this.closeLayer(); this.hide(); frappe.set_route("Form", "FiberTalk Settings"); }
		}));
	};

	// ================= start =================
	function start() {
		if (!boot()) return;
		applyLauncherLook();
		if (FSC.app && FSC.app.ready) applyLayout(FSC.app);
	}
	if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
	$(document).on("page-change", () => setTimeout(applyLauncherLook, 60));
	window.addEventListener("resize", () => { if (boot()) applyLauncherLook(); });
	frappe.realtime && frappe.realtime.on && frappe.realtime.on("fsc_settings", () => setTimeout(applyLauncherLook, 300));
})();
