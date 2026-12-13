"""FiberTalk API: rooms, messages, voice notes, attachments, receipts, presence."""
import json
import mimetypes
import os
import re

import frappe
from frappe import _
from frappe.utils import add_to_date, cint, get_datetime, now, now_datetime

from fibersoft_chat.access import FEATURES, accessible_users, can_create_group, check, directory_users, has_access, hidden_users, settings

FAR = "2999-12-31 00:00:00"
MEMBER_FIELDS = ["name", "user", "member_role", "joined_at", "last_read_at", "last_delivered_at", "muted_until", "pinned", "pinned_at", "archived", "cleared_at", "hidden", "mark_unread", "left_at", "labels"]
TYPES = ("Text", "Image", "Video", "Audio", "Voice", "File", "Document", "Poll")
DISAPPEAR = {"24 hours": {"hours": 24}, "7 days": {"days": 7}, "90 days": {"days": 90}}


# ---------- helpers ----------
def J(s, d=None):
	if not s:
		return d
	if isinstance(s, (list, dict)):
		return s
	try:
		return json.loads(s)
	except Exception:
		return d


def D(o):
	return json.dumps(o, separators=(",", ":"), ensure_ascii=False)


def ts(v):
	return str(v) if v else None


def me():
	return frappe.session.user


def has_user(u=None):
	"""LIKE pattern matching a user inside a JSON list, with wildcards escaped."""
	u = (u or me()).replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
	return f'%"{u}"%'


def push(users, payload):
	for u in set(users):
		frappe.publish_realtime("fsc", payload, user=u, after_commit=True)


def members_of(room, active=True):
	f = {"parent": room, "parenttype": "FiberTalk Room"}
	if active:
		f["left_at"] = ["is", "not set"]
	return frappe.get_all("FiberTalk Room Member", filters=f, fields=MEMBER_FIELDS, order_by="idx asc")


def active_users(room):
	return [m.user for m in members_of(room)]


def my_row(room, user=None, active=True):
	user = user or me()
	f = {"parent": room, "parenttype": "FiberTalk Room", "user": user}
	if active:
		f["left_at"] = ["is", "not set"]
	r = frappe.get_all("FiberTalk Room Member", filters=f, fields=MEMBER_FIELDS, limit=1)
	if not r:
		frappe.throw(_("You are not a member of this chat."), frappe.PermissionError)
	return r[0]


def set_row(row, **vals):
	frappe.db.set_value("FiberTalk Room Member", row if isinstance(row, str) else row.name, vals, update_modified=False)


def room_doc(room):
	r = frappe.db.get_value("FiberTalk Room", room, ["name", "room_type", "room_name", "image", "description", "announcement", "disappearing", "direct_key", "created_by", "last_message", "last_message_at", "last_message_id", "pinned_messages", "creation", "is_channel", "reference_doctype", "reference_name"], as_dict=True)
	if not r:
		frappe.throw(_("Chat not found"), frappe.DoesNotExistError)
	return r


def uinfo(users):
	users = list(set(u for u in users if u))
	if not users:
		return {}
	out = {}
	for u in frappe.get_all("User", filters={"name": ["in", users]}, fields=["name", "full_name", "user_image"]):
		out[u.name] = {"user": u.name, "full_name": u.full_name or u.name, "image": u.user_image}
	# plain SQL: frappe.get_all silently drops fields whose names contain "_seen" (show_last_seen, last_seen)
	prof = {p.user: p for p in frappe.db.sql("""select user, about, show_last_seen, send_read_receipts, last_seen, status, status_emoji, status_text, status_until
		from `tabFiberTalk Profile` where user in %(users)s""", {"users": users}, as_dict=True)}
	t_now = now_datetime()
	viewer = frappe.session.user
	vp = prof.get(viewer) if viewer in prof else frappe.db.get_value("FiberTalk Profile", viewer, ["show_last_seen"], as_dict=True)
	hide_seen = bool(vp) and not cint(vp.show_last_seen)
	for u, d in out.items():
		p = prof.get(u)
		d["about"] = (p.about if p else None) or _("Available")
		d["receipts"] = 1 if (not p or p.send_read_receipts) else 0
		d["last_seen"] = ts(p.last_seen) if p and p.show_last_seen and (u == viewer or not hide_seen) else None
		d["online"] = 1 if online(u) else 0
		d["status"] = (p.status if p else None) or "Available"
		live = p and (p.status_text or p.status_emoji) and (not p.status_until or get_datetime(p.status_until) > t_now)
		d["cstatus"] = {"emoji": p.status_emoji or "", "text": p.status_text or "", "until": ts(p.status_until)} if live else None
	return out


def online(user):
	return bool(frappe.cache.get_value(f"fsc_online:{user}"))


def profile(user=None):
	user = user or me()
	if not frappe.db.exists("FiberTalk Profile", user):
		frappe.get_doc({"doctype": "FiberTalk Profile", "user": user}).insert(ignore_permissions=True)
	p = frappe.db.get_value("FiberTalk Profile", user, ["user", "about", "show_last_seen", "send_read_receipts", "enter_to_send", "sound", "desktop_notify", "wallpaper", "blocked", "status", "theme", "density", "font_size", "snippets", "font_family", "bubble", "prefs", "status_emoji", "status_text", "status_until"], as_dict=True)
	p.prefs = J(p.prefs, {}) or {}
	p.status_until = ts(p.status_until)
	p.blocked = J(p.blocked, [])
	p.snippets = J(p.snippets, None)
	if p.snippets is None:
		p.snippets = [{"k": "thanks", "t": _("Thank you! I'll get back to you shortly.")}, {"k": "received", "t": _("Received, checking now.")}, {"k": "meeting", "t": _("Can we discuss this in a quick meeting?")}, {"k": "done", "t": _("Done ✅")}]
	return p


def blocked_between(a, b):
	pa = frappe.db.get_value("FiberTalk Profile", a, "blocked")
	pb = frappe.db.get_value("FiberTalk Profile", b, "blocked")
	return b in J(pa, []) or a in J(pb, [])


def preview(m):
	t = m.get("message_type")
	return {
		"id": m.get("name"), "type": t, "sender": m.get("sender"), "at": ts(m.get("creation")),
		"text": (m.get("content") or "")[:140] if t not in ("Poll",) else (J(m.get("poll"), {}) or {}).get("q", "")[:140],
		"dur": m.get("duration"), "fname": m.get("file_name"), "deleted": cint(m.get("is_deleted")),
	}


def system(room, text, users_payload=True, quiet=False):
	m = frappe.get_doc({"doctype": "FiberTalk Message", "room": room, "sender": me(), "message_type": "System", "content": text}).insert(ignore_permissions=True)
	if quiet:
		push(active_users(room), {"t": "msg", "room": room, "msg": msg_dict(m.as_dict()), "last": J(frappe.db.get_value("FiberTalk Room", room, "last_message"), {}) or preview(m.as_dict())})
	else:
		_after_send(room, m, notify=users_payload)
	return m


def msg_dict(m, viewer=None, replies=None):
	viewer = viewer or me()
	m = frappe._dict(m)
	dele = cint(m.is_deleted)
	d = {
		"id": m.name, "room": m.room, "sender": m.sender, "type": m.message_type, "at": ts(m.creation),
		"content": "" if dele else (m.content or ""), "client_id": m.client_id,
		"fwd": cint(m.forwarded), "edited": ts(m.edited_at), "deleted": dele, "expires": ts(m.expires_at),
		"reactions": {} if dele else J(m.reactions, {}), "starred": 1 if viewer in J(m.starred_by, []) else 0,
		"mentions": J(m.mentions, []), "played": J(m.played_by, []),
	}
	if not dele and m.file_url:
		d.update(file_url=m.file_url, file_name=m.file_name, file_size=m.file_size, mime=m.mime, duration=m.duration, width=m.width, height=m.height, waveform=J(m.waveform, []))
	if not dele and m.ref_doctype:
		d["ref"] = {"doctype": m.ref_doctype, "name": m.ref_name, "title": m.ref_title or m.ref_name}
	if not dele and m.message_type == "Poll":
		d["poll"] = J(m.poll, {})
	if m.reply_to:
		r = (replies or {}).get(m.reply_to)
		if r is None:
			r = frappe.db.get_value("FiberTalk Message", m.reply_to, ["name", "sender", "message_type", "content", "file_name", "file_url", "is_deleted", "duration", "poll"], as_dict=True)
		if r:
			d["reply"] = {"id": r.name, "sender": r.sender, "type": r.message_type, "text": "" if r.is_deleted else ((r.content or "")[:160] if r.message_type != "Poll" else J(r.poll, {}).get("q", "")), "fname": r.file_name, "thumb": r.file_url if r.message_type == "Image" and not r.is_deleted else None, "dur": r.duration, "deleted": cint(r.is_deleted)}
	return d


MSG_FIELDS = ["name", "room", "sender", "message_type", "content", "client_id", "reply_to", "forwarded", "edited_at", "is_deleted", "expires_at", "file_url", "file_name", "file_size", "mime", "duration", "width", "height", "waveform", "ref_doctype", "ref_name", "ref_title", "reactions", "starred_by", "hidden_for", "mentions", "played_by", "poll", "creation"]


