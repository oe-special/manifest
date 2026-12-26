(function () {
	"use strict";

	if (window.__chromiumRteNavigationInstalled || location.host !== "www.rte.ie") {
		return;
	}
	window.__chromiumRteNavigationInstalled = true;

	var KEY_ENTER = 13;
	var KEY_LEFT = 37;
	var KEY_UP = 38;
	var KEY_RIGHT = 39;
	var KEY_DOWN = 40;
	var KEY_MENU = 0x5D;
	var FOCUS_CLASS = "chromium-rte-focus";
	var ROW_TOLERANCE = 24;
	var current = null;
	var lastContent = null;

	var HEADER_SELECTOR =
		"#rte_icon_header a.navbar-brand," +
		"#rte_icon_header #navbar a.nav-link," +
		"#rte_icon_header app-header-right-menu button";
	var CONTENT_SELECTOR =
		"a[href],button,[role='button'],[tabindex='0'],input,select";
	var EXCLUDE_SELECTOR =
		"#whiteHeader,#rte_icon_header,#onetrust-consent-sdk,footer,app-footer," +
		".swiper-button-prev,.swiper-button-next,app-strip-header,h1,h2,h3,video";

	function log(message) {
		console.log("[RTE Navigation] " + message);
	}

	function consume(event) {
		event.preventDefault();
		event.stopPropagation();
		event.stopImmediatePropagation();
	}

	function visible(element) {
		if (!element || !element.isConnected ||
			element.closest("[hidden],[aria-hidden='true']")) {
			return false;
		}
		var rect = element.getBoundingClientRect();
		if (rect.width < 8 || rect.height < 8) {
			return false;
		}
		var style = window.getComputedStyle(element);
		return style.display !== "none" && style.visibility !== "hidden" &&
			style.opacity !== "0";
	}

	function editable(element) {
		return element && (element.isContentEditable ||
			/^(INPUT|TEXTAREA|SELECT)$/.test(element.tagName));
	}

	function consentOpen() {
		var nodes = document.querySelectorAll(
			"#onetrust-banner-sdk,#onetrust-pc-sdk,[aria-modal='true']");
		for (var i = 0; i < nodes.length; i++) {
			if (visible(nodes[i])) {
				return true;
			}
		}
		return false;
	}

	function playerExpanded() {
		return document.documentElement.classList.contains(
			"chromium-rte-player-expanded");
	}

	function center(element) {
		var rect = element.getBoundingClientRect();
		return {
			x: rect.left + rect.width / 2,
			y: rect.top + rect.height / 2 + window.scrollY,
			top: rect.top + window.scrollY,
			left: rect.left
		};
	}

	function headerItems() {
		return Array.prototype.filter.call(
			document.querySelectorAll(HEADER_SELECTOR), visible);
	}

	/*
	 * Content rows: every Swiper carousel is one row with all of its slides,
	 * including those currently scrolled out of the carousel window. All other
	 * controls are grouped into rows by their vertical document position.
	 */
	function contentRows() {
		var rows = [];
		var inSwiper = new Set();
		Array.prototype.forEach.call(document.querySelectorAll("swiper,.swiper-container"),
			function (swiper) {
				if (swiper.parentElement && swiper.parentElement.closest("swiper,.swiper-container")) {
					return;
				}
				if (!visible(swiper)) {
					return;
				}
				var items = [];
				Array.prototype.forEach.call(swiper.querySelectorAll(".swiper-slide"),
					function (slide) {
						var link = slide.querySelector("a[href],button,[tabindex='0']");
						if (link) {
							items.push(link);
							inSwiper.add(link);
						}
					});
				if (items.length) {
					rows.push({ items: items, swiper: swiper, y: center(swiper).top });
				}
			});

		var loose = Array.prototype.filter.call(
			document.querySelectorAll(CONTENT_SELECTOR),
			function (element) {
				return !inSwiper.has(element) &&
					!element.closest(EXCLUDE_SELECTOR) &&
					!element.closest(".swiper-slide") &&
					element.tabIndex >= 0 &&
					!element.disabled &&
					visible(element);
			});
		/* Prefer the outer control when controls are nested. */
		loose = loose.filter(function (element) {
			var parent = element.parentElement &&
				element.parentElement.closest(CONTENT_SELECTOR);
			return !parent || loose.indexOf(parent) < 0;
		});
		loose.sort(function (a, b) {
			return center(a).top - center(b).top || center(a).left - center(b).left;
		});
		loose.forEach(function (element) {
			var top = center(element).top;
			var row = null;
			for (var i = 0; i < rows.length; i++) {
				if (!rows[i].swiper && Math.abs(rows[i].y - top) <= ROW_TOLERANCE) {
					row = rows[i];
					break;
				}
			}
			if (!row) {
				row = { items: [], swiper: null, y: top };
				rows.push(row);
			}
			row.items.push(element);
		});
		rows.forEach(function (row) {
			if (!row.swiper) {
				row.items.sort(function (a, b) {
					return center(a).left - center(b).left;
				});
			}
		});
		rows.sort(function (a, b) {
			return a.y - b.y;
		});
		return rows;
	}

	function locate(rows, element) {
		for (var r = 0; r < rows.length; r++) {
			var index = rows[r].items.indexOf(element);
			if (index >= 0) {
				return { row: r, index: index };
			}
		}
		return null;
	}

	function revealInSwiper(row, index) {
		var swiper = row.swiper;
		var instance = swiper && (swiper.swiper ||
			(swiper.querySelector(".swiper-container") || {}).swiper);
		var slide = row.items[index].closest(".swiper-slide");
		if (!slide || slide.classList.contains("swiper-slide-visible")) {
			return;
		}
		if (instance && typeof instance.slideTo === "function") {
			instance.slideTo(index);
			return;
		}
		var slideRect = slide.getBoundingClientRect();
		var swiperRect = swiper.getBoundingClientRect();
		var button = swiper.querySelector(slideRect.left < swiperRect.left ?
			".swiper-button-prev" : ".swiper-button-next");
		if (button) {
			button.click();
		}
	}

	function setFocus(element, reason, row, index) {
		if (!element) {
			return false;
		}
		if (current && current !== element) {
			current.classList.remove(FOCUS_CLASS);
		}
		current = element;
		if (row && row.swiper) {
			revealInSwiper(row, index);
		}
		element.classList.add(FOCUS_CLASS);
		try {
			element.focus({ preventScroll: true });
		} catch (error) {
			element.focus();
		}
		if (element.closest("#rte_icon_header")) {
			window.scrollTo(0, 0);
		} else {
			lastContent = element;
			var rect = (row && row.swiper ? row.swiper : element).getBoundingClientRect();
			if (rect.top < 110 || rect.bottom > window.innerHeight - 20) {
				window.scrollBy(0, rect.top - Math.max(110, (window.innerHeight - rect.height) / 2));
			}
		}
		log(reason + " -> " + (element.getAttribute("aria-label") ||
			element.textContent || element.tagName).trim().slice(0, 40));
		return true;
	}

	function nearest(items, x) {
		var best = items[0];
		var distance = Infinity;
		items.forEach(function (item) {
			var slide = item.closest(".swiper-slide");
			if (slide && !slide.classList.contains("swiper-slide-visible") &&
				items.some(function (other) {
					var s = other.closest(".swiper-slide");
					return s && s.classList.contains("swiper-slide-visible");
				})) {
				return;
			}
			var d = Math.abs(center(item).x - x);
			if (d < distance) {
				distance = d;
				best = item;
			}
		});
		return best;
	}

	/*
	 * Tab-like rows such as the Live channel selector mark the current entry
	 * only by a distinct background. Return that entry when exactly one item
	 * differs from an otherwise uniform row.
	 */
	function selectedItem(items) {
		if (items.length < 3) {
			return null;
		}
		var counts = {};
		var colors = items.map(function (item) {
			var color = window.getComputedStyle(item).backgroundColor;
			counts[color] = (counts[color] || 0) + 1;
			return color;
		});
		var odd = items.filter(function (item, index) {
			return counts[colors[index]] === 1;
		});
		return odd.length === 1 && Object.keys(counts).length === 2 ? odd[0] : null;
	}

	function focusHeader(reason) {
		var items = headerItems();
		var login = items.filter(function (item) {
			return /home/i.test(item.textContent);
		})[0];
		return setFocus(login || items[0], reason);
	}

	function focusContent(reason) {
		var rows = contentRows();
		if (lastContent && locate(rows, lastContent)) {
			var at = locate(rows, lastContent);
			return setFocus(lastContent, reason, rows[at.row], at.index);
		}
		if (!rows.length) {
			return false;
		}
		var play = Array.prototype.filter.call(
			document.querySelectorAll("button[aria-label^='Play'],a[aria-label^='Play']"),
			visible)[0];
		var playAt = play && locate(rows, play);
		if (playAt) {
			return setFocus(play, reason + "-play", rows[playAt.row], playAt.index);
		}
		return setFocus(rows[0].items[0], reason, rows[0], 0);
	}

	function moveHeader(direction) {
		var items = headerItems();
		var index = items.indexOf(current);
		if (direction === "down") {
			return focusContent("header-down");
		}
		if (direction === "up") {
			return true;
		}
		var next = index + (direction === "right" ? 1 : -1);
		if (next >= 0 && next < items.length) {
			setFocus(items[next], "header-" + direction);
		}
		return true;
	}

	function moveContent(direction) {
		var rows = contentRows();
		var at = locate(rows, current);
		if (!at) {
			return focusContent("content-enter");
		}
		var row = rows[at.row];
		if (direction === "left" || direction === "right") {
			var next = at.index + (direction === "right" ? 1 : -1);
			if (next >= 0 && next < row.items.length) {
				setFocus(row.items[next], "row-" + direction, row, next);
			}
			return true;
		}
		var step = direction === "down" ? 1 : -1;
		var target = at.row + step;
		if (target < 0) {
			return focusHeader("content-up");
		}
		if (target >= rows.length) {
			return true;
		}
		/*
		 * Side-by-side columns (player plus schedule, for example) interleave
		 * when rows are sorted by top position. Prefer the nearest row in the
		 * requested direction that horizontally overlaps the current item.
		 */
		var from = current.getBoundingClientRect();
		for (var r = at.row + step; r >= 0 && r < rows.length; r += step) {
			if (rows[r].items.some(function (item) {
				var rect = (rows[r].swiper || item).getBoundingClientRect();
				return rect.left < from.right && rect.right > from.left;
			})) {
				target = r;
				break;
			}
		}
		var item = selectedItem(rows[target].items) ||
			nearest(rows[target].items, center(current).x);
		return setFocus(item, "row-" + direction, rows[target],
			rows[target].items.indexOf(item));
	}

	function handleKey(event) {
		if (consentOpen() || playerExpanded()) {
			return;
		}
		var code = event.which || event.keyCode;
		var name = event.key || "";
		var active = document.activeElement;
		if (editable(active) && name !== "ArrowUp" && name !== "ArrowDown" &&
			code !== KEY_UP && code !== KEY_DOWN) {
			return;
		}
		if (current && (!current.isConnected || !visible(current))) {
			current = null;
		}

		var isMenu = code === KEY_MENU || name === "ContextMenu" || name === "Menu";
		if (isMenu) {
			if (current && current.closest("#rte_icon_header")) {
				focusContent("menu-return");
			} else {
				focusHeader("menu-key");
			}
			consume(event);
			return;
		}

		var direction = null;
		if (code === KEY_LEFT || name === "ArrowLeft") {
			direction = "left";
		} else if (code === KEY_RIGHT || name === "ArrowRight") {
			direction = "right";
		} else if (code === KEY_UP || name === "ArrowUp") {
			direction = "up";
		} else if (code === KEY_DOWN || name === "ArrowDown") {
			direction = "down";
		}
		if (direction) {
			if (!current) {
				focusContent("initial");
			} else if (current.closest("#rte_icon_header")) {
				moveHeader(direction);
			} else {
				moveContent(direction);
			}
			consume(event);
			return;
		}

		if ((code === KEY_ENTER || name === "Enter") && current && !editable(current)) {
			log("activate " + (current.getAttribute("href") || current.tagName));
			window.__chromiumRteLastPageUrl = location.href;
			current.click();
			consume(event);
		}
	}

	var style = document.createElement("style");
	style.id = "chromium-rte-navigation-style";
	style.textContent =
		"." + FOCUS_CLASS + "{" +
			"outline:4px solid #fff!important;outline-offset:2px!important;" +
			"box-shadow:0 0 0 7px #e4002b!important;border-radius:6px;" +
		"}";
	(document.head || document.documentElement).appendChild(style);

	/* Single-page navigation replaces the page content; start fresh. */
	var lastPath = location.pathname;
	window.setInterval(function () {
		if (location.pathname !== lastPath) {
			lastPath = location.pathname;
			if (current) {
				current.classList.remove(FOCUS_CLASS);
			}
			current = null;
			lastContent = null;
		}
	}, 500);

	window.addEventListener("keydown", handleKey, true);
	log("installed r2");
})();
