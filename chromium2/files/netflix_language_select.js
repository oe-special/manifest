/*
 * OpenATV Chromium2 Netflix landing-page language selector.
 *
 * Chromium content_shell on Enigma2 cannot open the native <select> popup
 * with the remote control.  Keep mouse behaviour native, but let the RCU
 * change and confirm the selected language directly.
 */
(function () {
	"use strict";

	if (window.__openatvNetflixLanguageSelectInstalled) {
		return;
	}
	window.__openatvNetflixLanguageSelectInstalled = true;

	var pendingSelect = null;
	var pendingValue = "";

	function isLanguageSelect(element) {
		if (!element || element.tagName !== "SELECT") {
			return false;
		}
		return element.name === "LanguageSelect" ||
			/^language-picker/.test(element.getAttribute("data-uia") || "");
	}

	function nativeSetValue(select, value) {
		var descriptor = Object.getOwnPropertyDescriptor(
			window.HTMLSelectElement.prototype,
			"value"
		);
		if (descriptor && descriptor.set) {
			descriptor.set.call(select, value);
		} else {
			select.value = value;
		}
	}

	function dispatchSelection(select) {
		select.dispatchEvent(new Event("input", { bubbles: true }));
		select.dispatchEvent(new Event("change", { bubbles: true }));
	}

	function previewSelection(select, delta) {
		var options = Array.prototype.filter.call(select.options, function (option) {
			return !option.disabled;
		});
		if (!options.length) {
			return;
		}

		var current = options.indexOf(select.options[select.selectedIndex]);
		if (current < 0) {
			current = 0;
		}
		current = Math.max(0, Math.min(options.length - 1, current + delta));
		nativeSetValue(select, options[current].value);
		pendingSelect = select;
		pendingValue = options[current].value;
		select.setAttribute("data-openatv-language-pending", "true");
	}

	function confirmSelection(select) {
		if (pendingSelect !== select || !pendingValue) {
			/* OK must also work when the user did not press an arrow first. */
			var options = Array.prototype.filter.call(select.options, function (option) {
				return !option.disabled;
			});
			if (options.length > 1) {
				var current = options.indexOf(select.options[select.selectedIndex]);
				var next = options[(current + 1 + options.length) % options.length];
				nativeSetValue(select, next.value);
			}
		}
		select.removeAttribute("data-openatv-language-pending");
		pendingSelect = null;
		pendingValue = "";
		dispatchSelection(select);
	}

	document.addEventListener("keydown", function (event) {
		var select = isLanguageSelect(event.target) ? event.target : document.activeElement;
		if (!isLanguageSelect(select)) {
			return;
		}

		var key = event.keyCode || event.which;
		if (key === 37 || key === 38) {
			previewSelection(select, -1);
		} else if (key === 39 || key === 40) {
			previewSelection(select, 1);
		} else if (key === 13) {
			confirmSelection(select);
		} else {
			return;
		}

		event.preventDefault();
		event.stopImmediatePropagation();
	}, true);

	var style = document.createElement("style");
	style.textContent =
		"select[name='LanguageSelect']:focus," +
		"select[data-uia^='language-picker']:focus{" +
		"outline:3px solid #fff!important;outline-offset:2px!important}" +
		"select[data-openatv-language-pending='true']{" +
		"outline-color:#e50914!important}";
	(document.head || document.documentElement).appendChild(style);
})();
