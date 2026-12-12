"""Server checks for FiberTalk. Run on a TEST site only:
bench --site <test-site> execute fibersoft_chat.tests.check.run
Creates three temporary users, exercises the API as each of them and removes everything afterwards."""
import json

import frappe
from frappe.utils import add_to_date, now, now_datetime

R = []
U = ["fsc.alice@example.com", "fsc.bob@example.com", "fsc.carol@example.com"]
ROLE = "FSC Test Hidden"


def ok(name, cond, info=""):
	R.append((name, bool(cond)))
	print(("PASS " if cond else "FAIL ") + name + ("" if cond else f"  [{info}]"))


def raises(fn, *a, **k):
	try:
		fn(*a, **k)
		return False
	except Exception:
		frappe.db.rollback(save_point="fsc_sp") if False else None
		return True


def as_(u):
	frappe.set_user(u)
	frappe.local.response = frappe._dict()


def setup():
	if not frappe.db.exists("Role", ROLE):
		frappe.get_doc({"doctype": "Role", "role_name": ROLE, "desk_access": 1}).insert(ignore_permissions=True)
	for i, u in enumerate(U):
		if not frappe.db.exists("User", u):
			frappe.get_doc({"doctype": "User", "email": u, "first_name": ["Alice", "Bob", "Carol"][i], "last_name": "Test", "send_welcome_email": 0, "user_type": "System User",
				"roles": [{"role": "Sales User"}]}).insert(ignore_permissions=True)
	from fibersoft_chat.access import clear_cache
	clear_cache()


def cleanup():
	frappe.set_user("Administrator")
	rooms = frappe.get_all("FiberTalk Room Member", filters={"user": ["in", U]}, pluck="parent")
	for r in set(rooms):
		for f in frappe.get_all("File", filters={"attached_to_doctype": "FiberTalk Room", "attached_to_name": r}, pluck="name"):
			frappe.delete_doc("File", f, ignore_permissions=True, force=True)
		frappe.db.delete("FiberTalk Message", {"room": r})
		frappe.delete_doc("FiberTalk Room", r, ignore_permissions=True, force=True)
	frappe.db.delete("FiberTalk Scheduled", {"user": ["in", U]})
	frappe.db.delete("ToDo", {"allocated_to": ["in", U]})
	for u in U:
		frappe.db.delete("FiberTalk Profile", {"user": u})
		if frappe.db.exists("User", u):
			frappe.delete_doc("User", u, ignore_permissions=True, force=True)
	if frappe.db.exists("Role", ROLE):
		frappe.delete_doc("Role", ROLE, ignore_permissions=True, force=True)
	s = frappe.get_single("FiberTalk Settings")
	s.access_mode = "Everyone"
	s.allowed_roles = []
	s.hidden_roles = []
	s.blocked_users = []
	s.allowed_users = []
	s.set("hidden_users", [])
	s.hide_administrator = 1
	s.enabled = 1
	s.save(ignore_permissions=True)
	frappe.db.commit()


