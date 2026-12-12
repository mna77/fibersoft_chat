"""Who may use FiberTalk, and record-level permissions for rooms and messages."""
import frappe

CACHE = "fsc_access"
ACCENTS = {"Neutral Ink": "#171717", "Fibersoft Navy": "#1e2a44", "Royal Indigo": "#4f46e5", "Emerald": "#059669", "Ocean": "#0369a1", "Rose": "#e11d48", "Graphite": "#374151", "Custom": None}
THEMES = {"Neutral (v16)": "neutral", "Pearl": "pearl", "Snow": "snow", "Sand": "sand", "Mint": "mint", "Lavender": "lavender", "Sky": "sky", "Graphite (dark)": "graphite", "Midnight (dark)": "midnight", "Deep Ocean (dark)": "ocean", "Match system": "auto", "Light": "pearl", "Dark": "graphite"}
SIZES = {"Extra small": "xs", "Small": "s", "Medium": "m", "Large": "l", "Extra large": "xl"}
FEATURES = ("allow_mention_all", "allow_custom_status", "allow_voice", "allow_attachments", "allow_documents", "allow_polls", "allow_disappearing", "allow_scheduled", "allow_reminders", "allow_tasks", "allow_export", "allow_broadcast", "allow_channels", "allow_doc_chat", "launch", "window", "layout", "edit_minutes", "delete_minutes", "max_file_mb", "max_group_members", "blocked_extensions", "brand")


def _on(d, field, default=1):
	"""A Check value, with the default for sites that have not saved the field yet."""
	v = d.get(field)
	return int(v) if v is not None else default


