"""v4.2: message spacing now follows the company default unless a user picks their own.
Profiles still on the old built-in default ("Comfortable") are cleared so the new company setting applies to them."""

import frappe


def execute():
	if frappe.db.table_exists("FiberTalk Profile"):
		frappe.db.sql("update `tabFiberTalk Profile` set density = '' where density = 'Comfortable'")
	frappe.cache.delete_value("fsc_settings")
