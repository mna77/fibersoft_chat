"""v4: companies still on the original default look (Pearl theme, Fibersoft Navy accent) move to the
v16 neutral look. Anyone who picked another theme or accent keeps it."""

import frappe

DT = "FiberTalk Settings"


def execute():
	g = lambda f: frappe.db.get_single_value(DT, f)
	if (g("default_theme") or "Pearl") == "Pearl" and (g("accent") or "Fibersoft Navy") == "Fibersoft Navy":
		frappe.db.set_single_value(DT, "default_theme", "Neutral (v16)")
		frappe.db.set_single_value(DT, "accent", "Neutral Ink")
	if (g("app_title") or "").strip() in ("", "Fibersoft Chat", "Chat Studio", "FiberChat"):
		frappe.db.set_single_value(DT, "app_title", "FiberTalk")
	frappe.cache.delete_value("fsc_settings")