def settings():
	s = frappe.cache.get_value("fsc_settings")
	if s is None:
		d = frappe.get_cached_doc("FiberTalk Settings")
		s = {
			"enabled": int(d.enabled or 0),
			"mode": d.access_mode or "Everyone",
			"allowed_roles": [r.role for r in d.allowed_roles],
			"hidden_roles": [r.role for r in d.hidden_roles],
			"allowed_users": [r.user for r in d.allowed_users],
			"blocked_users": [r.user for r in d.blocked_users],
			"group_roles": [r.role for r in d.group_creator_roles],
			"allow_voice": int(d.allow_voice or 0),
			"allow_attachments": int(d.allow_attachments or 0),
			"allow_documents": int(d.allow_documents or 0),
			"allow_polls": int(d.allow_polls or 0),
			"allow_disappearing": int(d.allow_disappearing or 0),
			"edit_minutes": int(d.edit_minutes or 0),
			"delete_minutes": int(d.delete_minutes or 0),
			"max_file_mb": int(d.max_file_mb or 25),
			"max_group_members": int(d.max_group_members or 256),
			"blocked_extensions": [x.strip().lower().lstrip(".") for x in (d.blocked_extensions or "").split() if x.strip()],
			"allow_scheduled": int(d.get("allow_scheduled") if d.get("allow_scheduled") is not None else 1),
			"allow_reminders": int(d.get("allow_reminders") if d.get("allow_reminders") is not None else 1),
			"allow_tasks": int(d.get("allow_tasks") if d.get("allow_tasks") is not None else 1),
			"allow_export": int(d.get("allow_export") if d.get("allow_export") is not None else 1),
			"allow_broadcast": int(d.get("allow_broadcast") if d.get("allow_broadcast") is not None else 1),
			"allow_mention_all": int(d.get("allow_mention_all") if d.get("allow_mention_all") is not None else 1),
			"allow_custom_status": int(d.get("allow_custom_status") if d.get("allow_custom_status") is not None else 1),
			"hide_admin": int(d.get("hide_administrator") if d.get("hide_administrator") is not None else 1),
			"allow_channels": int(d.get("allow_channels") if d.get("allow_channels") is not None else 1),
			"allow_doc_chat": int(d.get("allow_doc_chat") if d.get("allow_doc_chat") is not None else 1),
			"doc_chat_members": d.get("doc_chat_members") or "Owner and assigned users",
			"launch": {
				"position": d.get("fab_position") or "Bottom Right",
				"size": d.get("fab_size") or "Medium",
				"style": d.get("fab_style") or "Circle",
				"x": int(d.get("fab_offset_x") if d.get("fab_offset_x") is not None else 22),
				"y": int(d.get("fab_offset_y") if d.get("fab_offset_y") is not None else 22),
				"avoid": int(d.get("avoid_overlap") if d.get("avoid_overlap") is not None else 1),
				"mobile": int(d.get("show_on_mobile") if d.get("show_on_mobile") is not None else 1),
				"bp": int(d.get("mobile_breakpoint") or 768),
				"hide_on": [x.strip() for x in (d.get("hide_on_routes") or "").replace(",", "\n").split("\n") if x.strip()],
				"drag": _on(d, "allow_drag_launcher"),
				"effect": (d.get("launcher_effect") or "Pulse").lower(),
				"badge": _on(d, "show_launcher_badge"),
				"fade": _on(d, "fade_idle_launcher", 0),
				"scroll_hide": _on(d, "hide_launcher_on_scroll", 0),
				"user_hide": _on(d, "user_can_hide_launcher"),
			},
			"window": {
				"mode": d.get("window_mode") or "Floating window",
				"mobile": d.get("mobile_open") or "Full-screen window",
				"move": _on(d, "allow_move_window"),
				"resize": _on(d, "allow_resize_window"),
				"user": _on(d, "allow_user_window"),
				"last": _on(d, "reopen_last_chat"),
				"outside": _on(d, "close_on_outside", 0),
				"esc": _on(d, "close_on_esc"),
				"shortcut": d.get("open_shortcut") or "Ctrl + Alt + C",
			},
			"layout": {
				"density": d.get("default_density") or "Comfortable",
				"labels": _on(d, "default_rail_labels"),
				"previews": _on(d, "show_previews"),
				"avatars": _on(d, "show_list_avatars"),
				"dots": _on(d, "show_online_dots"),
				"typing": _on(d, "show_typing"),
				"tabs": {k: _on(d, f"show_{k}_tab") for k in ("mentions", "starred", "scheduled", "archived", "insights")},
				"user_menu": _on(d, "allow_user_menu"),
			},
			"hidden_users": [r.user for r in (d.get("hidden_users") or [])],
			"brand": {
				"title": d.get("app_title") or "FiberTalk",
				"logo": d.get("brand_logo") or "/assets/fibersoft_chat/images/fibersoft-erp.png",
				"accent": ACCENTS.get(d.get("accent") or "Neutral Ink") or d.get("accent_custom") or "#171717",
				"launcher": d.get("launcher") or "Automatic",
				"theme": THEMES.get(d.get("default_theme") or "Neutral (v16)", "neutral"),
				"font": d.get("default_font") or "Inter",
				"font_size": SIZES.get(d.get("default_font_size") or "Medium", "m"),
				"bubble": (d.get("default_bubble") or "Modern").lower(),
				"icon": "chat" if d.get("launcher_icon") == "Chat icon" else "logo",
				"size": d.get("window_size") or "Large",
			},
		}
		frappe.cache.set_value("fsc_settings", s)
	return s


def _decide(user, roles, s, user_type="System User", enabled=1):
	if not s["enabled"] or not enabled or user in ("Guest", None):
		return False
	if user == "Administrator":
		return True
	if user_type != "System User":
		return False
	if user in s["blocked_users"]:
		return False
	if user in s["allowed_users"]:
		return True
	if set(roles) & set(s["hidden_roles"]):
		return False
	if s["mode"] == "Selected roles only":
		return bool(set(roles) & set(s["allowed_roles"]))
	return True


def has_access(user=None):
	user = user or frappe.session.user
	v = frappe.cache.hget(CACHE, user)
	if v is None:
		info = frappe.db.get_value("User", user, ["user_type", "enabled"], as_dict=True) or {}
		v = 1 if _decide(user, frappe.get_roles(user), settings(), info.get("user_type"), info.get("enabled")) else 0
		frappe.cache.hset(CACHE, user, v)
	return bool(int(v))


def check():
	if not has_access():
		frappe.throw(frappe._("Chat is not enabled for your account."), frappe.PermissionError)


