(() => {
  const DATA_URL = 'data/episodes.json';
  const DEFAULT_COVER = 'assets/night-room-reference.gif';

  const icon = (name, fallback) => window.RadioShabgardIcons?.[name] || fallback;

  const escapeHtml = (value) =>
    String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const normalizePath = (value) => {
    if (!value) return '';
    let raw = String(value).trim().replace(/\\/g, '/');
    if (/^https?:\/\//i.test(raw)) return raw;
    while (raw.startsWith('../')) raw = raw.slice(3);
    if (raw.startsWith('./')) raw = raw.slice(2);
    return raw.replace(/^\/+/, '');
  };

  const safeUrl = (value) => {
    const normalized = normalizePath(value);
    if (!normalized) return '';
    if (/^(javascript|data|vbscript):/i.test(normalized)) return '';
    return normalized;
  };

  const parseEpisodeNum = (value) => {
    const match = String(value || '').match(/\d+/);
    return match ? Number(match[0]) : 0;
  };

  const formatPad = (value, minLen = 2) => {
    const raw = String(value || '').trim();
    if (!raw) return '00';
    return /^\d+$/.test(raw) ? raw.padStart(minLen, '0') : raw;
  };

  const formatDateFa = (isoDate) => {
    if (!isoDate) return '';
    const date = new Date(isoDate);
    if (Number.isNaN(date.getTime())) return isoDate;
    try {
      return new Intl.DateTimeFormat('fa-IR', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      }).format(date);
    } catch {
      return isoDate;
    }
  };

  const buildPlatformLinks = (ep, primarySmall = false) => {
    const links = [];
    const spotify = safeUrl(ep.spotifyUrl);
    const castbox = safeUrl(ep.castboxUrl);
    const apple = safeUrl(ep.appleUrl);

    if (spotify) {
      links.push(
        `<a class="${primarySmall ? 'btn btn-primary btn-sm' : 'btn-link'}" href="${escapeHtml(spotify)}" target="_blank" rel="noopener noreferrer">شنیدن در اسپاتیفای ${icon('external', '↗')}</a>`
      );
    }
    if (castbox) {
      links.push(
        `<a class="btn-link" href="${escapeHtml(castbox)}" target="_blank" rel="noopener noreferrer">کست‌باکس ${icon('external', '↗')}</a>`
      );
    }
    if (apple) {
      links.push(
        `<a class="btn-link" href="${escapeHtml(apple)}" target="_blank" rel="noopener noreferrer">اپل پادکست ${icon('external', '↗')}</a>`
      );
    }
    return links.join('');
  };

  const buildAudioPlayerMarkup = (ep) => {
    const audioUrl = safeUrl(ep.audioUrl);
    const duration = ep.duration ? escapeHtml(ep.duration) : '';
    return `
      <div class="player" data-player data-audio-url="${escapeHtml(audioUrl)}" data-duration="${duration}">
        <button class="player-play" type="button" aria-label="پخش اپیزود">${icon('play', '▶')}</button>
        <div class="player-track-wrap">
          <div class="player-top">
            <span class="player-status-group">
              <span class="eq-bars" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
              <span class="player-state">آماده پخش</span>
            </span>
            <span class="player-duration">${duration || '--:--'}</span>
          </div>
          <input class="player-progress" type="range" min="0" max="100" step="0.1" value="0" aria-label="موقعیت پخش">
        </div>
        <div class="player-controls">
          <button class="speed-button" type="button" aria-label="سرعت پخش: 1x — کلیک برای تغییر" title="تغییر سرعت پخش">1x</button>
          <button class="volume-button" type="button" aria-label="قطع صدا" aria-pressed="false">${icon('volume', '♫')}</button>
        </div>
      </div>
    `;
  };

  const buildSpotifyEmbedMarkup = (spotifyUrl, title) => {
    const embedFn = window.RadioShabgardPlayer?.getSpotifyEmbedUrl;
    const embedUrl = embedFn ? embedFn(spotifyUrl) : '';
    if (!embedUrl) return '';
    return `
      <div class="spotify-embed-wrap">
        <iframe
          src="${escapeHtml(embedUrl)}"
          title="پخش ${escapeHtml(title || 'اپیزود')} در اسپاتیفای"
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
          loading="lazy"
        ></iframe>
      </div>
    `;
  };

  const attachCoverFallbacks = (root) => {
    root.querySelectorAll('img.js-ep-cover').forEach((img) => {
      img.addEventListener(
        'error',
        () => {
          if (img.dataset.fallbackApplied === 'true') return;
          img.dataset.fallbackApplied = 'true';
          img.src = DEFAULT_COVER;
          img.classList.add('px-art');
        },
        { once: true }
      );
    });
  };

  const renderFeatured = (container, episodes) => {
    if (!episodes.length) {
      container.innerHTML = `
        <div class="px-titlebar">
          <span class="px-titlebar-label">SIGNAL_STANDBY.DAT</span>
          <span class="px-titlebar-dots"><i class="dot-amber"></i><i class="dot-purple"></i><i class="dot-cyan"></i></span>
        </div>
        <div class="status-box" style="box-shadow:none; border:0;">
          <strong>هنوز اپیزودی منتشر نشده است</strong>
          به‌محض انتشار اپیزود جدید در فید RSS اسپاتیفای، این بخش خودکار به‌روزرسانی می‌شود.
        </div>
      `;
      return;
    }

    const ep = episodes[0];
    const cover = safeUrl(ep.cover) || DEFAULT_COVER;
    const isLocalPixel = /night-room-reference\.(gif|webp)$/i.test(cover);
    const epNum3 = formatPad(ep.number, 3);
    const hasAudio = Boolean(safeUrl(ep.audioUrl));
    const spotifyEmbed = !hasAudio ? buildSpotifyEmbedMarkup(ep.spotifyUrl, ep.title) : '';
    const mediaBlock = hasAudio
      ? buildAudioPlayerMarkup(ep)
      : spotifyEmbed || buildAudioPlayerMarkup(ep);
    const platforms = buildPlatformLinks(ep, true);

    container.innerHTML = `
      <div class="px-titlebar">
        <span class="px-titlebar-label">TRANSMISSION_${escapeHtml(epNum3)}.DAT // DECK 88.8 FM</span>
        <span class="px-titlebar-dots"><i class="dot-amber"></i><i class="dot-magenta"></i><i class="dot-cyan"></i></span>
      </div>
      <div class="featured-grid">
        <div class="featured-cover-cell">
          <div class="cover-bezel">
            <img class="js-ep-cover ${isLocalPixel ? 'px-art' : ''}" src="${escapeHtml(cover)}" alt="کاور ${escapeHtml(ep.title)}" loading="eager">
          </div>
          <div class="cover-meta-row">
            <span class="px-badge px-badge-magenta px-badge-mono"><span class="blink-dot"></span> ON AIR</span>
            <span class="px-badge px-badge-amber px-badge-mono">EP. ${escapeHtml(epNum3)}</span>
          </div>
        </div>
        <div class="featured-body">
          <div class="episode-badges">
            <span class="px-badge px-badge-mono">HOST: MR. UNKNOWN</span>
            ${ep.date ? `<span class="px-badge px-badge-purple">${escapeHtml(formatDateFa(ep.date))}</span>` : ''}
            ${ep.duration ? `<span class="px-badge px-badge-amber px-badge-term">${escapeHtml(ep.duration)}</span>` : ''}
          </div>
          <h3 dir="auto">${escapeHtml(ep.title)}</h3>
          <p>${escapeHtml(ep.description)}</p>
          ${mediaBlock}
          <div class="episode-actions">
            <div class="platform-links">${platforms}</div>
            <a class="btn-link" href="episodes.html">مشاهده همه اپیزودها ${icon('arrowLeft', '←')}</a>
          </div>
        </div>
      </div>
    `;

    attachCoverFallbacks(container);
    window.RadioShabgardPlayer?.initAll(container);
  };

  const renderArchiveList = (container, countEl, episodes) => {
    if (countEl) {
      countEl.textContent = `LOGS: ${String(episodes.length).padStart(2, '0')}`;
    }

    if (!episodes.length) {
      container.innerHTML = `
        <div class="status-box">
          <strong>موردی برای نمایش پیدا نشد</strong>
          عبارت جستجو را تغییر دهید یا منتظر همگام‌سازی بعدی فید RSS بمانید.
        </div>
      `;
      return;
    }

    const colorThemes = ['px-window-cyan', 'px-window-purple', 'px-window-magenta'];

    container.innerHTML = episodes
      .map((ep, idx) => {
        const themeClass = colorThemes[idx % colorThemes.length];
        const cover = safeUrl(ep.cover) || DEFAULT_COVER;
        const isLocalPixel = /night-room-reference\.(gif|webp)$/i.test(cover);
        const epNum2 = formatPad(ep.number, 2);
        const epNum3 = formatPad(ep.number, 3);
        const hasAudio = Boolean(safeUrl(ep.audioUrl));
        const hasSpotifyEmbed = Boolean(window.RadioShabgardPlayer?.getSpotifyEmbedUrl?.(ep.spotifyUrl));
        const platforms = buildPlatformLinks(ep, false);

        const embedToggleBtn =
          !hasAudio && hasSpotifyEmbed
            ? `<button class="btn btn-ghost btn-sm js-toggle-embed" type="button" data-embed-target="embed-${idx}" data-spotify-url="${escapeHtml(ep.spotifyUrl)}" data-title="${escapeHtml(ep.title)}" aria-expanded="false">پخش در همین صفحه ${icon('play', '▶')}</button>`
            : '';

        const inlineMedia = hasAudio
          ? `<div class="archive-inline-media">${buildAudioPlayerMarkup(ep)}</div>`
          : hasSpotifyEmbed
            ? `<div class="archive-inline-media" id="embed-${idx}" hidden></div>`
            : '';

        return `
          <article class="px-window ${themeClass}">
            <div class="px-titlebar">
              <span class="px-titlebar-label">EPISODE_${escapeHtml(epNum3)}.LOG</span>
              <span class="px-titlebar-dots"><i class="dot-amber"></i><i class="dot-purple"></i><i class="dot-cyan"></i></span>
            </div>
            <div class="archive-card-grid">
              <div class="archive-cover">
                <img class="js-ep-cover ${isLocalPixel ? 'px-art' : ''}" src="${escapeHtml(cover)}" alt="کاور ${escapeHtml(ep.title)}" loading="lazy">
              </div>
              <div class="archive-info">
                <div class="episode-badges">
                  <span class="px-badge px-badge-mono">EP. ${escapeHtml(epNum3)}</span>
                  ${ep.date ? `<span class="px-badge px-badge-purple">${escapeHtml(formatDateFa(ep.date))}</span>` : ''}
                  ${ep.duration ? `<span class="px-badge px-badge-amber px-badge-term">${escapeHtml(ep.duration)}</span>` : ''}
                </div>
                <h2 dir="auto">${escapeHtml(ep.title)}</h2>
                <p>${escapeHtml(ep.description)}</p>
                <div class="archive-actions">
                  ${embedToggleBtn}
                  ${platforms}
                </div>
                ${inlineMedia}
              </div>
              <div class="archive-num">${escapeHtml(epNum2)}</div>
            </div>
          </article>
        `;
      })
      .join('');

    attachCoverFallbacks(container);
    window.RadioShabgardPlayer?.initAll(container);

    container.querySelectorAll('.js-toggle-embed').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.dataset.embedTarget;
        const target = document.getElementById(targetId);
        if (!target) return;

        const isHidden = target.hidden;
        if (isHidden) {
          if (!target.innerHTML.trim()) {
            target.innerHTML = buildSpotifyEmbedMarkup(btn.dataset.spotifyUrl, btn.dataset.title);
          }
          target.hidden = false;
          btn.setAttribute('aria-expanded', 'true');
          btn.innerHTML = `بستن پلیر ${icon('close', '×')}`;
        } else {
          target.hidden = true;
          btn.setAttribute('aria-expanded', 'false');
          btn.innerHTML = `پخش در همین صفحه ${icon('play', '▶')}`;
        }
      });
    });
  };

  const showLoadError = (target) => {
    const isFileProtocol = window.location.protocol === 'file:';
    const hint = isFileProtocol
      ? 'برای بارگذاری خودکار <code>data/episodes.json</code>، سایت را با سرور محلی مثل <code>python -m http.server 8000</code> اجرا کنید.'
      : 'در دریافت فایل <code>data/episodes.json</code> خطایی رخ داد. از وجود فایل و معتبر بودن JSON روی هاست مطمئن شوید.';

    target.innerHTML = `
      <div class="status-box">
        <strong>خطا در دریافت لیست اپیزودها</strong>
        ${hint}
      </div>
    `;
  };

  const sortEpisodes = (list) =>
    [...list].sort((a, b) => {
      const dateA = String(a.date || '');
      const dateB = String(b.date || '');
      if (dateA !== dateB) return dateB.localeCompare(dateA);
      const numDiff = parseEpisodeNum(b.number) - parseEpisodeNum(a.number);
      if (numDiff !== 0) return numDiff;
      return String(b.title || '').localeCompare(String(a.title || ''), 'fa');
    });

  const init = async () => {
    const featuredEl = document.getElementById('featured-episode');
    const archiveEl = document.getElementById('episode-list');
    const countEl = document.getElementById('episode-count');
    const syncBadgeEl = document.getElementById('rss-sync-badge');
    const searchInput = document.getElementById('archive-search-input');

    if (!featuredEl && !archiveEl && !syncBadgeEl) return;

    let data = null;
    let episodes = [];
    try {
      const response = await fetch(DATA_URL, { cache: 'no-cache' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      data = await response.json();
      const raw = Array.isArray(data?.episodes) ? data.episodes : [];
      episodes = sortEpisodes(raw.filter((ep) => ep && ep.published !== false));
    } catch {
      if (archiveEl && window.location.protocol !== 'file:') {
        showLoadError(archiveEl);
      }
      return;
    }

    if (syncBadgeEl && episodes.length) {
      syncBadgeEl.textContent = `EPISODES: ${String(episodes.length).padStart(2, '0')}`;
    }

    if (featuredEl) {
      renderFeatured(featuredEl, episodes);
    }

    if (archiveEl) {
      renderArchiveList(archiveEl, countEl, episodes);

      if (searchInput) {
        searchInput.addEventListener('input', () => {
          const query = searchInput.value.trim().toLowerCase();
          if (!query) {
            renderArchiveList(archiveEl, countEl, episodes);
            return;
          }
          const filtered = episodes.filter((ep) => {
            const haystack = `${ep.number || ''} ${ep.title || ''} ${ep.description || ''}`.toLowerCase();
            return haystack.includes(query);
          });
          renderArchiveList(archiveEl, countEl, filtered);
        });
      }
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