def fetch_msgs(filters, order="desc", limit=50, viewer=None):
	rows = frappe.get_all("FiberTalk Message", filters=filters, fields=MSG_FIELDS, order_by=f"creation {order}", limit=limit)
	rids = list({r.reply_to for r in rows if r.reply_to})
	replies = {}
	if rids:
		for r in frappe.get_all("FiberTalk Message", filters={"name": ["in", rids]}, fields=["name", "sender", "message_type", "content", "file_name", "file_url", "is_deleted", "duration", "poll"]):
			replies[r.name] = r
	return [msg_dict(r, viewer, replies) for r in rows]


# ---------- rooms ----------
def room_dict(r, row, users=None, unread=0, mention=0):
	user = me()
	mem = members_of(r.name)
	users = users or uinfo([m.user for m in mem])
	d = {
		"name": r.name, "type": r.room_type, "title": r.room_name, "image": r.image, "description": r.description,
		"announcement": cint(r.announcement), "disappearing": r.disappearing or "Off", "created_by": r.created_by, "created": ts(r.creation),
		"last": J(r.last_message), "last_at": ts(r.last_message_at) or ts(r.creation), "pinned_msgs": J(r.pinned_messages, []),
		"unread": unread, "mention": mention,
		"channel": cint(r.get("is_channel")), "ref_dt": r.get("reference_doctype"), "ref_dn": r.get("reference_name"),
		"pinned": cint(row.pinned), "pinned_at": ts(row.pinned_at), "archived": cint(row.archived), "muted_until": ts(row.muted_until),
		"mark_unread": cint(row.mark_unread), "cleared_at": ts(row.cleared_at), "labels": J(row.get("labels"), []), "left": 1 if row.left_at else 0, "is_admin": 1 if row.member_role == "Admin" else 0,
		"members": [dict(users.get(m.user, {"user": m.user, "full_name": m.user}), role=m.member_role, read_at=ts(m.last_read_at) if users.get(m.user, {}).get("receipts", 1) else None, delivered_at=ts(m.last_delivered_at)) for m in mem],
	}
	if d["cleared_at"] and d["last"] and (d["last"].get("at") or "") <= d["cleared_at"]:
		d["last"] = None
	if r.room_type == "Direct":
		peer = next((m.user for m in mem if m.user != user), user)
		p = users.get(peer) or uinfo([peer]).get(peer, {})
		d.update(peer=peer, title=p.get("full_name") or peer, image=p.get("image"), about=p.get("about"), cstatus=p.get("cstatus"), blocked=1 if blocked_between(user, peer) else 0)
		if peer == user:
			d["title"] = (p.get("full_name") or peer) + " " + _("(You)")
	return d


def unread_maps(user, rooms=None):
	cond = ""
	if rooms:
		cond = " and m.room in (%s)" % ",".join(frappe.db.escape(r) for r in rooms)
	q = f"""select m.room, count(*) n, sum(case when m.mentions like %(like)s then 1 else 0 end) men
		from `tabFiberTalk Message` m join `tabFiberTalk Room Member` rm on rm.parent = m.room and rm.parenttype = 'FiberTalk Room' and rm.user = %(u)s and rm.left_at is null
		where m.sender != %(u)s and m.message_type != 'System' and m.creation > ifnull(rm.last_read_at, '2000-01-01')
		and m.creation > ifnull(rm.cleared_at, '2000-01-01') and m.is_deleted = 0 {cond} group by m.room"""
	un, mn = {}, {}
	for r in frappe.db.sql(q, {"u": user, "like": has_user(user)}, as_dict=True):
		un[r.room] = cint(r.n)
		mn[r.room] = cint(r.men)
	return un, mn


def my_rooms(user, names=None):
	f = {"user": user, "parenttype": "FiberTalk Room", "hidden": 0}
	if names:
		f["parent"] = ["in", names]
	rows = frappe.get_all("FiberTalk Room Member", filters=f, fields=MEMBER_FIELDS + ["parent"])
	if not rows:
		return []
	rmap = {r.parent: r for r in rows}
	rooms = frappe.get_all("FiberTalk Room", filters={"name": ["in", list(rmap)]}, fields=["name", "room_type", "room_name", "image", "description", "announcement", "disappearing", "direct_key", "created_by", "last_message", "last_message_at", "last_message_id", "pinned_messages", "creation", "is_channel", "reference_doctype", "reference_name"])
	mem_users = frappe.get_all("FiberTalk Room Member", filters={"parent": ["in", list(rmap)], "parenttype": "FiberTalk Room"}, pluck="user")
	users = uinfo(mem_users)
	un, mn = unread_maps(user, list(rmap))
	out = [room_dict(r, rmap[r.name], users, un.get(r.name, 0), mn.get(r.name, 0)) for r in rooms]
	out.sort(key=lambda x: x["last_at"] or "", reverse=True)
	return out


@frappe.whitelist()
def bootstrap():
	check()
	user = me()
	s = settings()
	u = uinfo([user]).get(user, {})
	return {
		"me": dict(u, **profile(user)), "rooms": my_rooms(user), "can_group": 1 if can_create_group() else 0,
		"settings": {k: s[k] for k in FEATURES},
		"server_now": now(), "is_admin": 1 if "System Manager" in frappe.get_roles() else 0,
		"hidden": sorted(u for u in hidden_users() if u != user),
	}


@frappe.whitelist()
def get_rooms():
	check()
	return my_rooms(me())


@frappe.whitelist()
def get_room(room):
	check()
	row = my_row(room, active=False)
	un, mn = unread_maps(me(), [room])
	return room_dict(room_doc(room), row, None, un.get(room, 0), mn.get(room, 0))


@frappe.whitelist()
def unread_total():
	if not has_access():
		return {"total": 0}
	un, _m = unread_maps(me())
	muted = set(frappe.get_all("FiberTalk Room Member", filters={"user": me(), "parenttype": "FiberTalk Room", "muted_until": [">", now()]}, pluck="parent"))
	marks = frappe.db.count("FiberTalk Room Member", {"user": me(), "parenttype": "FiberTalk Room", "mark_unread": 1, "hidden": 0})
	return {"total": sum(v for k, v in un.items() if k not in muted), "chats": len([k for k, v in un.items() if v and k not in muted]) + marks}


@frappe.whitelist()
def get_contacts(txt=""):
	check()
	users = directory_users(me())
	info = uinfo(users)
	out = sorted(info.values(), key=lambda x: (x["full_name"] or "").lower())
	if txt:
		t = txt.lower()
		out = [x for x in out if t in (x["full_name"] or "").lower() or t in x["user"].lower()]
	return out


@frappe.whitelist()
def open_direct(user):
	check()
	if user != me() and not has_access(user):
		frappe.throw(_("This user cannot use chat."))
	key = "::".join(sorted([me(), user]))
	name = frappe.db.get_value("FiberTalk Room", {"direct_key": key})
	if not name and user != me() and me() != "Administrator" and user in hidden_users():
		frappe.throw(_("This user is not available for new chats."))
	if not name:
		doc = frappe.get_doc({"doctype": "FiberTalk Room", "room_type": "Direct", "direct_key": key, "created_by": me(), "disappearing": "Off",
			"members": [{"user": u, "member_role": "Member", "joined_at": now()} for u in sorted(set([me(), user]))]})
		doc.insert(ignore_permissions=True)
		name = doc.name
	else:
		row = my_row(name, active=False)
		if row.hidden:
			set_row(row, hidden=0)
	return get_room(name)


def _clean_users(users):
	users = J(users, users) or []
	if isinstance(users, str):
		users = [users]
	ok = set(directory_users(me()))
	return [u for u in dict.fromkeys(users) if u in ok]


@frappe.whitelist()
def create_group(room_name, members, description=None, image=None, announcement=0):
	check()
	if not can_create_group():
		frappe.throw(_("You are not allowed to create groups."), frappe.PermissionError)
	room_name = (room_name or "").strip()[:100]
	if not room_name:
		frappe.throw(_("Please give the group a name."))
	users = _clean_users(members)
	if len(users) + 1 > settings()["max_group_members"]:
		frappe.throw(_("A group can have at most {0} members.").format(settings()["max_group_members"]))
	t = now()
	doc = frappe.get_doc({"doctype": "FiberTalk Room", "room_type": "Group", "room_name": room_name, "description": description, "image": image,
		"announcement": cint(announcement), "created_by": me(), "disappearing": "Off", "last_message_at": t,
		"members": [{"user": me(), "member_role": "Admin", "joined_at": t, "last_read_at": t}] + [{"user": u, "member_role": "Member", "joined_at": t} for u in users]})
	doc.insert(ignore_permissions=True)
	system(doc.name, _("{0} created the group “{1}”").format(_name(me()), room_name))
	push([me()] + users, {"t": "newroom", "room": doc.name})
	return get_room(doc.name)


def _name(u):
	return frappe.db.get_value("User", u, "full_name") or u