def accessible_users():
	"""All users who may chat, in one pass (no per-user queries)."""
	s = settings()
	if not s["enabled"]:
		return []
	users = frappe.get_all("User", filters={"enabled": 1, "user_type": "System User", "name": ["not in", ["Guest"]]}, pluck="name")
	roles = {}
	for r in frappe.get_all("Has Role", filters={"parenttype": "User", "parent": ["in", users or [""]]}, fields=["parent", "role"]):
		roles.setdefault(r.parent, []).append(r.role)
	return [u for u in users if _decide(u, roles.get(u, []), s)]


def hidden_users():
	"""Users kept out of the directory (contacts, search, pickers, mentions)."""
	s = settings()
	h = set(s.get("hidden_users") or [])
	if s.get("hide_admin"):
		h.add("Administrator")
	return h


def directory_users(viewer=None):
	"""Users the viewer may find and start chats with."""
	viewer = viewer or frappe.session.user
	h = hidden_users()
	return [u for u in accessible_users() if u != viewer and u not in h]


def can_create_group(user=None):
	user = user or frappe.session.user
	s = settings()
	if user == "Administrator" or not s["group_roles"]:
		return True
	return bool(set(frappe.get_roles(user)) & set(s["group_roles"]))


def clear_cache(doc=None, method=None):
	frappe.cache.delete_value(CACHE)
	frappe.cache.delete_value("fsc_settings")


def boot(bootinfo):
	if frappe.session.user == "Guest" or not has_access():
		return
	s = settings()
	bootinfo.fsc = {
		"enabled": 1,
		"can_group": 1 if can_create_group() else 0,
		"settings": {k: s[k] for k in FEATURES},
		"desk": desk_prefix(),
		"v": __import__("fibersoft_chat").__version__,
		# the user's own window & launcher choices, needed before the chat itself has loaded
		"uprefs": _uprefs(),
	}


def _uprefs():
	keys = ("win_mode", "hide_tabs", "launch_hide_phone", "launch_effect", "rail_labels", "list_previews", "list_avatars")
	try:
		p = frappe.parse_json(frappe.db.get_value("FiberTalk Profile", frappe.session.user, "prefs") or "{}") or {}
		return {k: p[k] for k in keys if k in p}
	except Exception:
		return {}


def desk_prefix():
	try:
		return "/desk" if int(frappe.__version__.split(".")[0]) >= 16 else "/app"
	except Exception:
		return "/app"


def app_permission():
	return has_access()


# ---------- record permissions ----------
def is_member(room, user=None):
	user = user or frappe.session.user
	return bool(frappe.db.exists("FiberTalk Room Member", {"parent": room, "parenttype": "FiberTalk Room", "user": user, "left_at": ["is", "not set"]}))


def was_member(room, user=None):
	user = user or frappe.session.user
	return bool(frappe.db.exists("FiberTalk Room Member", {"parent": room, "parenttype": "FiberTalk Room", "user": user}))


def room_permission(doc, ptype=None, user=None):
	user = user or frappe.session.user
	if user == "Administrator" or "System Manager" in frappe.get_roles(user):
		return True
	if ptype not in (None, "read", "select", "print", "email"):
		return False
	return was_member(doc.name, user)


def message_permission(doc, ptype=None, user=None):
	user = user or frappe.session.user
	if user == "Administrator" or "System Manager" in frappe.get_roles(user):
		return True
	if ptype not in (None, "read", "select", "print", "email"):
		return False
	return was_member(doc.room, user)


def room_query(user=None):
	user = user or frappe.session.user
	if user == "Administrator" or "System Manager" in frappe.get_roles(user):
		return ""
	u = frappe.db.escape(user)
	return f"exists (select 1 from `tabFiberTalk Room Member` m where m.parent = `tabFiberTalk Room`.name and m.user = {u})"


def message_query(user=None):
	user = user or frappe.session.user
	if user == "Administrator" or "System Manager" in frappe.get_roles(user):
		return ""
	u = frappe.db.escape(user)
	return f"exists (select 1 from `tabFiberTalk Room Member` m where m.parent = `tabFiberTalk Message`.room and m.user = {u})"
