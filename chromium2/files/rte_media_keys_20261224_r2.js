(function () {
	"use strict";

	if (window.__chromiumRteMediaKeysInstalled) {
		return;
	}
	window.__chromiumRteMediaKeysInstalled = true;

	var KEY_BACKSPACE = 0x08;
	var KEY_ESCAPE = 0x1B;
	var BROWSER_BACK = 0xA6;
	var BROWSER_STOP = 0xA9;
	var VOLUME_MUTE = 0xAD;
	var VOLUME_DOWN = 0xAE;
	var VOLUME_UP = 0xAF;
	var MEDIA_TRACK_NEXT = 0xB0;
	var MEDIA_TRACK_PREVIOUS = 0xB1;
	var MEDIA_STOP = 0xB2;
	var MEDIA_PLAY_PAUSE = 0xB3;
	var MEDIA_REWIND = 0xE3;
	var MEDIA_FAST_FORWARD = 0xE4;
	var MEDIA_PLAY = 0xE9;
	var MEDIA_PAUSE = 0xEA;
	var LEGACY_PLAY = 0xFA;
	var LEGACY_PAUSE = 0x13;
	var SEEK_STEP = 10;
	var VOLUME_STEP = 0.10;
	var EXPANDED_CLASS = "chromium-rte-player-expanded";
	var suppressExpandUntil = 0;
	var playerUrl = null;

	function keyName(event) {
		return event && (event.key || event.code) || "";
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
		var style = window.getComputedStyle(element);
		return rect.width > 8 && rect.height > 8 &&
			style.display !== "none" && style.visibility !== "hidden";
	}

	function currentVideo() {
		var best = null;
		var bestArea = 0;
		Array.prototype.forEach.call(document.querySelectorAll("video"), function (video) {
			if (!visible(video) || video.ended || !video.currentSrc) {
				return;
			}
			var rect = video.getBoundingClientRect();
			/* Prefer the playing element, e.g. an IMA ad over paused content. */
			var area = rect.width * rect.height + (video.paused ? 0 : 1e9);
			if (area > bestArea) {
				best = video;
				bestArea = area;
			}
		});
		return best;
	}

	function expandPlayer(reason) {
		if (Date.now() < suppressExpandUntil || !currentVideo()) {
			return false;
		}
		var video = currentVideo();
		var active = video.closest(".shaka-video-container") || video;
		Array.prototype.forEach.call(
			document.querySelectorAll(".chromium-rte-active-player"),
			function (element) {
				if (element !== active) {
					element.classList.remove("chromium-rte-active-player");
				}
			}
		);
		active.classList.add("chromium-rte-active-player");
		if (!document.documentElement.classList.contains(EXPANDED_CLASS)) {
			playerUrl = window.__chromiumRteLastPageUrl || window.location.href;
			document.documentElement.classList.add(EXPANDED_CLASS);
			console.log("[RTE Media Keys] expand reason=" + reason);
		}
		return true;
	}

	function collapsePlayer(reason) {
		if (document.documentElement.classList.contains(EXPANDED_CLASS)) {
			document.documentElement.classList.remove(EXPANDED_CLASS);
			console.log("[RTE Media Keys] collapse reason=" + reason);
		}
	}

	function monitorPlayer() {
		if (currentVideo() && Date.now() >= suppressExpandUntil) {
			expandPlayer("monitor");
		} else if (!currentVideo()) {
			collapsePlayer("inactive");
		}
	}

	function attachVideo(video) {
		if (!video || video.__chromiumRteTracked) {
			return;
		}
		video.__chromiumRteTracked = true;
		["loadedmetadata", "canplay", "playing"].forEach(function (name) {
			video.addEventListener(name, function () {
				expandPlayer(name);
			});
		});
		["ended", "emptied"].forEach(function (name) {
			video.addEventListener(name, function () {
				window.setTimeout(monitorPlayer, 50);
			});
		});
	}

	function scanVideos() {
		Array.prototype.forEach.call(
			document.querySelectorAll("video"),
			attachVideo
		);
		monitorPlayer();
	}

	function play(video) {
		var result = video.play();
		if (result && result.catch) {
			result.catch(function (error) {
				console.log("[RTE Media Keys] play rejected " + error);
			});
		}
		expandPlayer("play");
	}

	function togglePlayback(video) {
		if (video.paused || video.ended) {
			if (video.ended && Number.isFinite(video.duration)) {
				video.currentTime = 0;
			}
			play(video);
			return "play";
		}
		video.pause();
		return "pause";
	}

	function seek(video, offset) {
		var wasPlaying = !video.paused && !video.ended;
		var minimum = 0;
		var maximum = video.duration;
		if (video.seekable && video.seekable.length) {
			minimum = video.seekable.start(0);
			maximum = video.seekable.end(video.seekable.length - 1);
		}
		var target = Math.max(minimum, Math.min(maximum, video.currentTime + offset));
		video.currentTime = target;
		if (wasPlaying) {
			window.setTimeout(function () {
				if (video.paused && !video.ended) {
					play(video);
				}
			}, 120);
		}
		return Math.round(target);
	}

	function changeVolume(video, offset) {
		var target = Math.round((video.volume + offset) * 100) / 100;
		target = Math.max(0, Math.min(1, target));
		video.volume = target;
		if (offset > 0 && video.muted) {
			video.muted = false;
		}
		return target;
	}

	function closePlayer(reason, video) {
		suppressExpandUntil = Date.now() + 10000;
		collapsePlayer(reason);
		if (video) {
			video.pause();
			video.removeAttribute("src");
			try {
				video.load();
			} catch (error) {
				console.log("[RTE Media Keys] player detach failed " + error);
			}
		}
		if (playerUrl && playerUrl !== window.location.href &&
			window.history.length > 1) {
			window.history.back();
		} else {
			window.location.reload();
		}
	}

	function logAction(action, event, detail) {
		console.log(
			"[RTE Media Keys] " + action +
			" key=" + keyName(event) +
			" keyCode=" + (event.which || event.keyCode) +
			(detail ? " " + detail : "")
		);
	}

	function handleKey(event) {
		var video = currentVideo();
		if (!video) {
			return;
		}
		var code = event.which || event.keyCode;
		var name = keyName(event);
		var isExit = code === KEY_BACKSPACE || code === KEY_ESCAPE ||
			code === BROWSER_BACK || name === "Backspace" ||
			name === "Escape" || name === "BrowserBack";
		var isStop = code === BROWSER_STOP || code === MEDIA_STOP ||
			name === "MediaStop";

		if (isExit || isStop) {
			if (!event.repeat) {
				closePlayer(isStop ? "stop" : "exit", video);
				logAction(isStop ? "stop/close" : "exit/close", event);
			}
			consume(event);
			return;
		}

		var forward = code === MEDIA_TRACK_NEXT || code === MEDIA_FAST_FORWARD ||
			name === "MediaTrackNext" || name === "MediaFastForward";
		var backward = code === MEDIA_TRACK_PREVIOUS || code === MEDIA_REWIND ||
			name === "MediaTrackPrevious" || name === "MediaRewind";
		if (forward || backward) {
			if (Number.isFinite(video.duration) && video.duration > 0) {
				logAction(forward ? "seek-forward" : "seek-backward", event,
					"position=" + seek(video, forward ? SEEK_STEP : -SEEK_STEP));
			} else {
				logAction("ignore-live-seek", event);
			}
			consume(event);
			return;
		}

		var playPause = code === MEDIA_PLAY_PAUSE || name === "MediaPlayPause";
		var playOnly = code === MEDIA_PLAY || code === LEGACY_PLAY ||
			name === "MediaPlay" || name === "Play";
		var pauseOnly = code === MEDIA_PAUSE || code === LEGACY_PAUSE ||
			name === "MediaPause";
		if (playPause || playOnly || pauseOnly) {
			if (!event.repeat) {
				if (pauseOnly) {
					video.pause();
					logAction("pause", event);
				} else if (playOnly) {
					play(video);
					logAction("play", event);
				} else {
					logAction(togglePlayback(video), event);
				}
			}
			consume(event);
			return;
		}

		var mute = code === VOLUME_MUTE || name === "AudioVolumeMute";
		var down = code === VOLUME_DOWN || name === "AudioVolumeDown";
		var up = code === VOLUME_UP || name === "AudioVolumeUp";
		if (!mute && !down && !up) {
			return;
		}
		if (mute) {
			if (!event.repeat) {
				video.muted = !video.muted;
				if (!video.muted && video.volume <= 0) {
					video.volume = 0.5;
				}
				logAction(video.muted ? "mute" : "unmute", event);
			}
		} else if (down) {
			logAction("volume-down", event,
				"volume=" + changeVolume(video, -VOLUME_STEP));
		} else {
			logAction("volume-up", event,
				"volume=" + changeVolume(video, VOLUME_STEP));
		}
		consume(event);
	}

	var style = document.createElement("style");
	style.id = "chromium-rte-player-style";
	/*
	 * Expand Shaka's whole video container rather than one video: it holds
	 * both the content video and the client-side IMA ad container, so ads
	 * stay visible above the paused content during ad breaks.
	 */
	var P = "html." + EXPANDED_CLASS + " .chromium-rte-active-player";
	style.textContent =
		"html." + EXPANDED_CLASS + ",html." + EXPANDED_CLASS + " body{" +
			"overflow:hidden!important;" +
		"}" +
		P + "{" +
			"position:fixed!important;inset:0!important;transform:none!important;" +
			"width:100vw!important;height:100vh!important;" +
			"max-width:none!important;max-height:none!important;margin:0!important;" +
			"background:#000!important;z-index:2147483000!important;" +
		"}" +
		P + ">video," + P + ">.shaka-client-side-ad-container," +
		P + ">.shaka-client-side-ad-container>div," +
		P + ">.shaka-client-side-ad-container video{" +
			"width:100%!important;height:100%!important;" +
			"max-width:none!important;max-height:none!important;" +
		"}" +
		P + " video{object-fit:contain!important;}" +
		"video.chromium-rte-active-player{" +
			"object-fit:contain!important;background:#000!important;" +
		"}";
	(document.head || document.documentElement).appendChild(style);

	window.addEventListener("keydown", handleKey, true);
	new MutationObserver(scanVideos).observe(document.documentElement, {
		childList: true,
		subtree: true
	});
	window.setInterval(scanVideos, 350);
	scanVideos();
	console.log("[RTE Media Keys] installed r2 auto-fullscreen");
})();