def _need_admin(room):
	row = my_row(room)
	if row.member_role != "Admin":
		frappe.throw(_("Only group admins can do that."), frappe.PermissionError)
	return row


@frappe.whitelist()
def update_group(room, room_name=None, description=None, image=None, announcement=None, disappearing=None):
	check()
	r = room_doc(room)
	row = my_row(room)
	changes = []
	vals = {}
	if disappearing is not None:
		if not settings()["allow_disappearing"]:
			frappe.throw(_("Disappearing messages are turned off."))
		if disappearing not in ("Off", *DISAPPEAR):
			frappe.throw(_("Invalid option"))
		if r.room_type == "Group" and row.member_role != "Admin":
			frappe.throw(_("Only group admins can do that."), frappe.PermissionError)
		vals["disappearing"] = disappearing
		changes.append(_("{0} turned off disappearing messages").format(_name(me())) if disappearing == "Off" else _("{0} turned on disappearing messages. New messages will disappear after {1}.").format(_name(me()), _(disappearing)))
	if r.room_type == "Group" and any(v is not None for v in (room_name, description, image, announcement)):
		if row.member_role != "Admin":
			frappe.throw(_("Only group admins can do that."), frappe.PermissionError)
		if room_name is not None and room_name.strip() and room_name.strip() != r.room_name:
			vals["room_name"] = room_name.strip()[:100]
			changes.append(_("{0} changed the group name to “{1}”").format(_name(me()), vals["room_name"]))
		if description is not None and description != (r.description or ""):
			vals["description"] = description
			changes.append(_("{0} changed the group description").format(_name(me())))
		if image is not None and image != (r.image or ""):
			vals["image"] = image
			changes.append(_("{0} changed the group icon").format(_name(me())))
		if announcement is not None and cint(announcement) != cint(r.announcement):
			vals["announcement"] = cint(announcement)
			changes.append(_("{0} changed this group so only admins can send messages").format(_name(me())) if cint(announcement) else _("{0} changed this group so all members can send messages").format(_name(me())))
	if vals:
		frappe.db.set_value("FiberTalk Room", room, vals, update_modified=False)
		for c in changes:
			system(room, c)
		push(active_users(room), {"t": "room", "room": room})
	return get_room(room)


@frappe.whitelist()
def add_members(room, users):
	check()
	_need_admin(room)
	users = _clean_users(users)
	cur = {m.user: m for m in members_of(room, active=False)}
	active = [u for u, m in cur.items() if not m.left_at]
	if len(active) + len(users) > settings()["max_group_members"]:
		frappe.throw(_("A group can have at most {0} members.").format(settings()["max_group_members"]))
	if room_doc(room).room_type != "Group":
		frappe.throw(_("Members can only be added to groups."))
	added, new = [], []
	t = now()
	for u in users:
		if u in cur and not cur[u].left_at:
			continue
		if u in cur:
			set_row(cur[u], left_at=None, hidden=0, joined_at=t, member_role="Member", cleared_at=t)
		else:
			new.append(u)
		added.append(u)
	if new:
		doc = frappe.get_doc("FiberTalk Room", room)
		for u in new:
			doc.append("members", {"user": u, "member_role": "Member", "joined_at": t, "cleared_at": t})
		doc.save(ignore_permissions=True)
	if added:
		system(room, _("{0} added {1}").format(_name(me()), ", ".join(_name(u) for u in added)))
		push(added, {"t": "newroom", "room": room})
		push(active_users(room), {"t": "room", "room": room})
	return get_room(room)


@frappe.whitelist()
def remove_member(room, user):
	check()
	_need_admin(room)
	if user == me():
		frappe.throw(_("Use “Exit group” to leave."))
	row = my_row(room, user)
	set_row(row, left_at=now(), member_role="Member")
	system(room, _("{0} removed {1}").format(_name(me()), _name(user)))
	push(active_users(room) + [user], {"t": "room", "room": room})
	return get_room(room)


@frappe.whitelist()
def set_admin(room, user, admin=1):
	check()
	_need_admin(room)
	row = my_row(room, user)
	set_row(row, member_role="Admin" if cint(admin) else "Member")
	push(active_users(room), {"t": "room", "room": room})
	return get_room(room)


@frappe.whitelist()
def leave_group(room):
	check()
	r = room_doc(room)
	if r.room_type != "Group":
		frappe.throw(_("You can only leave groups."))
	row = my_row(room)
	others = [m for m in members_of(room) if m.user != me()]
	if row.member_role == "Admin" and others and not any(m.member_role == "Admin" for m in others):
		set_row(others[0], member_role="Admin")
	system(room, _("{0} left").format(_name(me())))
	set_row(row, left_at=now(), member_role="Member")
	push(active_users(room) + [me()], {"t": "room", "room": room})
	return get_room(room)


@frappe.whitelist()
def room_action(room, action, value=None):
	check()
	row = my_row(room, active=False)
	t = now()
	if action == "labels":
		labels = [str(x).strip()[:24] for x in (J(value, []) or []) if str(x).strip()][:8]
		set_row(row, labels=D(labels))
	elif action == "pin":
		n = frappe.db.count("FiberTalk Room Member", {"user": me(), "parenttype": "FiberTalk Room", "pinned": 1, "hidden": 0})
		if n >= 3 and not row.pinned:
			frappe.throw(_("You can only pin up to 3 chats."))
		set_row(row, pinned=1, pinned_at=t)
	elif action == "unpin":
		set_row(row, pinned=0, pinned_at=None)
	elif action == "mute":
		h = cint(value)
		set_row(row, muted_until=FAR if h <= 0 else add_to_date(now_datetime(), hours=h, as_string=True, as_datetime=True))
	elif action == "unmute":
		set_row(row, muted_until=None)
	elif action == "archive":
		set_row(row, archived=1, pinned=0)
	elif action == "unarchive":
		set_row(row, archived=0)
	elif action == "mark_unread":
		set_row(row, mark_unread=1)
	elif action == "mark_read":
		return mark_read(room)
	elif action == "clear":
		set_row(row, cleared_at=t, mark_unread=0, last_read_at=t)
	elif action == "delete":
		r = room_doc(room)
		if r.room_type == "Group" and not row.left_at:
			frappe.throw(_("Exit the group before deleting it."))
		set_row(row, hidden=1, cleared_at=t, pinned=0, archived=0, mark_unread=0, last_read_at=t)
		push([me()], {"t": "gone", "room": room})
		return {"ok": 1}
	else:
		frappe.throw(_("Unknown action"))
	push([me()], {"t": "room", "room": room})
	return get_room(room)


# ---------- messages ----------
@frappe.whitelist()
def get_messages(room, before=None, after=None, around=None, limit=40):
	check()
	row = my_row(room, active=False)
	limit = min(cint(limit) or 40, 200)
	base = [["room", "=", room], ["hidden_for", "not like", has_user()]]
	if row.cleared_at:
		base.append(["creation", ">", row.cleared_at])
	if row.left_at:
		base.append(["creation", "<=", row.left_at])
	if around:
		at = frappe.db.get_value("FiberTalk Message", {"name": around, "room": room}, "creation")
		if not at:
			around = None
		else:
			older = fetch_msgs(base + [["creation", "<", at]], "desc", 25)
			newer = fetch_msgs(base + [["creation", ">=", at]], "asc", 25)
			older.reverse()
			return {"messages": older + newer, "has_more": len(older) == 25, "has_newer": len(newer) == 25}
	if after:
		msgs = fetch_msgs(base + [["creation", ">", after]], "asc", limit)
		return {"messages": msgs, "has_more": False, "has_newer": len(msgs) == limit}
	if before:
		base.append(["creation", "<", before])
	msgs = fetch_msgs(base, "desc", limit + 1)
	more = len(msgs) > limit
	msgs = msgs[:limit]
	msgs.reverse()
	_deliver([room])
	return {"messages": msgs, "has_more": more, "has_newer": False}


def _file_ok(room, file_url):
	return frappe.db.exists("File", {"file_url": file_url, "attached_to_doctype": "FiberTalk Room", "attached_to_name": room})


def _after_send(room, m, notify=True):
	pv = preview(m.as_dict())
	frappe.db.set_value("FiberTalk Room", room, {"last_message": D(pv), "last_message_at": m.creation, "last_message_id": m.name}, update_modified=False)
	frappe.db.sql("update `tabFiberTalk Room Member` set hidden = 0 where parent = %s and parenttype = 'FiberTalk Room' and left_at is null and hidden = 1", room)
	row = frappe.db.get_value("FiberTalk Room Member", {"parent": room, "parenttype": "FiberTalk Room", "user": m.sender}, "name")
	if row:
		set_row(row, last_read_at=m.creation, last_delivered_at=m.creation, mark_unread=0)
	if notify:
		data = msg_dict(m.as_dict())
		push(active_users(room), {"t": "msg", "room": room, "msg": data, "last": pv})


ALL_RE = re.compile(r"(^|\s)@(all|everyone)\b", re.I)


