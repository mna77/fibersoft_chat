import frappe
from frappe.model.document import Document


class FiberTalkSettings(Document):
	def validate(self):
		for f, lo in (("max_file_mb", 1), ("max_group_members", 3)):
			if (self.get(f) or 0) < lo:
				self.set(f, lo)

		if self.brand_logo:
			f = frappe.db.get_value("File", {"file_url": self.brand_logo}, ["name", "is_private"], as_dict=True)
			if f and f.is_private:
				doc = frappe.get_doc("File", f.name)
				doc.is_private = 0
				doc.save(ignore_permissions=True)
				self.brand_logo = doc.file_url

	def on_update(self):
		from fibersoft_chat.access import clear_cache
		clear_cache()
		frappe.publish_realtime("fsc", {"t": "settings"}, after_commit=True)
