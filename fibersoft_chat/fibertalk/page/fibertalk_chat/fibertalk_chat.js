frappe.pages["fibertalk-chat"].on_page_load = function (wrapper) {
	frappe.ui.make_app_page({ parent: wrapper, title: __("FiberTalk"), single_column: true });
	$(wrapper).find(".page-head").addClass("fsc-hide-head");
	const host = $('<div class="fsc-page-host"></div>').appendTo($(wrapper).find(".layout-main-section"));
	wrapper.fsc_host = host[0];
	if (!window.FSC || !frappe.boot.fsc) {
		host.html(`<div class="fsc-noaccess"><b>${__("Chat is not enabled for your account.")}</b><span>${__("Ask your administrator to give you access in FiberTalk Settings.")}</span></div>`);
		return;
	}
};
frappe.pages["fibertalk-chat"].on_page_show = function (wrapper) {
	if (window.FSC && frappe.boot.fsc && wrapper.fsc_host) FSC.mountPage(wrapper.fsc_host);
};
frappe.pages["fibertalk-chat"].on_page_hide = function () {
	if (window.FSC && frappe.boot.fsc) FSC.unmountPage();
};