def _send(room, vals, forwarded=0):
	s = settings()
	r = room_doc(room)
	row = my_row(room)
	if r.room_type == "Group" and cint(r.announcement) and row.member_role != "Admin":
		frappe.throw(_("Only admins can send messages to this group."))
	if r.room_type == "Direct":
		peer = next((u for u in active_users(room) if u != me()), me())
		if peer != me() and blocked_between(me(), peer):
			frappe.throw(_("You can't send messages to this chat."))
	t = vals.get("message_type") or "Text"
	if t not in TYPES:
		frappe.throw(_("Invalid message type"))
	content = (vals.get("content") or "").strip()
	if len(content) > 10000:
		frappe.throw(_("Message is too long."))
	if t == "Voice" and not s["allow_voice"]:
		frappe.throw(_("Voice notes are turned off."))
	if t in ("Image", "Video", "Audio", "File") and not s["allow_attachments"]:
		frappe.throw(_("Attachments are turned off."))
	if t in ("Image", "Video", "Audio", "File", "Voice"):
		if not vals.get("file_url") or not _file_ok(room, vals["file_url"]):
			frappe.throw(_("Attachment not found."))
	if t == "Text" and not content:
		frappe.throw(_("Message is empty."))
	doc = {"doctype": "FiberTalk Message", "room": room, "sender": me(), "message_type": t, "content": content, "client_id": vals.get("client_id"), "forwarded": cint(forwarded)}
	for k in ("file_url", "file_name", "mime"):
		if vals.get(k):
			doc[k] = str(vals[k])[:500]
	for k in ("file_size", "width", "height"):
		if vals.get(k):
			doc[k] = cint(vals[k])
	if vals.get("duration"):
		doc["duration"] = float(vals["duration"])
	if vals.get("waveform"):
		w = J(vals["waveform"], [])
		doc["waveform"] = D([max(0, min(100, cint(x))) for x in w[:64]])
	if t == "Document":
		if not s["allow_documents"]:
			frappe.throw(_("Document sharing is turned off."))
		dt_, dn = vals.get("ref_doctype"), vals.get("ref_name")
		if not dt_ or not dn or not frappe.db.exists("DocType", dt_) or not frappe.db.exists(dt_, dn) or not frappe.has_permission(dt_, "read", dn):
			frappe.throw(_("You can't share this document."))
		meta = frappe.get_meta(dt_)
		title = frappe.db.get_value(dt_, dn, meta.title_field) if meta.title_field else None
		doc.update(ref_doctype=dt_, ref_name=dn, ref_title=(str(title) if title else dn)[:140])
	if t == "Poll":
		if not s["allow_polls"]:
			frappe.throw(_("Polls are turned off."))
		p = J(vals.get("poll"), {}) or {}
		q = (p.get("q") or "").strip()[:300]
		opts = [str(o).strip()[:100] for o in (p.get("opts") or []) if str(o).strip()]
		if not q or len(opts) < 2 or len(opts) > 12:
			frappe.throw(_("A poll needs a question and 2 to 12 options."))
		doc["poll"] = D({"q": q, "opts": opts, "multi": 1 if p.get("multi") else 0, "votes": {}})
	if vals.get("reply_to") and frappe.db.get_value("FiberTalk Message", vals["reply_to"], "room") == room:
		doc["reply_to"] = vals["reply_to"]
	ments = [u for u in (J(vals.get("mentions"), []) or []) if isinstance(u, str)]
	limit = 50
	if r.room_type == "Group" and s.get("allow_mention_all") and t == "Text" and ALL_RE.search(content):
		ments = [u for u in active_users(room) if u != me()]
		limit = 1000
	if ments:
		allowed = set(active_users(room))
		doc["mentions"] = D([u for u in ments if u in allowed][:limit])
	if r.disappearing in DISAPPEAR:
		doc["expires_at"] = add_to_date(now_datetime(), as_string=True, as_datetime=True, **DISAPPEAR[r.disappearing])
	m = frappe.get_doc(doc).insert(ignore_permissions=True)
	_after_send(room, m)
	return m


@frappe.whitelist()
def send_message(room, content=None, message_type="Text", client_id=None, **kw):
	check()
	if client_id:
		ex = frappe.db.get_value("FiberTalk Message", {"client_id": client_id, "sender": me(), "room": room})
		if ex:
			return msg_dict(frappe.db.get_value("FiberTalk Message", ex, MSG_FIELDS, as_dict=True))
	kw.pop("cmd", None)
	vals = dict(kw, content=content, message_type=message_type, client_id=client_id)
	m = _send(room, vals)
	return msg_dict(m.as_dict())


def _msg(id_, lock=False):
	m = frappe.db.get_value("FiberTalk Message", id_, MSG_FIELDS, as_dict=True, for_update=lock)
	if not m:
		frappe.throw(_("Message not found"), frappe.DoesNotExistError)
	my_row(m.room, active=False)
	return m


def _upd(m, users=None):
	m = frappe.db.get_value("FiberTalk Message", m if isinstance(m, str) else m.name, MSG_FIELDS, as_dict=True)
	data = msg_dict(m)
	data["starred"] = 0
	r = room_doc(m.room)
	if r.last_message_id == m.name:
		pv = preview(m)
		frappe.db.set_value("FiberTalk Room", m.room, "last_message", D(pv), update_modified=False)
	push(users or active_users(m.room), {"t": "upd", "room": m.room, "msg": data})
	return msg_dict(m)


@frappe.whitelist()
def edit_message(id, content):
	check()
	m = _msg(id)
	mins = settings()["edit_minutes"]
	if m.sender != me() or m.is_deleted or m.message_type in ("System", "Poll", "Document", "Voice"):
		frappe.throw(_("You can't edit this message."))
	if not mins or (now_datetime() - get_datetime(m.creation)).total_seconds() > mins * 60:
		frappe.throw(_("Messages can only be edited within {0} minutes.").format(mins))
	content = (content or "").strip()
	if not content and m.message_type == "Text":
		frappe.throw(_("Message is empty."))
	frappe.db.set_value("FiberTalk Message", id, {"content": content[:10000], "edited_at": now()}, update_modified=False)
	return _upd(id)


@frappe.whitelist()
def delete_message(id, scope="me"):
	check()
	m = _msg(id, lock=True)
	if scope == "everyone":
		admin = frappe.db.get_value("FiberTalk Room Member", {"parent": m.room, "user": me(), "left_at": ["is", "not set"]}, "member_role") == "Admin"
		if m.sender != me() and not (admin and frappe.db.get_value("FiberTalk Room", m.room, "room_type") == "Group"):
			frappe.throw(_("You can only delete your own messages for everyone."))
		mins = settings()["delete_minutes"]
		if m.sender == me() and mins and (now_datetime() - get_datetime(m.creation)).total_seconds() > mins * 60:
			frappe.throw(_("Messages can only be deleted for everyone within {0} minutes.").format(mins))
		if m.file_url:
			for f in frappe.get_all("File", filters={"file_url": m.file_url, "attached_to_doctype": "FiberTalk Room", "attached_to_name": m.room}, pluck="name"):
				frappe.delete_doc("File", f, ignore_permissions=True, force=True)
		frappe.db.set_value("FiberTalk Message", id, {"is_deleted": 1, "content": "", "file_url": None, "poll": None, "reactions": None, "ref_doctype": None, "ref_name": None}, update_modified=False)
		return _upd(id)
	hid = J(m.hidden_for, [])
	if me() not in hid:
		hid.append(me())
	frappe.db.set_value("FiberTalk Message", id, "hidden_for", D(hid), update_modified=False)
	push([me()], {"t": "hide", "room": m.room, "id": id})
	return {"ok": 1}


@frappe.whitelist()
def react(id, emoji=""):
	check()
	m = _msg(id, lock=True)
	my_row(m.room)
	if m.is_deleted or m.message_type == "System":
		frappe.throw(_("You can't react to this message."))
	emoji = (emoji or "")[:16]
	rx = J(m.reactions, {}) or {}
	had = None
	for e in list(rx):
		if me() in rx[e]:
			had = e
			rx[e] = [u for u in rx[e] if u != me()]
			if not rx[e]:
				del rx[e]
	if emoji and emoji != had:
		rx.setdefault(emoji, []).append(me())
	frappe.db.set_value("FiberTalk Message", id, "reactions", D(rx), update_modified=False)
	return _upd(id)


@frappe.whitelist()
def star(id, on=1):
	check()
	m = _msg(id, lock=True)
	st = [u for u in J(m.starred_by, []) if u != me()]
	if cint(on):
		st.append(me())
	frappe.db.set_value("FiberTalk Message", id, "starred_by", D(st), update_modified=False)
	return {"id": id, "starred": cint(on)}


@frappe.whitelist()
def pin_message(id, on=1):
	check()
	m = _msg(id)
	row = my_row(m.room)
	r = room_doc(m.room)
	if r.room_type == "Group" and cint(r.announcement) and row.member_role != "Admin":
		frappe.throw(_("Only group admins can pin messages here."), frappe.PermissionError)
	pins = [p for p in J(r.pinned_messages, []) if p != id]
	if cint(on):
		pins.insert(0, id)
		pins = pins[:3]
	frappe.db.set_value("FiberTalk Room", m.room, "pinned_messages", D(pins), update_modified=False)
	if cint(on):
		system(m.room, _("{0} pinned a message").format(_name(me())), quiet=True)
	push(active_users(m.room), {"t": "room", "room": m.room})
	return {"pinned": pins}


