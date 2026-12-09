(function () {
    'use strict';

    const HOME_YT_VIDEO_ID = 'o5OnF3sg0cY';
    const HOME_YT_START_TIME = 71;
    const HOME_YT_END_TIME = 217;

    const PAGES = ['home', 'bible', 'prayer', 'music', 'info'];
    const PAGE_TITLES = { home: '', bible: '말씀', prayer: '상황별 기도', music: '찬양', info: '정보' };
    const SITE_TITLE = 'Dear Lord';

    const STORE_KEYS = { fontSize: 'dearLordFontSize', biblePos: 'dearLordBiblePos', musicView: 'dearLordMusicView', typing: 'dearLordTyping', lastSong: 'dearLordLastSong' };
    const FONT_MIN = 0.8, FONT_MAX = 2.5, FONT_DEFAULT = 1.1;

    const IS_LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || location.protocol === 'file:';

    const root = document.documentElement;
    const reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const $ = (id) => document.getElementById(id);

    function storeGet(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
    function storeSet(key, value) { try { localStorage.setItem(key, value); } catch (e) {} }

    const AppState = {
        currentPage: null,
        animationFrameId: null,
        currentIdx: -1,
        fontSize: FONT_DEFAULT,
        homeEnded: false,
        homeMoreVisible: false,
        homeLit: false
    };

    const Bible = {
        index: null,
        indexPromise: null,
        books: new Map(),
        token: 0,
        current: null
    };

    const YTState = {
        player: null,
        homePlayer: null,
        homeVolume: 100,
        isReady: false,
        currentIdx: 0,
        isVisible: false,
        isFsVisible: false,
        currentLyricIdx: -1,
        isShuffle: false,
        repeatMode: 0,
        playHistory: [],
        animFrameId: null,
        isReplaying: false,
        isTucked: false,
        isLyricsFullMode: false,
        isVideoMode: false
    };

    const DOM = {
        cText: $('cinematic-text'),
        homeScroll: $('home-scroll'),
        homeMore: $('home-more'),
        homeBgVideo: $('home-bg-video'),
        homeBgVideoB: $('home-bg-video-b'),
        introBrand: $('intro-brand'),
        homeHero: $('home-hero'),
        introBody: $('intro-body'),
        introRef: $('intro-ref'),
        introText: $('intro-text'),
        introReplay: $('intro-replay'),
        introProgress: $('intro-progress'),
        browser: $('prayer-browser'),
        searchContainer: $('search-container'),
        searchInput: $('prayer-search-input'),
        backContainer: $('back-container'),
        backBtn: $('back-btn'),
        splash: $('splash-screen'),
        loadingText: $('loading-text'),
        loadingBar: $('loading-bar'),

        prayerScroll: $('prayer-scroll'),
        prayerHero: $('prayer-hero'),
        prayerHeroEyebrow: $('prayer-hero-eyebrow'),
        prayerHeroTitle: $('prayer-hero-title'),
        prayerHeroSub: $('prayer-hero-sub'),

        bibleScrollContainer: $('bible-scroll-container'),
        bibleHero: $('bible-hero'),
        bibleHeroTitle: $('bible-hero-title'),
        bibleHeaderWrap: $('bible-header-wrap'),
        bibleContent: $('bible-content'),
        bibleNav: $('bible-nav-buttons'),
        bookSelect: $('bible-book-select'),
        chapterSelect: $('bible-chapter-select'),
        verseSelect: $('bible-verse-select'),

        musicList: $('music-list'),
        musicSearch: $('music-search-input'),
        musicEmpty: $('music-empty'),
        musicCount: $('music-count'),

        miniPlayer: $('global-music-player'),
        fsPlayer: $('fullscreen-player'),
        fsBg: $('fs-bg'),
        fsArtwork: $('fs-artwork'),
        fsTitle: $('fs-title-large'),
        fsArtist: $('fs-artist-large'),
        fsYtLink: $('fs-yt-link'),
        fsLyricsContainer: $('fs-lyrics-container'),
        fsTimeCurrent: $('fs-time-current'),
        fsTimeTotal: $('fs-time-total'),
        fsPlaylistOverlay: $('fs-playlist-overlay'),
        fsLyricsFocusArea: $('fs-lyrics-focus-area'),
        fsLyricsFullArea: $('fs-lyrics-full-area'),
        fsLyricsFullList: $('fs-lyrics-full-list')
    };

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined && text !== null) node.textContent = text;
        return node;
    }

    function renderIcons(scope) {
        if (!window.lucide) return;
        if (scope) window.lucide.createIcons({ root: scope });
        else window.lucide.createIcons();
    }

    function updateDynamicIcon(containerId, iconName) {
        const container = $(containerId);
        if (!container) return;
        container.innerHTML = `<i data-lucide="${iconName}"></i>`;
        renderIcons(container);
    }

    function iconEl(name) {
        const i = document.createElement('i');
        i.setAttribute('data-lucide', name);
        return i;
    }

    function showToast(message) {
        const container = $('toast-container');
        if (!container) return;
        const toast = el('div', 'toast-message');
        const iconWrap = el('span', 'icon-wrap toast-icon');
        iconWrap.appendChild(iconEl('info'));
        toast.appendChild(iconWrap);
        toast.appendChild(document.createTextNode(message));
        container.appendChild(toast);
        renderIcons(toast);
        requestAnimationFrame(() => { toast.classList.add('show'); });
        setTimeout(() => {
            toast.classList.remove('show');
            setTimeout(() => toast.remove(), 400);
        }, 2000);
    }

    function copyText(text) {
        if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
        return Promise.reject(new Error('clipboard unavailable'));
    }

    function copyLink(url) {
        return copyText(url)
            .then(() => showToast('주소가 복사되었습니다.'))
            .catch(() => showToast('주소 복사를 지원하지 않는 브라우저입니다.'));
    }

    function timeToSec(timeStr) {
        if (typeof timeStr === 'number') return timeStr;
        const parts = timeStr.split(':');
        return parseInt(parts[0], 10) * 60 + parseFloat(parts[1]);
    }

    function formatTime(seconds) {
        const m = Math.floor(seconds / 60); const s = Math.floor(seconds % 60);
        return `${m}:${s < 10 ? '0' : ''}${s}`;
    }

    function pad2(n) { return String(n).padStart(2, '0'); }

    function applyFontSize() {
        root.style.setProperty('--reading-size', String(AppState.fontSize));
    }

    function initFontSize() {
        const saved = parseFloat(storeGet(STORE_KEYS.fontSize));
        if (saved >= FONT_MIN && saved <= FONT_MAX) AppState.fontSize = saved;
        applyFontSize();
    }

    function adjustFontSize(delta) {
        const next = Math.round((AppState.fontSize + delta) * 10) / 10;
        if (next < FONT_MIN || next > FONT_MAX) return;
        AppState.fontSize = next;
        storeSet(STORE_KEYS.fontSize, String(next));
        applyFontSize();
    }

    let loadingProgress = 0;
    let loadingInterval = null;

    function updateLoadingUI(val) {
        if (DOM.loadingText) DOM.loadingText.textContent = `${val}%`;
        if (DOM.loadingBar) DOM.loadingBar.style.width = `${val}%`;
    }

    function finishLoading() {
        if (Intro.pendingStart) { Intro.pendingStart = false; introStart(); }
        if (!DOM.splash) return;
        const splash = DOM.splash;
        const splashContent = splash.querySelector('.splash-content');
        splash.style.pointerEvents = 'none';
        splash.style.transition = 'opacity 1s cubic-bezier(0.25, 1, 0.5, 1)';
        splash.style.opacity = '0';
        if (splashContent) {
            splashContent.style.transition = 'transform 1s cubic-bezier(0.25, 1, 0.5, 1), opacity 1s ease-in-out';
            splashContent.style.transform = 'scale(1.1)';
            splashContent.style.opacity = '0';
        }
        setTimeout(() => { splash.remove(); }, 1000);
    }

    function initLoading() {
        if (!DOM.splash || !DOM.loadingText) return;

        let isLoaded = false;
        let fallbackTimer = null;

        const handleLoadComplete = () => {
            if (isLoaded) return;
            isLoaded = true;
            if (loadingInterval) clearInterval(loadingInterval);
            if (fallbackTimer) clearTimeout(fallbackTimer);
            loadingProgress = 100;
            updateLoadingUI(100);
            setTimeout(finishLoading, 100);
        };

        if (document.readyState === 'complete') {
            handleLoadComplete();
        } else {
            loadingInterval = setInterval(() => {
                if (loadingProgress >= 90) return;
                loadingProgress = Math.min(90, loadingProgress + Math.random() * 5 + 2);
                updateLoadingUI(Math.floor(loadingProgress));
            }, 50);
            window.addEventListener('load', handleLoadComplete, { once: true });
            fallbackTimer = setTimeout(handleLoadComplete, 4000);
        }
    }

    function parseRoute() {
        const raw = location.hash.replace(/^#\/?/, '');
        const parts = raw.split('/').filter(Boolean).map(p => {
            try { return decodeURIComponent(p); } catch (e) { return p; }
        });
        const page = PAGES.includes(parts[0]) ? parts[0] : 'home';
        return { page, args: parts.slice(1) };
    }

    function navigate(hash, replace) {
        if (replace) {
            history.replaceState(null, '', hash);
            handleRoute();
        } else if (location.hash === hash) {
            handleRoute();
        } else {
            location.hash = hash;
        }
    }

    function setTitle(detail) {
        document.title = detail ? `${detail} - ${SITE_TITLE}` : SITE_TITLE;
    }

    function showPage(pageId) {
        if (AppState.currentPage === pageId) return;
        AppState.currentPage = pageId;
        root.dataset.page = pageId;

        document.querySelectorAll('.page').forEach(p => p.classList.remove('active', 'is-shown'));
        document.querySelectorAll('.nav-links a').forEach(a => {
            a.classList.remove('active');
            a.removeAttribute('aria-current');
        });

        const targetPage = $(`page-${pageId}`);
        const targetNav = $(`nav-${pageId}`);
        if (targetPage) {
            targetPage.classList.add('is-shown');
            requestAnimationFrame(() => {
                if (AppState.currentPage === pageId) targetPage.classList.add('active');
            });
        }
        if (targetNav) {
            targetNav.classList.add('active');
            targetNav.setAttribute('aria-current', 'page');
        }
        setHomeActive(pageId === 'home');
    }

    function updateChrome() {
        const page = $(`page-${AppState.currentPage}`);
        let onPhoto = false;
        if (page) {
            if (page.dataset.photo === 'full') {
                onPhoto = true;
            } else {
                const hero = page.querySelector('.page-hero:not([hidden])');
                const scroller = hero && hero.closest('.scroll-area');
                if (hero && scroller) onPhoto = scroller.scrollTop < Math.min(hero.offsetHeight - 76, 28);
            }
        }
        root.classList.toggle('on-photo', onPhoto);

        if (AppState.currentPage === 'home' && DOM.homeScroll) {
            const h = DOM.homeScroll.clientHeight || 1;
            const ratio = Math.max(0, Math.min(1, DOM.homeScroll.scrollTop / h));
            root.style.setProperty('--home-dim', ratio.toFixed(3));
            const showMore = ratio > 0.5;
            root.classList.toggle('home-scrolled', ratio > 0.15);
            if (ratio > 0.3 && DOM.homeMore) DOM.homeMore.classList.add('is-in');
            if (showMore !== AppState.homeMoreVisible) {
                AppState.homeMoreVisible = showMore;
                syncHomeMedia();
            }
        }
    }

    function handleRoute() {
        const { page, args } = parseRoute();
        if (AppState.currentPage && AppState.currentPage !== page) {
            if (page === 'music') {
                if (YTState.autoTucked) showMiniPlayer();
                YTState.autoTucked = false;
            } else if (YTState.isVisible) {
                hideMiniPlayer();
                YTState.autoTucked = true;
            }
        }
        showPage(page);
        setTitle(PAGE_TITLES[page]);
        if (page !== 'bible') setTypingMode(false);
        if (page === 'bible') routeBible(args);
        else if (page === 'prayer') routePrayer(args);
        else if (page === 'home') AppState.currentIdx = -1;
        updateChrome();
    }

    function fetchJson(url) {
        return fetch(url).then(res => {
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return res.json();
        });
    }

    function loadBibleIndex() {
        if (!Bible.indexPromise) {
            Bible.indexPromise = fetchJson('assets/data/bible/index.json')
                .then(data => { Bible.index = data; return data; })
                .catch(err => { Bible.indexPromise = null; throw err; });
        }
        return Bible.indexPromise;
    }

    function loadBibleBook(bookNo) {
        if (Bible.books.has(bookNo)) return Promise.resolve(Bible.books.get(bookNo));
        return fetchJson(`assets/data/bible/${pad2(bookNo)}.json`).then(data => {
            Bible.books.set(bookNo, data);
            return data;
        });
    }

    function readBiblePos() {
        try {
            const saved = JSON.parse(storeGet(STORE_KEYS.biblePos));
            if (saved && saved.b >= 1 && saved.c >= 1) return { b: saved.b | 0, c: saved.c | 0 };
        } catch (e) {}
        return { b: 1, c: 1 };
    }

    function setBibleMessage(message, withRetry) {
        if (!DOM.bibleContent) return;
        DOM.bibleContent.innerHTML = '';
        DOM.bibleContent.appendChild(el('p', 'list-empty', message));
        if (withRetry) {
            const wrap = el('div', 'info-action');
            const btn = el('button', 'cta-button', '다시 시도');
            btn.type = 'button';
            btn.dataset.action = 'bible-retry';
            wrap.appendChild(btn);
            DOM.bibleContent.appendChild(wrap);
        }
        if (DOM.bibleNav) DOM.bibleNav.innerHTML = '';
    }

    function fillSelect(select, items) {
        select.innerHTML = '';
        const frag = document.createDocumentFragment();
        items.forEach(([value, label]) => {
            const option = document.createElement('option');
            option.value = value; option.textContent = label;
            frag.appendChild(option);
        });
        select.appendChild(frag);
    }

    async function routeBible(args) {
        const token = ++Bible.token;

        if (args.length === 0) {
            const saved = readBiblePos();
            navigate(`#/bible/${saved.b}/${saved.c}`, true);
            return;
        }

        let bookNo = parseInt(args[0], 10);
        let chapNo = parseInt(args[1], 10);
        let verseNo = parseInt(args[2], 10);
        const typing = args[2] === 'type';

        if (!Bible.index || !Bible.books.has(bookNo)) setBibleMessage('말씀을 불러오는 중입니다...');

        try {
            const index = await loadBibleIndex();
            if (token !== Bible.token) return;

            if (!(bookNo >= 1 && bookNo <= index.books.length)) bookNo = 1;
            const meta = index.books[bookNo - 1];
            if (!(chapNo >= 1 && chapNo <= meta.chapters)) chapNo = 1;

            if (DOM.bookSelect && DOM.bookSelect.options.length === 0) {
                fillSelect(DOM.bookSelect, index.books.map((b, i) => [i + 1, b.name]));
            }

            const book = await loadBibleBook(bookNo);
            if (token !== Bible.token) return;

            const verses = book[chapNo - 1] || [];
            if (!(verseNo >= 1 && verseNo <= verses.length)) verseNo = null;

            Bible.current = { b: bookNo, c: chapNo };
            storeSet(STORE_KEYS.biblePos, JSON.stringify(Bible.current));

            if (DOM.bookSelect) DOM.bookSelect.value = bookNo;
            if (DOM.chapterSelect) {
                fillSelect(DOM.chapterSelect, Array.from({ length: meta.chapters }, (_, i) => [i + 1, `${i + 1}장`]));
                DOM.chapterSelect.value = chapNo;
            }
            if (DOM.verseSelect) {
                fillSelect(DOM.verseSelect, [['all', '전체']].concat(verses.map((_, i) => [i + 1, `${i + 1}절`])));
                DOM.verseSelect.value = verseNo || 'all';
            }

            setTypingMode(typing);
            renderBibleNavButtons(index, bookNo, chapNo, typing ? '/type' : '');
            if (typing) {
                renderTyping(meta.name, bookNo, chapNo, verses);
                setTitle(`${meta.name} ${chapNo}장 타자 연습`);
            } else {
                renderBibleVerses(meta.name, chapNo, verses);
                setTitle(`${meta.name} ${chapNo}장`);
                if (verseNo) highlightVerse(verseNo, false);
            }
        } catch (err) {
            console.error('Bible data fetch failed:', err);
            if (token === Bible.token) setBibleMessage('말씀을 불러오지 못했습니다. 연결 상태를 확인해 주세요.', true);
        }
    }

    function renderBibleVerses(bookName, chapNo, verses) {
        const container = DOM.bibleContent;
        if (!container) return;
        container.innerHTML = '';
        const frag = document.createDocumentFragment();
        if (DOM.bibleHeroTitle) DOM.bibleHeroTitle.textContent = `${bookName} ${chapNo}장`;
        verses.forEach((text, i) => {
            const row = el('div', 'verse-row');
            row.dataset.verse = i + 1;
            row.appendChild(el('span', 'verse-num', i + 1));
            const wrapper = el('div', 'verse-text-wrapper');
            wrapper.appendChild(el('span', 'verse-text', text));
            row.appendChild(wrapper);
            frag.appendChild(row);
        });
        container.appendChild(frag);
        if (DOM.bibleScrollContainer) DOM.bibleScrollContainer.scrollTop = 0;
        if (DOM.bibleHeaderWrap) DOM.bibleHeaderWrap.classList.remove('is-hidden');
        Share.ctx = { name: bookName, chap: chapNo, verses: verses };
        Share.picked = [];
        Share.bar = null;
    }

    const SHARE_W = 1080;
    const SHARE_H = 1920;
    const SHARE_MAX = 5;
    const SHARE_BGS = [
        { src: 'img/photos/bible.jpg' },
        { src: 'img/photos/prayer-01.jpg' },
        { src: 'img/photos/prayer-02.jpg' },
        { src: 'img/photos/prayer-03.jpg' },
        { src: 'img/photos/prayer-04.jpg' },
        { src: 'img/photos/prayer-05.jpg' },
        { src: 'img/photos/music.jpg' },
        { src: 'img/photos/info.jpg' },
        { color: '#16233f', label: '남색' },
        { color: '#f6f1e6', label: '아이보리', dark: true },
        { color: '#ffffff', label: '흰색', dark: true },
        { color: '#141414', label: '검정' },
        { color: '#e9dcc6', label: '베이지', dark: true },
        { color: '#6b4a2f', label: '갈색' },
        { color: '#8f6a14', label: '금색' },
        { color: '#4d6b57', label: '초록' },
        { color: '#dfe9ee', label: '하늘색', dark: true },
        { color: '#3f5f86', label: '파랑' },
        { color: '#f1dcdc', label: '분홍', dark: true },
        { color: '#7a4b5b', label: '자주' },
        { color: '#f3e7bd', label: '연노랑', dark: true },
        { color: '#dcd6ea', label: '연보라', dark: true },
        { color: '#8b8a85', label: '회색' },
        { color: '#5d5a3c', label: '올리브' }
    ];
    const Share = { ctx: null, picked: [], bar: null, item: null, bg: 0, blob: null, url: null, name: '', token: 0, images: {} };

    function shareRefText() {
        const list = Share.picked;
        let range = String(list[0]);
        const contiguous = list.every((v, i) => i === 0 || v === list[i - 1] + 1);
        if (list.length > 1) range = contiguous ? `${list[0]}-${list[list.length - 1]}` : list.join(', ');
        return `${Share.ctx.name} ${Share.ctx.chap}:${range}`;
    }

    function shareSyncRows() {
        if (!DOM.bibleContent) return;
        DOM.bibleContent.querySelectorAll('.verse-row').forEach((row) => {
            row.classList.toggle('verse-picked', Share.picked.indexOf(Number(row.dataset.verse)) !== -1);
        });
        if (Share.bar) { Share.bar.remove(); Share.bar = null; }
        if (Share.picked.length === 0) return;
        const last = DOM.bibleContent.querySelector(`.verse-row[data-verse="${Share.picked[Share.picked.length - 1]}"]`);
        if (!last) return;
        const bar = el('div', 'verse-share-bar');
        bar.appendChild(el('span', 'verse-share-ref', shareRefText()));
        const make = el('button', 'verse-share-make');
        make.type = 'button';
        make.dataset.action = 'verse-share-open';
        make.appendChild(iconEl('image'));
        make.appendChild(el('span', null, '이미지 만들기'));
        bar.appendChild(make);
        const clear = el('button', 'verse-share-clear');
        clear.type = 'button';
        clear.dataset.action = 'verse-share-clear';
        clear.setAttribute('aria-label', '선택 해제');
        clear.appendChild(iconEl('x'));
        bar.appendChild(clear);
        last.after(bar);
        renderIcons(bar);
        Share.bar = bar;
    }

    function sharePickRow(row) {
        const no = Number(row.dataset.verse);
        const at = Share.picked.indexOf(no);
        if (at !== -1) Share.picked.splice(at, 1);
        else if (Share.picked.length >= SHARE_MAX) { showToast(`한 번에 ${SHARE_MAX}절까지 담을 수 있어요.`); return; }
        else { Share.picked.push(no); Share.picked.sort((a, b) => a - b); }
        shareSyncRows();
    }

    function shareClear() {
        Share.picked = [];
        shareSyncRows();
    }

    function shareLoadImage(src) {
        if (Share.images[src]) return Share.images[src];
        Share.images[src] = new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => { delete Share.images[src]; reject(new Error('image load failed')); };
            img.src = src;
        });
        return Share.images[src];
    }

    function shareWrap(ctx, text, maxWidth) {
        const lines = [];
        let line = '';
        text.split(/\s+/).filter(Boolean).forEach((word) => {
            const next = line ? `${line} ${word}` : word;
            if (ctx.measureText(next).width <= maxWidth) { line = next; return; }
            if (line) lines.push(line);
            line = word;
            while (ctx.measureText(line).width > maxWidth && line.length > 1) {
                let cut = line.length - 1;
                while (cut > 1 && ctx.measureText(line.slice(0, cut)).width > maxWidth) cut--;
                lines.push(line.slice(0, cut));
                line = line.slice(cut);
            }
        });
        if (line) lines.push(line);
        return lines;
    }

    function shareBalance(ctx, text, maxWidth) {
        const base = shareWrap(ctx, text, maxWidth);
        if (base.length < 2) return base;
        let lo = maxWidth * 0.55;
        let hi = maxWidth;
        let best = base;
        for (let i = 0; i < 7; i++) {
            const mid = (lo + hi) / 2;
            const tryLines = shareWrap(ctx, text, mid);
            if (tryLines.length <= base.length) { best = tryLines; hi = mid; } else lo = mid;
        }
        return best;
    }

    function shareTint(img, color, size) {
        const c = document.createElement('canvas');
        c.width = size; c.height = size;
        const x = c.getContext('2d');
        x.drawImage(img, 0, 0, size, size);
        x.globalCompositeOperation = 'source-in';
        x.fillStyle = color;
        x.fillRect(0, 0, size, size);
        return c;
    }

    async function shareDraw() {
        const bg = SHARE_BGS[Share.bg];
        const item = Share.item;
        const text = item.text;
        const ref = item.ref;
        const serif = '"Noto Serif KR", "Nanum Myeongjo", serif';
        const sans = '"Pretendard Variable", Pretendard, -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
        const logoFont = '"Cormorant Garamond", "Noto Serif KR", serif';

        const waits = [];
        if (document.fonts && document.fonts.load) {
            waits.push(document.fonts.load(`600 60px ${serif}`, text));
            waits.push(document.fonts.load(`600 36px ${sans}`, ref));
            waits.push(document.fonts.load(`500 54px ${logoFont}`, 'Dear Lord'));
        }
        const photoP = bg.src ? shareLoadImage(bg.src) : Promise.resolve(null);
        const iconP = shareLoadImage('img/DearLoadIcon_White.png').catch(() => null);
        await Promise.all(waits.map((p) => p.catch(() => null)));
        const photo = await photoP;
        const icon = await iconP;

        const square = Share.square;
        const SHARE_H = square ? 1080 : 1920;
        const canvas = document.createElement('canvas');
        canvas.width = SHARE_W;
        canvas.height = SHARE_H;
        const ctx = canvas.getContext('2d');
        const ink = bg.dark ? '#1d1c1a' : '#ffffff';
        const soft = bg.dark ? 'rgba(29, 28, 26, 0.62)' : 'rgba(255, 255, 255, 0.78)';
        const gold = bg.dark ? '#8f6a14' : '#f0d489';

        if (photo) {
            const scale = Math.max(SHARE_W / photo.naturalWidth, SHARE_H / photo.naturalHeight);
            const w = photo.naturalWidth * scale;
            const hgt = photo.naturalHeight * scale;
            ctx.drawImage(photo, (SHARE_W - w) / 2, (SHARE_H - hgt) / 2, w, hgt);
            ctx.fillStyle = 'rgba(12, 12, 16, 0.42)';
            ctx.fillRect(0, 0, SHARE_W, SHARE_H);
            const shade = ctx.createLinearGradient(0, 0, 0, SHARE_H);
            shade.addColorStop(0, 'rgba(0, 0, 0, 0.38)');
            shade.addColorStop(0.3, 'rgba(0, 0, 0, 0)');
            shade.addColorStop(0.7, 'rgba(0, 0, 0, 0)');
            shade.addColorStop(1, 'rgba(0, 0, 0, 0.5)');
            ctx.fillStyle = shade;
            ctx.fillRect(0, 0, SHARE_W, SHARE_H);
        } else {
            ctx.fillStyle = bg.color;
            ctx.fillRect(0, 0, SHARE_W, SHARE_H);
        }

        const maxWidth = 860;
        const maxHeight = square ? 540 : 900;
        let size = square ? 56 : 66;
        let lines = [];
        let lineH = 0;
        for (; size >= (square ? 20 : 26); size -= 2) {
            ctx.font = `600 ${size}px ${serif}`;
            lines = [];
            if (item.keepLines) {
                text.split('\n').forEach((part) => {
                    if (!part.trim()) { lines.push(''); return; }
                    shareBalance(ctx, part.trim(), maxWidth).forEach((line) => lines.push(line));
                });
            } else {
                lines = shareBalance(ctx, text, maxWidth);
            }
            lineH = Math.round(size * 1.66);
            if (lines.reduce((sum, line) => sum + (line ? lineH : lineH * 0.5), 0) <= maxHeight) break;
        }

        const blockH = lines.reduce((sum, line) => sum + (line ? lineH : lineH * 0.5), 0);
        const refGap = square ? 62 : 78;
        const barGap = square ? 52 : 70;
        const total = barGap + blockH + refGap + 44;
        let y = Math.round(((square ? 880 : SHARE_H - 20) - total) / 2);

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (photo) { ctx.shadowColor = 'rgba(0, 0, 0, 0.45)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 2; }

        ctx.fillStyle = gold;
        ctx.fillRect(SHARE_W / 2 - 34, y, 68, 4);
        y += barGap;

        ctx.fillStyle = ink;
        ctx.font = `600 ${size}px ${serif}`;
        let lineY = y;
        lines.forEach((line) => {
            if (!line) { lineY += lineH * 0.5; return; }
            ctx.fillText(line, SHARE_W / 2, lineY + lineH / 2);
            lineY += lineH;
        });
        y += blockH + refGap;

        ctx.font = `600 38px ${sans}`;
        ctx.fillStyle = ink;
        ctx.fillText(ref, SHARE_W / 2, y);
        ctx.font = `500 26px ${sans}`;
        ctx.fillStyle = soft;
        ctx.fillText(item.sub, SHARE_W / 2, y + 50);

        const brandY = square ? 912 : 1590;
        ctx.font = `500 50px ${logoFont}`;
        const brandW = ctx.measureText('Dear Lord').width;
        const iconSize = icon ? 46 : 0;
        const gap = icon ? 14 : 0;
        const startX = (SHARE_W - (iconSize + gap + brandW)) / 2;
        ctx.globalAlpha = 0.92;
        if (icon) ctx.drawImage(bg.dark ? shareTint(icon, ink, 92) : icon, startX, brandY - iconSize / 2 - 2, iconSize, iconSize);
        ctx.textAlign = 'left';
        ctx.fillStyle = ink;
        ctx.fillText('Dear Lord', startX + iconSize + gap, brandY);
        ctx.globalAlpha = 1;

        ctx.textAlign = 'center';
        ctx.font = `500 22px ${sans}`;
        ctx.fillStyle = soft;
        const site = 'DEARLORD.KR';
        const track = 9;
        const siteW = Array.prototype.reduce.call(site, (sum, ch) => sum + ctx.measureText(ch).width, 0) + track * (site.length - 1);
        let siteX = (SHARE_W - siteW) / 2;
        ctx.textAlign = 'left';
        Array.prototype.forEach.call(site, (ch) => {
            ctx.fillText(ch, siteX, brandY + (square ? 54 : 60));
            siteX += ctx.measureText(ch).width + track;
        });
        ctx.textAlign = 'center';
        ctx.font = `500 24px ${sans}`;
        ctx.fillText('© 2026 비콘랩스. All rights reserved.', SHARE_W / 2, SHARE_H - (square ? 40 : 64));

        return new Promise((resolve, reject) => {
            canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('toBlob failed'))), 'image/jpeg', 0.93);
        });
    }

    async function shareRender() {
        const token = ++Share.token;
        const img = $('verse-share-img');
        const modal = $('verse-share-modal');
        if (modal) modal.classList.add('is-busy');
        try {
            const blob = await shareDraw();
            if (token !== Share.token) return;
            if (Share.url) URL.revokeObjectURL(Share.url);
            Share.blob = blob;
            Share.url = URL.createObjectURL(blob);
            Share.square = !!Share.square;
            Share.name = `DearLord_${Share.square ? '1x1_' : ''}${Share.item.ref.replace(/[:\s,]+/g, '_')}.jpg`;
            if (img) img.src = Share.url;
            const send = $('verse-share-send');
            if (send) {
                let ok = false;
                try { ok = !!(navigator.canShare && navigator.canShare({ files: [new File([blob], Share.name, { type: 'image/jpeg' })] })); } catch (e) {}
                send.hidden = !ok;
            }
        } catch (err) {
            console.error('Share image failed:', err);
            if (token === Share.token) showToast('이미지를 만들지 못했습니다. 다시 시도해 주세요.');
        } finally {
            if (token === Share.token && modal) modal.classList.remove('is-busy');
        }
    }

    function shareRenderBgs() {
        const box = $('verse-share-bgs');
        if (!box) return;
        if (!box.children.length) {
            const rows = [['사진', el('div', 'share-bg-list')], ['단색', el('div', 'share-bg-list')]];
            SHARE_BGS.forEach((bg, i) => {
                const btn = el('button', 'share-bg');
                btn.type = 'button';
                btn.dataset.action = 'verse-share-bg';
                btn.dataset.index = i;
                btn.setAttribute('aria-label', bg.label ? `${bg.label} 배경` : `사진 배경 ${i + 1}`);
                if (bg.label) btn.title = bg.label;
                if (bg.src) btn.style.backgroundImage = `url("${bg.src}")`;
                else btn.style.backgroundColor = bg.color;
                rows[bg.src ? 0 : 1][1].appendChild(btn);
            });
            rows.forEach(([label, list]) => {
                const row = el('div', 'share-bg-row');
                row.appendChild(el('span', 'share-bg-label', label));
                row.appendChild(list);
                box.appendChild(row);
            });
        }
        Array.prototype.forEach.call(box.querySelectorAll('.share-bg'), (btn) => {
            const on = Number(btn.dataset.index) === Share.bg;
            btn.classList.toggle('is-on', on);
            btn.setAttribute('aria-pressed', String(on));
        });
    }

    function shareOpen() {
        if (Typing.on) { showToast('타자 연습을 끄고 절을 눌러 선택해 주세요.'); return; }
        if (!Share.ctx || Share.picked.length === 0) { showToast('공유할 절을 눌러 선택해 주세요.'); return; }
        Share.item = {
            text: Share.picked.map((no) => Share.ctx.verses[no - 1]).join(' '),
            keepLines: false,
            ref: shareRefText(),
            sub: '개역한글'
        };
        shareShow('말씀 공유');
    }

    function shareShow(title) {
        const modal = $('verse-share-modal');
        if (!modal) return;
        const head = modal.querySelector('.share-head h3');
        if (head) head.textContent = title;
        modal.setAttribute('aria-label', `${title} 이미지`);
        shareRenderBgs();
        shareSyncRatio();
        modal.classList.add('show');
        modal.setAttribute('aria-hidden', 'false');
        shareRender();
    }

    function shareClose() {
        const modal = $('verse-share-modal');
        if (!modal) return;
        modal.classList.remove('show');
        modal.setAttribute('aria-hidden', 'true');
    }

    function shareSetRatio(target) {
        const square = target.dataset.ratio === 'square';
        if (square === !!Share.square) return;
        Share.square = square;
        shareSyncRatio();
        shareRender();
    }

    function shareSyncRatio() {
        const modal = $('verse-share-modal');
        if (!modal) return;
        const square = !!Share.square;
        modal.classList.toggle('is-square', square);
        Array.prototype.forEach.call(modal.querySelectorAll('.share-ratio button'), (btn) => {
            const on = (btn.dataset.ratio === 'square') === square;
            btn.classList.toggle('is-on', on);
            btn.setAttribute('aria-pressed', String(on));
        });
        const note = modal.querySelector('.share-note');
        if (note) note.textContent = square ? '정사각형(1080×1080)으로 저장돼요.' : '인스타그램 스토리 비율(1080×1920)로 저장돼요.';
    }

    function shareSetBg(target) {
        const index = Number(target.dataset.index);
        if (!(index >= 0 && index < SHARE_BGS.length) || index === Share.bg) return;
        Share.bg = index;
        shareRenderBgs();
        shareRender();
    }

    function shareSave() {
        if (!Share.blob || !Share.url) return;
        const link = document.createElement('a');
        link.href = Share.url;
        link.download = Share.name;
        document.body.appendChild(link);
        link.click();
        link.remove();
        showToast(isInAppBrowser() ? '저장이 안 되면 이미지를 길게 눌러 저장해 주세요.' : '이미지를 저장했습니다.');
    }

    function shareSend() {
        if (!Share.blob || !navigator.share) return;
        const file = new File([Share.blob], Share.name, { type: 'image/jpeg' });
        navigator.share({ files: [file] }).catch(() => {});
    }

    function chapterLink(label, iconName, iconFirst, href) {
        let node;
        if (href) {
            node = el('a', 'nav-action-btn');
            node.href = href;
        } else {
            node = el('button', 'nav-action-btn');
            node.type = 'button';
            node.disabled = true;
        }
        if (iconFirst) node.appendChild(iconEl(iconName));
        node.appendChild(document.createTextNode(iconFirst ? ` ${label}` : `${label} `));
        if (!iconFirst) node.appendChild(iconEl(iconName));
        return node;
    }

    function renderBibleNavButtons(index, bookNo, chapNo, suffix) {
        suffix = suffix || '';
        const nav = DOM.bibleNav;
        if (!nav) return;
        nav.innerHTML = '';
        const chapters = index.books[bookNo - 1].chapters;

        let prevHref = null;
        if (chapNo > 1) prevHref = `#/bible/${bookNo}/${chapNo - 1}`;
        else if (bookNo > 1) prevHref = `#/bible/${bookNo - 1}/${index.books[bookNo - 2].chapters}`;

        let nextHref = null;
        if (chapNo < chapters) nextHref = `#/bible/${bookNo}/${chapNo + 1}`;
        else if (bookNo < index.books.length) nextHref = `#/bible/${bookNo + 1}/1`;

        if (prevHref) prevHref += suffix;
        if (nextHref) nextHref += suffix;
        Typing.nextHref = nextHref;
        nav.appendChild(chapterLink('이전 장', 'chevron-left', true, prevHref));
        nav.appendChild(el('span', 'prayer-counter', `${chapNo} / ${chapters}`));
        nav.appendChild(chapterLink('다음 장', 'chevron-right', false, nextHref));
        renderIcons(nav);
    }

    function highlightVerse(verseNo, smooth) {
        document.querySelectorAll('.verse-row.verse-highlight').forEach(row => row.classList.remove('verse-highlight'));
        if (DOM.bibleHeaderWrap) DOM.bibleHeaderWrap.classList.remove('is-hidden');
        if (!verseNo) {
            if (DOM.bibleScrollContainer) DOM.bibleScrollContainer.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
            return;
        }
        const targetRow = document.querySelector(`.verse-row[data-verse="${verseNo}"]`);
        if (targetRow) {
            targetRow.classList.add('verse-highlight');
            targetRow.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
        }
    }

    function initBibleEvents() {
        if (DOM.bookSelect) DOM.bookSelect.addEventListener('change', () => navigate(`#/bible/${DOM.bookSelect.value}/1${Typing.on ? '/type' : ''}`));
        if (DOM.chapterSelect) DOM.chapterSelect.addEventListener('change', () => {
            if (Bible.current) navigate(`#/bible/${Bible.current.b}/${DOM.chapterSelect.value}${Typing.on ? '/type' : ''}`);
        });
        if (DOM.verseSelect) DOM.verseSelect.addEventListener('change', () => {
            if (!Bible.current) return;
            const value = DOM.verseSelect.value;
            const verseNo = value === 'all' ? null : parseInt(value, 10);
            if (Typing.on) { if (verseNo) typingJump(verseNo - 1); return; }
            history.replaceState(null, '', `#/bible/${Bible.current.b}/${Bible.current.c}${verseNo ? '/' + verseNo : ''}`);
            highlightVerse(verseNo, true);
        });

        if (DOM.bibleContent) DOM.bibleContent.addEventListener('click', (e) => {
            if (Typing.on || !e.target.closest) return;
            if (e.target.closest('.verse-share-bar')) return;
            const row = e.target.closest('.verse-row');
            if (!row || !row.dataset.verse) return;
            const sel = window.getSelection ? String(window.getSelection()) : '';
            if (sel) return;
            sharePickRow(row);
        });
        const shareModal = $('verse-share-modal');
        if (shareModal) shareModal.addEventListener('click', (e) => { if (e.target === shareModal) shareClose(); });

        let lastScrollTop = 0;
        let scrollTicking = false;
        if (DOM.bibleScrollContainer) {
            DOM.bibleScrollContainer.addEventListener('scroll', () => {
                if (scrollTicking) return;
                scrollTicking = true;
                requestAnimationFrame(() => {
                    const st = DOM.bibleScrollContainer.scrollTop;
                    const limit = (DOM.bibleHero ? DOM.bibleHero.offsetHeight : 0) + 60;
                    if (DOM.bibleHeaderWrap) DOM.bibleHeaderWrap.classList.toggle('is-hidden', st > lastScrollTop && st > limit);
                    lastScrollTop = st <= 0 ? 0 : st;
                    scrollTicking = false;
                });
            }, { passive: true });
        }
    }

    const Typing = {
        on: false, key: '', name: '', verses: [], idx: 0,
        keys: 0, ms: 0, chars: 0, errs: 0,
        errSet: null, lastTs: 0, nextHref: null,
        row: null, input: null, line: null, stats: null
    };

    const T_CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
    const T_JUNG = ['ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅗㅏ', 'ㅗㅐ', 'ㅗㅣ', 'ㅛ', 'ㅜ', 'ㅜㅓ', 'ㅜㅔ', 'ㅜㅣ', 'ㅠ', 'ㅡ', 'ㅡㅣ', 'ㅣ'];
    const T_JONG = ['', 'ㄱ', 'ㄲ', 'ㄱㅅ', 'ㄴ', 'ㄴㅈ', 'ㄴㅎ', 'ㄷ', 'ㄹ', 'ㄹㄱ', 'ㄹㅁ', 'ㄹㅂ', 'ㄹㅅ', 'ㄹㅌ', 'ㄹㅍ', 'ㄹㅎ', 'ㅁ', 'ㅂ', 'ㅂㅅ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
    const T_COMPAT = {
        'ㄳ': 'ㄱㅅ', 'ㄵ': 'ㄴㅈ', 'ㄶ': 'ㄴㅎ', 'ㄺ': 'ㄹㄱ', 'ㄻ': 'ㄹㅁ', 'ㄼ': 'ㄹㅂ', 'ㄽ': 'ㄹㅅ', 'ㄾ': 'ㄹㅌ', 'ㄿ': 'ㄹㅍ', 'ㅀ': 'ㄹㅎ', 'ㅄ': 'ㅂㅅ',
        'ㅘ': 'ㅗㅏ', 'ㅙ': 'ㅗㅐ', 'ㅚ': 'ㅗㅣ', 'ㅝ': 'ㅜㅓ', 'ㅞ': 'ㅜㅔ', 'ㅟ': 'ㅜㅣ', 'ㅢ': 'ㅡㅣ'
    };

    function typingKeys(ch) {
        const code = ch.charCodeAt(0) - 0xAC00;
        if (code >= 0 && code < 11172) {
            return T_CHO[Math.floor(code / 588)] + T_JUNG[Math.floor((code % 588) / 28)] + T_JONG[code % 28];
        }
        return T_COMPAT[ch] || ch;
    }

    function typingKeyCount(text) {
        let n = 0;
        for (let i = 0; i < text.length; i++) n += typingKeys(text[i]).length;
        return n;
    }

    function typingJudge(typed, target) {
        const states = [];
        for (let i = 0; i < typed.length; i++) {
            const want = target[i];
            if (want === undefined) { states.push('bad'); continue; }
            if (typed[i] === want) { states.push('ok'); continue; }
            if (i < typed.length - 1) { states.push('bad'); continue; }
            const ahead = typingKeys(want) + (target[i + 1] !== undefined ? typingKeys(target[i + 1]) : '');
            states.push(ahead.indexOf(typingKeys(typed[i])) === 0 ? 'wait' : 'last');
        }
        return states;
    }

    function readTypingStore() {
        try {
            const data = JSON.parse(storeGet(STORE_KEYS.typing));
            if (data && typeof data === 'object') return { p: data.p || {}, d: data.d || {} };
        } catch (e) {}
        return { p: {}, d: {} };
    }

    function saveTypingPos() {
        const store = readTypingStore();
        store.p[Typing.key] = [Typing.idx, Typing.keys, Math.round(Typing.ms), Typing.chars, Typing.errs];
        storeSet(STORE_KEYS.typing, JSON.stringify(store));
    }

    function setTypingMode(on) {
        if (Typing.on === on) return;
        Typing.on = on;
        root.classList.toggle('is-typing', on);
        if (!on) {
            root.classList.remove('typing-focus');
            Typing.row = Typing.input = Typing.line = Typing.stats = null;
        }
        const btn = $('typing-toggle');
        if (btn) {
            btn.setAttribute('aria-pressed', on ? 'true' : 'false');
            btn.setAttribute('aria-label', on ? '타자 연습 끝내기' : '타자 연습');
        }
    }

    function toggleTyping() {
        if (!Bible.current) return;
        navigate(`#/bible/${Bible.current.b}/${Bible.current.c}${Typing.on ? '' : '/type'}`);
    }

    function typingRate(keys, ms) {
        return ms >= 2000 ? Math.round(keys / (ms / 60000)) : 0;
    }

    function typingAccuracy(chars, errs) {
        return chars > 0 ? Math.max(0, Math.round(((chars - errs) / chars) * 100)) : 100;
    }

    function formatDuration(ms) {
        const sec = Math.max(0, Math.round(ms / 1000));
        const m = Math.floor(sec / 60);
        return m > 0 ? `${m}분 ${sec % 60}초` : `${sec}초`;
    }

    function renderTyping(bookName, bookNo, chapNo, verses) {
        const T = Typing;
        T.key = `${bookNo}-${chapNo}`;
        T.name = `${bookName} ${chapNo}장`;
        T.verses = verses.map(v => String(v).replace(/[\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim());
        if (DOM.bibleHeroTitle) DOM.bibleHeroTitle.textContent = T.name;

        const store = readTypingStore();
        const pos = store.p[T.key];
        const done = store.d[T.key];
        T.idx = 0; T.keys = 0; T.ms = 0; T.chars = 0; T.errs = 0;
        if (Array.isArray(pos) && pos[0] >= 0 && pos[0] < T.verses.length) {
            T.idx = pos[0] | 0; T.keys = +pos[1] || 0; T.ms = +pos[2] || 0; T.chars = +pos[3] || 0; T.errs = +pos[4] || 0;
        } else if (Array.isArray(done)) {
            T.idx = T.verses.length;
        }
        drawTypingRows(Array.isArray(done) ? done : null);
        if (DOM.bibleScrollContainer) DOM.bibleScrollContainer.scrollTop = 0;
        if (DOM.bibleHeaderWrap) DOM.bibleHeaderWrap.classList.remove('is-hidden');
        if (T.idx > 0) requestAnimationFrame(() => typingScroll(false));
    }

    function drawTypingRows(doneRecord) {
        const T = Typing;
        const container = DOM.bibleContent;
        if (!container) return;
        container.innerHTML = '';
        T.row = T.input = T.line = T.stats = null;
        const frag = document.createDocumentFragment();
        T.verses.forEach((text, i) => {
            const row = el('div', 'verse-row ' + (i < T.idx ? 'is-done' : 'is-todo'));
            row.dataset.verse = i + 1;
            row.appendChild(el('span', 'verse-num', i + 1));
            const wrapper = el('div', 'verse-text-wrapper');
            wrapper.appendChild(el('span', 'verse-text', text));
            row.appendChild(wrapper);
            frag.appendChild(row);
        });
        container.appendChild(frag);
        if (T.idx >= T.verses.length) {
            if (doneRecord) showTypingResult(doneRecord[0], doneRecord[1], doneRecord[2]);
            else showTypingResult(typingRate(T.keys, T.ms), typingAccuracy(T.chars, T.errs), T.ms);
        } else {
            const finePointer = !!(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);
            activateTypingRow(finePointer);
        }
    }

    function activateTypingRow(focus) {
        const T = Typing;
        const container = DOM.bibleContent;
        const row = container && container.querySelector(`.verse-row[data-verse="${T.idx + 1}"]`);
        if (!row) return;
        row.className = 'verse-row is-current';
        const wrapper = row.querySelector('.verse-text-wrapper');
        wrapper.innerHTML = '';

        const line = el('div', 'verse-text typing-line');
        line.setAttribute('aria-hidden', 'true');
        const input = document.createElement('textarea');
        input.className = 'typing-input';
        input.rows = 1;
        input.setAttribute('aria-label', `${T.name} ${T.idx + 1}절 따라 치기: ${T.verses[T.idx]}`);
        input.setAttribute('autocomplete', 'off');
        input.setAttribute('autocorrect', 'off');
        input.setAttribute('autocapitalize', 'off');
        input.setAttribute('spellcheck', 'false');
        input.setAttribute('enterkeyhint', 'next');
        wrapper.appendChild(line);
        wrapper.appendChild(el('p', 'typing-hint', '이 절을 눌러 따라 쳐 보세요'));
        wrapper.appendChild(input);

        const stats = el('div', 'typing-stats');
        stats.setAttribute('aria-live', 'off');
        row.parentNode.insertBefore(stats, row);

        T.row = row; T.input = input; T.line = line; T.stats = stats;
        T.errSet = new Set();
        T.lastTs = 0;

        input.addEventListener('input', onTypingInput);
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') e.preventDefault();
            if (['ArrowLeft', 'ArrowUp', 'Home', 'PageUp'].includes(e.key)) e.preventDefault();
        });
        const blockInsert = (e) => { e.preventDefault(); showToast('붙여 넣기는 쓸 수 없습니다.'); };
        input.addEventListener('paste', blockInsert);
        input.addEventListener('drop', blockInsert);
        const caretToEnd = () => {
            const n = input.value.length;
            if (input.selectionStart !== n || input.selectionEnd !== n) input.setSelectionRange(n, n);
        };
        input.addEventListener('click', caretToEnd);
        input.addEventListener('focus', () => {
            root.classList.add('typing-focus');
            caretToEnd();
        });
        input.addEventListener('blur', () => {
            T.lastTs = 0;
            if (T.input === input) root.classList.remove('typing-focus');
        });

        drawTypingLine('', []);
        drawTypingStats(0, 0, 0);
        if (focus) input.focus({ preventScroll: true });
    }

    function drawTypingLine(typed, states) {
        const T = Typing;
        const target = T.verses[T.idx];
        const frag = document.createDocumentFragment();
        const n = Math.min(typed.length, target.length);
        for (let i = 0; i < n; i++) {
            const state = states[i];
            const ch = (state === 'wait' || state === 'last') ? typed[i] : target[i];
            frag.appendChild(el('span', 't-' + state, ch));
        }
        if (typed.length > target.length) frag.appendChild(el('span', 't-bad t-extra', typed.slice(target.length)));
        if (n < target.length) {
            frag.appendChild(el('span', 't-next', target[n]));
            if (n + 1 < target.length) frag.appendChild(el('span', 't-rest', target.slice(n + 1)));
        }
        T.line.innerHTML = '';
        T.line.appendChild(frag);
        T.row.classList.toggle('has-text', typed.length > 0);
    }

    function drawTypingStats(curKeys, curChars, curErrs) {
        const T = Typing;
        if (!T.stats) return;
        const rate = typingRate(T.keys + curKeys, T.ms);
        const chars = T.chars + curChars;
        const items = [
            [rate ? String(rate) : '–', '타'],
            [chars ? typingAccuracy(chars, T.errs + curErrs) + '%' : '–', '정확도'],
            [`${T.idx + 1} / ${T.verses.length}`, '절']
        ];
        T.stats.innerHTML = '';
        items.forEach(([value, label], i) => {
            const item = el('span', 'typing-stat');
            if (i === 1) item.appendChild(el('span', 'typing-stat-label', label + ' '));
            item.appendChild(el('b', '', value));
            if (i !== 1) item.appendChild(el('span', 'typing-stat-label', label));
            T.stats.appendChild(item);
        });
    }

    function onTypingInput() {
        const T = Typing;
        if (!T.input || !T.on) return;
        const now = performance.now();
        if (T.lastTs) T.ms += Math.min(now - T.lastTs, 3000);
        T.lastTs = now;

        const target = T.verses[T.idx];
        const typed = T.input.value.replace(/[\r\n]/g, '').replace(/^\s+/, '');
        const states = typingJudge(typed, target);
        let curKeys = 0;
        states.forEach((state, i) => {
            if (state === 'bad' && i < target.length) T.errSet.add(i);
            else if (state === 'ok') curKeys += typingKeys(target[i]).length;
        });

        if (typed === target) { finishTypingVerse(); return; }
        drawTypingLine(typed, states);
        drawTypingStats(curKeys, Math.min(typed.length, target.length), T.errSet.size);
    }

    function finishTypingVerse() {
        const T = Typing;
        const target = T.verses[T.idx];
        T.keys += typingKeyCount(target);
        T.chars += target.length;
        T.errs += T.errSet.size;

        const row = T.row;
        const oldInput = T.input;
        if (T.stats) T.stats.remove();
        row.className = 'verse-row is-done';
        const wrapper = row.querySelector('.verse-text-wrapper');
        T.row = T.input = T.line = T.stats = null;
        T.idx += 1;

        if (T.idx >= T.verses.length) {
            if (oldInput) oldInput.blur();
            wrapper.innerHTML = '';
            wrapper.appendChild(el('span', 'verse-text', target));
            const rate = typingRate(T.keys, T.ms);
            const acc = typingAccuracy(T.chars, T.errs);
            const store = readTypingStore();
            delete store.p[T.key];
            store.d[T.key] = [rate, acc, Math.round(T.ms)];
            storeSet(STORE_KEYS.typing, JSON.stringify(store));
            showTypingResult(rate, acc, T.ms);
            const card = DOM.bibleContent.querySelector('.typing-result');
            if (card) card.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
            return;
        }

        saveTypingPos();
        activateTypingRow(true);
        wrapper.innerHTML = '';
        wrapper.appendChild(el('span', 'verse-text', target));
        if (DOM.verseSelect) DOM.verseSelect.value = 'all';
        typingScroll(true);
    }

    function typingScroll(smooth) {
        const T = Typing;
        const scroller = DOM.bibleScrollContainer;
        if (!scroller || !T.stats) return;
        const vv = window.visualViewport;
        const visible = vv ? vv.height : window.innerHeight;
        const wanted = Math.max(150, Math.min(visible * 0.3, 260));
        const delta = T.stats.getBoundingClientRect().top - wanted;
        if (Math.abs(delta) < 4) return;
        scroller.scrollTo({ top: scroller.scrollTop + delta, behavior: smooth && !reduceMotion ? 'smooth' : 'auto' });
    }

    function typingJump(index) {
        const T = Typing;
        if (!(index >= 0 && index < T.verses.length)) return;
        T.idx = index;
        saveTypingPos();
        drawTypingRows(null);
        requestAnimationFrame(() => typingScroll(false));
    }

    function typingRestart() {
        const T = Typing;
        if (!T.on) return;
        T.idx = 0; T.keys = 0; T.ms = 0; T.chars = 0; T.errs = 0;
        saveTypingPos();
        drawTypingRows(null);
        if (DOM.bibleScrollContainer) DOM.bibleScrollContainer.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    }

    function showTypingResult(rate, acc, ms) {
        const T = Typing;
        const container = DOM.bibleContent;
        if (!container) return;
        const card = el('div', 'typing-result');
        card.appendChild(el('p', 'typing-result-title', `${T.name}을 모두 따라 쳤습니다`));
        const grid = el('div', 'typing-result-grid');
        [[rate ? String(rate) : '–', '분당 타수'], [acc + '%', '정확도'], [formatDuration(ms), '걸린 시간']].forEach(([value, label]) => {
            const cell = el('div', 'typing-result-cell');
            cell.appendChild(el('b', '', value));
            cell.appendChild(el('span', '', label));
            grid.appendChild(cell);
        });
        card.appendChild(grid);
        const buttons = el('div', 'typing-result-actions');
        const again = el('button', 'nav-action-btn', '다시 치기');
        again.type = 'button';
        again.dataset.action = 'typing-restart';
        buttons.appendChild(again);
        if (T.nextHref) {
            const next = el('a', 'cta-button', '다음 장');
            next.href = T.nextHref;
            buttons.appendChild(next);
        }
        card.appendChild(buttons);
        container.appendChild(card);
    }

    function initTypingEvents() {
        if (window.visualViewport) {
            window.visualViewport.addEventListener('resize', () => {
                if (Typing.on && Typing.input && document.activeElement === Typing.input) typingScroll(false);
            });
        }
    }

    function hasPrayerData() { return typeof prayerData !== 'undefined' && Array.isArray(prayerData); }

    function getSearchTerm() { return DOM.searchInput ? DOM.searchInput.value.toLowerCase().trim() : ''; }

    function setPrayerChrome(showSearch, backHref) {
        if (DOM.searchContainer) DOM.searchContainer.hidden = !showSearch;
        if (DOM.backContainer) DOM.backContainer.hidden = !backHref;
        if (DOM.backBtn && backHref) DOM.backBtn.setAttribute('href', backHref);
    }

    function prayerPhoto(category) {
        const no = ((parseInt(category.id, 10) || 1) - 1) % 5 + 1;
        return `img/photos/prayer-${pad2(no)}.jpg`;
    }

    function scrollPrayerTop() {
        if (DOM.prayerScroll) DOM.prayerScroll.scrollTop = 0;
    }

    function setPrayerHero(category, eyebrow, title, sub) {
        if (!DOM.prayerHero) return;
        DOM.prayerHero.hidden = false;
        DOM.prayerHero.style.backgroundImage = `url("${prayerPhoto(category)}")`;
        DOM.prayerHero.dataset.photo = String(((parseInt(category.id, 10) || 1) - 1) % 5 + 1);
        if (DOM.prayerHeroEyebrow) DOM.prayerHeroEyebrow.textContent = eyebrow;
        if (DOM.prayerHeroTitle) DOM.prayerHeroTitle.textContent = title;
        if (DOM.prayerHeroSub) DOM.prayerHeroSub.textContent = sub;
    }

    function setPrayerHomeHero() {
        if (!DOM.prayerHero) return;
        DOM.prayerHero.hidden = false;
        DOM.prayerHero.style.backgroundImage = 'url("img/photos/prayer-01.jpg")';
        DOM.prayerHero.dataset.photo = '1';
        if (DOM.prayerHeroEyebrow) DOM.prayerHeroEyebrow.textContent = 'Prayer';
        if (DOM.prayerHeroTitle) DOM.prayerHeroTitle.textContent = '상황별 기도';
        if (DOM.prayerHeroSub) DOM.prayerHeroSub.textContent = '상황에 맞게 드리는 기도';
    }

    function plainNo(id) {
        const n = parseInt(id, 10);
        return isNaN(n) ? String(id) : String(n);
    }

    function browserItem(href, idxText, labelText, subText) {
        const a = el('a', 'browser-item');
        a.href = href;
        a.appendChild(el('span', 'idx', idxText));
        if (subText) {
            const wrap = el('div', 'browser-item-text');
            wrap.appendChild(el('span', 'label', labelText));
            wrap.appendChild(el('span', 'browser-item-cat', subText));
            a.appendChild(wrap);
        } else {
            a.appendChild(el('span', 'label', labelText));
        }
        return a;
    }

    function routePrayer(args) {
        if (!hasPrayerData() || !DOM.browser) return;

        const category = args[0] ? prayerData.find(c => c.id === args[0]) : null;
        if (args[0] && !category) { navigate('#/prayer', true); return; }
        if (!category) { renderPrayerHome(); return; }

        if (args[1]) {
            const index = category.list.findIndex(item => item.id === args[1]);
            if (index < 0) { navigate(`#/prayer/${category.id}`, true); return; }
            renderPrayerDetail(category, index);
            return;
        }
        renderPrayerList(category);
    }

    function renderPrayerHome() {
        const term = getSearchTerm();
        if (term) renderSearchResults(term);
        else renderCategoryIndex();
    }

    function renderCategoryIndex() {
        setPrayerChrome(true, null);
        setPrayerHomeHero();
        DOM.browser.innerHTML = '';
        const panel = el('div', 'glass-list fade-in');
        prayerData.forEach(cat => {
            panel.appendChild(browserItem(`#/prayer/${cat.id}`, plainNo(cat.id), cat.category, `기도문 ${cat.list.length}편`));
        });
        DOM.browser.appendChild(panel);
        scrollPrayerTop();
    }

    function renderPrayerList(category) {
        setPrayerChrome(false, '#/prayer');
        setPrayerHero(category, `Prayer ${category.id}`, category.category, `기도문 ${category.list.length}편`);
        setTitle(category.category);
        DOM.browser.innerHTML = '';
        const panel = el('div', 'glass-list fade-in');
        panel.style.setProperty('--tint', `url("${new URL(prayerPhoto(category), document.baseURI).href}")`);
        category.list.forEach(item => {
            panel.appendChild(browserItem(`#/prayer/${category.id}/${item.id}`, plainNo(item.id), item.title));
        });
        DOM.browser.appendChild(panel);
        scrollPrayerTop();
    }

    function renderSearchResults(term) {
        setPrayerChrome(true, null);
        setPrayerHomeHero();
        const results = [];
        prayerData.forEach(cat => {
            cat.list.forEach(item => {
                if (item.title.toLowerCase().includes(term) || item.content.toLowerCase().includes(term)) results.push({ item, cat });
            });
        });

        DOM.browser.innerHTML = '';
        DOM.browser.appendChild(el('h2', 'browser-section-title is-small', `검색 결과 (${results.length})`));
        if (results.length === 0) {
            DOM.browser.appendChild(el('p', 'list-empty', `'${term}'에 대한 검색 결과가 없습니다.`));
            return;
        }
        const panel = el('div', 'glass-list fade-in');
        results.forEach(res => {
            panel.appendChild(browserItem(`#/prayer/${res.cat.id}/${res.item.id}`, plainNo(res.item.id), res.item.title, res.cat.category));
        });
        DOM.browser.appendChild(panel);
        scrollPrayerTop();
    }

    function prayerNavLink(label, iconName, iconFirst, href) {
        return chapterLink(label, iconName, iconFirst, href);
    }

    function renderPrayerDetail(category, index) {
        const prayer = category.list[index];
        setPrayerChrome(false, getSearchTerm() ? '#/prayer' : `#/prayer/${category.id}`);
        setPrayerHero(category, category.category, prayer.title, `${index + 1} / ${category.list.length}`);
        setTitle(prayer.title);

        DOM.browser.innerHTML = '';
        const view = el('article', 'prayer-view-content fade-in');

        const controls = el('div', 'font-controls-container');
        [['copy-page-link', 'link', '이 기도문 주소 복사'], ['font-dec', 'minus', '글자 축소'], ['font-inc', 'plus', '글자 확대']].forEach(([action, icon, label]) => {
            const btn = el('button', 'font-btn');
            btn.type = 'button';
            btn.dataset.action = action;
            btn.setAttribute('aria-label', label);
            if (icon === 'minus' || icon === 'plus') {
                const glyph = el('span', icon === 'plus' ? 'font-glyph is-large' : 'font-glyph', '가');
                glyph.setAttribute('aria-hidden', 'true');
                btn.appendChild(glyph);
            } else {
                btn.appendChild(iconEl(icon));
            }
            controls.appendChild(btn);
        });
        view.appendChild(controls);

        const content = el('div', null, prayer.content);
        content.id = 'prayer-text';
        view.appendChild(content);
        view.appendChild(el('div', 'prayer-ending', '예수님의 이름으로 기도합니다. 아멘.'));

        const nav = el('div', 'prayer-nav-buttons');
        const prev = category.list[index - 1];
        const next = category.list[index + 1];
        nav.appendChild(prayerNavLink('이전', 'chevron-left', true, prev ? `#/prayer/${category.id}/${prev.id}` : null));
        nav.appendChild(el('span', 'prayer-counter', `${index + 1} / ${category.list.length}`));
        nav.appendChild(prayerNavLink('다음', 'chevron-right', false, next ? `#/prayer/${category.id}/${next.id}` : null));
        view.appendChild(nav);

        DOM.browser.appendChild(view);
        renderIcons(view);
        scrollPrayerTop();
    }

    const scripts = [
        { start: "00:02.5", end: "00:04.5", text: "심령이 가난한 자는 복이 있나니" },
        { start: "00:05.5", end: "00:07.5", text: "천국이 그들의 것임이요" },
        { start: "00:10.0", end: "00:11.7", text: "애통하는 자는 복이 있나니" },
        { start: "00:13.5", end: "00:15.7", text: "그들이 위로를 받을 것임이요" },
        { start: "00:17.7", end: "00:20", text: "온유한 자는 복이 있나니" },
        { start: "00:21.3", end: "00:24.5", text: "그들이 땅을 기업으로\n받을 것임이요" },
        { start: "00:25.0", end: "00:29.5", text: "의에 주리고 목마른 자는\n복이 있나니" },
        { start: "00:31.5", end: "00:34.7", text: "그들이 배부를 것임이요" },
        { start: "00:36.0", end: "00:39.0", text: "긍휼히 여기는 자는 복이 있나니" },
        { start: "00:39.5", end: "00:43.0", text: "그들이 긍휼히 여김을\n받을 것임이요" },
        { start: "00:45.0", end: "00:47.5", text: "마음이 청결한 자는 복이 있나니" },
        { start: "00:48.8", end: "00:52.0", text: "그들이 하나님을 볼 것임이요" },
        { start: "00:53.8", end: "00:57.0", text: "화평하게 하는 자는 복이 있나니" },
        { start: "00:57.5", end: "01:01.5", text: "그들이 하나님의 아들이라\n일컬음을 받을 것임이요" },
        { start: "01:03.0", end: "01:08.5", text: "의를 위하여 박해를 받는 자는\n복이 있나니" },
        { start: "01:10.5", end: "01:14.0", text: "천국이 그들의 것임이라" },
        { start: "01:18.3", end: "01:19.7", text: "나로 말미암아" },
        { start: "01:20.7", end: "01:22.7", text: "너희를 욕하고" },
        { start: "01:23.7", end: "01:25.7", text: "박해하고" },
        { start: "01:26.3", end: "01:30.5", text: "거짓으로 너희를 거슬러\n모든 악한 말을 할 때는" },
        { start: "01:31.0", end: "01:33.5", text: "너희에게 복이 있나니" },
        { start: "01:36.7", end: "01:40.0", text: "기뻐하고 즐거워하라" },
        { start: "01:41.3", end: "01:45.0", text: "하늘에서 너희의 상이 큼이라" },
        { start: "01:51.0", end: "01:55.0", text: "네, 이게 어떻게 지도죠?" },
        { start: "01:56.7", end: "01:58.5", text: "나를 찾고 싶을 때는" },
        { start: "01:59.5", end: "02:02.0", text: "방금 말한 이들을 찾아가면 돼" },
        { start: "02:10.0", end: "02:12.0", text: "다음은요?" },
        { start: "02:14.0", end: "02:20.0", text: "너희는 세상의 소금이라" }
    ];

    scripts.forEach(s => {
        s.start = timeToSec(s.start);
        if (s.end) s.end = timeToSec(s.end);
    });

    const DURATION = HOME_YT_END_TIME - HOME_YT_START_TIME;
    const FADE_OUT_SEC = 2;

    function homePlayerReady() {
        return YTState.homePlayer && typeof YTState.homePlayer.getCurrentTime === 'function';
    }

    function updateLyrics() {
        AppState.animationFrameId = requestAnimationFrame(updateLyrics);
        if (!homePlayerReady() || AppState.currentPage !== 'home') return;

        const state = YTState.homePlayer.getPlayerState();
        let rawTime = YTState.homePlayer.getCurrentTime();

        if (YTState.isReplaying) {
            if (rawTime < HOME_YT_END_TIME - 2) YTState.isReplaying = false;
            else return;
        }

        if (rawTime >= HOME_YT_END_TIME) {
            if (state === YT.PlayerState.PLAYING) YTState.homePlayer.pauseVideo();
            rawTime = HOME_YT_END_TIME;
            AppState.homeEnded = true;
            const overlay = $('home-yt-overlay');
            if (overlay && !overlay.classList.contains('show')) overlay.classList.add('show');
        } else if (state === YT.PlayerState.UNSTARTED || state === YT.PlayerState.CUED) {
            return;
        } else if (state === YT.PlayerState.PLAYING && rawTime < HOME_YT_START_TIME - 1) {
            YTState.homePlayer.seekTo(HOME_YT_START_TIME, true);
            return;
        }

        const now =Math.max(0, rawTime - HOME_YT_START_TIME);

        let targetVolume = 100;
        if (now >= DURATION - FADE_OUT_SEC && now <= DURATION) {
            targetVolume = Math.max(0, Math.min(100, Math.floor(((DURATION - now) / FADE_OUT_SEC) * 100)));
        } else if (now > DURATION) {
            targetVolume = 0;
        }
        if (YTState.homeVolume !== targetVolume) {
            YTState.homeVolume = targetVolume;
            YTState.homePlayer.setVolume(targetVolume);
        }

        let targetIdx = -1;
        for (let i = 0; i < scripts.length; i++) {
            const endTime = scripts[i].end ? scripts[i].end : (scripts[i + 1] ? scripts[i + 1].start : scripts[i].start + 3);
            if (now >= scripts[i].start && now < endTime) { targetIdx = i; break; }
        }

        if (targetIdx !== AppState.currentIdx) {
            AppState.currentIdx = targetIdx;
            if (!DOM.cText) return;
            if (targetIdx !== -1) {
                DOM.cText.textContent = scripts[targetIdx].text;
                DOM.cText.classList.add('active');
            } else {
                DOM.cText.classList.remove('active');
            }
        }
    }

    function syncHomeMedia() {
        const isHome = AppState.currentPage === 'home';
        const showMore = AppState.homeMoreVisible;

        const player = YTState.homePlayer;
        if (player && typeof player.pauseVideo === 'function') {
            if (isHome && showMore) { if (!AppState.homeEnded) player.playVideo(); }
            else player.pauseVideo();
        }

        if (isHome && !showMore && AppState.homeLit && !reduceMotion) bgPlay(bgCurrent());
        else Bg.list.forEach(v => v.pause());

        if (Intro.waiting && introActive()) introStep();
    }

    function setHomeActive() { syncHomeMedia(); }

    const BG_FADE = 0.3;
    const BG_RATE = 1;
    const BG_SWAP_FADE = '0.35s';
    const Bg = { list: [DOM.homeBgVideo, DOM.homeBgVideoB].filter(Boolean), cur: 0, fading: false };

    function bgCurrent() { return Bg.list[Bg.cur] || null; }

    function bgPlay(v) {
        if (!v) return;
        const p = v.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
    }

    function bgOnTime(e) {
        const v = e.target;
        if (v !== bgCurrent() || Bg.fading || !v.duration) return;
        if (v.duration - v.currentTime > BG_FADE) return;
        if (Bg.list.length < 2) { if (v.ended) { v.currentTime = 0; bgPlay(v); } return; }
        const next = Bg.list[1 - Bg.cur];
        Bg.fading = true;
        Bg.cur = 1 - Bg.cur;
        Bg.list.forEach(x => { x.style.transitionDuration = BG_SWAP_FADE; });
        try { next.currentTime = 0; } catch (err) {}
        bgPlay(next);
        setTimeout(() => {
            if (v === Bg.list[0]) v.classList.remove('is-playing');
            v.pause();
            Bg.fading = false;
        }, (BG_FADE + 0.4) * 1000);
    }

    function bgOnPlaying(e) {
        const v = e.target;
        if (v !== bgCurrent()) return;
        v.classList.add('is-playing');
        if (v === Bg.list[0] && Bg.list[1]) Bg.list[1].classList.remove('is-playing');
    }

    Bg.list.forEach(v => {
        v.defaultPlaybackRate = BG_RATE;
        v.playbackRate = BG_RATE;
        v.addEventListener('timeupdate', bgOnTime);
        v.addEventListener('ended', bgOnTime);
        v.addEventListener('playing', bgOnPlaying);
    });

    const INTRO_VERSES = [
        '태초에 하나님이 천지를 창조하시니라',
        '땅이 혼돈하고 공허하며 흑암이 깊음 위에 있고 하나님의 영은 수면 위에 운행하시니라',
        '하나님이 이르시되 빛이 있으라 하시니 빛이 있었고',
        '빛이 하나님이 보시기에 좋았더라 하나님이 빛과 어둠을 나누사',
        '하나님이 빛을 낮이라 부르시고 어둠을 밤이라 부르시니라 저녁이 되고 아침이 되니 이는 첫째 날이니라'
    ];
    const INTRO_LIGHT_AT = 2;
    const INTRO_TAGLINE = '말씀과 기도, 찬양을\n일상 속에서 가까이';
    const INTRO_SEEN_KEY = 'dearLordIntroSeen';
    const INTRO_SKIP_DAY_KEY = 'dearLordIntroSkipDay';
    const Intro = { idx: -1, timer: null, swapTimer: null, waiting: false, done: false, pendingStart: false };

    function introActive() {
        return AppState.currentPage === 'home' && !AppState.homeMoreVisible && !document.hidden;
    }

    function introSetLit(lit) {
        AppState.homeLit = lit;
        root.classList.toggle('home-dark', !lit);
        syncHomeMedia();
    }

    function introRender(text) {
        const box = DOM.introText;
        box.textContent = '';
        let n = 0;
        text.split('\n').forEach((line, li) => {
            if (li) box.appendChild(document.createElement('br'));
            line.split(' ').forEach((word, wi) => {
                if (wi) box.appendChild(document.createTextNode(' '));
                const span = document.createElement('span');
                span.className = 'w';
                span.style.setProperty('--i', n++);
                span.textContent = word;
                box.appendChild(span);
            });
        });
    }

    function introSyncUI() {
        root.classList.toggle('intro-playing', !Intro.done);
        if (!DOM.introProgress) return;
        Array.prototype.forEach.call(DOM.introProgress.children, (dot, i) => {
            dot.classList.toggle('is-past', i < Intro.idx);
            dot.classList.toggle('is-now', i === Intro.idx);
        });
    }

    function introSetRef(num) {
        const ref = DOM.introRef;
        if (!ref) return;
        if (!num) {
            ref.textContent = '';
            delete ref.dataset.num;
            return;
        }
        const next = document.createElement('span');
        next.className = 'n';
        next.textContent = num;
        let wrap = ref.querySelector('.intro-ref-num');
        if (!ref.dataset.num || !wrap) {
            ref.textContent = '';
            const book = document.createElement('span');
            book.textContent = 'GENESIS(창세기) 1:';
            wrap = document.createElement('span');
            wrap.className = 'intro-ref-num';
            wrap.appendChild(next);
            ref.appendChild(book);
            ref.appendChild(wrap);
        } else if (ref.dataset.num !== String(num)) {
            Array.prototype.forEach.call(wrap.querySelectorAll('.n'), (old) => {
                if (old.classList.contains('is-out')) { old.remove(); return; }
                old.classList.remove('is-in');
                old.classList.add('is-out');
                setTimeout(() => old.remove(), 1100);
            });
            next.classList.add('is-in');
            wrap.appendChild(next);
        }
        ref.dataset.num = String(num);
    }

    function introShow(text, num, instant) {
        if (!DOM.introBody || !DOM.introText) return;
        if (Intro.swapTimer) clearTimeout(Intro.swapTimer);
        const apply = () => {
            introRender(text);
            DOM.introText.classList.toggle('is-long', text.length > 40);
            introSetRef(num);
            DOM.introBody.classList.add('is-shown');
            DOM.introBody.classList.remove('ref-hold');
        };
        if (instant) { apply(); return; }
        const hold = !!(num && DOM.introRef && DOM.introRef.dataset.num && DOM.introBody.classList.contains('is-shown'));
        DOM.introBody.classList.toggle('ref-hold', hold);
        DOM.introBody.classList.remove('is-shown');
        Intro.swapTimer = setTimeout(apply, 750);
    }

    function introStep() {
        Intro.waiting = false;
        if (Intro.done) return;
        if (!introActive()) { Intro.waiting = true; return; }
        Intro.idx++;
        if (Intro.idx >= INTRO_VERSES.length) { introFinish(false); return; }
        if (Intro.idx === INTRO_LIGHT_AT) introSetLit(true);
        const text = INTRO_VERSES[Intro.idx];
        introShow(text, Intro.idx + 1, false);
        introSyncUI();
        Intro.timer = setTimeout(introStep, 4600 + text.length * 80);
    }

    function introFinish(instant) {
        if (Intro.timer) clearTimeout(Intro.timer);
        Intro.done = true;
        Intro.waiting = false;
        try { sessionStorage.setItem(INTRO_SEEN_KEY, '1'); } catch (e) {}
        if (!AppState.homeLit) introSetLit(true);
        introShow(INTRO_TAGLINE, 0, instant);
        introSyncUI();
        if (DOM.introReplay) DOM.introReplay.hidden = false;
        if (DOM.introBrand) DOM.introBrand.hidden = false;
    }

    function introToday() {
        const d = new Date();
        return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    }

    function introSkipToday() {
        storeSet(INTRO_SKIP_DAY_KEY, introToday());
        introFinish(false);
    }

    function introStart() {
        if (Intro.timer) clearTimeout(Intro.timer);
        if (Intro.swapTimer) clearTimeout(Intro.swapTimer);
        Intro.idx = -1;
        Intro.done = false;
        Intro.waiting = false;
        if (DOM.introReplay) DOM.introReplay.hidden = true;
        if (DOM.introBrand) DOM.introBrand.hidden = true;
        if (DOM.introBody) DOM.introBody.classList.remove('is-shown', 'ref-hold');
        introSetLit(false);
        introSyncUI();
        Intro.timer = setTimeout(introStep, 1400);
    }

    function introNext(e) {
        if (Intro.done || Intro.idx < 0) return;
        if (e.target.closest && e.target.closest('button, a')) return;
        if (Intro.timer) clearTimeout(Intro.timer);
        introStep();
    }

    function initIntro() {
        if (!DOM.introText) return;
        if (DOM.homeHero) DOM.homeHero.addEventListener('click', introNext);
        if (!(window.CSS && typeof window.CSS.registerProperty === 'function')) root.classList.add('no-veil-bloom');
        document.addEventListener('visibilitychange', syncHomeMedia);

        let seen = false;
        try { seen = sessionStorage.getItem(INTRO_SEEN_KEY) === '1'; } catch (e) {}
        if (storeGet(INTRO_SKIP_DAY_KEY) === introToday()) seen = true;
        if (seen) { introFinish(true); return; }

        introSetLit(false);
        if (DOM.splash && DOM.loadingText) Intro.pendingStart = true;
        else introStart();
    }

    function scrollHomeDown() {
        if (!DOM.homeScroll || !DOM.homeMore) return;
        DOM.homeScroll.scrollTo({ top: DOM.homeMore.offsetTop, behavior: reduceMotion ? 'auto' : 'smooth' });
    }

    function replayHomeYt() {
        if (!YTState.homePlayer || typeof YTState.homePlayer.seekTo !== 'function') return;
        YTState.isReplaying = true;
        AppState.homeEnded = false;
        YTState.homeVolume = 100;
        YTState.homePlayer.setVolume(100);
        YTState.homePlayer.seekTo(HOME_YT_START_TIME, true);
        YTState.homePlayer.playVideo();
        const overlay = $('home-yt-overlay');
        if (overlay) overlay.classList.remove('show');
    }

    function toggleHomeMute() {
        if (isInAppBrowser()) { showInAppWarning(); return; }
        if (!YTState.homePlayer || typeof YTState.homePlayer.isMuted !== 'function') return;
        if (YTState.homePlayer.isMuted()) {
            YTState.homePlayer.unMute();
            updateDynamicIcon('home-mute-wrap', 'volume-2');
            if (YTState.player && YTState.isReady && YTState.player.getPlayerState() === YT.PlayerState.PLAYING) YTState.player.pauseVideo();
        } else {
            YTState.homePlayer.mute();
            updateDynamicIcon('home-mute-wrap', 'volume-x');
        }
    }

    function isInAppBrowser() {
        const ua = navigator.userAgent.toLowerCase();
        if (/kakao/i.test(ua)) return false;
        const isAppString = /instagram|facebook|fb|line|twitter|barcelona|threads|fban|fbav|fb_iab|wv/.test(ua);
        const isIOSWebView = /(iphone|ipod|ipad).*applewebkit(?!.*safari)/.test(ua);
        return isAppString || isIOSWebView;
    }

    function showInAppWarning() { const modal = $('inapp-warning-modal'); if (modal) modal.classList.add('show'); }
    function closeInAppWarning() { const modal = $('inapp-warning-modal'); if (modal) modal.classList.remove('show'); }

    function getSongs() { return window.ytPlaylistData || []; }

    function renderMusicList() {
        if (!DOM.musicList) return;
        DOM.musicList.innerHTML = '';
        const frag = document.createDocumentFragment();
        getSongs().forEach((song, index) => {
            const li = document.createElement('li');
            const btn = el('button', 'music-item');
            btn.type = 'button';
            btn.dataset.action = 'play-song';
            btn.dataset.index = index;
            btn.dataset.search = `${song.title} ${song.artist}`.toLowerCase();

            btn.appendChild(el('span', 'music-no', String(index + 1)));

            const img = el('img', 'music-thumb');
            img.loading = 'lazy';
            img.alt = '';
            img.src = `https://img.youtube.com/vi/${song.id}/mqdefault.jpg`;
            btn.appendChild(img);

            const text = el('span', 'music-item-text');
            text.appendChild(el('span', 'p-title', song.title));
            text.appendChild(el('span', 'p-artist', song.artist));
            btn.appendChild(text);

            li.appendChild(btn);
            frag.appendChild(li);
        });
        DOM.musicList.appendChild(frag);
        if (DOM.musicCount) DOM.musicCount.textContent = `찬양 ${getSongs().length}곡`;
        setMusicView(storeGet(STORE_KEYS.musicView) === 'list' ? 'list' : 'grid', false);
    }

    function setMusicView(view, save) {
        if (!DOM.musicList) return;
        DOM.musicList.classList.toggle('is-compact', view === 'list');
        document.querySelectorAll('.view-toggle-btn').forEach(btn => {
            const on = btn.dataset.view === view;
            btn.classList.toggle('active', on);
            btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        if (save) storeSet(STORE_KEYS.musicView, view);
    }

    function filterMusicList() {
        if (!DOM.musicList || !DOM.musicSearch) return;
        const term = DOM.musicSearch.value.toLowerCase().trim();
        let visible = 0;
        DOM.musicList.querySelectorAll('.music-item').forEach(btn => {
            const match = !term || btn.dataset.search.includes(term);
            btn.parentElement.hidden = !match;
            if (match) visible++;
        });
        if (DOM.musicEmpty) {
            DOM.musicEmpty.hidden = visible > 0;
            DOM.musicEmpty.textContent = visible > 0 ? '' : `'${term}'에 대한 검색 결과가 없습니다.`;
        }
    }

    function renderFsPlaylist() {
        const ul = $('fs-playlist-ul');
        if (!ul) return;
        ul.innerHTML = '';
        const frag = document.createDocumentFragment();
        getSongs().forEach((song, index) => {
            const li = el('li', 'fs-playlist-item');
            li.dataset.action = 'play-song';
            li.dataset.index = index;
            li.setAttribute('role', 'button');
            li.tabIndex = 0;
            const art = el('span', 'p-art');
            const img = document.createElement('img');
            img.alt = '';
            img.loading = 'lazy';
            img.decoding = 'async';
            img.src = `https://img.youtube.com/vi/${song.id}/mqdefault.jpg`;
            art.appendChild(img);
            li.appendChild(art);
            const text = el('div', 'p-text');
            text.appendChild(el('div', 'p-title', song.title));
            text.appendChild(el('div', 'p-artist', song.artist));
            li.appendChild(text);
            const bars = el('span', 'p-bars');
            bars.setAttribute('aria-hidden', 'true');
            for (let i = 0; i < 3; i++) bars.appendChild(el('span'));
            li.appendChild(bars);
            frag.appendChild(li);
        });
        ul.appendChild(frag);
        const count = $('fs-playlist-count');
        if (count) count.textContent = `${getSongs().length}곡`;
    }

    function markCurrentSong() {
        const started = YTState.isVisible || YTState.isTucked;
        document.querySelectorAll('.music-item, .fs-playlist-item').forEach(item => {
            const isCurrent = started && parseInt(item.dataset.index, 10) === YTState.currentIdx;
            item.classList.toggle('active', isCurrent);
        });
    }

    function playSong(target) {
        const index = parseInt(target.dataset.index, 10);
        if (isNaN(index)) return;
        if (isInAppBrowser()) { showInAppWarning(); return; }
        if (!YTState.isReady || !YTState.player) {
            showToast('플레이어를 준비 중입니다. 잠시 후 다시 눌러 주세요.');
            return;
        }
        if (DOM.fsPlaylistOverlay && DOM.fsPlaylistOverlay.classList.contains('show')) toggleFsPlaylist();
        setMiniPlayerVisible(true);
        loadAndPlayYt(index);
    }

    function updatePlayerHeight() {
        const height = YTState.isVisible && DOM.miniPlayer ? DOM.miniPlayer.offsetHeight : 0;
        root.style.setProperty('--player-height', `${height}px`);
    }

    function setMiniPlayerVisible(visible) {
        if (YTState.isVisible === visible) return;
        YTState.isVisible = visible;
        if (DOM.miniPlayer) DOM.miniPlayer.classList.toggle('show', visible);
        if (visible) { setPlayerTucked(false); YTState.autoTucked = false; }
        updatePlayerHeight();
        markCurrentSong();
    }

    function setPlayerTucked(tucked) {
        YTState.isTucked = tucked;
        root.classList.toggle('player-tucked', tucked);
    }

    function showMiniPlayer() {
        if (YTState.isVisible) return;
        if (!YTState.isReady || !YTState.player || getSongs().length === 0) return;
        if (YTState.player.getPlayerState() !== YT.PlayerState.PLAYING) setArtworkPaused(true);
        setMiniPlayerVisible(true);
    }

    function onMusicNavClick(e) {
        if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        if (AppState.currentPage === 'music') showMiniPlayer();
    }

    function restoreLastSong() {
        const id = storeGet(STORE_KEYS.lastSong);
        if (!id) return;
        const index = getSongs().findIndex(song => song.id === id);
        if (index >= 0) YTState.currentIdx = index;
    }

    function hideMiniPlayer() {
        setPlayerTucked(true);
        setMiniPlayerVisible(false);
    }

    function setArtworkPaused(isPaused) {
        const wrap = document.querySelector('.fs-artwork-wrap');
        if (wrap) wrap.classList.toggle('paused', isPaused);
        root.classList.toggle('music-paused', isPaused);
    }

    function getYtThumbnailUrl(videoId) {
        const maxres = `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg`;
        const hq = `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
        return new Promise((resolve) => {
            const img = new Image();
            img.onload = function () { resolve(this.naturalWidth <= 120 ? hq : maxres); };
            img.onerror = () => resolve(hq);
            img.src = maxres;
        });
    }

    function onYouTubeIframeAPIReady() {
        const songs = getSongs();
        if (!YTState.player && songs.length > 0) {
            YTState.player = new YT.Player('yt-player-container', {
                height: '1', width: '1', videoId: songs[YTState.currentIdx].id,
                playerVars: { 'autoplay': 0, 'controls': 0, 'playsinline': 1, 'rel': 0 },
                events: { 'onReady': onYtPlayerReady, 'onStateChange': onYtPlayerStateChange, 'onError': onYtPlayerError }
            });
        }

        if (!YTState.homePlayer) {
            YTState.homePlayer = new YT.Player('home-yt-player', {
                videoId: HOME_YT_VIDEO_ID,
                playerVars: { 'autoplay': 0, 'mute': 1, 'controls': 0, 'disablekb': 1, 'fs': 0, 'modestbranding': 1, 'rel': 0, 'start': HOME_YT_START_TIME, 'playsinline': 1 },
                events: {
                    'onReady': () => { syncHomeMedia(); }
                }
            });
        }
    }

    function onYtPlayerReady() { YTState.isReady = true; updateYtUIInfo(); }

    function onYtPlayerStateChange(event) {
        if (event.data === YT.PlayerState.PLAYING) {
            updateDynamicIcon('gmp-playpause-wrap', 'pause');
            updateDynamicIcon('fs-playpause-wrap', 'pause');
            startYtProgressLoop();
            setArtworkPaused(false);
            if (!YTState.isTucked) setMiniPlayerVisible(true);
            if (YTState.homePlayer && typeof YTState.homePlayer.isMuted === 'function' && !YTState.homePlayer.isMuted()) toggleHomeMute();
        } else {
            updateDynamicIcon('gmp-playpause-wrap', 'play');
            updateDynamicIcon('fs-playpause-wrap', 'play');
            stopYtProgressLoop();
            if (event.data !== YT.PlayerState.BUFFERING) setArtworkPaused(true);
        }
        if (event.data === YT.PlayerState.ENDED) playNextYt(true);
    }

    function onYtPlayerError(event) { console.error('YouTube Player Error', event.data); playNextYt(); }

    function openFullscreenPlayer() {
        if (!DOM.fsPlayer) return;
        DOM.fsPlayer.classList.add('show');
        DOM.fsPlayer.setAttribute('aria-hidden', 'false');
        YTState.isFsVisible = true;
    }

    function closeFullscreenPlayer() {
        if (!DOM.fsPlayer) return;
        DOM.fsPlayer.classList.remove('show');
        DOM.fsPlayer.setAttribute('aria-hidden', 'true');
        YTState.isFsVisible = false;
        if (DOM.fsPlaylistOverlay && DOM.fsPlaylistOverlay.classList.contains('show')) toggleFsPlaylist();
    }

    function toggleFsPlaylist() {
        if (!DOM.fsPlaylistOverlay) return;
        const btn = $('fs-playlist-btn');
        const isOpen = DOM.fsPlaylistOverlay.classList.toggle('show');
        if (btn) btn.classList.toggle('active', isOpen);
    }

    function toggleYtPlayPause() {
        if (!YTState.isReady || !YTState.player) return;
        if (YTState.player.getPlayerState() === YT.PlayerState.PLAYING) YTState.player.pauseVideo();
        else YTState.player.playVideo();
    }

    function loadAndPlayYt(index) {
        const songs = getSongs();
        if (!YTState.isReady || !YTState.player) return;
        if (index < 0 || index >= songs.length) return;

        if (YTState.isLyricsFullMode) toggleFsLyricsMode();

        if (YTState.isShuffle && index !== YTState.currentIdx) YTState.playHistory.push(YTState.currentIdx);
        YTState.currentIdx = index; YTState.currentLyricIdx = -1;
        storeSet(STORE_KEYS.lastSong, songs[index].id);
        YTState.player.loadVideoById(songs[index].id);
        updateYtUIInfo();
    }

    function playNextYt(isAutoPlay) {
        const songs = getSongs();
        if (!YTState.isReady || songs.length === 0) return;
        if (isAutoPlay === true && YTState.repeatMode === 1) { YTState.player.seekTo(0); YTState.player.playVideo(); return; }
        let nextIdx = YTState.currentIdx;
        if (YTState.isShuffle) {
            YTState.playHistory.push(YTState.currentIdx);
            if (songs.length > 1) { do { nextIdx = Math.floor(Math.random() * songs.length); } while (nextIdx === YTState.currentIdx); }
        } else {
            nextIdx = (YTState.currentIdx + 1) % songs.length;
        }
        loadAndPlayYt(nextIdx);
    }

    function playPrevYt() {
        const songs = getSongs();
        if (!YTState.isReady || !YTState.player || songs.length === 0) return;
        if (YTState.player.getCurrentTime() > 3) { YTState.player.seekTo(0); return; }
        let prevIdx;
        if (YTState.isShuffle && YTState.playHistory.length > 0) prevIdx = YTState.playHistory.pop();
        else prevIdx = (YTState.currentIdx - 1 + songs.length) % songs.length;
        loadAndPlayYt(prevIdx);
    }

    function toggleYtShuffle() {
        YTState.isShuffle = !YTState.isShuffle;
        if (YTState.isShuffle) YTState.playHistory = [];
        ['gmp-shuffle', 'fs-shuffle'].forEach(id => { const btn = $(id); if (btn) btn.classList.toggle('active', YTState.isShuffle); });
    }

    function toggleYtRepeat() {
        YTState.repeatMode = (YTState.repeatMode + 1) % 2;
        const isOne = YTState.repeatMode === 1;
        updateDynamicIcon('gmp-repeat-wrap', isOne ? 'repeat-1' : 'repeat');
        updateDynamicIcon('fs-repeat-wrap', isOne ? 'repeat-1' : 'repeat');
        ['gmp-repeat', 'fs-repeat'].forEach(id => { const btn = $(id); if (btn) btn.classList.toggle('active', isOne); });
    }

    async function updateYtUIInfo() {
        const songs = getSongs();
        const song = songs[YTState.currentIdx];
        if (!song) return;

        const titleEl = $('gmp-title');
        const artistEl = $('gmp-artist');
        const thumbEl = $('gmp-thumbnail');
        if (titleEl) titleEl.textContent = song.title;
        if (artistEl) artistEl.textContent = song.artist;
        if (thumbEl) thumbEl.src = `https://img.youtube.com/vi/${song.id}/mqdefault.jpg`;
        const chipThumb = $('chip-thumbnail');
        if (chipThumb) chipThumb.src = `https://img.youtube.com/vi/${song.id}/mqdefault.jpg`;
        const chip = $('player-chip');
        if (chip) chip.setAttribute('aria-label', `찬양 플레이어 펼치기: ${song.title}`);

        if (DOM.fsTitle) DOM.fsTitle.textContent = song.title;
        if (DOM.fsArtist) DOM.fsArtist.textContent = song.artist;
        if (DOM.fsYtLink) DOM.fsYtLink.href = `https://www.youtube.com/watch?v=${song.id}`;

        markCurrentSong();

        if (DOM.fsLyricsContainer) {
            DOM.fsLyricsContainer.innerHTML = '';
            if (song.lyrics && song.lyrics.length > 0) {
                const frag = document.createDocumentFragment();
                song.lyrics.forEach((lyric, idx) => {
                    const div = el('div', 'fs-lyric-line', lyric.text);
                    div.id = `fs-lyric-${idx}`;
                    frag.appendChild(div);
                });
                DOM.fsLyricsContainer.appendChild(frag);
            } else {
                DOM.fsLyricsContainer.appendChild(el('div', 'fs-lyric-line current', ''));
            }
            DOM.fsLyricsContainer.style.setProperty('--lyric-idx', 0);
        }

        renderFullLyricsList(song.lyrics);
        YTState.currentLyricIdx = -1;

        const requestedIdx = YTState.currentIdx;
        const thumbUrl = await getYtThumbnailUrl(song.id);
        if (requestedIdx !== YTState.currentIdx) return;
        if (DOM.fsArtwork) DOM.fsArtwork.src = thumbUrl;
        if (DOM.fsBg) DOM.fsBg.style.backgroundImage = `url('${thumbUrl}')`;
    }

    function toggleFsLyricsMode() {
        YTState.isLyricsFullMode = !YTState.isLyricsFullMode;
        if (DOM.fsLyricsFocusArea) DOM.fsLyricsFocusArea.classList.toggle('hidden', YTState.isLyricsFullMode);
        if (DOM.fsLyricsFullArea) DOM.fsLyricsFullArea.classList.toggle('show', YTState.isLyricsFullMode);
        if (DOM.fsPlayer) DOM.fsPlayer.classList.toggle('lyrics-full', YTState.isLyricsFullMode);
        if (YTState.isLyricsFullMode) scrollFullLyricsToCurrentIdx(YTState.currentLyricIdx);
    }

    function setFsVideoMode(on) {
        YTState.isVideoMode = !!on;
        if (DOM.fsPlayer) DOM.fsPlayer.classList.toggle('video-mode', YTState.isVideoMode);
        const toggle = $('fs-mode-toggle');
        if (!toggle) return;
        Array.prototype.forEach.call(toggle.querySelectorAll('button'), (btn) => {
            const active = (btn.dataset.mode === 'video') === YTState.isVideoMode;
            btn.classList.toggle('is-on', active);
            btn.setAttribute('aria-pressed', String(active));
        });
    }

    function renderFullLyricsList(lyrics) {
        const container = DOM.fsLyricsFullList;
        if (!container) return;
        container.innerHTML = '';

        if (!lyrics || lyrics.length === 0) {
            container.appendChild(el('div', 'fs-lyrics-empty', '가사 정보가 없습니다'));
            return;
        }

        const frag = document.createDocumentFragment();
        lyrics.forEach((lyric, idx) => {
            const item = el('div', 'fs-full-lyric-item');
            item.dataset.index = idx;
            const textSpan = el('span', 'lyric-text', lyric.text);
            textSpan.dataset.action = 'player-seek-lyric';
            textSpan.dataset.start = lyric.start;
            item.appendChild(textSpan);
            frag.appendChild(item);
        });
        container.appendChild(frag);
    }

    function updateFullLyricsHighlight(newIdx) {
        const container = DOM.fsLyricsFullList;
        if (!container) return;

        container.querySelectorAll('.fs-full-lyric-item.current, .fs-full-lyric-item.prev, .fs-full-lyric-item.adj-next')
            .forEach(item => item.classList.remove('current', 'prev', 'adj-next'));
        if (newIdx < 0) return;

        const cur = container.querySelector(`.fs-full-lyric-item[data-index="${newIdx}"]`);
        const prev = container.querySelector(`.fs-full-lyric-item[data-index="${newIdx - 1}"]`);
        const next = container.querySelector(`.fs-full-lyric-item[data-index="${newIdx + 1}"]`);
        if (cur) cur.classList.add('current');
        if (prev) prev.classList.add('prev');
        if (next) next.classList.add('adj-next');

        if (YTState.isLyricsFullMode && cur) scrollFullLyricsToCurrentIdx(newIdx);
    }

    function scrollFullLyricsToCurrentIdx(idx) {
        const area = DOM.fsLyricsFullArea;
        const container = DOM.fsLyricsFullList;
        if (!area || !container || idx < 0) return;
        const target = container.querySelector(`.fs-full-lyric-item[data-index="${idx}"]`);
        if (!target) return;
        const areaRect = area.getBoundingClientRect();
        const itemRect = target.getBoundingClientRect();
        area.scrollBy({ top: itemRect.top - areaRect.top - areaRect.height / 2 + itemRect.height / 2, behavior: 'smooth' });
    }

    function seekToLyric(target) {
        if (!YTState.player || !YTState.isReady) return;
        const start = parseFloat(target.dataset.start);
        if (isNaN(start)) return;
        YTState.player.seekTo(start, true);
        if (YTState.player.getPlayerState() !== YT.PlayerState.PLAYING) YTState.player.playVideo();
    }

    function startYtProgressLoop() { if (!YTState.animFrameId) updateYtProgress(); }
    function stopYtProgressLoop() { if (YTState.animFrameId) { cancelAnimationFrame(YTState.animFrameId); YTState.animFrameId = null; } }

    function updateYtProgress() {
        YTState.animFrameId = requestAnimationFrame(updateYtProgress);
        if (!YTState.player || !YTState.isReady) return;

        const dur = YTState.player.getDuration(); const cur = YTState.player.getCurrentTime();
        if (!(dur > 0)) return;

        const percent = (cur / dur) * 100;
        const bar = $('gmp-progress-bar'); if (bar) bar.style.width = `${percent}%`;
        const fsBar = $('fs-progress-bar'); if (fsBar) fsBar.style.width = `${percent}%`;
        if (DOM.fsTimeCurrent) DOM.fsTimeCurrent.textContent = formatTime(cur);
        const formattedDur = formatTime(dur);
        if (DOM.fsTimeTotal && DOM.fsTimeTotal.textContent !== formattedDur) DOM.fsTimeTotal.textContent = formattedDur;

        const song = getSongs()[YTState.currentIdx];
        if (!song || !song.lyrics || song.lyrics.length === 0) return;

        let newIdx = -1;
        for (let i = 0; i < song.lyrics.length; i++) {
            if (cur >= song.lyrics[i].start) newIdx = i; else break;
        }
        if (newIdx === YTState.currentLyricIdx || newIdx === -1) return;

        const oldIdx = YTState.currentLyricIdx;
        YTState.currentLyricIdx = newIdx;

        [[oldIdx, 'current'], [oldIdx - 1, 'prev'], [oldIdx + 1, 'next']].forEach(([i, cls]) => {
            const line = $(`fs-lyric-${i}`); if (line) line.classList.remove(cls);
        });
        [[newIdx, 'current'], [newIdx - 1, 'prev'], [newIdx + 1, 'next']].forEach(([i, cls]) => {
            const line = $(`fs-lyric-${i}`); if (line) line.classList.add(cls);
        });
        if (DOM.fsLyricsContainer) DOM.fsLyricsContainer.style.setProperty('--lyric-idx', newIdx);

        updateFullLyricsHighlight(newIdx);
    }

    function seekYtProgress(container, event) {
        if (!YTState.player || !YTState.isReady) return;
        const rect = container.getBoundingClientRect();
        const pos = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
        const dur = YTState.player.getDuration();
        if (!(dur > 0)) return;
        YTState.player.seekTo(dur * pos, true);
        if (YTState.player.getPlayerState() !== YT.PlayerState.PLAYING) YTState.player.playVideo();
        const bar = $(container.dataset.bar); if (bar) bar.style.width = `${pos * 100}%`;
        if (DOM.fsTimeCurrent) DOM.fsTimeCurrent.textContent = formatTime(dur * pos);
    }

    function toggleEmailPolicy(button) {
        const policyText = $('email-policy-text');
        if (!policyText) return;
        const willShow = policyText.hidden;
        policyText.hidden = !willShow;
        if (button) button.setAttribute('aria-expanded', String(willShow));
        if (willShow && policyText.animate) {
            policyText.animate([{ opacity: 0, transform: 'translateY(-5px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 300, easing: 'ease-out' });
        }
    }

    const actions = {
        'home-replay': replayHomeYt,
        'home-scroll-down': scrollHomeDown,
        'intro-replay': introStart,
        'intro-skip': introSkipToday,
        'home-mute': toggleHomeMute,
        'font-dec': () => adjustFontSize(-0.1),
        'font-inc': () => adjustFontSize(0.1),
        'copy-site-link': () => copyLink(location.origin + location.pathname),
        'copy-page-link': () => copyLink(location.href),
        'toggle-email-policy': toggleEmailPolicy,
        'bible-retry': handleRoute,
        'typing-toggle': toggleTyping,
        'typing-restart': typingRestart,
        'verse-share-open': shareOpen,
        'verse-share-close': shareClose,
        'verse-share-clear': shareClear,
        'verse-share-bg': shareSetBg,
        'verse-share-ratio': shareSetRatio,
        'verse-share-save': shareSave,
        'verse-share-send': shareSend,
        'play-song': playSong,
        'music-view': (target) => setMusicView(target.dataset.view === 'list' ? 'list' : 'grid', true),
        'player-toggle': toggleYtPlayPause,
        'player-prev': playPrevYt,
        'player-next': () => playNextYt(false),
        'player-shuffle': toggleYtShuffle,
        'player-repeat': toggleYtRepeat,
        'player-open-fs': openFullscreenPlayer,
        'player-close-fs': closeFullscreenPlayer,
        'player-hide': hideMiniPlayer,
        'player-show': showMiniPlayer,
        'player-fs-playlist': toggleFsPlaylist,
        'player-lyrics-mode': toggleFsLyricsMode,
        'player-video-mode': (target) => setFsVideoMode(target.dataset.mode === 'video'),
        'player-seek-lyric': seekToLyric,
        'player-seek': seekYtProgress,
        'modal-close': closeInAppWarning,
        'modal-copy': () => { closeInAppWarning(); copyLink(location.href); }
    };

    function initEvents() {
        document.addEventListener('click', (e) => {
            const target = e.target.closest('[data-action]');
            if (!target) return;
            const handler = actions[target.dataset.action];
            if (handler) handler(target, e);
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                const modal = $('inapp-warning-modal');
                const shareModal = $('verse-share-modal');
                if (modal && modal.classList.contains('show')) closeInAppWarning();
                else if (shareModal && shareModal.classList.contains('show')) shareClose();
                else if (YTState.isFsVisible) closeFullscreenPlayer();
                return;
            }
            if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[role="button"][data-action]')) {
                e.preventDefault();
                e.target.click();
            }
        });

        const musicNav = $('nav-music');
        if (musicNav) musicNav.addEventListener('click', onMusicNavClick);
        if (DOM.fsPlayer) DOM.fsPlayer.addEventListener('click', (e) => {
            const overlay = DOM.fsPlaylistOverlay;
            if (!overlay || !overlay.classList.contains('show')) return;
            if (overlay.contains(e.target) || e.target.closest('button, a, [data-action]')) return;
            e.preventDefault();
            e.stopPropagation();
            toggleFsPlaylist();
        }, true);

        const modal = $('inapp-warning-modal');
        if (modal) modal.addEventListener('click', (e) => { if (e.target === modal) closeInAppWarning(); });

        if (DOM.searchInput) DOM.searchInput.addEventListener('input', () => {
            if (hasPrayerData() && DOM.browser) renderPrayerHome();
        });
        if (DOM.musicSearch) DOM.musicSearch.addEventListener('input', filterMusicList);

        if (DOM.miniPlayer && window.ResizeObserver) new ResizeObserver(updatePlayerHeight).observe(DOM.miniPlayer);
        window.addEventListener('resize', updatePlayerHeight);

        let chromeTicking = false;
        const queueChrome = () => {
            if (chromeTicking) return;
            chromeTicking = true;
            requestAnimationFrame(() => { chromeTicking = false; updateChrome(); });
        };
        document.addEventListener('scroll', queueChrome, true);
        window.addEventListener('resize', queueChrome);

        window.addEventListener('hashchange', handleRoute);
        window.addEventListener('beforeunload', () => {
            if (AppState.animationFrameId) cancelAnimationFrame(AppState.animationFrameId);
            stopYtProgressLoop();
        });
    }

    function initProtection() {
        if (IS_LOCAL) return;
        if (typeof DisableDevtool === 'function') DisableDevtool({ disableMenu: true, interval: 1000 });
        window.addEventListener('keydown', function (e) {
            const key = (e.key || '').toLowerCase();
            if ((e.ctrlKey && key === 'u') || (e.metaKey && e.altKey && key === 'u')) { e.preventDefault(); return; }
            if ((e.ctrlKey || e.metaKey) && (key === 's' || key === 'p')) { e.preventDefault(); }
        });
    }

    renderIcons();
    initFontSize();
    initIntro();

    initLoading();
    initBibleEvents();
    initTypingEvents();
    initEvents();
    initProtection();
    restoreLastSong();
    renderMusicList();
    renderFsPlaylist();
    handleRoute();
    updateLyrics();

    window.onYouTubeIframeAPIReady = onYouTubeIframeAPIReady;
    if (window.YT && window.YT.Player) onYouTubeIframeAPIReady();

})();
