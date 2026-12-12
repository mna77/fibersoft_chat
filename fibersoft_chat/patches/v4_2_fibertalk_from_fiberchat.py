"""v4.2: FiberChat (v4.1) is renamed back to FiberTalk. DocTypes "FiberChat X" become "FiberTalk X", module and workspace
FiberTalk, chat page fibertalk-chat. Renamed in place: chats, messages, members, profiles, scheduled messages,
settings and files are kept. Sites coming from 3.x are renamed by v4_fibertalk_namespace; 4.0 sites are FiberTalk already."""

import frappe

APP = "fibersoft_chat"
OLD_MODULE, NEW_MODULE = "FiberChat", "FiberTalk"
NOUNS = ("Allowed Role", "Allowed User", "Blocked User", "Group Creator Role", "Hidden Role", "Room Member",
	"Room", "Message", "Profile", "Scheduled", "Settings")
DOCTYPES = {f"FiberChat {n}": f"FiberTalk {n}" for n in NOUNS}


def execute():
	if frappe.db.get_value("Module Def", OLD_MODULE, "app_name") != APP:
		return
	for old, new in DOCTYPES.items():
		if frappe.db.exists("DocType", old) and not frappe.db.exists("DocType", new) \
				and frappe.db.get_value("DocType", old, "module") == OLD_MODULE:
			frappe.rename_doc("DocType", old, new, force=True, show_alert=False)
	if frappe.db.exists("DocType", "FiberTalk Settings"):
		for df in frappe.get_meta("FiberTalk Settings").get_table_fields():
			frappe.db.sql(f"update `tab{df.options}` set parent = 'FiberTalk Settings' where parent = 'FiberChat Settings'")
		if (frappe.db.get_single_value("FiberTalk Settings", "app_title") or "").strip() in ("", "FiberChat"):
			frappe.db.set_single_value("FiberTalk Settings", "app_title", "FiberTalk")
	for old, new in DOCTYPES.items():
		frappe.db.sql("update `tabFile` set attached_to_doctype = %s where attached_to_doctype = %s", (new, old))
	for dt, name in (("Page", "fiberchat-inbox"), ("Page", "fiberchat"), ("Workspace", "FiberChat")):
		if frappe.db.get_value(dt, name, "module") == OLD_MODULE:
			frappe.delete_doc(dt, name, force=True, ignore_permissions=True)
	if not frappe.db.exists("Module Def", NEW_MODULE):
		frappe.rename_doc("Module Def", OLD_MODULE, NEW_MODULE, force=True, show_alert=False)
	else:
		for dt in ("DocType", "Page", "Report", "Workspace"):
			frappe.db.sql(f"update `tab{dt}` set module = %s where module = %s", (NEW_MODULE, OLD_MODULE))
		frappe.delete_doc("Module Def", OLD_MODULE, force=True, ignore_permissions=True)
	# recently visited links (search bar / sidebar) should not point at the old names
	if frappe.db.table_exists("Route History"):
		for old, new in (("fiberchat-inbox", "fibertalk-chat"), ("Workspaces/FiberChat", "Workspaces/FiberTalk"), ("fiberchat", "fibertalk")):
			frappe.db.sql("update `tabRoute History` set route = replace(route, %s, %s) where route like %s", (old, new, f"%{old}%"))
	frappe.cache.delete_value("fsc_settings")
	frappe.clear_cache()