@frappe.whitelist()
def get_pinned(room):
	check()
	my_row(room, active=False)
	pins = J(room_doc(room).pinned_messages, [])
	if not pins:
		return []
	msgs = {x["id"]: x for x in fetch_msgs([["name", "in", pins], ["is_deleted", "=", 0]], limit=10)}
	return [msgs[p] for p in pins if p in msgs]


@frappe.whitelist()
def vote(id, options):
	check()
	m = _msg(id, lock=True)
	my_row(m.room)
	p = J(m.poll, {})
	if m.message_type != "Poll" or not p:
		frappe.throw(_("Not a poll"))
	opts = [cint(o) for o in (J(options, options) or []) if 0 <= cint(o) < len(p["opts"])]
	if not p.get("multi"):
		opts = opts[:1]
	votes = p.get("votes") or {}
	if opts:
		votes[me()] = sorted(set(opts))
	else:
		votes.pop(me(), None)
	p["votes"] = votes
	frappe.db.set_value("FiberTalk Message", id, "poll", D(p), update_modified=False)
	return _upd(id)


@frappe.whitelist()
def mark_played(id):
	check()
	m = _msg(id, lock=True)
	pl = J(m.played_by, [])
	if m.sender != me() and me() not in pl:
		pl.append(me())
		frappe.db.set_value("FiberTalk Message", id, "played_by", D(pl), update_modified=False)
		return _upd(id, [m.sender, me()])
	return {"ok": 1}


@frappe.whitelist()
def forward(ids, rooms):
	check()
	ids = J(ids, ids) or []
	rooms = J(rooms, rooms) or []
	if len(rooms) > 10:
		frappe.throw(_("You can forward to up to 10 chats at once."))
	src = []
	for i in ids[:30]:
		m = _msg(i)
		if m.is_deleted or m.message_type == "System":
			continue
		src.append(m)
	src.sort(key=lambda x: str(x.creation))
	sent = 0
	for room in rooms:
		my_row(room)
		for m in src:
			vals = {k: m.get(k) for k in ("content", "message_type", "file_name", "file_size", "mime", "duration", "width", "height", "waveform", "ref_doctype", "ref_name")}
			if m.message_type == "Poll":
				p = J(m.poll, {})
				vals["poll"] = {"q": p.get("q"), "opts": p.get("opts"), "multi": p.get("multi")}
			if m.file_url:
				if not _file_ok(room, m.file_url):
					frappe.get_doc({"doctype": "File", "file_url": m.file_url, "file_name": m.file_name, "attached_to_doctype": "FiberTalk Room", "attached_to_name": room, "is_private": 1}).insert(ignore_permissions=True)
				vals["file_url"] = m.file_url
			_send(room, vals, forwarded=1)
			sent += 1
	return {"sent": sent}


@frappe.whitelist()
def message_info(id):
	check()
	m = _msg(id)
	out = []
	users = uinfo(active_users(m.room))
	for mm in members_of(m.room):
		if mm.user == m.sender:
			continue
		u = users.get(mm.user, {})
		read = mm.last_read_at and str(mm.last_read_at) >= str(m.creation) and u.get("receipts", 1)
		dlv = mm.last_delivered_at and str(mm.last_delivered_at) >= str(m.creation)
		out.append(dict(u, read_at=ts(mm.last_read_at) if read else None, delivered_at=ts(mm.last_delivered_at) if (dlv or read) else None, played=1 if mm.user in J(m.played_by, []) else 0))
	return {"msg": msg_dict(m), "members": out}


# ---------- receipts, typing, presence ----------
def _deliver(rooms=None):
	user = me()
	t = now()
	f = {"user": user, "parenttype": "FiberTalk Room", "left_at": ["is", "not set"]}
	if rooms:
		f["parent"] = ["in", rooms]
	rows = frappe.get_all("FiberTalk Room Member", filters=f, fields=["name", "parent", "last_delivered_at"])
	if not rows:
		return []
	lastmap = dict(frappe.get_all("FiberTalk Room", filters={"name": ["in", [r.parent for r in rows]]}, fields=["name", "last_message_at"], as_list=True))
	done = []
	for r in rows:
		la = lastmap.get(r.parent)
		if la and (not r.last_delivered_at or str(r.last_delivered_at) < str(la)):
			set_row(r.name, last_delivered_at=t)
			done.append(r.parent)
	for room in done:
		push([u for u in active_users(room) if u != user], {"t": "rcpt", "room": room, "user": user, "delivered_at": t})
	return done


@frappe.whitelist()
def mark_delivered(rooms=None):
	check()
	return {"rooms": _deliver(J(rooms, rooms) if rooms else None)}


@frappe.whitelist()
def mark_read(room):
	check()
	row = my_row(room, active=False)
	t = now()
	set_row(row, last_read_at=t, last_delivered_at=t, mark_unread=0)
	rc = profile().send_read_receipts
	others = [u for u in active_users(room) if u != me()]
	push([me()], {"t": "rcpt", "room": room, "user": me(), "read_at": t, "delivered_at": t, "self": 1})
	push(others, {"t": "rcpt", "room": room, "user": me(), "read_at": t if rc else None, "delivered_at": t})
	return {"read_at": t}


@frappe.whitelist()
def typing(room, state="typing"):
	check()
	if state not in ("typing", "recording", ""):
		state = "typing"
	my_row(room)
	push([u for u in active_users(room) if u != me()], {"t": "typ", "room": room, "user": me(), "state": state})
	return {"ok": 1}


def _contacts_of(user):
	rooms = frappe.get_all("FiberTalk Room Member", filters={"user": user, "parenttype": "FiberTalk Room", "left_at": ["is", "not set"]}, pluck="parent")
	if not rooms:
		return []
	return list(set(frappe.get_all("FiberTalk Room Member", filters={"parent": ["in", rooms], "parenttype": "FiberTalk Room", "left_at": ["is", "not set"]}, pluck="user")) - {user})


@frappe.whitelist()
def heartbeat():
	if not has_access():
		return {"ok": 0}
	user = me()
	key = f"fsc_online:{user}"
	was = frappe.cache.get_value(key)
	frappe.cache.set_value(key, now(), expires_in_sec=75)
	frappe.db.set_value("FiberTalk Profile", user, "last_seen", now(), update_modified=False) if frappe.db.exists("FiberTalk Profile", user) else profile(user)
	if not was:
		push(_contacts_of(user), {"t": "pres", "user": user, "online": 1})
		_deliver()
	return {"ok": 1, "now": now()}


@frappe.whitelist()
def go_offline():
	if not has_access():
		return {"ok": 0}
	user = me()
	frappe.cache.delete_value(f"fsc_online:{user}")
	t = now()
	if frappe.db.exists("FiberTalk Profile", user):
		frappe.db.set_value("FiberTalk Profile", user, "last_seen", t, update_modified=False)
	show = frappe.db.get_value("FiberTalk Profile", user, "show_last_seen")
	push(_contacts_of(user), {"t": "pres", "user": user, "online": 0, "last_seen": t if cint(show) else None})
	return {"ok": 1}


@frappe.whitelist()
def presence(users):
	check()
	users = J(users, users) or []
	allowed = set(_contacts_of(me())) | {me()}
	info = uinfo([u for u in users if u in allowed][:300])
	return {u: {"online": d["online"], "last_seen": d["last_seen"], "about": d["about"], "status": d["status"], "cstatus": d.get("cstatus")} for u, d in info.items()}


# ---------- search, media, starred ----------
@frappe.whitelist()
def search(txt, room=None):
	check()
	txt = (txt or "").strip()
	if len(txt) < 2:
		return []
	rows = frappe.get_all("FiberTalk Room Member", filters={"user": me(), "parenttype": "FiberTalk Room", "hidden": 0}, fields=["parent", "cleared_at", "left_at"])
	if room:
		rows = [r for r in rows if r.parent == room]
	if not rows:
		return []
	win = {r.parent: (ts(r.cleared_at), ts(r.left_at)) for r in rows}
	q = txt.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
	f = [["room", "in", list(win)], ["is_deleted", "=", 0], ["message_type", "in", ["Text", "Image", "Video", "File", "Document", "Poll"]], ["hidden_for", "not like", has_user()], ["content", "like", f"%{q}%"]]
	out = []
	for m in fetch_msgs(f, "desc", 400):
		c, lft = win.get(m["room"], (None, None))
		if (c and m["at"] <= c) or (lft and m["at"] > lft):
			continue
		out.append(m)
		if len(out) >= 80:
			break
	return out


@frappe.whitelist()
def media(room, kind="media"):
	check()
	row = my_row(room, active=False)
	types = {"media": ["Image", "Video"], "docs": ["File", "Audio", "Document"], "links": ["Text"], "voice": ["Voice"]}.get(kind, ["Image", "Video"])
	f = [["room", "=", room], ["is_deleted", "=", 0], ["message_type", "in", types], ["hidden_for", "not like", has_user()]]
	if kind == "links":
		f.append(["content", "like", "%http%"])
	if row.cleared_at:
		f.append(["creation", ">", row.cleared_at])
	if row.left_at:
		f.append(["creation", "<=", row.left_at])
	return fetch_msgs(f, "desc", 200)


