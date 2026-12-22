(() => {
  const instances = new Set();
  const PLAYBACK_RATES = [0.75, 1, 1.25, 1.5, 1.75, 2];
  const SPEED_STORAGE_KEY = 'radio-shabgard-playback-rate';

  const formatRate = (rate) => `${rate}x`;

  const readStoredRate = () => {
    try {
      const saved = Number(window.localStorage.getItem(SPEED_STORAGE_KEY));
      return PLAYBACK_RATES.includes(saved) ? saved : 1;
    } catch {
      return 1;
    }
  };

  const saveStoredRate = (rate) => {
    try {
      window.localStorage.setItem(SPEED_STORAGE_KEY, String(rate));
    } catch {
      // Ignore storage errors (private mode / blocked storage)
    }
  };

  let currentRate = readStoredRate();

  const applyRateToEntry = (entry, rate) => {
    const { audio, speedBtn } = entry;
    audio.defaultPlaybackRate = rate;
    audio.playbackRate = rate;
    if ('preservesPitch' in audio) audio.preservesPitch = true;
    else if ('webkitPreservesPitch' in audio) audio.webkitPreservesPitch = true;
    else if ('mozPreservesPitch' in audio) audio.mozPreservesPitch = true;

    if (speedBtn) {
      const label = formatRate(rate);
      speedBtn.textContent = label;
      speedBtn.dataset.rate = String(rate);
      speedBtn.classList.toggle('is-custom-speed', rate !== 1);
      speedBtn.setAttribute('aria-label', `سرعت پخش: ${label} — کلیک برای تغییر`);
    }
  };

  const setGlobalRate = (rate) => {
    currentRate = PLAYBACK_RATES.includes(rate) ? rate : 1;
    saveStoredRate(currentRate);
    instances.forEach((entry) => applyRateToEntry(entry, currentRate));
  };

  const icon = (name, fallback) => window.RadioShabgardIcons?.[name] || fallback;

  const formatTime = (seconds) => {
    if (!Number.isFinite(seconds) || seconds < 0) return '--:--';
    const total = Math.floor(seconds);
    const hrs = Math.floor(total / 3600);
    const mins = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
  };

  const getSpotifyEmbedUrl = (url) => {
    if (!url) return '';
    try {
      const parsed = new URL(url, window.location.href);
      if (!parsed.hostname.includes('open.spotify.com')) return '';
      const match = parsed.pathname.match(/^\/(episode|show|track)\/([A-Za-z0-9]+)/);
      if (!match) return '';
      return `https://open.spotify.com/embed/${match[1]}/${match[2]}?utm_source=generator&theme=0`;
    } catch {
      return '';
    }
  };

  const pauseAll = (exceptAudio = null) => {
    instances.forEach((entry) => {
      if (entry.audio !== exceptAudio && !entry.audio.paused) {
        entry.audio.pause();
      }
    });
  };

  const init = (player) => {
    if (!player || player.dataset.playerReady === 'true') return;
    player.dataset.playerReady = 'true';

    const playBtn = player.querySelector('.player-play');
    const progress = player.querySelector('.player-progress');
    const stateEl = player.querySelector('.player-state');
    const durationEl = player.querySelector('.player-duration');
    const speedBtn = player.querySelector('.speed-button');
    const volumeBtn = player.querySelector('.volume-button');
    const audioSrc = (player.dataset.audioUrl || '').trim();
    const fallbackDuration = (player.dataset.duration || '').trim();

    if (!audioSrc) {
      if (playBtn) {
        playBtn.disabled = true;
        playBtn.title = 'فایل صوتی مستقیم تنظیم نشده است.';
      }
      if (progress) progress.disabled = true;
      if (speedBtn) speedBtn.disabled = true;
      if (volumeBtn) volumeBtn.disabled = true;
      if (stateEl) stateEl.textContent = 'بدون فایل صوتی مستقیم';
      if (durationEl) durationEl.textContent = fallbackDuration || '--:--';
      return;
    }

    const audio = new Audio();
    audio.preload = 'metadata';
    audio.src = audioSrc;

    const entry = { audio, player, speedBtn };
    instances.add(entry);
    let isSeeking = false;

    const setProgressVisual = (pct) => {
      const clamped = Math.max(0, Math.min(100, pct));
      player.style.setProperty('--progress', `${clamped}%`);
      if (progress && !isSeeking) progress.value = String(clamped);
    };

    const syncDurationLabel = () => {
      if (!durationEl) return;
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        durationEl.textContent = `${formatTime(audio.currentTime)} / ${formatTime(audio.duration)}`;
      } else {
        durationEl.textContent = fallbackDuration || '--:--';
      }
    };

    if (playBtn) {
      playBtn.disabled = false;
      playBtn.innerHTML = icon('play', '▶');
    }
    if (progress) progress.disabled = false;
    if (speedBtn) speedBtn.disabled = false;
    applyRateToEntry(entry, currentRate);
    if (volumeBtn) {
      volumeBtn.disabled = false;
      volumeBtn.innerHTML = icon('volume', '♫');
    }
    if (stateEl) stateEl.textContent = 'آماده پخش';
    if (durationEl) durationEl.textContent = fallbackDuration || '--:--';

    if (playBtn) {
      playBtn.addEventListener('click', async () => {
        if (audio.paused) {
          pauseAll(audio);
          try {
            if (stateEl) stateEl.textContent = 'در حال بارگذاری...';
            await audio.play();
          } catch {
            if (stateEl) stateEl.textContent = 'امکان پخش فایل صوتی نیست';
          }
        } else {
          audio.pause();
        }
      });
    }

    if (progress) {
      progress.addEventListener('input', () => {
        isSeeking = true;
        const pct = Number(progress.value) || 0;
        player.style.setProperty('--progress', `${pct}%`);
        if (Number.isFinite(audio.duration) && durationEl) {
          const previewTime = (pct / 100) * audio.duration;
          durationEl.textContent = `${formatTime(previewTime)} / ${formatTime(audio.duration)}`;
        }
      });

      progress.addEventListener('change', () => {
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          const pct = Number(progress.value) || 0;
          audio.currentTime = (pct / 100) * audio.duration;
        }
        isSeeking = false;
      });
    }

    if (speedBtn) {
      speedBtn.addEventListener('click', () => {
        const idx = PLAYBACK_RATES.indexOf(currentRate);
        const nextRate = PLAYBACK_RATES[(idx + 1) % PLAYBACK_RATES.length];
        setGlobalRate(nextRate);
      });
    }

    if (volumeBtn) {
      volumeBtn.addEventListener('click', () => {
        audio.muted = !audio.muted;
        volumeBtn.classList.toggle('is-muted', audio.muted);
        volumeBtn.setAttribute('aria-pressed', String(audio.muted));
        volumeBtn.setAttribute('aria-label', audio.muted ? 'وصل کردن صدا' : 'قطع صدا');
        volumeBtn.innerHTML = audio.muted ? icon('muted', '✕') : icon('volume', '♫');
      });
    }

    audio.addEventListener('loadedmetadata', () => {
      applyRateToEntry(entry, currentRate);
      syncDurationLabel();
      if (audio.paused && stateEl) stateEl.textContent = 'آماده پخش';
    });

    audio.addEventListener('play', () => {
      applyRateToEntry(entry, currentRate);
      player.classList.add('is-playing');
      if (playBtn) {
        playBtn.innerHTML = icon('pause', '❚❚');
        playBtn.setAttribute('aria-label', 'توقف اپیزود');
      }
      if (stateEl) stateEl.textContent = 'در حال پخش...';
    });

    audio.addEventListener('pause', () => {
      player.classList.remove('is-playing');
      if (playBtn) {
        playBtn.innerHTML = icon('play', '▶');
        playBtn.setAttribute('aria-label', 'پخش اپیزود');
      }
      if (!audio.ended && stateEl && !stateEl.textContent.startsWith('امکان')) {
        stateEl.textContent = audio.currentTime > 0 ? 'متوقف شد' : 'آماده پخش';
      }
    });

    audio.addEventListener('timeupdate', () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setProgressVisual((audio.currentTime / audio.duration) * 100);
      }
      if (!isSeeking) syncDurationLabel();
    });

    audio.addEventListener('ended', () => {
      setProgressVisual(0);
      if (stateEl) stateEl.textContent = 'پخش تمام شد';
      syncDurationLabel();
    });

    audio.addEventListener('error', () => {
      player.classList.remove('is-playing');
      if (stateEl) stateEl.textContent = 'خطا در بارگذاری فایل صوتی';
      if (playBtn) {
        playBtn.innerHTML = icon('play', '▶');
        playBtn.setAttribute('aria-label', 'پخش اپیزود');
      }
    });
  };

  const initAll = (root = document) => {
    root.querySelectorAll('[data-player]').forEach(init);
  };

  window.RadioShabgardPlayer = {
    init,
    initAll,
    pauseAll,
    formatTime,
    getSpotifyEmbedUrl,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => initAll());
  } else {
    initAll();
  }
})();
