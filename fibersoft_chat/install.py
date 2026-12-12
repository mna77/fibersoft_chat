import frappe


def before_install():
	# a just-added app's module is unknown to the cached module map until the cache is cleared
	frappe.clear_cache()


def after_install():
	frappe.clear_cache()
	s = frappe.get_single("FiberTalk Settings")
	if not s.access_mode:
		s.enabled = 1
		s.access_mode = "Everyone"
	s.flags.ignore_permissions = True
	s.save()
	after_migrate()


def fill_setting_defaults():
	"""New settings added in an upgrade have no stored value yet; give them their defaults."""
	have = set(frappe.db.sql_list("select field from `tabSingles` where doctype = 'FiberTalk Settings'"))
	for df in frappe.get_meta("FiberTalk Settings").fields:
		if df.default is not None and df.fieldname not in have and df.fieldtype not in ("Section Break", "Column Break", "Tab Break", "Table MultiSelect", "Table"):
			frappe.db.set_single_value("FiberTalk Settings", df.fieldname, df.default)


def upgrade_v3():
	"""v3: the app is now called FiberTalk and has new theme names."""
	g = lambda f: frappe.db.get_single_value("FiberTalk Settings", f)
	if (g("app_title") or "").strip() in ("", "Fibersoft Chat", "Chat Studio", "FiberChat"):
		frappe.db.set_single_value("FiberTalk Settings", "app_title", "FiberTalk")
	old = {"Light": "Pearl", "Dark": "Graphite (dark)"}
	if g("default_theme") in old or not g("default_theme"):
		frappe.db.set_single_value("FiberTalk Settings", "default_theme", old.get(g("default_theme"), "Pearl"))
	for ws in ("Chat", "Chat Studio"):
		if frappe.db.exists("Workspace", ws) and frappe.db.get_value("Workspace", ws, "module") in ("FiberTalk", "Fibersoft Chat"):
			frappe.delete_doc("Workspace", ws, ignore_permissions=True, force=True)
	frappe.db.sql("""update `tabFiberTalk Profile` set theme = case theme when 'Light' then 'pearl' when 'Dark' then 'graphite' when 'Match system' then 'auto' else '' end
		where theme in ('Default', 'Light', 'Dark', 'Match system')""")
	frappe.db.sql("update `tabFiberTalk Profile` set font_size = case font_size when 'Small' then 's' when 'Large' then 'l' else '' end where font_size in ('Small', 'Medium', 'Large')")


def after_migrate():
	fill_setting_defaults()
	try:
		upgrade_v3()
	except Exception:
		frappe.log_error(title="FiberTalk upgrade")
	try:
		frappe.db.add_index("FiberTalk Message", ["room", "creation"], "fsc_room_creation")
		frappe.db.add_index("FiberTalk Room Member", ["user", "parent"], "fsc_user_parent")
	except Exception:
		frappe.log_error(title="FiberTalk index")
	from fibersoft_chat.access import clear_cache
	clear_cache()