@frappe.whitelist()
def starred(room=None):
	check()
	rooms = frappe.get_all("FiberTalk Room Member", filters={"user": me(), "parenttype": "FiberTalk Room"}, pluck="parent")
	if room:
		rooms = [r for r in rooms if r == room]
	if not rooms:
		return []
	return fetch_msgs([["room", "in", rooms], ["starred_by", "like", has_user()], ["is_deleted", "=", 0]], "desc", 200)


# ---------- profile ----------
STATUSES = ("Available", "Busy", "Away", "In a meeting", "On leave")
THEME_KEYS = ("", "neutral", "pearl", "snow", "sand", "mint", "lavender", "sky", "graphite", "midnight", "ocean", "auto")
SIZE_KEYS = ("", "xs", "s", "m", "l", "xl")
FONT_KEYS = ("", "Inter", "Plus Jakarta Sans", "Manrope", "DM Sans", "Poppins", "Nunito", "Roboto", "Outfit")
BUBBLE_KEYS = ("", "modern", "solid", "soft", "classic")
PREF_KEYS = ("tone", "volume", "quiet_on", "quiet_from", "quiet_to", "hide_preview", "clock24", "sort", "spell", "rail_labels", "notify_mentions_only", "last_light", "last_dark",
	"win_mode", "list_previews", "list_avatars", "hide_tabs", "launch_hide_phone", "launch_effect")


@frappe.whitelist()
def mark_all_read():
	check()
	un, _m = unread_maps(me())
	rooms = [k for k, v in un.items() if v]
	for r in rooms:
		mark_read(r)
	frappe.db.set_value("FiberTalk Room Member", {"user": me(), "parenttype": "FiberTalk Room", "mark_unread": 1}, "mark_unread", 0, update_modified=False)
	return {"ok": 1, "rooms": len(rooms)}


@frappe.whitelist()
def save_profile(**kw):
	check()
	profile()
	vals = {}
	if "about" in kw:
		vals["about"] = (kw.get("about") or "").strip()[:140] or _("Available")
	for k in ("show_last_seen", "send_read_receipts", "enter_to_send", "sound", "desktop_notify"):
		if k in kw:
			vals[k] = cint(kw[k])
	if "wallpaper" in kw:
		vals["wallpaper"] = (kw.get("wallpaper") or "aurora")[:40]
	for k, opts in (("status", STATUSES), ("theme", THEME_KEYS), ("density", ("", "Comfortable", "Compact")), ("font_size", SIZE_KEYS), ("font_family", FONT_KEYS), ("bubble", BUBBLE_KEYS)):
		if k in kw and (kw.get(k) or "") in opts:
			vals[k] = kw.get(k) or ""
	if "cstatus" in kw:
		if not settings().get("allow_custom_status"):
			frappe.throw(_("Custom status is turned off."))
		c = J(kw.get("cstatus"), {}) or {}
		vals["status_emoji"] = str(c.get("emoji") or "")[:16]
		vals["status_text"] = str(c.get("text") or "").strip()[:80]
		mins = cint(c.get("minutes"))
		vals["status_until"] = add_to_date(now_datetime(), minutes=mins, as_string=True, as_datetime=True) if mins > 0 else None
		if not vals["status_emoji"] and not vals["status_text"]:
			vals["status_until"] = None
	if "prefs" in kw:
		cur = J(frappe.db.get_value("FiberTalk Profile", me(), "prefs"), {}) or {}
		new = J(kw.get("prefs"), {}) or {}
		for k, v in new.items():
			if k in PREF_KEYS and isinstance(v, (str, int, float, bool, type(None))):
				cur[k] = v if not isinstance(v, str) else v[:40]
		vals["prefs"] = D(cur)
	if "snippets" in kw:
		sn = J(kw.get("snippets"), []) or []
		vals["snippets"] = D([{"k": str(x.get("k") or "")[:30].strip().lower().replace(" ", "-"), "t": str(x.get("t") or "")[:1000]} for x in sn[:50] if isinstance(x, dict) and x.get("t")])
	if vals:
		frappe.db.set_value("FiberTalk Profile", me(), vals, update_modified=False)
		if "status" in vals or "status_text" in vals:
			u = uinfo([me()]).get(me(), {})
			push(_contacts_of(me()) + [me()], {"t": "pres", "user": me(), "online": 1, "status": u.get("status"), "cstatus": u.get("cstatus")})
	return dict(uinfo([me()]).get(me(), {}), **profile())


@frappe.whitelist()
def block(user, on=1):
	check()
	p = profile()
	b = [u for u in p.blocked if u != user]
	if cint(on):
		b.append(user)
	frappe.db.set_value("FiberTalk Profile", me(), "blocked", D(b), update_modified=False)
	key = "::".join(sorted([me(), user]))
	room = frappe.db.get_value("FiberTalk Room", {"direct_key": key})
	if room:
		push(active_users(room), {"t": "room", "room": room})
	return {"blocked": b}


# ---------- files ----------
@frappe.whitelist()
def upload(room, kind="file"):
	check()
	my_row(room)
	s = settings()
	if kind == "voice" and not s["allow_voice"]:
		frappe.throw(_("Voice notes are turned off."))
	if kind != "voice" and not s["allow_attachments"]:
		frappe.throw(_("Attachments are turned off."))
	f = frappe.request.files.get("file") if frappe.request and frappe.request.files else None
	if not f:
		frappe.throw(_("No file received."))
	content = f.stream.read()
	if len(content) > s["max_file_mb"] * 1024 * 1024:
		frappe.throw(_("Files can be up to {0} MB.").format(s["max_file_mb"]))
	fname = os.path.basename(f.filename or "file")[:140] or "file"
	ext = fname.rsplit(".", 1)[-1].lower() if "." in fname else ""
	if ext in s["blocked_extensions"]:
		frappe.throw(_("This file type is not allowed."))
	fd = frappe.get_doc({"doctype": "File", "file_name": fname, "content": content, "is_private": 1, "attached_to_doctype": "FiberTalk Room", "attached_to_name": room})
	fd.flags.ignore_permissions = True
	fd.save(ignore_permissions=True)
	mime = f.mimetype or mimetypes.guess_type(fname)[0] or "application/octet-stream"
	return {"file_url": fd.file_url, "file_name": fname, "file_size": len(content), "mime": mime}


# ---------- documents ----------
@frappe.whitelist()
def doc_card(doctype, name):
	check()
	if not doctype or not name or not frappe.db.exists("DocType", doctype) or not frappe.db.exists(doctype, name) or not frappe.has_permission(doctype, "read", name):
		return {"allowed": 0}
	meta = frappe.get_meta(doctype)
	fields = [f for f in ("status", "workflow_state", "grand_total", "currency", "customer", "supplier", "transaction_date", "posting_date", "docstatus") if meta.has_field(f) or f == "docstatus"]
	if meta.title_field:
		fields.append(meta.title_field)
	v = frappe.db.get_value(doctype, name, fields, as_dict=True) or {}
	return {"allowed": 1, "title": (v.get(meta.title_field) if meta.title_field else None) or name, "values": {k: (str(x) if x is not None else None) for k, x in v.items()}}


# ---------- jobs ----------
def _hard_delete(names):
	for n in names:
		m = frappe.db.get_value("FiberTalk Message", n, ["room", "file_url"], as_dict=True)
		if m and m.file_url and not frappe.db.count("FiberTalk Message", {"file_url": m.file_url, "name": ["!=", n]}):
			for f in frappe.get_all("File", filters={"file_url": m.file_url, "attached_to_doctype": "FiberTalk Room"}, pluck="name"):
				frappe.delete_doc("File", f, ignore_permissions=True, force=True)
		frappe.db.delete("FiberTalk Message", {"name": n})


def purge_expired():
	names = frappe.get_all("FiberTalk Message", filters=[["expires_at", "is", "set"], ["expires_at", "<", now()]], pluck="name", limit=5000)
	_hard_delete(names)
	frappe.db.commit()


def purge_retention():
	days = cint(frappe.db.get_single_value("FiberTalk Settings", "retention_days"))
	if days <= 0:
		return
	names = frappe.get_all("FiberTalk Message", filters={"creation": ["<", add_to_date(now_datetime(), days=-days, as_string=True, as_datetime=True)]}, pluck="name", limit=20000)
	_hard_delete(names)
	frappe.db.commit()


# ---------- scheduled messages & reminders ----------
def _future(send_at):
	dt_ = get_datetime(send_at)
	if dt_ <= now_datetime():
		frappe.throw(_("Pick a time in the future."))
	if dt_ > add_to_date(now_datetime(), days=366):
		frappe.throw(_("You can schedule up to one year ahead."))
	return dt_


