app_name = "fibersoft_chat"
app_title = "FiberTalk"
app_publisher = "Fibersoft"
app_description = "FiberTalk: messages, voice notes, emoji and attachments inside Fibersoft ERP"
app_email = "info@fibersoft.online"
app_license = "mit"
app_color = "#0f9d76"
app_logo_url = "/assets/fibersoft_chat/images/fibersoft-erp.png"
try:
	import frappe as _f

	_DESK = "/desk" if int(_f.__version__.split(".")[0]) >= 16 else "/app"
except Exception:
	_DESK = "/app"

add_to_apps_screen = [{"name": "fibersoft_chat", "logo": "/assets/fibersoft_chat/images/fibersoft-erp.png", "title": "FiberTalk", "route": _DESK + "/fibertalk-chat", "has_permission": "fibersoft_chat.access.app_permission"}]

required_apps = ["frappe"]

# ?v=<version> makes browsers fetch fresh files after every update (production servers cache /assets for a long time)
_V = "?v=" + __import__("fibersoft_chat").__version__
_JS = ["fsc_icons.js", "fsc_chat.js", "fsc_chat_ui.js", "fsc_chat_pro.js", "fsc_chat_studio.js", "fsc_chat_forms.js", "fsc_fibertalk.js", "fsc_window.js"]
_CSS = ["fsc_chat.css", "fsc_studio.css", "fsc_fibertalk.css", "fsc_window.css"]
app_include_js = ["/assets/fibersoft_chat/js/" + f + _V for f in _JS]
app_include_css = ["/assets/fibersoft_chat/css/" + f + _V for f in _CSS]

extend_bootinfo = "fibersoft_chat.access.boot"

has_permission = {
	"FiberTalk Room": "fibersoft_chat.access.room_permission",
	"FiberTalk Message": "fibersoft_chat.access.message_permission",
}
permission_query_conditions = {
	"FiberTalk Room": "fibersoft_chat.access.room_query",
	"FiberTalk Message": "fibersoft_chat.access.message_query",
}

doc_events = {
	"User": {"on_update": "fibersoft_chat.access.clear_cache", "on_trash": "fibersoft_chat.access.clear_cache"},
}

scheduler_events = {
	"cron": {"* * * * *": ["fibersoft_chat.api.process_scheduled"]},
	"hourly": ["fibersoft_chat.api.purge_expired"],
	"daily": ["fibersoft_chat.api.purge_retention"],
}

before_install = "fibersoft_chat.install.before_install"
after_install = "fibersoft_chat.install.after_install"
after_migrate = "fibersoft_chat.install.after_migrate"
