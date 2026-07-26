/*
 * Keep Netflix detail previews from covering their loaded story art with a
 * black video frame while the preview video is paused at time zero.
 */
(function () {
	"use strict";

	if (window.__openatvNetflixPreviewGuardInstalled) {
		return;
	}
	window.__openatvNetflixPreviewGuardInstalled = true;

	function isDetailPreview(video) {
		return !!video.closest(
			".previewModal--player_container,.bob-video-merch-player-wrapper"
		);
	}

	function update(video) {
		if (!isDetailPreview(video)) {
			return;
		}

		var hasStarted = video.currentTime > 0.05 && !video.ended;
		var showVideo = hasStarted && !video.paused;
		if (showVideo) {
			video.style.removeProperty("visibility");
			video.removeAttribute("data-openatv-preview-hidden");
		} else if (video.paused && video.currentTime <= 0.05) {
			video.style.setProperty("visibility", "hidden", "important");
			video.setAttribute("data-openatv-preview-hidden", "true");
		}
	}

	function attach(video) {
		if (video.__openatvNetflixPreviewGuard) {
			update(video);
			return;
		}
		video.__openatvNetflixPreviewGuard = true;
		[
			"loadstart", "loadeddata", "canplay", "playing", "pause",
			"timeupdate", "ended", "emptied", "abort", "error"
		].forEach(function (name) {
			video.addEventListener(name, function () {
				update(video);
			});
		});
		update(video);
	}

	function scan(root) {
		if (root && root.tagName === "VIDEO") {
			attach(root);
		}
		if (root && root.querySelectorAll) {
			Array.prototype.forEach.call(root.querySelectorAll("video"), attach);
		}
	}

	scan(document);
	new MutationObserver(function (records) {
		records.forEach(function (record) {
			Array.prototype.forEach.call(record.addedNodes, scan);
		});
	}).observe(document.documentElement, { childList: true, subtree: true });
})();