@frappe.whitelist()
def schedule_message(room, content, send_at, reply_to=None):
	check()
	if not settings()["allow_scheduled"]:
		frappe.throw(_("Scheduled messages are turned off."))
	my_row(room)
	content = (content or "").strip()
	if not content:
		frappe.throw(_("Message is empty."))
	d = frappe.get_doc({"doctype": "FiberTalk Scheduled", "kind": "Message", "room": room, "user": me(), "send_at": _future(send_at), "content": content[:10000], "reply_to": reply_to, "status": "Scheduled"}).insert(ignore_permissions=True)
	return _sched_dict(d)


@frappe.whitelist()
def remind(id, send_at, note=None):
	check()
	if not settings()["allow_reminders"]:
		frappe.throw(_("Reminders are turned off."))
	m = _msg(id)
	d = frappe.get_doc({"doctype": "FiberTalk Scheduled", "kind": "Reminder", "room": m.room, "user": me(), "send_at": _future(send_at), "content": (note or "").strip()[:500], "message": id, "status": "Scheduled"}).insert(ignore_permissions=True)
	return _sched_dict(d)


def _sched_dict(d):
	from frappe.model.document import Document

	d = frappe._dict(d.as_dict() if isinstance(d, Document) else d)
	preview_txt = d.content
	if d.kind == "Reminder" and d.message:
		preview_txt = frappe.db.get_value("FiberTalk Message", d.message, "content") or preview_txt
	return {"name": d.name, "kind": d.kind, "room": d.room, "send_at": ts(d.send_at), "status": d.status, "content": d.content, "message": d.message, "preview": (preview_txt or "")[:200]}


@frappe.whitelist()
def list_scheduled(room=None):
	check()
	f = {"user": me(), "status": "Scheduled"}
	if room:
		f["room"] = room
	return [_sched_dict(d) for d in frappe.get_all("FiberTalk Scheduled", filters=f, fields=["name", "kind", "room", "send_at", "status", "content", "message"], order_by="send_at asc", limit=200)]


@frappe.whitelist()
def cancel_scheduled(name):
	check()
	if frappe.db.get_value("FiberTalk Scheduled", name, "user") != me():
		frappe.throw(_("Not allowed"), frappe.PermissionError)
	frappe.db.set_value("FiberTalk Scheduled", name, "status", "Cancelled", update_modified=False)
	return {"ok": 1}


@frappe.whitelist()
def send_scheduled_now(name):
	check()
	d = frappe.get_doc("FiberTalk Scheduled", name)
	if d.user != me() or d.status != "Scheduled":
		frappe.throw(_("Not allowed"), frappe.PermissionError)
	_fire(d)
	return {"ok": 1}


def _fire(d):
	if d.kind == "Message":
		m = _send(d.room, {"message_type": "Text", "content": d.content, "reply_to": d.reply_to, "client_id": "sch-" + d.name})
		d.db_set({"status": "Sent", "message": m.name}, update_modified=False)
	else:
		room = room_doc(d.room)
		msg = frappe.db.get_value("FiberTalk Message", d.message, ["content", "sender", "message_type", "file_name"], as_dict=True) if d.message else None
		title = room.room_name or _name(next((u for u in active_users(d.room) if u != d.user), d.user))
		text = (msg.content or msg.file_name or _(msg.message_type)) if msg else ""
		push([d.user], {"t": "rem", "room": d.room, "id": d.message, "note": d.content, "text": (text or "")[:200], "title": title})
		try:
			frappe.get_doc({"doctype": "Notification Log", "for_user": d.user, "type": "Alert", "subject": _("Chat reminder: {0}").format(frappe.utils.escape_html((d.content or text or "")[:120])), "email_content": frappe.utils.escape_html(text or ""), "document_type": "FiberTalk Room", "document_name": d.room}).insert(ignore_permissions=True)
		except Exception:
			frappe.log_error(title="FiberTalk reminder")
		d.db_set("status", "Sent", update_modified=False)


def process_scheduled():
	due = frappe.get_all("FiberTalk Scheduled", filters=[["status", "=", "Scheduled"], ["send_at", "is", "set"], ["send_at", "<=", now()]], fields=["name"], order_by="send_at asc", limit=200)
	for row in due:
		d = frappe.get_doc("FiberTalk Scheduled", row.name)
		user = frappe.session.user
		try:
			if not has_access(d.user):
				raise frappe.PermissionError(_("The sender no longer has chat access."))
			frappe.set_user(d.user)
			_fire(d)
			frappe.db.commit()
		except Exception as e:
			frappe.db.rollback()
			frappe.db.set_value("FiberTalk Scheduled", d.name, {"status": "Failed", "error": str(e)[:500]}, update_modified=False)
			frappe.db.commit()
		finally:
			frappe.set_user(user)


# ---------- tasks, export, broadcast, insights ----------
@frappe.whitelist()
def create_task(id, assign_to, date=None, note=None):
	check()
	if not settings()["allow_tasks"]:
		frappe.throw(_("Tasks are turned off."))
	m = _msg(id)
	if assign_to not in active_users(m.room) and assign_to != me():
		frappe.throw(_("You can only assign to members of this chat."))
	text = m.content or m.file_name or (J(m.poll, {}) or {}).get("q") or _(m.message_type)
	desc = (note.strip() + "\n\n" if note and note.strip() else "") + _("From chat — {0}: {1}").format(_name(m.sender), text)
	todo = frappe.get_doc({"doctype": "ToDo", "allocated_to": assign_to, "description": frappe.utils.escape_html(desc).replace("\n", "<br>"), "date": date or None, "reference_type": "FiberTalk Room", "reference_name": m.room, "assigned_by": me(), "priority": "Medium", "status": "Open"}).insert(ignore_permissions=True)
	system(m.room, _("{0} created a task for {1}").format(_name(me()), _name(assign_to)))
	return {"todo": todo.name}


@frappe.whitelist()
def export_chat(room):
	check()
	if not settings()["allow_export"]:
		frappe.throw(_("Export is turned off."))
	row = my_row(room, active=False)
	r = room_doc(room)
	f = [["room", "=", room], ["hidden_for", "not like", has_user()]]
	if row.cleared_at:
		f.append(["creation", ">", row.cleared_at])
	if row.left_at:
		f.append(["creation", "<=", row.left_at])
	rows = frappe.get_all("FiberTalk Message", filters=f, fields=MSG_FIELDS, order_by="creation asc", limit=20000)
	names = {}
	def nm(u):
		if u not in names:
			names[u] = _name(u)
		return names[u]
	title = r.room_name or ", ".join(nm(u) for u in active_users(room))
	out = [_("Chat export: {0}").format(title), _("Exported by {0} on {1}").format(nm(me()), now()[:16]), ""]
	for m in rows:
		t = str(m.creation)[:16]
		if m.message_type == "System":
			out.append(f"[{t}] — {m.content}")
			continue
		body = _("This message was deleted") if m.is_deleted else (m.content or "")
		if not m.is_deleted:
			if m.file_name:
				body = (f"<{_(m.message_type)}: {m.file_name}> " + body).strip()
			if m.message_type == "Document":
				body = (f"<{m.ref_doctype} {m.ref_name}> " + body).strip()
			if m.message_type == "Poll":
				p = J(m.poll, {})
				body = _("Poll") + f": {p.get('q')} — " + " / ".join(p.get("opts") or [])
		out.append(f"[{t}] {nm(m.sender)}: {body}")
	return {"filename": (frappe.scrub(title) or "chat")[:60] + ".txt", "text": "\n".join(out)}


@frappe.whitelist()
def broadcast(users, content):
	check()
	if not settings()["allow_broadcast"]:
		frappe.throw(_("Broadcast is turned off."))
	users = _clean_users(users)[:256]
	content = (content or "").strip()
	if not users or not content:
		frappe.throw(_("Pick recipients and write a message."))
	sent = 0
	for u in users:
		if blocked_between(me(), u):
			continue
		room = open_direct(u)["name"]
		_send(room, {"message_type": "Text", "content": content})
		sent += 1
	return {"sent": sent}