def run():
	frappe.flags.in_test = True
	if hasattr(frappe, "in_test"):
		try:
			frappe.in_test = True
		except Exception:
			pass
	from fibersoft_chat import access, api
	frappe.set_user("Administrator")
	cleanup()
	setup()
	A, B, C = U
	try:
		# ---- access rules ----
		ok("everyone mode gives access", access.has_access(A) and access.has_access(B))
		s = frappe.get_single("FiberTalk Settings")
		s.access_mode = "Selected roles only"
		s.append("allowed_roles", {"role": "Accounts User"})
		s.save(ignore_permissions=True)
		ok("selected roles hides chat from users without the role", not access.has_access(A))
		s.append("allowed_users", {"user": A})
		s.save(ignore_permissions=True)
		ok("always-show user overrides roles", access.has_access(A) and not access.has_access(B))
		s.access_mode = "Everyone"
		s.allowed_users = []
		s.allowed_roles = []
		s.append("hidden_roles", {"role": ROLE})
		s.save(ignore_permissions=True)
		frappe.get_doc("User", C).add_roles(ROLE)
		ok("hidden role hides chat", not access.has_access(C) and access.has_access(B))
		as_(C)
		boot = frappe._dict()
		access.boot(boot)
		ok("no boot info (no chat icon) for hidden users", "fsc" not in boot)
		ok("hidden user is blocked from the API", raises(api.bootstrap))
		frappe.set_user("Administrator")
		frappe.get_doc("User", C).remove_roles(ROLE)
		s = frappe.get_single("FiberTalk Settings")
		s.append("blocked_users", {"user": B})
		s.save(ignore_permissions=True)
		ok("never-show user is blocked", not access.has_access(B))
		s.blocked_users = []
		s.hidden_roles = []
		s.save(ignore_permissions=True)
		ok("access restored", all(access.has_access(u) for u in U))
		as_(A)
		boot = frappe._dict()
		access.boot(boot)
		ok("boot info carries settings for chat users", boot.get("fsc", {}).get("enabled") == 1 and "allow_voice" in boot.fsc["settings"])

		# ---- direct chat ----
		ok("contacts list other chat users", {B, C} <= {c["user"] for c in api.get_contacts()})
		room = api.open_direct(B)
		ok("direct chat opens", room["type"] == "Direct" and room["peer"] == B)
		ok("opening again returns the same chat", api.open_direct(B)["name"] == room["name"])
		R1 = room["name"]
		m1 = api.send_message(R1, "Hello *Bob* 👋", client_id="c-1")
		ok("send message", m1["content"].startswith("Hello") and m1["sender"] == A)
		ok("client_id makes sending idempotent", api.send_message(R1, "Hello *Bob* 👋", client_id="c-1")["id"] == m1["id"])
		ok("empty text rejected", raises(api.send_message, R1, "   "))
		as_(B)
		rooms = api.get_rooms()
		r = next(x for x in rooms if x["name"] == R1)
		ok("receiver sees chat with unread count", r["unread"] == 1 and r["title"].startswith("Alice"))
		ok("unread total", api.unread_total()["total"] >= 1)
		msgs = api.get_messages(R1)["messages"]
		ok("receiver loads messages", [m["id"] for m in msgs] == [m1["id"]])
		rep = api.send_message(R1, "Hi Alice", reply_to=m1["id"])
		ok("reply carries the quoted message", rep["reply"]["id"] == m1["id"])
		api.mark_read(R1)
		ok("mark read clears unread", next(x for x in api.get_rooms() if x["name"] == R1)["unread"] == 0)
		as_(A)
		info = api.message_info(m1["id"])
		ok("message info shows read by Bob", info["members"][0]["read_at"])
		api.react(m1["id"], "❤️")
		api.react(m1["id"], "😂")
		mm = api.get_messages(R1)["messages"][0]
		ok("one reaction per person (replaced)", mm["reactions"] == {"😂": [A]})
		api.react(m1["id"], "😂")
		ok("same reaction toggles off", api.get_messages(R1)["messages"][0]["reactions"] == {})
		api.star(m1["id"], 1)
		ok("star message", api.starred()[0]["id"] == m1["id"])
		e = api.edit_message(m1["id"], "Hello Bob, edited")
		ok("edit own message", e["edited"] and e["content"] == "Hello Bob, edited")
		as_(B)
		ok("cannot edit others' messages", raises(api.edit_message, m1["id"], "hack"))
		ok("cannot delete others' messages for everyone", raises(api.delete_message, m1["id"], "everyone"))
		api.delete_message(m1["id"], "me")
		ok("delete for me hides only for me", m1["id"] not in [m["id"] for m in api.get_messages(R1)["messages"]])
		as_(A)
		ok("still visible to sender", m1["id"] in [m["id"] for m in api.get_messages(R1)["messages"]])
		api.delete_message(m1["id"], "everyone")
		mm = next(m for m in api.get_messages(R1)["messages"] if m["id"] == m1["id"])
		ok("delete for everyone blanks content", mm["deleted"] == 1 and mm["content"] == "")
		frappe.db.set_value("FiberTalk Message", rep["id"], "creation", add_to_date(now_datetime(), hours=-2))
		as_(B)
		ok("edit window enforced", raises(api.edit_message, rep["id"], "late"))
		as_(A)

		# ---- attachments, voice, documents, polls ----
		fd = frappe.get_doc({"doctype": "File", "file_name": "note.webm", "content": b"\x1aE\xdf\xa3fake", "is_private": 1, "attached_to_doctype": "FiberTalk Room", "attached_to_name": R1})
		fd.save(ignore_permissions=True)
		v = api.send_message(R1, "", "Voice", file_url=fd.file_url, file_name="note.webm", duration=4.2, waveform=json.dumps([10, 40, 90, 300, -5]), mime="audio/webm")
		ok("voice note with clamped waveform", v["type"] == "Voice" and v["waveform"] == [10, 40, 90, 100, 0] and v["duration"] == 4.2)
		ok("attachment must belong to the chat", raises(api.send_message, R1, "", "File", file_url="/private/files/other.pdf"))
		as_(B)
		ok("receiver can read the private voice file", frappe.get_doc("File", fd.name).has_permission("read"))
		api.mark_played(v["id"])
		as_(C)
		ok("outsider cannot read the private file", not frappe.get_doc("File", fd.name).has_permission("read"))
		ok("outsider cannot read the chat", raises(api.get_messages, R1) and not frappe.has_permission("FiberTalk Room", "read", R1))
		ok("outsider cannot list the chat", R1 not in frappe.get_list("FiberTalk Room", pluck="name"))
		as_(A)
		ok("played receipt", B in api.get_messages(R1)["messages"][-1]["played"])
		d = api.send_message(R1, "", "Document", ref_doctype="User", ref_name=A)
		ok("share an ERP document", d["ref"]["doctype"] == "User" and d["ref"]["title"])
		p = api.send_message(R1, "", "Poll", poll=json.dumps({"q": "Lunch?", "opts": ["Biryani", "Karahi", ""], "multi": 0}))
		ok("poll created (blank options dropped)", p["poll"]["opts"] == ["Biryani", "Karahi"])
		ok("poll needs two options", raises(api.send_message, R1, "", "Poll", poll=json.dumps({"q": "x", "opts": ["one"]})))
		api.vote(p["id"], json.dumps([1, 0]))
		ok("single-choice poll keeps one vote", api.get_messages(R1)["messages"][-1]["poll"]["votes"][A] == [1])

		# ---- groups ----
		g = api.create_group("Production Team", json.dumps([B, C]), "Daily updates")
		G = g["name"]
		ok("group created with admin", g["type"] == "Group" and g["is_admin"] == 1 and len(g["members"]) == 3)
		gm = api.send_message(G, "Hi @Bob", mentions=json.dumps([B, "nobody@x.com"]))
		ok("mentions limited to members", gm["mentions"] == [B])
		as_(B)
		ok("mention counted for Bob", next(x for x in api.get_rooms() if x["name"] == G)["mention"] == 1)
		ok("members cannot rename the group", raises(api.update_group, G, "Hacked"))
		as_(A)
		api.update_group(G, announcement=1)
		as_(B)
		ok("announcement group: members can't send", raises(api.send_message, G, "can I?"))
		as_(A)
		api.update_group(G, "Production Team 2", announcement=0)
		api.set_admin(G, B, 1)
		api.remove_member(G, C)
		as_(C)
		ok("removed member can't send", raises(api.send_message, G, "still here?"))
		ok("removed member keeps history up to removal", len(api.get_messages(G)["messages"]) >= 1)
		as_(B)
		api.add_members(G, json.dumps([C]))
		api.leave_group(G)
		as_(A)
		gr = api.get_room(G)
		ok("leave/add tracked", sorted(m["user"] for m in gr["members"]) == sorted([A, C]))
		api.update_group(G, disappearing="24 hours")
		dm = api.send_message(G, "This will vanish")
		ok("disappearing sets expiry", frappe.db.get_value("FiberTalk Message", dm["id"], "expires_at") is not None)
		frappe.db.set_value("FiberTalk Message", dm["id"], "expires_at", add_to_date(now_datetime(), hours=-1))
		api.purge_expired()
		ok("expired messages purged", not frappe.db.exists("FiberTalk Message", dm["id"]))
		api.pin_message(gm["id"], 1)
		ok("pin message", api.get_pinned(G)[0]["id"] == gm["id"])
		fw = api.forward(json.dumps([v["id"], gm["id"]]), json.dumps([G]))
		ok("forward voice + text", fw["sent"] == 2 and api.get_messages(G)["messages"][-1]["fwd"] == 1)
		ok("search messages", any(m["id"] == gm["id"] for m in api.search("Hi @Bob")))
		ok("media tab lists voice notes", any(m["type"] == "Voice" for m in api.media(G, "voice")))

		# ---- chat list actions ----
		api.room_action(R1, "pin")
		api.room_action(R1, "mute", 8)
		r = api.get_room(R1)
		ok("pin + mute", r["pinned"] == 1 and r["muted_until"])
		api.room_action(R1, "archive")
		ok("archive unpins", api.get_room(R1)["archived"] == 1 and api.get_room(R1)["pinned"] == 0)
		api.room_action(R1, "mark_unread")
		ok("mark unread", api.get_room(R1)["mark_unread"] == 1)
		api.room_action(R1, "clear")
		ok("clear chat empties history for me", api.get_messages(R1)["messages"] == [])
		as_(B)
		ok("other side keeps history", len(api.get_messages(R1)["messages"]) > 0)
		as_(A)
		api.room_action(R1, "delete")
		ok("deleted chat leaves the list", R1 not in [x["name"] for x in api.get_rooms()])
		as_(B)
		api.send_message(R1, "Are you there?")
		as_(A)
		ok("deleted chat returns on a new message", R1 in [x["name"] for x in api.get_rooms()])

		# ---- profile, block, presence ----
		pr = api.save_profile(about="At the factory", send_read_receipts=0, wallpaper="plain")
		ok("profile saved", pr["about"] == "At the factory" and pr["send_read_receipts"] == 0)
		api.heartbeat()
		as_(B)
		ok("presence online", api.presence(json.dumps([A]))[A]["online"] == 1)
		as_(A)
		api.go_offline()
		api.block(B, 1)
		as_(B)
		ok("blocked user can't message", raises(api.send_message, R1, "hello?"))
		as_(A)
		api.block(B, 0)
		ok("doc_card respects permission", api.doc_card("User", A)["allowed"] == 1)

		# ---- v2: branding, status, labels, scheduling, reminders, tasks, export, broadcast, insights ----
		frappe.set_user("Administrator")
		s = frappe.get_single("FiberTalk Settings")
		before = {k: s.get(k) for k in ("app_title", "accent", "launcher")}
		s.app_title = "Acme Talk"
		s.accent = "Emerald"
		s.launcher = "Floating button"
		s.save(ignore_permissions=True)
		as_(A)
		boot = frappe._dict()
		access.boot(boot)
		br = boot.fsc["settings"]["brand"]
		ok("branding reaches the browser (title, accent, launcher)", br["title"] == "Acme Talk" and br["accent"] == "#059669" and br["launcher"] == "Floating button")
		ok("default logo is the Fibersoft ERP logo", br["logo"].endswith("fibersoft-erp.png"))
		ok("desk route prefix matches the framework version", boot.fsc["desk"] in ("/app", "/desk"))
		frappe.set_user("Administrator")
		s = frappe.get_single("FiberTalk Settings")
		s.update(before)
		s.save(ignore_permissions=True)
		as_(A)
		pr = api.save_profile(status="Busy", theme="midnight", density="Compact", font_size="l", font_family="Manrope", bubble="soft", snippets=json.dumps([{"k": "Thanks Team", "t": "Thank you!"}, {"k": "x", "t": ""}]))
		ok("status, theme, density, font size saved", pr["status"] == "Busy" and pr["theme"] == "midnight" and pr["density"] == "Compact" and pr["font_size"] == "l")
		ok("font and message style saved", pr["font_family"] == "Manrope" and pr["bubble"] == "soft")
		bad = api.save_profile(theme="Neon", font_family="Comic Sans", font_size="huge", bubble="3d")
		ok("unknown theme, font, size and style ignored", bad["theme"] == "midnight" and bad["font_family"] == "Manrope" and bad["font_size"] == "l" and bad["bubble"] == "soft")
		ok("new statuses accepted", api.save_profile(status="In a meeting")["status"] == "In a meeting" and api.save_profile(status="Busy")["status"] == "Busy")
		pf = api.save_profile(prefs=json.dumps({"tone": "glass", "volume": 40, "quiet_on": 1, "evil": "x", "sort": "unread"}))["prefs"]
		ok("preferences saved, unknown keys dropped", pf.get("tone") == "glass" and pf.get("volume") == 40 and pf.get("sort") == "unread" and "evil" not in pf)
		pf = api.save_profile(prefs=json.dumps({"volume": 80}))["prefs"]
		ok("preferences merge instead of replace", pf.get("tone") == "glass" and pf.get("volume") == 80)
		cs = api.save_profile(cstatus=json.dumps({"emoji": "🏭", "text": "At the factory", "minutes": 60}))
		ok("custom status with expiry", cs["cstatus"] and cs["cstatus"]["text"] == "At the factory" and cs["status_until"])
		as_(B)
		ok("others see the custom status", (api.uinfo([A])[A]["cstatus"] or {}).get("emoji") == "🏭")
		as_(A)
		frappe.db.set_value("FiberTalk Profile", A, "status_until", add_to_date(now_datetime(), minutes=-1))
		ok("expired custom status disappears", api.uinfo([A])[A]["cstatus"] is None)
		ok("custom status cleared", api.save_profile(cstatus=json.dumps({"emoji": "", "text": ""}))["cstatus"] is None)
		ok("quick replies cleaned (slug key, empties dropped)", pr["snippets"] == [{"k": "thanks-team", "t": "Thank you!"}])
		ok("invalid status ignored", api.save_profile(status="Partying")["status"] == "Busy")
		as_(B)
		ok("others see the status", api.presence(json.dumps([A]))[A] is not None and api.uinfo([A])[A]["status"] == "Busy")
		as_(A)
		api.save_profile(status="Available")
		r = api.room_action(R1, "labels", json.dumps(["Customer", " Urgent ", "", "x" * 40]))
		ok("labels saved per user (trimmed, capped)", r["labels"] == ["Customer", "Urgent", "x" * 24])
		as_(B)
		ok("labels are private", api.get_room(R1)["labels"] == [])
		as_(A)
		ok("schedule in the past rejected", raises(api.schedule_message, R1, "late", str(add_to_date(now_datetime(), minutes=-5))))
		sc = api.schedule_message(R1, "Good morning! 🌅", str(add_to_date(now_datetime(), minutes=30)))
		ok("message scheduled", sc["status"] == "Scheduled" and api.list_scheduled(R1)[0]["name"] == sc["name"])
		last_before = api.get_messages(R1)["messages"][-1]["id"]
		frappe.db.set_value("FiberTalk Scheduled", sc["name"], "send_at", add_to_date(now_datetime(), minutes=-1))
		frappe.set_user("Administrator")
		api.process_scheduled()
		as_(A)
		lm = api.get_messages(R1)["messages"][-1]
		ok("scheduler sends it as the author", lm["id"] != last_before and lm["content"] == "Good morning! 🌅" and lm["sender"] == A)
		ok("scheduled item marked sent", frappe.db.get_value("FiberTalk Scheduled", sc["name"], "status") == "Sent")
		sc2 = api.schedule_message(R1, "never", str(add_to_date(now_datetime(), hours=2)))
		api.cancel_scheduled(sc2["name"])
		ok("cancel scheduled", frappe.db.get_value("FiberTalk Scheduled", sc2["name"], "status") == "Cancelled")
		as_(B)
		ok("others can't cancel my schedule", raises(api.cancel_scheduled, sc["name"]))
		as_(A)
		rm = api.remind(lm["id"], str(add_to_date(now_datetime(), hours=1)), "Follow up")
		frappe.db.set_value("FiberTalk Scheduled", rm["name"], "send_at", add_to_date(now_datetime(), minutes=-1))
		n_before = frappe.db.count("Notification Log", {"for_user": A})
		frappe.set_user("Administrator")
		api.process_scheduled()
		ok("reminder fires a notification", frappe.db.count("Notification Log", {"for_user": A}) == n_before + 1 and frappe.db.get_value("FiberTalk Scheduled", rm["name"], "status") == "Sent")
		as_(A)
		t = api.create_task(lm["id"], B, None, "Please confirm")
		td = frappe.db.get_value("ToDo", t["todo"], ["allocated_to", "reference_type", "reference_name", "description"], as_dict=True)
		ok("task created from a message", td.allocated_to == B and td.reference_name == R1 and "Good morning" in td.description)
		ok("task only for chat members", raises(api.create_task, lm["id"], "Guest"))
		ex = api.export_chat(R1)
		ok("export chat as text", ex["filename"].endswith(".txt") and "Good morning" in ex["text"] and "Bob" in ex["text"])
		bc = api.broadcast(json.dumps([B, C]), "Factory closed on Friday")
		ok("broadcast delivers privately", bc["sent"] == 2)
		as_(C)
		ok("broadcast arrives as a direct chat", any(x["type"] == "Direct" and x["last"] and "Factory closed" in (x["last"]["text"] or "") for x in api.get_rooms()))
		ok("insights are admin-only", raises(api.insights))
		# ---- v3: directory, @all, mark all read, branding ----
		frappe.set_user("Administrator")
		s = frappe.get_single("FiberTalk Settings")
		s.hide_administrator = 1
		s.set("hidden_users", [{"user": C}])
		s.save(ignore_permissions=True)
		as_(A)
		dirs = [x["user"] for x in api.get_contacts()]
		ok("Administrator hidden from contacts", "Administrator" not in dirs)
		ok("hidden user kept out of the directory", C not in dirs and B in dirs)
		ok("bootstrap tells the browser who is hidden", {"Administrator", C} <= set(api.bootstrap()["hidden"]))
		frappe.db.delete("FiberTalk Room", {"direct_key": "::".join(sorted([A, C]))}) if False else None
		ok("cannot be added to new groups", raises(api.create_group, "Hidden test", json.dumps([C])) or len(api.create_group("Hidden test", json.dumps([B, C]))["members"]) == 2)
		as_(C)
		ok("hidden user can still use chat", api.bootstrap()["me"]["user"] == C)
		frappe.set_user("Administrator")
		s = frappe.get_single("FiberTalk Settings")
		s.hide_administrator = 0
		s.set("hidden_users", [])
		s.save(ignore_permissions=True)
		as_(A)
		ok("Administrator listed when not hidden", "Administrator" in [x["user"] for x in api.get_contacts()])
		G3 = api.create_group("All hands", json.dumps([B, C]))["name"]
		am = api.send_message(G3, "Shift change today @all please read")
		ok("@all mentions every member", set(am["mentions"]) == {B, C})
		as_(B)
		ok("@all counts as a mention", next(x for x in api.get_rooms() if x["name"] == G3)["mention"] >= 1)
		ma = api.mark_all_read()
		ok("mark all read", ma["ok"] == 1 and api.unread_total()["total"] == 0)
		as_(A)
		# ---- v3.1 fixes ----
		G4 = api.create_group("Fix checks", json.dumps([B]))["name"]
		as_(C)
		ok("typing needs membership", raises(api.typing, G4))
		ok("doc card for a made-up doctype is just 'not allowed'", api.doc_card("No Such Type", "x")["allowed"] == 0)
		as_(A)
		ok("sharing a made-up doctype gives a clean error", raises(api.send_message, G4, "", "Document", None, ref_doctype="No Such Type", ref_name="x"))
		ok("admin can't remove themselves (use Exit)", raises(api.remove_member, G4, A))
		gm = api.send_message(G4, "react test")
		as_(B)
		api.leave_group(G4)
		ok("ex-members can't react", raises(api.react, gm["id"], "👍"))
		as_(A)
		api.save_profile(show_last_seen=0)
		api.profile(B)
		frappe.db.set_value("FiberTalk Profile", B, {"last_seen": now(), "show_last_seen": 1})
		ok("hiding your last seen hides others' too", api.uinfo([B])[B]["last_seen"] is None)
		api.save_profile(show_last_seen=1)
		ok("last seen visible again", api.uinfo([B])[B]["last_seen"] is not None)
		ok("search uses one query and still finds", any(m["content"] == "react test" for m in api.search("react test")))
		boot = frappe._dict(); access.boot(boot); br = boot.fsc["settings"]["brand"]
		ok("brand defaults (title, logo icon, theme, size, font)", br["title"] == "FiberTalk" and br["icon"] == "logo" and br["theme"] in ("neutral", "pearl", "graphite", "auto", "snow", "sand", "mint", "lavender", "sky", "midnight", "ocean") and br["font_size"] in ("xs", "s", "m", "l", "xl") and br["font"])
		# ---------- v4: FiberTalk name, public channels, document discussions, launcher settings ----------
		ok("FiberTalk names: no old Chat DocTypes, module FiberTalk", not frappe.db.exists("DocType", "Chat Room") and frappe.db.exists("DocType", "FiberTalk Room")
			and frappe.db.get_value("DocType", "FiberTalk Room", "module") == "FiberTalk" and not frappe.db.exists("Module Def", "Fibersoft Chat"))
		lc = boot.fsc["settings"].get("launch") or {}
		ok("launcher settings reach the browser (position, mobile switch)", lc.get("position") == "Bottom Right" and lc.get("mobile") in (0, 1) and "hide_on" in lc)
		as_(A)
		ch = api.create_group("v4 channel", json.dumps([B]), "open to all")
		ch_first = api.send_message(ch["name"], "welcome to the channel")
		ok("a new group is not a public channel", not ch["channel"])
		as_(B)
		ok("only group admins can make a group public", raises(api.set_channel, ch["name"], 1))
		as_(A)
		ok("admin makes the group a public channel", api.set_channel(ch["name"], 1)["channel"] == 1)
		dm = api.open_direct(B)
		ok("a one-to-one chat can't be a channel", raises(api.set_channel, dm["name"] if isinstance(dm, dict) else dm, 1))
		as_(C)
		lst = api.list_channels()
		row = next((x for x in lst if x["name"] == ch["name"]), None)
		ok("everyone can browse public channels", bool(row) and row["joined"] == 0 and row["members"] == 2)
		ok("channel search by name", any(x["name"] == ch["name"] for x in api.list_channels("v4 chan")) and not any(x["name"] == ch["name"] for x in api.list_channels("zzz-none")))
		jr = api.join_channel(ch["name"])
		ok("joining a channel makes you a member", any(m["user"] == C for m in jr["members"]))
		ok("new channel members see the earlier history", any(m["id"] == ch_first["id"] for m in api.get_messages(ch["name"])["messages"]))
		ok("joined flag shows in the channel list", next(x for x in api.list_channels() if x["name"] == ch["name"])["joined"] == 1)
		priv = None
		as_(A)
		priv = api.create_group("v4 private", json.dumps([B]))
		as_(C)
		ok("private groups can't be joined", raises(api.join_channel, priv["name"]))
		ok("private groups are not listed", not any(x["name"] == priv["name"] for x in api.list_channels()))
		as_(A)
		todo = frappe.get_doc({"doctype": "ToDo", "description": "FiberTalk v4 discussion test", "allocated_to": A}).insert()
		info = api.doc_room_info("ToDo", todo.name)
		ok("no discussion yet: Discuss button shows 0", info["enabled"] == 1 and info["room"] is None and info["count"] == 0)
		dr = api.doc_room("ToDo", todo.name)
		ok("Discuss starts a group linked to the document", dr["type"] == "Group" and dr["ref_dt"] == "ToDo" and dr["ref_dn"] == todo.name and dr["is_admin"] == 1)
		ok("opening Discuss again returns the same chat", api.doc_room("ToDo", todo.name)["name"] == dr["name"])
		dmsg = api.send_message(dr["name"], "please check the qty")
		ok("linked chat can't become a public channel", raises(api.set_channel, dr["name"], 1))
		as_(B)
		ok("people who can't read the document can't join its discussion", raises(api.doc_room, "ToDo", todo.name))
		frappe.set_user("Administrator")
		frappe.db.set_value("ToDo", todo.name, "allocated_to", B)
		as_(B)
		jb = api.doc_room("ToDo", todo.name)
		ok("anyone who can read the document joins its discussion", jb["name"] == dr["name"] and any(m["user"] == B for m in jb["members"]))
		ok("they see the discussion so far", any(m["id"] == dmsg["id"] for m in api.get_messages(dr["name"])["messages"]))
		as_(A)
		api.send_message(dr["name"], "thanks")
		as_(B)
		ib = api.doc_room_info("ToDo", todo.name)
		ok("Discuss button counts messages and unread", ib["room"] == dr["name"] and ib["count"] == 2 and ib["unread"] >= 1)
		ok("FiberTalk records can't have discussions", raises(api.doc_room, "FiberTalk Room", dr["name"]))
		frappe.set_user("Administrator")
		frappe.db.set_single_value("FiberTalk Settings", "allow_doc_chat", 0); access.clear_cache()
		as_(A)
		ok("turning off document discussions hides the button and blocks the API", api.doc_room_info("ToDo", todo.name)["enabled"] == 0 and raises(api.doc_room, "ToDo", todo.name))
		frappe.set_user("Administrator")
		frappe.db.set_single_value("FiberTalk Settings", "allow_doc_chat", 1)
		frappe.db.set_single_value("FiberTalk Settings", "allow_channels", 0); access.clear_cache()
		as_(C)
		ok("turning off channels blocks browsing", raises(api.list_channels))
		frappe.set_user("Administrator")
		frappe.db.set_single_value("FiberTalk Settings", "allow_channels", 1); access.clear_cache()
		frappe.delete_doc("ToDo", todo.name, force=True, ignore_permissions=True)
		# ---------- v4.2: window & launcher, layout, side menu ----------
		frappe.set_user("Administrator")
		access.clear_cache()
		st = access.settings()
		w, lay, ln = st.get("window") or {}, st.get("layout") or {}, st.get("launch") or {}
		ok("window defaults", w.get("mode") == "Floating window" and w.get("move") == 1 and w.get("resize") == 1 and w.get("esc") == 1 and w.get("outside") == 0 and w.get("shortcut") == "Ctrl + Alt + C" and w.get("last") == 1)
		ok("layout defaults", lay.get("density") == "Comfortable" and lay.get("labels") == 1 and lay.get("previews") == 1 and all(v == 1 for v in (lay.get("tabs") or {}).values()) and len(lay.get("tabs") or {}) == 5)
		ok("launcher behaviour defaults", ln.get("drag") == 1 and ln.get("effect") == "pulse" and ln.get("badge") == 1 and ln.get("fade") == 0 and ln.get("scroll_hide") == 0 and ln.get("user_hide") == 1)
		as_(A)
		bi = frappe._dict(); access.boot(bi)
		ok("window and layout options reach the browser", "window" in bi.fsc["settings"] and "layout" in bi.fsc["settings"] and isinstance(bi.fsc.get("uprefs"), dict))
		api.save_profile(prefs=json.dumps({"win_mode": "side", "hide_tabs": "s,a", "launch_effect": "bounce", "list_previews": 0, "launch_hide_phone": 1}))
		bi = frappe._dict(); access.boot(bi)
		up = bi.fsc["uprefs"]
		ok("user window & launcher choices are saved and sent at page load", up.get("win_mode") == "side" and up.get("hide_tabs") == "s,a" and up.get("launch_effect") == "bounce" and up.get("list_previews") == 0 and up.get("launch_hide_phone") == 1)
		api.save_profile(density="")
		ok("message spacing can follow the company default", (frappe.db.get_value("FiberTalk Profile", A, "density") or "") == "")
		api.save_profile(density="Compact")
		ok("message spacing can be set per user", frappe.db.get_value("FiberTalk Profile", A, "density") == "Compact")
		api.save_profile(density="Huge")
		ok("unknown spacing is ignored", frappe.db.get_value("FiberTalk Profile", A, "density") == "Compact")
		frappe.set_user("Administrator")
		for f, v in (("window_mode", "Side panel"), ("open_shortcut", "Off"), ("launcher_effect", "None"), ("show_starred_tab", 0), ("close_on_outside", 1), ("default_density", "Compact")):
			frappe.db.set_single_value("FiberTalk Settings", f, v)
		access.clear_cache(); st = access.settings()
		ok("admin window & layout changes apply", st["window"]["mode"] == "Side panel" and st["window"]["shortcut"] == "Off" and st["launch"]["effect"] == "none" and st["layout"]["tabs"]["starred"] == 0 and st["window"]["outside"] == 1 and st["layout"]["density"] == "Compact")
		for f, v in (("window_mode", "Floating window"), ("open_shortcut", "Ctrl + Alt + C"), ("launcher_effect", "Pulse"), ("show_starred_tab", 1), ("close_on_outside", 0), ("default_density", "Comfortable")):
			frappe.db.set_single_value("FiberTalk Settings", f, v)
		access.clear_cache()
		meta = frappe.get_meta("FiberTalk Settings")
		tabs = [d.fieldname for d in meta.fields if d.fieldtype == "Tab Break"]
		ok("settings have a Window & Launcher tab holding the launcher options", "t_window" in tabs and [d.fieldname for d in meta.fields].index("fab_position") > [d.fieldname for d in meta.fields].index("t_window"))
		from fibersoft_chat.patches import v4_2_layout_defaults, v4_2_fibertalk_from_fiberchat
		v4_2_fibertalk_from_fiberchat.execute(); v4_2_layout_defaults.execute()
		ok("v4.2 patches are safe to run again", frappe.db.exists("DocType", "FiberTalk Room") and not frappe.db.exists("DocType", "FiberChat Room"))
		ins = api.insights(14)
		ok("insights for admins", ins["cards"]["period"] > 0 and len(ins["per_day"]) >= 1 and ins["top_chats"])
		frappe.db.delete("FiberTalk Scheduled", {"user": ["in", U]})
		frappe.db.delete("ToDo", {"reference_type": "FiberTalk Room", "allocated_to": ["in", U]})
		frappe.db.delete("Notification Log", {"for_user": ["in", U]})
	finally:
		frappe.set_user("Administrator")
		frappe.db.rollback()
		cleanup()
	passed = sum(1 for _n, c in R if c)
	print(f"RESULT {passed}/{len(R)}")
	return passed == len(R)
