(function () {
	"use strict";

	var VOLUME_DOWN = 0xAE;
	var VOLUME_UP = 0xAF;
	var VOLUME_STEP = 0.05;

	if (window.__chromium2YouTubeTvVolumeKeysInstalled) {
		return;
	}
	window.__chromium2YouTubeTvVolumeKeysInstalled = true;

	function keyName(event) {
		return event && (event.key || event.code) || "";
	}

	function consume(event) {
		if (event && event.preventDefault) {
			event.preventDefault();
		}
		if (event && event.stopImmediatePropagation) {
			event.stopImmediatePropagation();
		} else if (event && event.stopPropagation) {
			event.stopPropagation();
		}
	}

	function isUsable(media) {
		return (
			media &&
			!media.ended &&
			media.readyState > 0
		);
	}

	function activeMedia() {
		var elements = document.querySelectorAll("video, audio");
		var fallback = null;
		var i;

		for (i = 0; i < elements.length; i += 1) {
			if (!isUsable(elements[i])) {
				continue;
			}
			if (!fallback) {
				fallback = elements[i];
			}
			if (!elements[i].paused) {
				return elements[i];
			}
		}
		return fallback;
	}

	function changeVolume(media, offset) {
		var target = Math.round((media.volume + offset) * 100) / 100;
		target = Math.max(0, Math.min(1, target));
		media.volume = target;
		if (offset > 0 && media.muted) {
			media.muted = false;
		}
		return target;
	}

	function handleKey(event) {
		var keyCode = event && (event.which || event.keyCode);
		var name = keyName(event);
		var offset = 0;
		var media;
		var volume;

		if (
			keyCode === VOLUME_UP ||
			name === "AudioVolumeUp" ||
			name === "VolumeUp"
		) {
			offset = VOLUME_STEP;
		} else if (
			keyCode === VOLUME_DOWN ||
			name === "AudioVolumeDown" ||
			name === "VolumeDown"
		) {
			offset = -VOLUME_STEP;
		} else {
			return;
		}

		media = activeMedia();
		if (!media) {
			return;
		}

		volume = changeVolume(media, offset);
		if (window.console && window.console.log) {
			window.console.log(
				"[YouTube TV Volume] " +
				(offset > 0 ? "up" : "down") +
				" volume=" + volume +
				" key=" + name +
				" keyCode=" + keyCode
			);
		}
		consume(event);
	}

	window.addEventListener("keydown", handleKey, true);
	console.log("[YouTube TV Volume] installed r1");
}());