@frappe.whitelist()
def insights(days=14):
	check()
	if "System Manager" not in frappe.get_roles():
		frappe.throw(_("Only System Managers can see chat insights."), frappe.PermissionError)
	days = min(max(cint(days) or 14, 7), 90)
	since = add_to_date(now_datetime(), days=-days, as_string=True, as_datetime=True)
	today = frappe.utils.today()
	per_day = frappe.db.sql("""select date(creation) d, count(*) n from `tabFiberTalk Message` where creation >= %s and message_type != 'System' group by date(creation) order by d""", since, as_dict=True)
	by_type = frappe.db.sql("""select message_type t, count(*) n from `tabFiberTalk Message` where creation >= %s and message_type != 'System' group by message_type order by n desc""", since, as_dict=True)
	top = frappe.db.sql("""select m.room, count(*) n from `tabFiberTalk Message` m where m.creation >= %s and m.message_type != 'System' group by m.room order by n desc limit 6""", since, as_dict=True)
	senders = frappe.db.sql("""select sender u, count(*) n from `tabFiberTalk Message` where creation >= %s and message_type != 'System' group by sender order by n desc limit 6""", since, as_dict=True)
	storage = frappe.db.sql("""select coalesce(sum(file_size),0) from `tabFile` where attached_to_doctype = 'FiberTalk Room'""")[0][0]
	rooms = {r.name: r for r in frappe.get_all("FiberTalk Room", filters={"name": ["in", [t.room for t in top] or [""]]}, fields=["name", "room_type", "room_name", "direct_key"])}
	def title(r):
		x = rooms.get(r)
		if not x:
			return r
		if x.room_type == "Group":
			return x.room_name
		return " ↔ ".join(_name(u) for u in (x.direct_key or "").split("::") if u)
	return {
		"days": days,
		"cards": {
			"today": frappe.db.count("FiberTalk Message", {"creation": [">=", today], "message_type": ["!=", "System"]}),
			"period": sum(cint(r.n) for r in per_day),
			"active": frappe.db.sql("""select count(distinct sender) from `tabFiberTalk Message` where creation >= %s and message_type != 'System'""", since)[0][0],
			"users": len(accessible_users()),
			"groups": frappe.db.count("FiberTalk Room", {"room_type": "Group"}),
			"voice": frappe.db.count("FiberTalk Message", {"creation": [">=", since], "message_type": "Voice"}),
			"files": frappe.db.count("File", {"attached_to_doctype": "FiberTalk Room"}),
			"storage": cint(storage),
			"scheduled": frappe.db.count("FiberTalk Scheduled", {"status": "Scheduled"}),
		},
		"per_day": [{"d": str(r.d), "n": cint(r.n)} for r in per_day],
		"by_type": [{"t": r.t, "n": cint(r.n)} for r in by_type],
		"top_chats": [{"room": r.room, "title": title(r.room), "n": cint(r.n)} for r in top],
		"top_senders": [{"user": r.u, "name": _name(r.u), "n": cint(r.n)} for r in senders],
	}


# ================= v4: public channels =================
def _add_member(room, user, history=True):
	"""Add one person to a group (or bring them back). history: they see earlier messages."""
	cur = {m.user: m for m in members_of(room, active=False)}
	if user in cur and not cur[user].left_at:
		return False
	if len([u for u, m in cur.items() if not m.left_at]) + 1 > settings()["max_group_members"]:
		frappe.throw(_("A group can have at most {0} members.").format(settings()["max_group_members"]))
	t = now()
	if user in cur:
		set_row(cur[user], left_at=None, hidden=0, joined_at=t, member_role="Member", cleared_at=None if history else t)
	else:
		doc = frappe.get_doc("FiberTalk Room", room)
		doc.append("members", {"user": user, "member_role": "Member", "joined_at": t, "cleared_at": None if history else t})
		doc.save(ignore_permissions=True)
	return True


def _need_feature(key, label):
	if not settings().get(key):
		frappe.throw(_("{0} are turned off in FiberTalk Settings.").format(label), frappe.PermissionError)


@frappe.whitelist()
def list_channels(q=None):
	check()
	_need_feature("allow_channels", _("Public channels"))
	user = me()
	f = {"room_type": "Group", "is_channel": 1}
	if q:
		f["room_name"] = ["like", f"%{q.strip()[:60]}%"]
	rows = frappe.get_all("FiberTalk Room", filters=f, fields=["name", "room_name", "description", "image", "last_message_at", "creation"], order_by="last_message_at desc", limit=200)
	if not rows:
		return []
	names = [r.name for r in rows]
	counts = {r.parent: r.n for r in frappe.db.sql("""select parent, count(*) n from `tabFiberTalk Room Member`
		where parenttype = 'FiberTalk Room' and left_at is null and parent in %(r)s group by parent""", {"r": names}, as_dict=True)}
	mine = set(frappe.get_all("FiberTalk Room Member", filters={"parent": ["in", names], "parenttype": "FiberTalk Room", "user": user, "left_at": ["is", "not set"]}, pluck="parent"))
	return [{"name": r.name, "title": r.room_name, "description": r.description, "image": r.image, "members": counts.get(r.name, 0),
		"joined": 1 if r.name in mine else 0, "last_at": ts(r.last_message_at) or ts(r.creation)} for r in rows]


@frappe.whitelist()
def join_channel(room):
	check()
	_need_feature("allow_channels", _("Public channels"))
	r = room_doc(room)
	if r.room_type != "Group" or not cint(r.is_channel):
		frappe.throw(_("This group is not a public channel."), frappe.PermissionError)
	if _add_member(room, me(), history=True):
		system(room, _("{0} joined the channel").format(_name(me())), quiet=True)
		push(active_users(room), {"t": "room", "room": room})
	return get_room(room)


@frappe.whitelist()
def set_channel(room, is_channel):
	check()
	_need_feature("allow_channels", _("Public channels"))
	_need_admin(room)
	r = room_doc(room)
	if r.room_type != "Group" or r.reference_doctype:
		frappe.throw(_("Only ordinary groups can be public channels."))
	val = cint(is_channel)
	if val != cint(r.is_channel):
		frappe.db.set_value("FiberTalk Room", room, "is_channel", val, update_modified=False)
		system(room, _("{0} made this group a public channel").format(_name(me())) if val else _("{0} made this group private").format(_name(me())))
		push(active_users(room), {"t": "room", "room": room})
	return get_room(room)


# ================= v4: document discussions =================
def _doc_check(doctype, name):
	_need_feature("allow_doc_chat", _("Document discussions"))
	if not doctype or not name or not frappe.db.exists("DocType", doctype) or frappe.get_meta(doctype).issingle \
			or frappe.get_meta(doctype).istable or not frappe.db.exists(doctype, name):
		frappe.throw(_("Document not found"), frappe.DoesNotExistError)
	if doctype.startswith("FiberTalk "):
		frappe.throw(_("FiberTalk records cannot have discussions."))
	if not frappe.has_permission(doctype, "read", name):
		frappe.throw(_("You cannot open this document."), frappe.PermissionError)


def _doc_room_name(doctype, name):
	return frappe.db.get_value("FiberTalk Room", {"reference_doctype": doctype, "reference_name": name, "room_type": "Group"}, "name")


def _doc_title(doctype, name):
	meta = frappe.get_meta(doctype)
	title = name
	if meta.title_field and meta.title_field != "name":
		title = frappe.db.get_value(doctype, name, meta.title_field) or name
	label = _(doctype)
	return (f"{label} · {name}" if title == name else f"{label} · {name} · {title}")[:100]


def _doc_people(doctype, name, mode):
	if mode == "Only the person who starts it":
		return []
	d = frappe.db.get_value(doctype, name, ["owner", "_assign"], as_dict=True) or {}
	people = [d.get("owner")]
	if mode == "Owner and assigned users":
		people += J(d.get("_assign"), [])
	from fibersoft_chat.access import has_access
	out = []
	for u in people:
		if u and u not in out and u != me() and u not in ("Administrator", "Guest") and has_access(u) \
				and frappe.has_permission(doctype, "read", name, user=u):
			out.append(u)
	return out


@frappe.whitelist()
def doc_room_info(doctype, name):
	"""For the form's Discuss button: is there a discussion, how many messages, how many unread for me."""
	if not has_access() or not settings().get("allow_doc_chat"):
		return {"enabled": 0}
	room = _doc_room_name(doctype, name)
	if not room:
		return {"enabled": 1, "room": None, "count": 0, "unread": 0}
	count = frappe.db.count("FiberTalk Message", {"room": room, "message_type": ["!=", "System"], "is_deleted": 0})
	unread = 0
	if frappe.db.exists("FiberTalk Room Member", {"parent": room, "parenttype": "FiberTalk Room", "user": me(), "left_at": ["is", "not set"]}):
		unread = unread_maps(me(), [room])[0].get(room, 0)
	return {"enabled": 1, "room": room, "count": count, "unread": unread}


@frappe.whitelist()
def doc_room(doctype, name):
	"""Open (and if needed start) the discussion linked to a document. Anyone who can read the document may join."""
	check()
	_doc_check(doctype, name)
	room = _doc_room_name(doctype, name)
	if not room:
		people = _doc_people(doctype, name, settings().get("doc_chat_members"))
		t = now()
		doc = frappe.get_doc({"doctype": "FiberTalk Room", "room_type": "Group", "room_name": _doc_title(doctype, name),
			"description": _("Discussion about {0} {1}").format(_(doctype), name), "created_by": me(), "disappearing": "Off",
			"last_message_at": t, "reference_doctype": doctype, "reference_name": name,
			"members": [{"user": me(), "member_role": "Admin", "joined_at": t, "last_read_at": t}] + [{"user": u, "member_role": "Member", "joined_at": t} for u in people]})
		doc.insert(ignore_permissions=True)
		system(doc.name, _("{0} started a discussion about {1} {2}").format(_name(me()), _(doctype), name))
		push([me()] + people, {"t": "newroom", "room": doc.name})
		return get_room(doc.name)
	if _add_member(room, me(), history=True):
		system(room, _("{0} joined the discussion").format(_name(me())), quiet=True)
		push(active_users(room), {"t": "room", "room": room})
		push([me()], {"t": "newroom", "room": room})
	return get_room(room)
