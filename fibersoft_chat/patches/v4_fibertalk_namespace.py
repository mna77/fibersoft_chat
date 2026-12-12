"""v4: the app is FiberTalk. DocTypes "Chat X" become "FiberTalk X" (also avoids clashing with the separate
"chat" app, which uses the plain names), module "Fibersoft Chat" becomes "FiberTalk".
Renamed in place: chats, messages, members, profiles, scheduled messages, settings and files are kept."""

import frappe

APP = "fibersoft_chat"
OLD_MODULE, NEW_MODULE = "Fibersoft Chat", "FiberTalk"
NOUNS = ("Allowed Role", "Allowed User", "Blocked User", "Group Creator Role", "Hidden Role", "Room Member",
	"Room", "Message", "Profile", "Scheduled", "Settings")
DOCTYPES = {f"Chat {n}": f"FiberTalk {n}" for n in NOUNS}


def execute():
	if frappe.db.get_value("Module Def", OLD_MODULE, "app_name") != APP:
		return
	for old, new in DOCTYPES.items():
		if frappe.db.exists("DocType", old) and not frappe.db.exists("DocType", new) \
				and frappe.db.get_value("DocType", old, "module") == OLD_MODULE:
			frappe.rename_doc("DocType", old, new, force=True, show_alert=False)
	# child rows of the single settings DocType keep the old parent name
	if frappe.db.exists("DocType", "FiberTalk Settings"):
		for df in frappe.get_meta("FiberTalk Settings").get_table_fields():
			frappe.db.sql(f"update `tab{df.options}` set parent = 'FiberTalk Settings' where parent = 'Chat Settings'")
	# private chat files are attached to their chat
	for old, new in DOCTYPES.items():
		frappe.db.sql("update `tabFile` set attached_to_doctype = %s where attached_to_doctype = %s", (new, old))
	for dt, name in (("Page", "fibersoft-chat"), ("Page", "fibertalk"), ("Workspace", "Chat Studio"), ("Workspace", "Chat")):
		if frappe.db.get_value(dt, name, "module") == OLD_MODULE:
			frappe.delete_doc(dt, name, force=True, ignore_permissions=True)
	if not frappe.db.exists("Module Def", NEW_MODULE):
		frappe.rename_doc("Module Def", OLD_MODULE, NEW_MODULE, force=True, show_alert=False)
	else:
		for dt in ("DocType", "Page", "Report", "Workspace"):
			frappe.db.sql(f"update `tab{dt}` set module = %s where module = %s", (NEW_MODULE, OLD_MODULE))
		frappe.delete_doc("Module Def", OLD_MODULE, force=True, ignore_permissions=True)
	frappe.clear_cache()
