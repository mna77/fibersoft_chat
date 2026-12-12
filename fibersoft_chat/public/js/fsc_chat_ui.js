/* FiberTalk — UI: composer, voice notes, emoji, attachments, menus, drawers, info panel, dialogs */
(function () {
	"use strict";
	const FSC = window.FSC;
	if (!FSC || !FSC.App) return;
	const A = FSC.App.prototype;
	const { esc, call, store, I, avatar, dur, size, hm, listTime, fmt, typeIcon, typeLabel, lastSeen, nowSys } = FSC;
	const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
	const QUICK = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

	// ================= composer =================
	A.renderComposer = function (keep) {
		const r = this.room, f = this.$("foot");
		if (!r || !f) return;
		if (keep && f.querySelector("textarea") && !r.left && !r.blocked && !(r.type === "Group" && r.announcement && !r.is_admin)) return;
		if (this.selecting) return this.renderSelectBar();
		if (r.left) { f.innerHTML = `<div class="fsc-cant">${__("You can't send messages to this group because you're no longer a member.")}</div>`; return; }
		if (r.blocked) { f.innerHTML = `<div class="fsc-cant">${__("You can't message this contact.")} <a href="#" data-a="unblock">${__("Unblock")}</a></div>`; return; }
		if (r.type === "Group" && r.announcement && !r.is_admin) { f.innerHTML = `<div class="fsc-cant">${I("lock", 15)} ${__("Only admins can send messages")}</div>`; return; }
		const s = this.settings;
		f.innerHTML = `<div class="fsc-ctx" data-k="ctx"></div><div class="fsc-comp" data-k="comp">
	<button class="fsc-ib" data-a="emoji" title="${__("Emoji")}">${I("smile", 24)}</button>
	<button class="fsc-ib" data-a="attach" title="${__("Attach")}">${I("plus", 24)}</button>
	<div class="fsc-inp"><textarea data-k="txt" rows="1" placeholder="${__("Type a message")}"></textarea></div>
	<button class="fsc-send" data-a="sendbtn" data-k="sendbtn" title="${__("Send")}">${s.allow_voice ? I("mic", 22) : I("send", 22)}</button>
</div><input type="file" data-k="fmedia" accept="image/*,video/*" multiple hidden><input type="file" data-k="fdoc" multiple hidden>`;
		const ta = this.$("txt");
		ta.value = this.S.drafts.get(r.name) || "";
		this.autosize(); this.updateSendBtn();
		ta.addEventListener("input", () => { this.autosize(); this.updateSendBtn(); this.typingPing(); this.mentionCheck(); this.S.drafts.set(r.name, ta.value); });
		ta.addEventListener("keydown", (e) => this.onKey(e));
		ta.addEventListener("paste", (e) => { const files = Array.from((e.clipboardData && e.clipboardData.files) || []); if (files.length) { e.preventDefault(); this.openSheet(files); } });
		["fmedia", "fdoc"].forEach((k) => this.$(k).addEventListener("change", (e) => { const fl = Array.from(e.target.files || []); e.target.value = ""; if (fl.length) this.openSheet(fl, k === "fdoc"); }));
		this.renderCtx();
	};
	A.autosize = function () { const ta = this.$("txt"); if (!ta) return; ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 150) + "px"; };
	A.updateSendBtn = function () {
		const b = this.$("sendbtn"), ta = this.$("txt"); if (!b || !ta) return;
		const has = ta.value.trim() || this.editing;
		const mic = !has && this.settings.allow_voice;
		b.innerHTML = mic ? I("mic", 22) : I(this.editing ? "check" : "send", 22);
		b.classList.toggle("mic", !!mic);
		b.title = mic ? __("Record voice message") : __("Send");
	};
	A.focusComposer = function () { const ta = this.$("txt"); if (ta && window.innerWidth > 700) ta.focus(); };
	A.saveDraft = function () { const ta = this.$("txt"); if (ta && this.S.cur) this.S.drafts.set(this.S.cur, ta.value); };
	A.onKey = function (e) {
		const ta = this.$("txt");
		if (this._mpop && this.mentionKey(e)) return;
		const enterSend = !this.meInfo || this.meInfo.enter_to_send;
		if (e.key === "Enter" && !e.shiftKey && (enterSend || e.ctrlKey || e.metaKey) && !e.isComposing) { e.preventDefault(); this.a_sendbtn(); return; }
		if (e.key === "Escape") { if (this.reply || this.editing) { e.stopPropagation(); this.cancelCtx(); } return; }
		if (e.key === "ArrowUp" && !ta.value) { const c = this.cache(); const last = [...c.list].reverse().find((m) => m.sender === this.me && m.type === "Text" && !m.deleted && !m.pending); if (last && this.canEdit(last)) { e.preventDefault(); this.startEdit(last.id); } }
	};
	A.typingPing = function () {
		const now = Date.now();
		if (now - (this._lastTyp || 0) < 3000) return;
		this._lastTyp = now;
		call("typing", { room: this.S.cur, state: "typing" }).catch(() => {});
	};
	A.a_unblock = async function () { await call("block", { user: this.room.peer, on: 0 }); this.upsertRoom(await call("get_room", { room: this.S.cur })); this.renderComposer(); this.renderHeader(); };

	// reply / edit context bar
	A.renderCtx = function () {
		const ctx = this.$("ctx"); if (!ctx) return;
		const r = this.room;
		if (this.reply) {
			const m = this.reply;
			ctx.innerHTML = `<div class="fsc-ctxbar">${this.replyHTML({ id: m.id, sender: m.sender, type: m.type, text: m.content || (m.poll && m.poll.q), fname: m.file_name, thumb: m.type === "Image" ? m.file_url : null, dur: m.duration }, r)}<button class="fsc-ib" data-a="cancelctx">${I("x")}</button></div>`;
		} else if (this.editing) {
			const m = this.editing;
			ctx.innerHTML = `<div class="fsc-ctxbar edit"><div class="fsc-quote" style="--qc:#0f9d76"><div><b>${I("edit", 13)} ${__("Edit message")}</b><span>${esc(m.content)}</span></div></div><button class="fsc-ib" data-a="cancelctx">${I("x")}</button></div>`;
		} else ctx.innerHTML = "";
	};
	A.a_cancelctx = function () { this.cancelCtx(); };
	A.cancelCtx = function () { const wasEdit = !!this.editing; this.reply = null; this.editing = null; this.renderCtx(); if (wasEdit) { const ta = this.$("txt"); ta.value = this.S.drafts.get(this.S.cur + ":pre") || ""; this.autosize(); } this.updateSendBtn(); };
	A.startReply = function (id) { const m = this.cache().list.find((x) => x.id === id); if (!m || m.deleted || m.pending) return; this.editing = null; this.reply = m; this.renderCtx(); this.focusComposer(); };
	A.canEdit = function (m) { const mins = this.settings.edit_minutes; return m.sender === this.me && !m.deleted && ["Text", "Image", "Video", "File"].includes(m.type) && mins && moment().diff(FSC.toM(m.at), "minutes", true) < mins; };
	A.startEdit = function (id) {
		const m = this.cache().list.find((x) => x.id === id); if (!m) return;
		const ta = this.$("txt");
		this.S.drafts.set(this.S.cur + ":pre", ta.value);
		this.reply = null; this.editing = m; ta.value = m.content || ""; this.renderCtx(); this.autosize(); this.updateSendBtn(); ta.focus();
	};

	// mentions
	A.mentionCheck = function () {
		const r = this.room, ta = this.$("txt");
		if (!r || r.type !== "Group") return this.closeMention();
		const pos = ta.selectionStart, before = ta.value.slice(0, pos), m = before.match(/(^|\s)@([^\s@]{0,30})$/);
		if (!m) return this.closeMention();
		const q = m[2].toLowerCase();
		const list = r.members.filter((x) => x.user !== this.me && (x.full_name || "").toLowerCase().includes(q)).slice(0, 8);
		if (!list.length) return this.closeMention();
		this._mq = { start: pos - m[2].length - 1, end: pos, list, i: 0 };
		let pop = this._mpop;
		if (!pop) { pop = this._mpop = document.createElement("div"); pop.className = "fsc-mpop"; this.$("foot").appendChild(pop); pop.addEventListener("mousedown", (e) => { e.preventDefault(); const b = e.target.closest("[data-i]"); if (b) this.pickMention(+b.dataset.i); }); }
		pop.innerHTML = list.map((x, i) => `<button data-i="${i}" class="${i === 0 ? "on" : ""}">${avatar(x, 28)}<b>${esc(x.full_name)}</b><small>${esc(x.about || "")}</small></button>`).join("");
	};
	A.mentionKey = function (e) {
		const q = this._mq; if (!q) return false;
		if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); q.i = (q.i + (e.key === "ArrowDown" ? 1 : -1) + q.list.length) % q.list.length; this._mpop.querySelectorAll("button").forEach((b, i) => b.classList.toggle("on", i === q.i)); return true; }
		if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); this.pickMention(q.i); return true; }
		if (e.key === "Escape") { e.preventDefault(); this.closeMention(); return true; }
		return false;
	};
	A.pickMention = function (i) {
		const q = this._mq, ta = this.$("txt"), m = q.list[i];
		ta.value = ta.value.slice(0, q.start) + "@" + m.full_name + " " + ta.value.slice(q.end);
		const p = q.start + m.full_name.length + 2; ta.setSelectionRange(p, p); ta.focus();
		this.closeMention(); this.autosize(); this.updateSendBtn();
	};
	A.closeMention = function () { if (this._mpop) { this._mpop.remove(); this._mpop = null; } this._mq = null; };

	// ================= sending =================
	A.a_sendbtn = function () {
		const ta = this.$("txt"); if (!ta) return;
		const txt = ta.value.trim();
		if (this.editing) return this.saveEdit(txt);
		if (!txt) { if (this.settings.allow_voice) this.startRecording(); return; }
		ta.value = ""; this.S.drafts.delete(this.S.cur); this.autosize(); this.updateSendBtn(); this.closeMention();
		const r = this.room;
		const mentions = r.type === "Group" ? r.members.filter((m) => m.user !== this.me && txt.includes("@" + m.full_name)).map((m) => m.user) : [];
		this.sendNow({ message_type: "Text", content: txt, mentions });
	};
	A.saveEdit = async function (txt) {
		const m = this.editing;
		if (!txt && m.type === "Text") return;
		this.editing = null; this.renderCtx();
		const ta = this.$("txt"); ta.value = this.S.drafts.get(this.S.cur + ":pre") || ""; this.autosize(); this.updateSendBtn();
		if (txt === m.content) return;
		this.updateMsg(await call("edit_message", { id: m.id, content: txt }));
	};
	A.optimistic = function (vals) {
		const cid = uid();
		const m = Object.assign({ id: "tmp-" + cid, client_id: cid, room: this.S.cur, sender: this.me, at: nowSys(), pending: 1, reactions: {}, played: [], mentions: [] }, vals);
		m.type = vals.message_type;
		if (this.reply) { const q = this.reply; m.reply = { id: q.id, sender: q.sender, type: q.type, text: q.content || (q.poll && q.poll.q), fname: q.file_name, thumb: q.type === "Image" ? q.file_url : null, dur: q.duration }; m.reply_to = q.id; this.reply = null; this.renderCtx(); }
		const c = this.cache();
		c.list.push(m);
		this.renderMsgs({ keepScroll: true }); this.scrollBottom(true);
		return m;
	};
	A.sendNow = function (vals) { const m = this.optimistic(vals); return this.push(m); };
	A.push = async function (m) {
		const args = { room: m.room, client_id: m.client_id, message_type: m.type, content: m.content || "" };
		["file_url", "file_name", "file_size", "mime", "duration", "width", "height", "ref_doctype", "ref_name", "reply_to"].forEach((k) => { if (m[k] != null && m[k] !== "") args[k] = m[k]; });
		if (m.waveform) args.waveform = JSON.stringify(m.waveform);
		if (m.poll) args.poll = JSON.stringify(m.poll);
		if (m.mentions && m.mentions.length) args.mentions = JSON.stringify(m.mentions);
		try {
			const res = await frappe.call({ method: "fibersoft_chat.api.send_message", args, freeze: false });
			const msg = res.message;
			if (m.local) msg.local = m.local;
			this.updateMsg(msg);
			const r = this.S.rooms.get(m.room);
			if (r) { r.last = { id: msg.id, type: msg.type, sender: msg.sender, at: msg.at, text: (msg.content || (msg.poll && msg.poll.q) || "").slice(0, 140), dur: msg.duration, fname: msg.file_name }; r.last_at = msg.at; const me = this.member(this.me, r); me.read_at = msg.at; this.renderList(); }
		} catch (e) {
			m.failed = 1; m.pending = 0; this.updateMsg(m);
		}
	};
	A.resend = function (m) { m.failed = 0; m.pending = 1; this.updateMsg(m); if (m.file && !m.file_url) this.uploadAndSend(m); else this.push(m); };

	// ================= upload =================
	A.upload = function (file, kind, onProgress) {
		return new Promise((res, rej) => {
			const fd = new FormData();
			fd.append("file", file, file.name || "file");
			fd.append("room", this.S.cur);
			fd.append("kind", kind || "file");
			const x = new XMLHttpRequest();
			x.open("POST", "/api/method/fibersoft_chat.api.upload");
			x.setRequestHeader("X-Frappe-CSRF-Token", frappe.csrf_token);
			x.setRequestHeader("Accept", "application/json");
			x.upload.onprogress = (e) => e.lengthComputable && onProgress && onProgress(e.loaded / e.total);
			x.onload = () => {
				let j = {};
				try { j = JSON.parse(x.responseText); } catch (e) { /* not json */ }
				if (x.status === 200 && j.message) res(j.message);
				else { let msg = __("Upload failed"); try { msg = JSON.parse(JSON.parse(j._server_messages)[0]).message || msg; } catch (e) { /* default */ } frappe.show_alert({ message: msg, indicator: "red" }); rej(new Error(msg)); }
			};
			x.onerror = () => rej(new Error("network"));
			x.send(fd);
		});
	};
	A.uploadAndSend = async function (m) {
		try {
			const up = await this.upload(m.file, m.type === "Voice" ? "voice" : "file", (p) => { m.progress = p; const el = this.$("msgs") && this.$("msgs").querySelector(`.fsc-msg[data-id="${CSS.escape(m.id)}"] .fsc-prog circle`); if (el) el.setAttribute("stroke-dasharray", `${Math.round(p * 100)} 100`); });
			Object.assign(m, { file_url: up.file_url, file_name: up.file_name, file_size: up.file_size, mime: m.mime || up.mime });
			delete m.progress;
			await this.push(m);
		} catch (e) { m.failed = 1; m.pending = 0; this.updateMsg(m); }
	};
	const kindOf = (f) => (/^image\/(png|jpe?g|gif|webp|bmp|svg\+xml)$/.test(f.type) ? "Image" : /^video\//.test(f.type) ? "Video" : /^audio\//.test(f.type) ? "Audio" : "File");
	const probe = (file, kind) => new Promise((res) => {
		const url = URL.createObjectURL(file);
		if (kind === "Image") { const im = new Image(); im.onload = () => res({ url, width: im.naturalWidth, height: im.naturalHeight }); im.onerror = () => res({ url }); im.src = url; return; }
		if (kind === "Video" || kind === "Audio") { const v = document.createElement(kind === "Video" ? "video" : "audio"); v.preload = "metadata"; v.onloadedmetadata = () => res({ url, width: v.videoWidth, height: v.videoHeight, duration: isFinite(v.duration) ? v.duration : 0 }); v.onerror = () => res({ url }); v.src = url; return; }
		res({ url });
	});
	A.checkFile = function (f) {
		const s = this.settings, ext = (f.name || "").split(".").pop().toLowerCase();
		if (!s.allow_attachments) { frappe.show_alert({ message: __("Attachments are turned off"), indicator: "orange" }); return false; }
		if (f.size > s.max_file_mb * 1048576) { frappe.show_alert({ message: __("{0} is larger than {1} MB", [f.name, s.max_file_mb]), indicator: "orange" }); return false; }
		if ((s.blocked_extensions || []).includes(ext)) { frappe.show_alert({ message: __("{0} files are not allowed", [ext]), indicator: "orange" }); return false; }
		return true;
	};
	A.bindDrop = function (zone) {
		let n = 0;
		zone.addEventListener("dragenter", (e) => { if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes("Files")) return; e.preventDefault(); n++; zone.classList.add("drag"); });
		zone.addEventListener("dragover", (e) => { if (zone.classList.contains("drag")) e.preventDefault(); });
		zone.addEventListener("dragleave", () => { n = Math.max(0, n - 1); if (!n) zone.classList.remove("drag"); });
		zone.addEventListener("drop", (e) => { n = 0; zone.classList.remove("drag"); const fl = Array.from((e.dataTransfer && e.dataTransfer.files) || []); if (fl.length) { e.preventDefault(); this.openSheet(fl); } });
	};

	// file preview sheet (caption per file)
	A.openSheet = async function (files, asDocs) {
		const r = this.room; if (!r || r.left) return;
		files = files.filter((f) => this.checkFile(f));
		if (!files.length) return;
		const items = await Promise.all(files.map(async (f) => { const kind = asDocs ? "File" : kindOf(f); return Object.assign({ file: f, kind, caption: "" }, await probe(f, kind)); }));
		this.sheet = { items: (this.sheet && this.sheet.items ? this.sheet.items : []).concat(items), i: this.sheet ? this.sheet.i : 0 };
		this.renderSheet();
	};
	A.renderSheet = function () {
		const sh = this.sheet, main = this.$("main");
		let el = main.querySelector(".fsc-sheet");
		if (!sh || !sh.items.length) { if (el) el.remove(); this.sheet = null; return; }
		if (!el) { el = document.createElement("div"); el.className = "fsc-sheet"; main.appendChild(el); }
		sh.i = Math.min(sh.i, sh.items.length - 1);
		const it = sh.items[sh.i];
		const big = it.kind === "Image" ? `<img src="${it.url}" alt="">` : it.kind === "Video" ? `<video src="${it.url}" controls playsinline></video>` : it.kind === "Audio" ? `<div class="fsc-sh-doc">${I("headphones", 54)}<b>${esc(it.file.name)}</b><audio src="${it.url}" controls></audio></div>` : `<div class="fsc-sh-doc"><span class="fsc-ext big">${esc((it.file.name.split(".").pop() || "file").toUpperCase().slice(0, 4))}</span><b>${esc(it.file.name)}</b><small>${size(it.file.size)}</small></div>`;
		el.innerHTML = `<header><button class="fsc-ib" data-s="close">${I("x")}</button><b>${esc(it.file.name)}</b><span class="fsc-sp"></span><small>${sh.i + 1} / ${sh.items.length}</small></header>
<div class="fsc-sh-main">${big}</div>
<div class="fsc-sh-cap"><input data-s="cap" placeholder="${__("Add a caption")}" value="${esc(it.caption)}" maxlength="1000"></div>
<footer><div class="fsc-sh-thumbs">${sh.items.map((x, i) => `<button class="${i === sh.i ? "on" : ""}" data-s="pick" data-i="${i}">${x.kind === "Image" ? `<img src="${x.url}">` : x.kind === "Video" ? I("video", 22) : I("file", 22)}<i data-s="rm" data-i="${i}">${I("x", 12)}</i></button>`).join("")}<button class="add" data-s="add">${I("plus", 22)}</button></div><button class="fsc-send big" data-s="send" title="${__("Send")}">${I("send", 24)}<i>${sh.items.length}</i></button></footer>`;
		const cap = el.querySelector('[data-s="cap"]');
		cap.addEventListener("input", () => (it.caption = cap.value));
		cap.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); this.sendSheet(); } if (e.key === "Escape") { this.sheet = null; this.renderSheet(); } });
		setTimeout(() => cap.focus(), 30);
		el.onclick = (e) => {
			const b = e.target.closest("[data-s]"); if (!b) return;
			const a = b.dataset.s;
			if (a === "close") { this.sheet = null; this.renderSheet(); }
			if (a === "pick") { sh.i = +b.dataset.i; this.renderSheet(); }
			if (a === "rm") { e.stopPropagation(); sh.items.splice(+b.dataset.i, 1); this.renderSheet(); }
			if (a === "add") this.$("fmedia").click();
			if (a === "send") this.sendSheet();
		};
	};
	A.sendSheet = function () {
		const sh = this.sheet; if (!sh) return;
		this.sheet = null; this.renderSheet();
		sh.items.forEach((it) => {
			const m = this.optimistic({ message_type: it.kind, content: it.caption.trim(), file_name: it.file.name, file_size: it.file.size, mime: it.file.type, width: it.width, height: it.height, duration: it.duration, local: it.url, progress: 0 });
			m.file = it.file;
			this.uploadAndSend(m);
		});
	};

	// ================= attach menu =================
	A.a_attach = function (el, e) {
		const s = this.settings;
		const items = [];
		if (s.allow_attachments) { items.push([__("Photos & videos"), "image", () => this.$("fmedia").click()], [__("Document"), "file", () => this.$("fdoc").click()], [__("Camera"), "camera", () => this.camera()]); }
		if (s.allow_documents) items.push([__("Fibersoft ERP document"), "erp", () => this.shareDoc()]);
		if (s.allow_polls) items.push([__("Poll"), "poll", () => this.pollDialog()]);
		if (!items.length) return;
		this.menu(e, items);
		const m = this._menu; if (m) m.classList.add("attach");
	};
	A.shareDoc = function (doctype, name) {
		const go = (room) => {
			const d = new frappe.ui.Dialog({
				title: __("Share a document"),
				fields: [
					{ fieldname: "dt", fieldtype: "Link", options: "DocType", label: __("Document type"), reqd: 1, default: doctype, get_query: () => ({ filters: { istable: 0, issingle: 0 } }) },
					{ fieldname: "dn", fieldtype: "Dynamic Link", options: "dt", label: __("Document"), reqd: 1, default: name },
					{ fieldname: "msg", fieldtype: "Small Text", label: __("Message (optional)") },
				],
				primary_action_label: __("Send"),
				primary_action: (v) => { d.hide(); this.openRoom(room, { nofocus: true }).then(() => this.sendNow({ message_type: "Document", ref_doctype: v.dt, ref_name: v.dn, content: v.msg || "", ref: { doctype: v.dt, name: v.dn, title: v.dn } })); },
			});
			d.show();
		};
		if (doctype && name) { this.show(); this.pickRooms(__("Send {0} to…", [`${__(doctype)} ${name}`]), (rooms) => rooms.forEach((rm, i) => { this.openRoom(rm, { nofocus: true }).then(() => this.sendNow({ message_type: "Document", ref_doctype: doctype, ref_name: name, content: "", ref: { doctype, name, title: name } })); })); return; }
		go(this.S.cur);
	};
	A.pollDialog = function () {
		const d = new frappe.ui.Dialog({
			title: __("Create poll"),
			fields: [
				{ fieldname: "q", fieldtype: "Data", label: __("Question"), reqd: 1 },
				{ fieldname: "opts", fieldtype: "Small Text", label: __("Options (one per line)"), reqd: 1, description: __("2 to 12 options") },
				{ fieldname: "multi", fieldtype: "Check", label: __("Allow multiple answers"), default: 0 },
			],
			primary_action_label: __("Send"),
			primary_action: (v) => {
				const opts = v.opts.split("\n").map((x) => x.trim()).filter(Boolean);
				if (opts.length < 2 || opts.length > 12) { frappe.msgprint(__("A poll needs 2 to 12 options.")); return; }
				d.hide();
				this.sendNow({ message_type: "Poll", content: "", poll: { q: v.q, opts, multi: v.multi ? 1 : 0, votes: {} } });
			},
		});
		d.show();
	};
	A.camera = async function () {
		let stream;
		if (!window.isSecureContext || !navigator.mediaDevices) { frappe.show_alert({ message: __("The camera needs a secure (https) connection"), indicator: "orange" }); return; }
		try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false }); } catch (e) { frappe.show_alert({ message: __("Camera is not available"), indicator: "orange" }); return; }
		const l = this.$("layer");
		l.innerHTML = `<div class="fsc-modal cam"><video autoplay playsinline muted></video><div class="fsc-mbtns"><button class="fsc-btn ghost" data-m="x">${__("Cancel")}</button><button class="fsc-btn pri" data-m="snap">${I("camera", 18)} ${__("Take photo")}</button></div></div>`;
		l.classList.add("on");
		const v = l.querySelector("video"); v.srcObject = stream;
		this._layerClose = () => stream.getTracks().forEach((t) => t.stop());
		l.onclick = (e) => {
			const b = e.target.closest("[data-m]");
			if (e.target === l || (b && b.dataset.m === "x")) this.closeLayer();
			if (b && b.dataset.m === "snap") {
				const c = document.createElement("canvas"); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext("2d").drawImage(v, 0, 0);
				c.toBlob((blob) => { this.closeLayer(); this.openSheet([new File([blob], `photo-${moment().format("YYYYMMDD-HHmmss")}.jpg`, { type: "image/jpeg" })]); }, "image/jpeg", 0.9);
			}
		};
	};

	// ================= voice recording =================
	A.startRecording = async function () {
		if (this.recording) return;
		if (!window.isSecureContext) { frappe.show_alert({ message: __("Voice notes need a secure (https) connection to use the microphone"), indicator: "orange" }); return; }
		if (!navigator.mediaDevices || !window.MediaRecorder) { frappe.show_alert({ message: __("Voice recording is not supported in this browser"), indicator: "orange" }); return; }
		let stream;
		try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); } catch (e) { frappe.show_alert({ message: __("Allow microphone access to record voice messages"), indicator: "orange" }); return; }
		const types = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/webm", "audio/mp4"];
		const mime = types.find((t) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || "";
		const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
		const R = (this.recording = { rec, stream, chunks: [], levels: [], t0: Date.now(), acc: 0, paused: false, room: this.S.cur, mime: rec.mimeType || mime || "audio/webm" });
		rec.ondataavailable = (e) => e.data && e.data.size && R.chunks.push(e.data);
		rec.start(250);
		try {
			const C = new (window.AudioContext || window.webkitAudioContext)(), src = C.createMediaStreamSource(stream), an = C.createAnalyser();
			an.fftSize = 512; src.connect(an); R.ctx = C;
			const buf = new Uint8Array(an.fftSize);
			R.iv = setInterval(() => {
				if (R.paused) return;
				an.getByteTimeDomainData(buf);
				let s = 0; for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; s += v * v; }
				R.levels.push(Math.min(100, Math.round(Math.sqrt(s / buf.length) * 320)));
				this.paintRec();
			}, 100);
		} catch (e) { R.iv = setInterval(() => { R.levels.push(20 + Math.random() * 40); this.paintRec(); }, 100); }
		R.tp = setInterval(() => call("typing", { room: R.room, state: "recording" }).catch(() => {}), 3000);
		call("typing", { room: R.room, state: "recording" }).catch(() => {});
		const comp = this.$("comp");
		comp.classList.add("rec");
		comp.innerHTML = `<button class="fsc-ib danger" data-a="recdel" title="${__("Delete")}">${I("trash", 22)}</button><span class="fsc-recdot"></span><span class="fsc-rect" data-k="rect">0:00</span><div class="fsc-recwave" data-k="recwave"></div><button class="fsc-ib" data-a="recpause" data-k="recpause" title="${__("Pause")}">${I("pause", 20)}</button><button class="fsc-send" data-a="recsend" title="${__("Send")}">${I("send", 22)}</button>`;
	};
	A.recElapsed = function () { const R = this.recording; return R ? (R.acc + (R.paused ? 0 : Date.now() - R.t0)) / 1000 : 0; };
	A.paintRec = function () {
		const R = this.recording; if (!R) return;
		const t = this.$("rect"), w = this.$("recwave");
		if (t) t.textContent = dur(this.recElapsed());
		if (w) { const n = Math.max(20, Math.floor(w.clientWidth / 4)), lv = R.levels.slice(-n), pk = Math.max(8, ...lv); w.innerHTML = lv.map((v) => `<i style="height:${Math.max(8, Math.round((v / pk) * 100))}%"></i>`).join(""); }
		if (this.recElapsed() > 900) this.a_recsend();
	};
	A.a_recpause = function () {
		const R = this.recording; if (!R) return;
		if (R.paused) { R.rec.resume(); R.t0 = Date.now(); R.paused = false; } else { R.rec.pause(); R.acc += Date.now() - R.t0; R.paused = true; }
		this.$("recpause").innerHTML = I(R.paused ? "mic" : "pause", 20);
		this.$("comp").classList.toggle("paused", R.paused);
	};
	A.stopRec = function () {
		const R = this.recording; if (!R) return Promise.resolve(null);
		this.recording = null;
		clearInterval(R.iv); clearInterval(R.tp);
		call("typing", { room: R.room, state: "" }).catch(() => {});
		return new Promise((res) => {
			const done = () => { R.stream.getTracks().forEach((t) => t.stop()); try { R.ctx && R.ctx.close(); } catch (e) { /* closed */ } res(R); };
			if (R.rec.state === "inactive") return done();
			R.rec.onstop = done;
			R.acc += R.paused ? 0 : Date.now() - R.t0;
			R.rec.stop();
		});
	};
	A.a_recdel = async function () { await this.stopRec(); this.renderComposer(); };
	A.a_recsend = async function () {
		const R = await this.stopRec(); this.renderComposer();
		if (!R) return;
		const seconds = R.acc / 1000;
		if (seconds < 0.6 || !R.chunks.length) { frappe.show_alert({ message: __("Hold on — that recording was too short"), indicator: "orange" }); return; }
		const type = R.mime.split(";")[0], ext = type.includes("ogg") ? "ogg" : type.includes("mp4") ? "m4a" : "webm";
		const blob = new Blob(R.chunks, { type });
		const file = new File([blob], `voice-${moment().format("YYYYMMDD-HHmmss")}.${ext}`, { type });
		const peak = Math.max(1, ...R.levels);
		const wf = this.resample(R.levels.length ? R.levels.map((v) => Math.round(15 + (v / peak) * 85)) : [30], 48);
		const prev = this.S.cur;
		if (R.room !== prev) await this.openRoom(R.room, { nofocus: true });
		const m = this.optimistic({ message_type: "Voice", content: "", duration: Math.round(seconds * 10) / 10, waveform: wf, mime: type, file_name: file.name, file_size: file.size, local: URL.createObjectURL(blob) });
		m.file = file;
		this.uploadAndSend(m);
	};

	// ================= voice playback =================
	FSC.player = null;
	const blobCache = new Map();
	A.a_vplay = async function (el) {
		const id = el.dataset.id, m = this.findMsg(id); if (!m || m.pending) return;
		const P = FSC.player;
		if (P && P.id === id) { if (P.playing) P.audio.pause(); else P.audio.play(); return; }
		this.playVoice(m);
	};
	A.findMsg = function (id) { for (const c of this.S.msgs.values()) { const m = c.list.find((x) => x.id === id); if (m) return m; } return null; };
	A.playVoice = async function (m, at) {
		if (FSC.player) { FSC.player.audio.pause(); const old = FSC.player.id; FSC.player = null; this.paintVoice(old); }
		let src = m.local || blobCache.get(m.file_url);
		if (!src) {
			try { const b = await fetch(m.file_url, { credentials: "same-origin" }).then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); }); src = URL.createObjectURL(b); blobCache.set(m.file_url, src); }
			catch (e) { frappe.show_alert({ message: __("Couldn't load this voice message"), indicator: "red" }); return; }
		}
		const audio = new Audio(src);
		const P = (FSC.player = { id: m.id, room: m.room, audio, t: 0, dur: m.duration || 0, rate: 1, playing: false });
		audio.playbackRate = P.rate;
		audio.addEventListener("loadedmetadata", () => { if (isFinite(audio.duration) && audio.duration > 0) P.dur = audio.duration; if (at) audio.currentTime = at * (P.dur || 0); });
		audio.addEventListener("timeupdate", () => { P.t = audio.currentTime; this.paintVoiceProgress(m.id); });
		audio.addEventListener("play", () => { P.playing = true; this.paintVoice(m.id); });
		audio.addEventListener("pause", () => { P.playing = false; this.paintVoice(m.id); });
		audio.addEventListener("ended", () => {
			P.playing = false; P.t = 0; FSC.player = null; this.paintVoice(m.id);
			const c = this.cache(m.room), i = c.list.findIndex((x) => x.id === m.id);
			const nx = c.list.slice(i + 1).find((x) => x.type === "Voice" && !x.deleted);
			if (nx && nx.sender !== this.me && !(nx.played || []).includes(this.me)) this.playVoice(nx);
		});
		audio.play().catch(() => {});
		if (m.sender !== this.me && !(m.played || []).includes(this.me)) { m.played = (m.played || []).concat(this.me); call("mark_played", { id: m.id }).catch(() => {}); }
	};
	A.paintVoice = function (id) {
		const el = this.$("msgs") && this.$("msgs").querySelector(`.fsc-voice[data-voice="${CSS.escape(id)}"]`);
		if (!el) return;
		const m = this.findMsg(id); if (!m) return;
		const t = document.createElement("div"); t.innerHTML = this.voiceHTML(m, this.room);
		el.replaceWith(t.firstElementChild);
	};
	A.paintVoiceProgress = function (id) {
		const P = FSC.player, el = this.$("msgs") && this.$("msgs").querySelector(`.fsc-voice[data-voice="${CSS.escape(id)}"]`);
		if (!el || !P) return;
		const pct = P.dur ? Math.min(100, (P.t / P.dur) * 100) : 0;
		const bars = el.querySelectorAll(".fsc-wave i");
		bars.forEach((b, i) => b.classList.toggle("on", (i / bars.length) * 100 < pct));
		const k = el.querySelector(".fsc-knob"); if (k) k.style.left = pct + "%";
		const tt = el.querySelector(".fsc-vt"); if (tt) tt.textContent = dur(P.t);
	};
	A.a_vseek = function (el, e) {
		const m = this.findMsg(el.dataset.id); if (!m || m.pending) return;
		const r = el.getBoundingClientRect(), f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
		const P = FSC.player;
		if (P && P.id === m.id) { if (P.dur) P.audio.currentTime = f * P.dur; }
		else this.playVoice(m, f);
	};
	A.a_vspeed = function (el, e) {
		e.stopPropagation();
		const P = FSC.player; if (!P) return;
		P.rate = P.rate === 1 ? 1.5 : P.rate === 1.5 ? 2 : 1; P.audio.playbackRate = P.rate; el.textContent = P.rate + "×";
	};

	// ================= emoji picker =================
	A.loadEmoji = function () {
		if (window.FSC_EMOJI) return Promise.resolve();
		if (!FSC._emojiP) FSC._emojiP = new Promise((res, rej) => {
			const s = document.createElement("script");
			s.src = "/assets/fibersoft_chat/js/fsc_emoji.js?v=" + encodeURIComponent((frappe.boot.fsc && frappe.boot.fsc.v) || "1");
			s.onload = () => res(); s.onerror = () => { FSC._emojiP = null; rej(new Error("emoji")); };
			document.head.appendChild(s);
		});
		return FSC._emojiP;
	};
	A.emojiPicker = async function (anchor, onPick, opts) {
		await this.loadEmoji();
		this.closePop();
		const pop = document.createElement("div");
		pop.className = "fsc-pop fsc-emoji" + (opts && opts.cls ? " " + opts.cls : "");
		const recent = store("fsc-emoji-recent") || ["👍", "❤️", "😂", "🙏", "🎉", "😊", "🔥", "✅"];
		const cats = [["recent", __("Recent"), recent.map((e) => [e, ""])]].concat(window.FSC_EMOJI);
		const tabIc = { recent: "🕘", smileys: "😀", people: "👋", nature: "🌿", food: "🍔", activity: "⚽", travel: "✈️", objects: "💡", symbols: "❤️" };
		pop.innerHTML = `<div class="fsc-em-tabs">${cats.map(([k, l]) => `<button data-t="${k}" title="${esc(__(l))}">${tabIc[k] || "•"}</button>`).join("")}</div><div class="fsc-em-s"><input placeholder="${__("Search emoji")}"></div><div class="fsc-em-body">${cats.map(([k, l, items]) => `<div class="fsc-em-cat" data-c="${k}"><div class="fsc-em-ct">${esc(__(l))}</div><div class="fsc-em-grid">${items.map(([e, n]) => `<button data-e="${esc(e)}" title="${esc(n)}">${e}</button>`).join("")}</div></div>`).join("")}</div>`;
		(opts && opts.host ? opts.host : this.root).appendChild(pop);
		const rr = this.root.getBoundingClientRect(), ar = anchor.getBoundingClientRect();
		if (!(opts && opts.host)) {
			const w = pop.offsetWidth, h = pop.offsetHeight;
			let x = ar.left - rr.left, y = ar.top - rr.top - h - 8;
			if (y < 8) y = ar.bottom - rr.top + 8;
			pop.style.left = Math.max(8, Math.min(x, rr.width - w - 8)) + "px"; pop.style.top = Math.max(8, y) + "px";
		}
		const body = pop.querySelector(".fsc-em-body"), inp = pop.querySelector("input");
		pop.addEventListener("click", (e) => {
			const t = e.target.closest("[data-t]");
			if (t) { const c = body.querySelector(`[data-c="${t.dataset.t}"]`); if (c) body.scrollTop = c.offsetTop - body.offsetTop; return; }
			const b = e.target.closest("[data-e]"); if (!b) return;
			const em = b.dataset.e;
			store("fsc-emoji-recent", [em].concat(recent.filter((x) => x !== em)).slice(0, 24));
			onPick(em);
			if (opts && opts.close) this.closePop();
		});
		inp.addEventListener("input", () => {
			const q = inp.value.trim().toLowerCase();
			body.querySelectorAll(".fsc-em-cat").forEach((c) => { let any = 0; c.querySelectorAll("[data-e]").forEach((b) => { const ok = !q || (b.title || "").includes(q); b.hidden = !ok; any += ok; }); c.hidden = !any || (q && c.dataset.c === "recent"); });
		});
		setTimeout(() => inp.focus(), 20);
		setTimeout(() => { this._pclose = (ev) => { if (!pop.contains(ev.target) && !anchor.contains(ev.target)) this.closePop(); }; document.addEventListener("pointerdown", this._pclose, true); }, 0);
		this._pop = pop;
	};
	A.closePop = function () { if (this._pop) { this._pop.remove(); this._pop = null; } if (this._pclose) { document.removeEventListener("pointerdown", this._pclose, true); this._pclose = null; } };
	A.a_emoji = function (el) {
		if (this._pop && this._pop.classList.contains("fsc-emoji")) return this.closePop();
		this.emojiPicker(el, (em) => {
			const ta = this.$("txt"); if (!ta) return;
			const s = ta.selectionStart ?? ta.value.length, e = ta.selectionEnd ?? s;
			ta.value = ta.value.slice(0, s) + em + ta.value.slice(e);
			const p = s + em.length; ta.setSelectionRange(p, p);
			this.S.drafts.set(this.S.cur, ta.value); this.autosize(); this.updateSendBtn();
		});
	};

	// ================= reactions =================
	A.a_quickreact = function (el) {
		const id = el.dataset.id;
		this.closePop();
		const pop = document.createElement("div");
		pop.className = "fsc-pop fsc-quick";
		const m = this.findMsg(id), mine = m && Object.entries(m.reactions || {}).find(([, u]) => u.includes(this.me));
		pop.innerHTML = QUICK.map((e) => `<button data-e="${e}" class="${mine && mine[0] === e ? "on" : ""}">${e}</button>`).join("") + `<button class="more" data-more>${I("plus", 18)}</button>`;
		this.root.appendChild(pop);
		const rr = this.root.getBoundingClientRect(), ar = el.getBoundingClientRect();
		pop.style.left = Math.max(8, Math.min(ar.left - rr.left - pop.offsetWidth / 2, rr.width - pop.offsetWidth - 8)) + "px";
		pop.style.top = Math.max(8, ar.top - rr.top - pop.offsetHeight - 6) + "px";
		pop.addEventListener("click", (e) => {
			const b = e.target.closest("[data-e]");
			if (b) { this.closePop(); this.react(id, b.dataset.e); return; }
			if (e.target.closest("[data-more]")) this.emojiPicker(el, (em) => this.react(id, em), { close: true });
		});
		setTimeout(() => { this._pclose = (ev) => { if (!pop.contains(ev.target)) this.closePop(); }; document.addEventListener("pointerdown", this._pclose, true); }, 0);
		this._pop = pop;
	};
	A.react = async function (id, emoji) {
		const m = this.findMsg(id); if (!m) return;
		const rx = JSON.parse(JSON.stringify(m.reactions || {}));
		let had = null;
		Object.keys(rx).forEach((e) => { if (rx[e].includes(this.me)) { had = e; rx[e] = rx[e].filter((u) => u !== this.me); if (!rx[e].length) delete rx[e]; } });
		if (emoji !== had) (rx[emoji] = rx[emoji] || []).push(this.me);
		this.updateMsg(Object.assign({}, m, { reactions: rx }));
		this.updateMsg(await call("react", { id, emoji }));
	};
	A.a_rxinfo = function (el) {
		const m = this.findMsg(el.dataset.id); if (!m) return;
		const r = this.room;
		const rows = [];
		Object.entries(m.reactions || {}).forEach(([e, us]) => us.forEach((u) => rows.push([e, u])));
		const l = this.$("layer");
		l.innerHTML = `<div class="fsc-modal sm"><h3>${__("Reactions")}</h3><div class="fsc-rxlist">${rows.map(([e, u]) => `<div>${avatar(this.member(u, r), 34)}<b>${esc(this.uname(u, r))}</b>${u === this.me ? `<small data-m="undo">${__("Tap to remove")}</small>` : ""}<span>${e}</span></div>`).join("")}</div><div class="fsc-mbtns"><button class="fsc-btn ghost" data-m="x">${__("Close")}</button></div></div>`;
		l.classList.add("on");
		l.onclick = (e) => { const b = e.target.closest("[data-m]"); if (e.target === l || (b && b.dataset.m === "x")) this.closeLayer(); if (b && b.dataset.m === "undo") { this.closeLayer(); const mine = rows.find(([, u]) => u === this.me); if (mine) this.react(m.id, mine[0]); } };
	};

	// ================= polls =================
	A.a_vote = function (el) {
		const m = this.findMsg(el.dataset.id); if (!m || !m.poll || m.pending) return;
		const i = +el.dataset.i, p = JSON.parse(JSON.stringify(m.poll)), votes = p.votes || {};
		let mine = votes[this.me] || [];
		if (p.multi) mine = mine.includes(i) ? mine.filter((x) => x !== i) : mine.concat(i);
		else mine = mine.includes(i) ? [] : [i];
		if (mine.length) votes[this.me] = mine; else delete votes[this.me];
		p.votes = votes;
		this.updateMsg(Object.assign({}, m, { poll: p }));
		call("vote", { id: m.id, options: JSON.stringify(mine) }).then((x) => this.updateMsg(x));
	};
	A.a_pollvotes = function (el) {
		const m = this.findMsg(el.dataset.id); if (!m) return;
		const p = m.poll, r = this.room, votes = p.votes || {};
		const l = this.$("layer");
		l.innerHTML = `<div class="fsc-modal"><h3>${__("Poll details")}</h3><p class="fsc-poll-q">${esc(p.q)}</p>${p.opts.map((o, i) => { const us = Object.keys(votes).filter((u) => votes[u].includes(i)); return `<div class="fsc-pv-o"><div class="fsc-pv-h"><b>${esc(o)}</b><span>${__("{0} votes", [us.length])}</span></div>${us.map((u) => `<div class="fsc-pv-u">${avatar(this.member(u, r), 28)}<span>${esc(this.uname(u, r))}</span></div>`).join("") || `<small class="fsc-muted">${__("No votes")}</small>`}</div>`; }).join("")}<div class="fsc-mbtns"><button class="fsc-btn ghost" data-m="x">${__("Close")}</button></div></div>`;
		l.classList.add("on");
		l.onclick = (e) => { const b = e.target.closest("[data-m]"); if (e.target === l || b) this.closeLayer(); };
	};

	// ================= message menu =================
	A.a_msgmenu = function (el, e) { e.stopPropagation(); this.msgMenu(el.dataset.id, e); };
	A.msgMenu = function (id, e) {
		const m = this.findMsg(id); if (!m || m.pending) return;
		const r = this.room, mine = m.sender === this.me;
		if (m.type === "System") return;
		const pinned = (r.pinned_msgs || []).includes(id);
		const items = m.deleted ? [[__("Delete for me"), "trash", () => this.deleteMsgs([id], "me"), "danger"]] : [
			!r.left ? [__("Reply"), "reply", () => this.startReply(id)] : null,
			[__("React"), "smile", () => { const b = this.$("msgs").querySelector(`.fsc-msg[data-id="${CSS.escape(id)}"] [data-a="quickreact"]`); if (b) this.a_quickreact(b); }],
			[__("Forward"), "forward", () => this.forward([id])],
			m.content ? [__("Copy"), "copy", () => { frappe.utils.copy_to_clipboard(m.content); }] : null,
			m.file_url ? [__("Download"), "download", () => { const a = document.createElement("a"); a.href = m.file_url; a.download = m.file_name || ""; a.click(); }] : null,
			[m.starred ? __("Unstar") : __("Star"), "star", () => this.star([id], !m.starred)],
			!r.left ? [pinned ? __("Unpin") : __("Pin"), "pin", () => call("pin_message", { id, on: pinned ? 0 : 1 })] : null,
			this.canEdit(m) ? [__("Edit"), "edit", () => this.startEdit(id)] : null,
			mine ? [__("Message info"), "info", () => this.openInfo("msginfo", false, id)] : null,
			[__("Select"), "select", () => this.startSelect(id)],
			"-",
			[__("Delete"), "trash", () => this.deleteMsgs([id]), "danger"],
		].filter(Boolean);
		this.menu(e, items);
	};
	A.star = async function (ids, on) {
		for (const id of ids) { await call("star", { id, on: on ? 1 : 0 }); const m = this.findMsg(id); if (m) { m.starred = on ? 1 : 0; this.updateMsg(Object.assign({}, m)); } }
		this.toast(on ? __("Message starred") : __("Message unstarred"));
	};
	A.deleteMsgs = function (ids, forced) {
		const msgs = ids.map((id) => this.findMsg(id)).filter(Boolean);
		const r = this.room, mins = this.settings.delete_minutes;
		const canAll = msgs.every((m) => !m.deleted && ((m.sender === this.me && (!mins || moment().diff(FSC.toM(m.at), "minutes", true) < mins)) || (r.type === "Group" && r.is_admin)));
		const run = async (scope) => { for (const m of msgs) await call("delete_message", { id: m.id, scope }); if (scope === "me") { const c = this.cache(); c.list = c.list.filter((x) => !ids.includes(x.id)); this.renderMsgs({ keepScroll: true }); } this.endSelect(); };
		if (forced) return run(forced);
		this.confirm(ids.length > 1 ? __("Delete {0} messages?", [ids.length]) : __("Delete message?"), "", __("Delete for me"), () => run("me"), { extra: canAll ? `<button class="fsc-btn danger-ghost" data-m="all">${__("Delete for everyone")}</button>` : "", on: (k) => k === "all" && run("everyone") });
	};

	// select mode
	A.startSelect = function (id) { this.selecting = true; this.S.sel.clear(); if (id) this.S.sel.add(id); this.renderMsgs({ keepScroll: true }); this.renderSelectBar(); };
	A.endSelect = function () { if (!this.selecting) return; this.selecting = false; this.S.sel.clear(); this.renderMsgs({ keepScroll: true }); this.renderComposer(); };
	A.renderSelectBar = function () {
		const f = this.$("foot"), n = this.S.sel.size;
		f.innerHTML = `<div class="fsc-selbar"><button class="fsc-ib" data-a="selx">${I("x")}</button><b>${__("{0} selected", [n])}</b><span class="fsc-sp"></span><button class="fsc-ib" data-a="selstar" ${n ? "" : "disabled"} title="${__("Star")}">${I("star")}</button><button class="fsc-ib" data-a="selcopy" ${n ? "" : "disabled"} title="${__("Copy")}">${I("copy")}</button><button class="fsc-ib" data-a="selfwd" ${n ? "" : "disabled"} title="${__("Forward")}">${I("forward")}</button><button class="fsc-ib danger" data-a="seldel" ${n ? "" : "disabled"} title="${__("Delete")}">${I("trash")}</button></div>`;
	};
	A.a_selx = function () { this.endSelect(); };
	A.a_selstar = function () { this.star(Array.from(this.S.sel), true).then(() => this.endSelect()); };
	A.a_selcopy = function () {
		const r = this.room, list = this.cache().list.filter((m) => this.S.sel.has(m.id) && m.content);
		frappe.utils.copy_to_clipboard(list.map((m) => `[${hm(m.at)}] ${this.uname(m.sender, r)}: ${m.content}`).join("\n"));
		this.endSelect();
	};
	A.a_selfwd = function () { this.forward(Array.from(this.S.sel)); };
	A.a_seldel = function () { this.deleteMsgs(Array.from(this.S.sel)); };

	// forward + room picker
	A.forward = function (ids) {
		this.pickRooms(__("Forward message to…"), async (rooms) => {
			const res = await call("forward", { ids: JSON.stringify(ids), rooms: JSON.stringify(rooms) });
			this.endSelect();
			this.toast(__("{0} message(s) forwarded", [res.sent]));
		});
	};
	A.pickRooms = async function (title, fn) {
		const contacts = await call("get_contacts");
		const rooms = this.sortedRooms().filter((r) => !r.left && !r.blocked && !(r.type === "Group" && r.announcement && !r.is_admin));
		const peers = new Set(rooms.filter((r) => r.type === "Direct").map((r) => r.peer));
		const rows = rooms.map((r) => ({ key: "r:" + r.name, o: r, title: r.title, sub: r.type === "Group" ? __("{0} members", [r.members.length]) : r.about })).concat(contacts.filter((c) => !peers.has(c.user)).map((c) => ({ key: "u:" + c.user, o: c, title: c.full_name, sub: c.about })));
		const picked = new Set();
		const l = this.$("layer");
		const paint = (q) => {
			const list = l.querySelector(".fsc-pick-list");
			list.innerHTML = rows.filter((x) => !q || (x.title || "").toLowerCase().includes(q)).slice(0, 80).map((x) => `<label class="fsc-pick ${picked.has(x.key) ? "on" : ""}"><input type="checkbox" data-k="${esc(x.key)}" ${picked.has(x.key) ? "checked" : ""}>${avatar(x.o, 40)}<div><b>${esc(x.title)}</b><small>${esc(x.sub || "")}</small></div><i>${I("check", 14)}</i></label>`).join("");
			l.querySelector(".fsc-pick-go").disabled = !picked.size;
			l.querySelector(".fsc-pick-n").textContent = picked.size ? __("{0} selected", [picked.size]) : "";
		};
		l.innerHTML = `<div class="fsc-modal pick"><h3>${esc(title)}</h3><div class="fsc-search in"><span>${I("search", 17)}</span><input placeholder="${__("Search")}"></div><div class="fsc-pick-list"></div><div class="fsc-mbtns"><span class="fsc-pick-n"></span><button class="fsc-btn ghost" data-m="x">${__("Cancel")}</button><button class="fsc-btn pri fsc-pick-go" data-m="ok">${I("send", 16)} ${__("Send")}</button></div></div>`;
		l.classList.add("on");
		const inp = l.querySelector("input");
		inp.addEventListener("input", () => paint(inp.value.trim().toLowerCase()));
		l.querySelector(".fsc-pick-list").addEventListener("change", (e) => { const k = e.target.dataset.k; if (e.target.checked) { if (picked.size >= 10) { e.target.checked = false; return; } picked.add(k); } else picked.delete(k); e.target.closest(".fsc-pick").classList.toggle("on", e.target.checked); paint(inp.value.trim().toLowerCase()); });
		l.onclick = async (e) => {
			const b = e.target.closest("[data-m]");
			if (e.target === l || (b && b.dataset.m === "x")) this.closeLayer();
			if (b && b.dataset.m === "ok" && picked.size) {
				b.disabled = true;
				const out = [];
				for (const k of picked) { if (k.startsWith("r:")) out.push(k.slice(2)); else { const r = await call("open_direct", { user: k.slice(2) }); this.upsertRoom(r); out.push(r.name); } }
				this.closeLayer();
				fn(out);
			}
		};
		paint("");
		setTimeout(() => inp.focus(), 30);
	};

	// disappearing
	A.disappearDialog = function () {
		const r = this.room;
		if (r.type === "Group" && !r.is_admin) { frappe.show_alert({ message: __("Only group admins can change this"), indicator: "orange" }); return; }
		const l = this.$("layer");
		const opts = [["Off", __("Off")], ["24 hours", __("24 hours")], ["7 days", __("7 days")], ["90 days", __("90 days")]];
		l.innerHTML = `<div class="fsc-modal sm"><div class="fsc-dis-art">${I("timer", 40)}</div><h3>${__("Disappearing messages")}</h3><p>${__("New messages in this chat will disappear after the selected time. Messages sent before won't be affected.")}</p><div class="fsc-radio">${opts.map(([v, t]) => `<label><input type="radio" name="dis" value="${v}" ${(r.disappearing || "Off") === v ? "checked" : ""}><span>${t}</span></label>`).join("")}</div><div class="fsc-mbtns"><button class="fsc-btn ghost" data-m="x">${__("Cancel")}</button><button class="fsc-btn pri" data-m="ok">${__("Save")}</button></div></div>`;
		l.classList.add("on");
		l.onclick = async (e) => {
			const b = e.target.closest("[data-m]");
			if (e.target === l || (b && b.dataset.m === "x")) this.closeLayer();
			if (b && b.dataset.m === "ok") { const v = l.querySelector("input:checked").value; this.closeLayer(); this.upsertRoom(await call("update_group", { room: r.name, disappearing: v })); this.renderHeader(); }
		};
	};

	// ================= lightbox =================
	A.a_lightbox = function (el) {
		const id = el.dataset.id, c = this.cache();
		const media = c.list.filter((m) => (m.type === "Image" || m.type === "Video") && !m.deleted);
		let i = media.findIndex((m) => m.id === id);
		if (i < 0) return;
		const box = document.createElement("div");
		box.className = "fsc-lb";
		document.body.appendChild(box);
		const paint = () => {
			const m = media[i], r = this.room, src = m.local || m.file_url;
			box.innerHTML = `<header>${avatar(this.member(m.sender, r), 38)}<div><b>${esc(this.uname(m.sender, r))}</b><small>${esc(listTime(m.at))} ${esc(hm(m.at))}</small></div><span class="fsc-sp"></span><button class="fsc-ib" data-l="goto" title="${__("Go to message")}">${I("chat")}</button><button class="fsc-ib" data-l="fwd" title="${__("Forward")}">${I("forward")}</button><a class="fsc-ib" href="${esc(src)}" download="${esc(m.file_name || "")}" title="${__("Download")}">${I("download")}</a><button class="fsc-ib" data-l="x" title="${__("Close")}">${I("x")}</button></header>
<div class="fsc-lb-main">${i > 0 ? `<button class="fsc-lb-nav l" data-l="prev">${I("chevl", 28)}</button>` : ""}${m.type === "Video" ? `<video src="${esc(src)}" controls autoplay playsinline></video>` : `<img src="${esc(src)}" alt="">`}${i < media.length - 1 ? `<button class="fsc-lb-nav r" data-l="next">${I("chevr", 28)}</button>` : ""}</div>
${m.content ? `<div class="fsc-lb-cap">${fmt(m.content, r.members)}</div>` : ""}<footer>${media.map((x, j) => `<button class="${j === i ? "on" : ""}" data-l="go" data-i="${j}">${x.type === "Video" ? I("video", 18) : `<img src="${esc(x.local || x.file_url)}">`}</button>`).join("")}</footer>`;
			const on = box.querySelector("footer .on"); if (on) on.scrollIntoView({ inline: "center", block: "nearest" });
		};
		const close = () => { document.removeEventListener("keydown", key, true); box.remove(); };
		const key = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } if (e.key === "ArrowLeft" && i > 0) { i--; paint(); } if (e.key === "ArrowRight" && i < media.length - 1) { i++; paint(); } };
		document.addEventListener("keydown", key, true);
		box.addEventListener("click", (e) => {
			const b = e.target.closest("[data-l]");
			if (!b) { if (e.target === box || e.target.classList.contains("fsc-lb-main")) close(); return; }
			const a = b.dataset.l;
			if (a === "x") close(); if (a === "prev") { i--; paint(); } if (a === "next") { i++; paint(); } if (a === "go") { i = +b.dataset.i; paint(); }
			if (a === "fwd") { close(); this.forward([media[i].id]); } if (a === "goto") { close(); this.flash(media[i].id); }
		});
		paint();
	};

	// ================= left drawers =================
	A.drawer = function (html) { const d = this.$("ldrawer"); d.innerHTML = html; d.classList.add("on"); return d; };
	A.closeDrawer = function () { const d = this.$("ldrawer"); d.classList.remove("on"); setTimeout(() => { if (!d.classList.contains("on")) d.innerHTML = ""; }, 260); };
	A.a_dclose = function () { this.closeDrawer(); };
	const dhead = (t) => `<header class="fsc-dhd"><button class="fsc-ib" data-a="dclose">${I("chevl")}</button><b>${t}</b></header>`;

	A.a_newchat = async function () {
		const d = this.drawer(`${dhead(__("New chat"))}<div class="fsc-search in"><span>${I("search", 17)}</span><input data-k="ncq" placeholder="${__("Search name or email")}"></div><div class="fsc-dbody" data-k="nclist"><div class="fsc-loading">${__("Loading…")}</div></div>`);
		const contacts = (this._contacts = await call("get_contacts"));
		const paint = (q) => {
			const list = contacts.filter((c) => !q || (c.full_name || "").toLowerCase().includes(q) || c.user.toLowerCase().includes(q));
			let h = q ? "" : `${this.canGroup ? `<div class="fsc-item fsc-act" data-a="newgroup"><div class="fsc-av-w"><span class="fsc-av ic g">${I("users", 22)}</span></div><div class="fsc-it-b"><b>${__("New group")}</b></div></div>` : ""}<div class="fsc-item fsc-act" data-a="dm" data-user="${esc(this.me)}"><div class="fsc-av-w">${avatar(this.meInfo, 44)}</div><div class="fsc-it-b"><div class="fsc-it-r1"><b>${esc(this.meInfo.full_name)} (${__("You")})</b></div><div class="fsc-it-r2"><span class="fsc-pv fsc-muted">${__("Message yourself")}</span></div></div></div><div class="fsc-sec-t">${__("Contacts on Fibersoft ERP")}</div>`;
			let letter = "";
			list.forEach((c) => { const L = (c.full_name || "?")[0].toUpperCase(); if (!q && L !== letter) { letter = L; h += `<div class="fsc-letter">${esc(L)}</div>`; } h += this.contactHTML(c); });
			if (!list.length) h += `<div class="fsc-empty-s">${__("No contacts found")}</div>`;
			d.querySelector('[data-k="nclist"]').innerHTML = h;
		};
		paint("");
		const q = d.querySelector('[data-k="ncq"]');
		q.addEventListener("input", () => paint(q.value.trim().toLowerCase()));
		setTimeout(() => q.focus(), 60);
	};
	A.a_newgroup = async function () {
		const contacts = this._contacts || (this._contacts = await call("get_contacts"));
		const picked = new Map();
		const d = this.drawer(`${dhead(__("Add group members"))}<div class="fsc-gchips" data-k="gchips"></div><div class="fsc-search in"><span>${I("search", 17)}</span><input data-k="gq" placeholder="${__("Search name or email")}"></div><div class="fsc-dbody" data-k="glist"></div><button class="fsc-fab-next" data-k="gnext" hidden title="${__("Next")}">${I("chevr", 26)}</button>`);
		const paint = () => {
			const q = d.querySelector('[data-k="gq"]').value.trim().toLowerCase();
			d.querySelector('[data-k="gchips"]').innerHTML = Array.from(picked.values()).map((c) => `<span class="fsc-gchip">${avatar(c, 24)}${esc(c.full_name)}<button data-un="${esc(c.user)}">${I("x", 13)}</button></span>`).join("");
			d.querySelector('[data-k="glist"]').innerHTML = contacts.filter((c) => !q || (c.full_name || "").toLowerCase().includes(q)).map((c) => `<label class="fsc-pick ${picked.has(c.user) ? "on" : ""}"><input type="checkbox" data-u="${esc(c.user)}" ${picked.has(c.user) ? "checked" : ""}>${avatar(c, 40)}<div><b>${esc(c.full_name)}</b><small>${esc(c.about || "")}</small></div><i>${I("check", 14)}</i></label>`).join("");
			d.querySelector('[data-k="gnext"]').hidden = !picked.size;
		};
		d.addEventListener("change", (e) => { const u = e.target.dataset.u; if (!u) return; if (e.target.checked) picked.set(u, contacts.find((c) => c.user === u)); else picked.delete(u); paint(); });
		d.addEventListener("click", (e) => { const b = e.target.closest("[data-un]"); if (b) { picked.delete(b.dataset.un); paint(); } });
		d.querySelector('[data-k="gq"]').addEventListener("input", paint);
		d.querySelector('[data-k="gnext"]').addEventListener("click", () => this.newGroupStep2(Array.from(picked.keys())));
		paint();
	};
	A.newGroupStep2 = function (users) {
		const d = this.drawer(`${dhead(__("New group"))}<div class="fsc-dbody pad"><div class="fsc-gicon">${I("camera", 30)}<small>${__("Icon can be added after creating")}</small></div>
<label class="fsc-fld"><span>${__("Group name")}</span><input data-k="gname" maxlength="100" placeholder="${__("e.g. Production team")}"></label>
<label class="fsc-fld"><span>${__("Description (optional)")}</span><textarea data-k="gdesc" rows="2"></textarea></label>
<label class="fsc-toggle"><input type="checkbox" data-k="gann"><span class="sw"></span><div><b>${__("Only admins can send messages")}</b><small>${__("Use it for announcements")}</small></div></label>
<p class="fsc-muted">${__("{0} members", [users.length + 1])}</p></div><button class="fsc-fab-next" data-k="gcreate" title="${__("Create group")}">${I("check", 26)}</button>`);
		const name = d.querySelector('[data-k="gname"]');
		setTimeout(() => name.focus(), 60);
		d.querySelector('[data-k="gcreate"]').addEventListener("click", async () => {
			if (!name.value.trim()) { name.focus(); name.classList.add("err"); return; }
			const r = await call("create_group", { room_name: name.value.trim(), members: JSON.stringify(users), description: d.querySelector('[data-k="gdesc"]').value, announcement: d.querySelector('[data-k="gann"]').checked ? 1 : 0 });
			this.upsertRoom(r); this.closeDrawer(); this.renderList(); this.openRoom(r.name);
		});
	};
	A.a_sidemenu = function (el, e) {
		const items = [
			this.canGroup ? [__("New group"), "users", () => this.a_newgroup()] : null,
			[__("Starred messages"), "star", () => this.starredDrawer()],
			[__("Archived chats"), "archive", () => { this.S.archived = true; this.renderList(); }],
			[__("Select chats to mark read"), "check2", () => this.markAllRead()],
			[__("Settings"), "settings", () => this.a_profile()],
			[__("Keyboard shortcuts"), "keyboard", () => this.shortcuts()],
			frappe.user.has_role("System Manager") ? [__("FiberTalk Settings (admin)"), "shield", () => { this.hide(); frappe.set_route("Form", "FiberTalk Settings"); }] : null,
		].filter(Boolean);
		this.menu(e, items);
	};
	A.markAllRead = async function () {
		const list = Array.from(this.S.rooms.values()).filter((r) => r.unread || r.mark_unread);
		for (const r of list) { await call("mark_read", { room: r.name }); r.unread = 0; r.mark_unread = 0; r.mention = 0; }
		this.renderList(); this.renderChips(); this.updateBadge(); this.toast(__("All chats marked as read"));
	};
	A.shortcuts = function () {
		const rows = [["Ctrl + Alt + N", __("New chat")], ["Enter", __("Send message")], ["Shift + Enter", __("New line")], ["↑", __("Edit your last message")], ["Esc", __("Cancel reply / edit, close chat window")], ["Double-click", __("Reply to a message")], ["Right-click", __("Message or chat menu")], ["*bold* _italic_ ~strike~ `code`", __("Text formatting")], ["@name", __("Mention someone in a group")]];
		const l = this.$("layer");
		l.innerHTML = `<div class="fsc-modal"><h3>${I("keyboard", 20)} ${__("Keyboard shortcuts")}</h3><div class="fsc-keys">${rows.map(([k, t]) => `<div><span>${t}</span><kbd>${esc(k)}</kbd></div>`).join("")}</div><div class="fsc-mbtns"><button class="fsc-btn pri" data-m="x">${__("OK")}</button></div></div>`;
		l.classList.add("on");
		l.onclick = (e) => { if (e.target === l || e.target.closest("[data-m]")) this.closeLayer(); };
	};
	A.a_profile = function () {
		const p = this.meInfo;
		const walls = [["doodle", __("Doodle")], ["plain", __("Plain")], ["mint", __("Mint")], ["sky", __("Sky")], ["sand", __("Sand")], ["navy", __("Navy")]];
		const tg = (k, t, s) => `<label class="fsc-toggle"><input type="checkbox" data-p="${k}" ${p[k] ? "checked" : ""}><span class="sw"></span><div><b>${t}</b>${s ? `<small>${s}</small>` : ""}</div></label>`;
		const d = this.drawer(`${dhead(__("Profile & settings"))}<div class="fsc-dbody pad"><div class="fsc-prof">${avatar(p, 88)}<b>${esc(p.full_name)}</b><small>${esc(p.user)}</small></div>
<label class="fsc-fld"><span>${__("About")}</span><div class="fsc-about"><input data-k="about" maxlength="140" value="${esc(p.about || "")}"><button class="fsc-ib sm" data-k="aboutemoji">${I("smile", 18)}</button></div></label>
<div class="fsc-quick-about">${[__("Available"), __("Busy"), __("In a meeting"), __("At the factory"), __("On leave"), __("Urgent calls only")].map((t) => `<button data-qa="${esc(t)}">${esc(t)}</button>`).join("")}</div>
<h4>${__("Privacy")}</h4>${tg("show_last_seen", __("Last seen & online"), __("If off, you won't see others' last seen either"))}${tg("send_read_receipts", __("Read receipts"), __("If off, people won't see blue ticks from you"))}
<h4>${__("Chats")}</h4>${tg("enter_to_send", __("Enter is send"), __("Shift+Enter always adds a new line"))}
<div class="fsc-walls">${walls.map(([k, t]) => `<button class="w-${k} ${p.wallpaper === k ? "on" : ""}" data-w="${k}"><i></i><span>${t}</span></button>`).join("")}</div>
<h4>${__("Notifications")}</h4>${tg("sound", __("Sounds"), __("Play a sound for new messages"))}${tg("desktop_notify", __("Desktop notifications"), window.Notification && Notification.permission === "denied" ? __("Blocked by the browser — allow notifications for this site") : __("Show a pop-up when the tab is in the background"))}
</div>`);
		const save = async (vals) => { this.meInfo = Object.assign(this.meInfo, await call("save_profile", vals)); this.applyWallpaper(); };
		d.querySelectorAll("[data-p]").forEach((i) => i.addEventListener("change", () => {
			save({ [i.dataset.p]: i.checked ? 1 : 0 });
			if (i.dataset.p === "desktop_notify" && i.checked && window.Notification && Notification.permission === "default") Notification.requestPermission();
		}));
		const ab = d.querySelector('[data-k="about"]');
		ab.addEventListener("change", () => save({ about: ab.value }));
		d.querySelector('[data-k="aboutemoji"]').addEventListener("click", (e) => this.emojiPicker(e.currentTarget, (em) => { ab.value += em; save({ about: ab.value }); }, { close: true }));
		d.querySelectorAll("[data-qa]").forEach((b) => b.addEventListener("click", () => { ab.value = b.dataset.qa; save({ about: ab.value }); this.toast(__("About updated")); }));
		d.querySelectorAll("[data-w]").forEach((b) => b.addEventListener("click", () => { d.querySelectorAll("[data-w]").forEach((x) => x.classList.toggle("on", x === b)); save({ wallpaper: b.dataset.w }); }));
	};
	A.starredDrawer = async function () {
		const d = this.drawer(`${dhead(__("Starred messages"))}<div class="fsc-dbody" data-k="stl"><div class="fsc-loading">${__("Loading…")}</div></div>`);
		const list = await call("starred");
		d.querySelector('[data-k="stl"]').innerHTML = list.length ? list.map((m) => this.starRow(m)).join("") : `<div class="fsc-empty-l">${I("star", 40)}<b>${__("No starred messages")}</b><span>${__("Star messages to find them here later.")}</span></div>`;
	};
	A.starRow = function (m) {
		const r = this.S.rooms.get(m.room) || { members: [], title: "" };
		return `<div class="fsc-star" data-a="jump" data-room="${esc(m.room)}" data-id="${esc(m.id)}"><div class="fsc-star-h">${avatar(this.member(m.sender, r), 26)}<b>${esc(this.uname(m.sender, r))}</b>${r.type === "Group" ? `<span>▸ ${esc(r.title)}</span>` : ""}<time>${esc(listTime(m.at))}</time></div><div class="fsc-star-b">${typeIcon[m.type] ? I(typeIcon[m.type], 14) + " " : ""}${esc(m.content || m.file_name || (m.poll && m.poll.q) || typeLabel(m.type))}<span class="fsc-meta">${I("star", 12)} ${esc(hm(m.at))}</span></div></div>`;
	};

	// ================= right info panel =================
	A.openInfo = async function (mode, keep, arg) {
		const r = this.room; if (!r) return;
		this.infoMode = mode; this.infoRoom = r.name;
		const box = this.$("info");
		this.root.classList.add("has-info");
		const head = (t) => `<header class="fsc-dhd"><button class="fsc-ib" data-a="infoclose">${I("x")}</button><b>${t}</b></header>`;
		if (mode === "room") {
			const isG = r.type === "Group";
			const p = !isG ? this.S.pres.get(r.peer) : null;
			box.innerHTML = `${head(isG ? __("Group info") : __("Contact info"))}<div class="fsc-ibody">
<div class="fsc-ihero">${avatar(r, 96)}${isG && r.is_admin ? `<button class="fsc-icam" data-a="gicon" title="${__("Change group icon")}">${I("camera", 18)}</button>` : ""}<h3 ${isG && r.is_admin ? 'data-a="gname" class="ed"' : ""}>${esc(r.title)} ${isG && r.is_admin ? I("edit", 15) : ""}</h3><small>${isG ? __("Group · {0} members", [r.members.length]) : esc(r.peer)}</small>${!isG && p ? `<small class="fsc-ion">${esc(lastSeen(p))}</small>` : ""}
<div class="fsc-iacts">${!isG ? `<button data-a="iopenuser">${I("user", 18)}<span>${__("Profile")}</span></button>` : r.is_admin ? `<button data-a="gadd">${I("userplus", 18)}<span>${__("Add")}</span></button>` : ""}<button data-a="convsearch">${I("search", 18)}<span>${__("Search")}</span></button><button data-a="imute">${I(this.muted(r) ? "bell" : "bellx", 18)}<span>${this.muted(r) ? __("Unmute") : __("Mute")}</span></button></div></div>
<div class="fsc-icard">${isG ? `<div class="fsc-idesc ${r.is_admin ? "ed" : ""}" ${r.is_admin ? 'data-a="gdesc"' : ""}>${r.description ? fmt(r.description) : `<span class="fsc-muted">${r.is_admin ? __("Add group description") : __("No description")}</span>`}</div><small class="fsc-muted">${__("Created by {0}, {1}", [esc(this.uname(r.created_by, r)), esc(listTime(r.created))])}</small>` : `<small class="fsc-muted">${__("About")}</small><div>${esc(r.about || __("Available"))}</div>`}</div>
<div class="fsc-icard link" data-a="imedia"><div class="fsc-irow"><span>${__("Media, links and docs")}</span><b data-k="mcount"></b>${I("chevr", 16)}</div><div class="fsc-imgrid" data-k="mprev"></div></div>
<div class="fsc-icard"><div class="fsc-irow link" data-a="istarred">${I("star", 18)}<span>${__("Starred messages")}</span>${I("chevr", 16)}</div>
${this.settings.allow_disappearing ? `<div class="fsc-irow link" data-a="idisappear">${I("timer", 18)}<span>${__("Disappearing messages")}<small>${esc(__(r.disappearing || "Off"))}</small></span>${I("chevr", 16)}</div>` : ""}
${isG && r.is_admin ? `<label class="fsc-irow fsc-toggle in"><input type="checkbox" data-k="gann" ${r.announcement ? "checked" : ""}>${I("lock", 18)}<span>${__("Only admins can send")}<small>${__("Announcement group")}</small></span><span class="sw"></span></label>` : ""}</div>
${isG ? `<div class="fsc-icard"><div class="fsc-irow"><span>${__("{0} members", [r.members.length])}</span>${r.is_admin && !r.left ? `<button class="fsc-ib sm" data-a="gadd" title="${__("Add members")}">${I("userplus", 18)}</button>` : ""}</div>${r.members.slice().sort((a, b) => (b.user === this.me) - (a.user === this.me) || (b.role === "Admin") - (a.role === "Admin") || (a.full_name || "").localeCompare(b.full_name || "")).map((m) => `<div class="fsc-mem" data-a="memmenu" data-user="${esc(m.user)}">${avatar(m, 40)}<div><b>${m.user === this.me ? __("You") : esc(m.full_name)}</b><small>${esc(m.about || "")}</small></div>${m.role === "Admin" ? `<span class="fsc-admin">${__("Group admin")}</span>` : ""}</div>`).join("")}</div>` : ""}
<div class="fsc-icard danger">${isG ? (!r.left ? `<div class="fsc-irow link" data-a="iexit">${I("exit", 18)}<span>${__("Exit group")}</span></div>` : `<div class="fsc-irow link" data-a="idelete">${I("trash", 18)}<span>${__("Delete group")}</span></div>`) : `<div class="fsc-irow link" data-a="iblock">${I("ban", 18)}<span>${r.blocked && (this.meInfo.blocked || []).includes(r.peer) ? __("Unblock {0}", [esc(r.title)]) : __("Block {0}", [esc(r.title)])}</span></div><div class="fsc-irow link" data-a="idelete">${I("trash", 18)}<span>${__("Delete chat")}</span></div>`}</div>
</div>`;
			const ann = box.querySelector('[data-k="gann"]');
			if (ann) ann.addEventListener("change", async () => { this.upsertRoom(await call("update_group", { room: r.name, announcement: ann.checked ? 1 : 0 })); });
			call("media", { room: r.name, kind: "media" }).then((list) => {
				const mp = box.querySelector('[data-k="mprev"]'); if (!mp) return;
				box.querySelector('[data-k="mcount"]').textContent = list.length || "";
				mp.innerHTML = list.slice(0, 6).map((m) => (m.type === "Image" ? `<img src="${esc(m.file_url)}" loading="lazy">` : `<span>${I("video", 20)}</span>`)).join("");
			});
			return;
		}
		if (mode === "search") {
			box.innerHTML = `${head(__("Search messages"))}<div class="fsc-search in"><span>${I("search", 17)}</span><input data-k="isq" placeholder="${__("Search…")}"></div><div class="fsc-ibody" data-k="isr"><div class="fsc-empty-s">${__("Search for messages in this chat.")}</div></div>`;
			const q = box.querySelector('[data-k="isq"]');
			q.addEventListener("input", () => { clearTimeout(this._isq); this._isq = setTimeout(async () => { const t = q.value.trim(); const out = box.querySelector('[data-k="isr"]'); if (t.length < 2) { out.innerHTML = ""; return; } const res = await call("search", { txt: t, room: r.name }); out.innerHTML = res.length ? res.map((m) => this.searchHit(m, t)).join("") : `<div class="fsc-empty-s">${__("No messages found")}</div>`; }, 220); });
			setTimeout(() => q.focus(), 50);
			return;
		}
		if (mode === "starred") {
			box.innerHTML = `${head(__("Starred messages"))}<div class="fsc-ibody" data-k="ist"><div class="fsc-loading">${__("Loading…")}</div></div>`;
			const list = await call("starred", { room: r.name });
			box.querySelector('[data-k="ist"]').innerHTML = list.length ? list.map((m) => this.starRow(m)).join("") : `<div class="fsc-empty-l">${I("star", 40)}<b>${__("No starred messages")}</b></div>`;
			return;
		}
		if (mode === "media") {
			const tab = arg || "media";
			box.innerHTML = `${head(__("Media, links and docs"))}<div class="fsc-tabs">${[["media", __("Media")], ["docs", __("Docs")], ["links", __("Links")], ["voice", __("Voice")]].map(([k, t]) => `<button data-a="imtab" data-v="${k}" class="${k === tab ? "on" : ""}">${t}</button>`).join("")}</div><div class="fsc-ibody" data-k="imb"><div class="fsc-loading">${__("Loading…")}</div></div>`;
			const list = await call("media", { room: r.name, kind: tab });
			const out = box.querySelector('[data-k="imb"]');
			if (!list.length) { out.innerHTML = `<div class="fsc-empty-l">${I(tab === "docs" ? "file" : tab === "links" ? "link" : tab === "voice" ? "mic" : "image", 40)}<b>${__("Nothing here yet")}</b></div>`; return; }
			if (tab === "media") {
				const c = this.cache(); list.forEach((m) => { if (!c.list.find((x) => x.id === m.id)) c.list.push(m); });
				c.list.sort((a, b) => String(a.at).localeCompare(String(b.at)));
				out.innerHTML = `<div class="fsc-mgrid">${list.map((m) => `<button data-a="lightbox" data-id="${esc(m.id)}">${m.type === "Image" ? `<img src="${esc(m.file_url)}" loading="lazy">` : `<span>${I("play", 22)}</span>`}</button>`).join("")}</div>`;
			} else if (tab === "links") {
				out.innerHTML = list.map((m) => { const u = (m.content.match(/https?:\/\/\S+/) || [""])[0]; return `<a class="fsc-linkrow" href="${esc(u)}" target="_blank" rel="noopener">${I("link", 18)}<div><b>${esc(u.replace(/^https?:\/\//, "").split("/")[0])}</b><small>${esc(u)}</small></div></a>`; }).join("");
			} else {
				out.innerHTML = list.map((m) => m.type === "Document" ? `<a class="fsc-linkrow" href="${esc(FSC.formUrl(m.ref.doctype, m.ref.name))}">${I("erp", 18)}<div><b>${esc(m.ref.title)}</b><small>${esc(__(m.ref.doctype))} · ${esc(listTime(m.at))}</small></div></a>` : `<div class="fsc-linkrow" data-a="jump" data-room="${esc(m.room)}" data-id="${esc(m.id)}">${I(m.type === "Voice" ? "mic" : "file", 18)}<div><b>${esc(m.type === "Voice" ? __("Voice message") + " · " + dur(m.duration) : m.file_name)}</b><small>${esc(this.uname(m.sender, r))} · ${esc(m.type === "Voice" ? listTime(m.at) : size(m.file_size))}</small></div>${m.file_url ? `<a class="fsc-ib sm" href="${esc(m.file_url)}" download="${esc(m.file_name || "")}">${I("download", 16)}</a>` : ""}</div>`).join("");
			}
			return;
		}
		if (mode === "msginfo") {
			box.innerHTML = `${head(__("Message info"))}<div class="fsc-ibody" data-k="mib"><div class="fsc-loading">${__("Loading…")}</div></div>`;
			const res = await call("message_info", { id: arg });
			const read = res.members.filter((x) => x.read_at), dl = res.members.filter((x) => !x.read_at && x.delivered_at), pend = res.members.filter((x) => !x.read_at && !x.delivered_at);
			const row = (x, k) => `<div class="fsc-mem">${avatar(x, 38)}<div><b>${esc(x.full_name)}</b><small>${esc(listTime(x[k]))} ${esc(hm(x[k]))}</small></div>${x.played ? I("mic", 16) : ""}</div>`;
			box.querySelector('[data-k="mib"]').innerHTML = `<div class="fsc-mi-prev">${this.msgHTML(res.msg, null, null, r)}</div>
<div class="fsc-icard"><div class="fsc-irow"><span class="fsc-tick read">${I("check2", 18)}</span><span>${res.msg.type === "Voice" ? __("Read / played") : __("Read by")}</span><b>${read.length}</b></div>${read.map((x) => row(x, "read_at")).join("") || `<small class="fsc-muted">—</small>`}</div>
<div class="fsc-icard"><div class="fsc-irow"><span class="fsc-tick">${I("check2", 18)}</span><span>${__("Delivered to")}</span><b>${dl.length}</b></div>${dl.map((x) => row(x, "delivered_at")).join("") || `<small class="fsc-muted">—</small>`}</div>
${pend.length ? `<div class="fsc-icard"><div class="fsc-irow"><span class="fsc-tick">${I("check", 18)}</span><span>${__("Not delivered yet")}</span><b>${pend.length}</b></div>${pend.map((x) => `<div class="fsc-mem">${avatar(x, 38)}<div><b>${esc(x.full_name)}</b></div></div>`).join("")}</div>` : ""}`;
		}
	};
	A.closeInfo = function () { this.infoMode = null; this.root.classList.remove("has-info"); const b = this.$("info"); if (b) b.innerHTML = ""; };
	A.a_infoclose = function () { this.closeInfo(); };
	A.a_imedia = function () { this.openInfo("media"); };
	A.a_imtab = function (el) { this.openInfo("media", false, el.dataset.v); };
	A.a_istarred = function () { this.openInfo("starred"); };
	A.a_idisappear = function () { this.disappearDialog(); };
	A.a_imute = function (el, e) { const r = this.room; if (this.muted(r)) this.roomAct(r.name, "unmute").then(() => this.openInfo("room")); else this.muteMenu(r.name, e); };
	A.a_iexit = function () { this.exitGroup(this.S.cur); };
	A.a_idelete = function () { this.deleteChat(this.S.cur); };
	A.a_iopenuser = function () { this.hide(); frappe.set_route("Form", "User", this.room.peer); };
	A.a_iblock = function () {
		const r = this.room, on = !(r.blocked && (this.meInfo.blocked || []).includes(r.peer));
		this.confirm(on ? __("Block {0}?", [esc(r.title)]) : __("Unblock {0}?", [esc(r.title)]), on ? __("Blocked contacts can't send you messages.") : "", on ? __("Block") : __("Unblock"), async () => {
			const res = await call("block", { user: r.peer, on: on ? 1 : 0 });
			this.meInfo.blocked = res.blocked;
			this.upsertRoom(await call("get_room", { room: r.name }));
			this.renderHeader(); this.renderComposer(); this.openInfo("room");
		}, { safe: !on });
	};
	A.a_gname = function () {
		const r = this.room;
		frappe.prompt({ fieldname: "n", fieldtype: "Data", label: __("Group name"), default: r.title, reqd: 1 }, async (v) => { this.upsertRoom(await call("update_group", { room: r.name, room_name: v.n })); this.renderHeader(); this.renderList(); this.openInfo("room"); }, __("Edit group name"), __("Save"));
	};
	A.a_gdesc = function () {
		const r = this.room;
		frappe.prompt({ fieldname: "d", fieldtype: "Small Text", label: __("Description"), default: r.description || "" }, async (v) => { this.upsertRoom(await call("update_group", { room: r.name, description: v.d || "" })); this.openInfo("room"); }, __("Group description"), __("Save"));
	};
	A.a_gicon = function () {
		const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*";
		inp.onchange = async () => {
			const f = inp.files[0]; if (!f) return;
			const up = await this.upload(f, "file");
			this.upsertRoom(await call("update_group", { room: this.S.cur, image: up.file_url }));
			this.renderHeader(); this.renderList(); this.openInfo("room");
		};
		inp.click();
	};
	A.a_gadd = async function () {
		const r = this.room;
		const contacts = await call("get_contacts");
		const have = new Set(r.members.map((m) => m.user));
		const avail = contacts.filter((c) => !have.has(c.user));
		if (!avail.length) { frappe.show_alert({ message: __("Everyone is already in this group"), indicator: "blue" }); return; }
		const picked = new Set();
		const l = this.$("layer");
		l.innerHTML = `<div class="fsc-modal pick"><h3>${__("Add members")}</h3><div class="fsc-pick-list">${avail.map((c) => `<label class="fsc-pick"><input type="checkbox" data-u="${esc(c.user)}">${avatar(c, 40)}<div><b>${esc(c.full_name)}</b><small>${esc(c.about || "")}</small></div><i>${I("check", 14)}</i></label>`).join("")}</div><div class="fsc-mbtns"><button class="fsc-btn ghost" data-m="x">${__("Cancel")}</button><button class="fsc-btn pri" data-m="ok">${__("Add")}</button></div></div>`;
		l.classList.add("on");
		l.querySelector(".fsc-pick-list").addEventListener("change", (e) => { const u = e.target.dataset.u; if (e.target.checked) picked.add(u); else picked.delete(u); e.target.closest(".fsc-pick").classList.toggle("on", e.target.checked); });
		l.onclick = async (e) => { const b = e.target.closest("[data-m]"); if (e.target === l || (b && b.dataset.m === "x")) this.closeLayer(); if (b && b.dataset.m === "ok" && picked.size) { this.closeLayer(); this.upsertRoom(await call("add_members", { room: r.name, users: JSON.stringify(Array.from(picked)) })); this.renderHeader(); this.openInfo("room"); } };
	};
	A.a_memmenu = function (el, e) {
		const r = this.room, u = el.dataset.user;
		if (u === this.me) return;
		const m = this.member(u, r);
		const items = [[__("Message {0}", [m.full_name.split(" ")[0]]), "chat", async () => { const x = await call("open_direct", { user: u }); this.upsertRoom(x); this.openRoom(x.name); }]];
		if (r.is_admin && !r.left) {
			items.push(m.role === "Admin" ? [__("Dismiss as admin"), "shield", async () => { this.upsertRoom(await call("set_admin", { room: r.name, user: u, admin: 0 })); this.openInfo("room"); }] : [__("Make group admin"), "shield", async () => { this.upsertRoom(await call("set_admin", { room: r.name, user: u, admin: 1 })); this.openInfo("room"); }]);
			items.push([__("Remove {0}", [m.full_name.split(" ")[0]]), "exit", () => this.confirm(__("Remove {0} from “{1}”?", [esc(m.full_name), esc(r.title)]), "", __("Remove"), async () => { this.upsertRoom(await call("remove_member", { room: r.name, user: u })); this.renderHeader(); this.openInfo("room"); }), "danger"]);
		}
		this.menu(e, items);
	};

})();
