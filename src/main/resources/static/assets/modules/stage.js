import { app } from '/assets/modules/context.js';
import { cascade } from '/assets/modules/effects.js';

/** Đầu trang cận cảnh: mục lục, tự chuyển sản phẩm và mở đúng trang chi tiết. */
export function initializeStage() {
    const hero = document.querySelector('.shop-hero');
    const track = hero?.querySelector('.spot-track');
    if (!track) return;
    const spots = [...track.children];
    const nav = hero.querySelector('.spot-nav');
    const buttons = [...nav.children];
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let current = 0;
    let pageLoaded = false;

    // Sang món ở xa (như từ món cuối về món đầu) thì đổi thẳng và hiện dần, không lướt qua mọi món ở giữa.
    // Chỉ tải ảnh món đang xem và hai món kề bên. Ảnh cũng là khuôn của vệt sáng (--photo) nên gắn cùng lúc;
    // crossorigin trên thẻ img khớp kiểu tải của mask để trình duyệt không tải hai lần.
    const loadPhotos = (index) => {
        for (const at of [index, index + 1, index - 1]) {
            const spot = spots[(at + spots.length) % spots.length];
            const photo = spot.querySelector('.spot-photo[data-src]');
            if (!photo) continue;
            const source = photo.dataset.src;
            photo.removeAttribute('data-src');
            photo.src = source;
            spot.querySelector('.spot-figure').style.setProperty('--photo', `url('${source}')`);
        }
    };
    const show = (index) => {
        loadPhotos(index);
        const far = Math.abs(index - current) > 2;
        track.scrollTo({ left: index * track.clientWidth, behavior: far || reducedMotion.matches ? 'instant' : 'smooth' });
        if (far && !reducedMotion.matches) track.animate({ opacity: [0, 1] }, { duration: 520, easing: 'ease-out' });
    };
    const stop = () => hero.classList.remove('is-auto');

    const findProduct = (sku) => [...app.state.products.values()].find((item) => item.sku === sku);
    const asked = new Set();
    // Danh mục chỉ tải trang đầu; món nằm ở trang sau được tải khi khách lướt tới để nút mở đúng trang chi tiết.
    const loadProduct = async (sku) => {
        if (asked.has(sku) || findProduct(sku)) return;
        asked.add(sku);
        try {
            const result = await app.api('/products', { anonymous: true, channel: 'hero-' + sku, query: { q: sku, size: 5, status: 'ACTIVE', grouped: true } });
            result.content.forEach((product) => app.state.products.set(product.id, product));
        } catch {
            asked.delete(sku);
        }
    };

    const observer = new IntersectionObserver(
        (entries) => {
            const visible = entries.find((entry) => entry.intersectionRatio >= 0.6);
            if (!visible) return;
            const arrived = spots.indexOf(visible.target);
            if (arrived !== current) {
                cascade(visible.target.querySelector('h2'), 'wave');
                loadProduct(visible.target.querySelector('[data-sku]').dataset.sku);
            }
            current = arrived;
            if (pageLoaded) loadPhotos(current);
            buttons.forEach((button, index) => button.setAttribute('aria-current', String(index === current)));
            // Màn hình hẹp: mục lục cuộn ngang, luôn giữ mục đang xem ở giữa.
            const tab = buttons[current];
            nav.scrollTo({
                left: tab.offsetLeft - (nav.clientWidth - tab.offsetWidth) / 2,
                behavior: reducedMotion.matches ? 'instant' : 'smooth',
            });
            spots.forEach((spot, index) => spot.classList.toggle('is-live', index === current));
        },
        { root: track, threshold: [0.6, 0.9] },
    );
    spots.forEach((spot) => observer.observe(spot));
    buttons.forEach((button, index) => button.addEventListener('click', () => {
            stop();
            show(index);
        }));

    // Khách đã chạm, cuộn ngang hoặc dùng bàn phím trong đầu trang thì dừng hẳn việc tự chuyển.
    ['pointerdown', 'keydown', 'focusin'].forEach((type) => hero.addEventListener(type, stop, { passive: true }));
    track.addEventListener('wheel', (event) => event.deltaX && stop(), { passive: true });
    // Xoay máy hoặc đổi cỡ cửa sổ: giữ nguyên sản phẩm đang xem.
    new ResizeObserver(() => track.scrollTo({ left: current * track.clientWidth, behavior: 'instant' })).observe(track);

    // Link mặc định tìm theo tên; khi danh mục đã tải và có đúng SKU thì mở thẳng trang chi tiết.
    track.addEventListener(
        'click',
        (event) => {
            const link = event.target.closest('[data-sku]');
            if (!link) return;
            const product = findProduct(link.dataset.sku);
            if (!product) return;
            link.href = app.productPagePath(product.id);
            link.dataset.productId = product.id;
            link.dataset.productLink = '';
            delete link.dataset.catalogLink;
        },
        true,
    );

    // Đầu trang khuất khỏi màn hình thì mọi chuyển động trong đó tạm dừng.
    new IntersectionObserver(([entry]) => hero.classList.toggle('is-away', entry.intersectionRatio < 0.5), {
        threshold: [0, 0.5],
    }).observe(hero);
    // Thanh tiến trình ở mục lục chạy đầy thì sang sản phẩm kế tiếp, nên tạm dừng thanh là tạm dừng tự chuyển.
    hero.addEventListener('animationend', (event) => {
        if (event.animationName === 'spot-progress') show((current + 1) % spots.length);
    });
    hero.classList.add('is-auto');
    // Món đầu hiện xong mới tải ảnh món kế, để không giành mạng với nó.
    const afterLoad = () => {
        pageLoaded = true;
        loadPhotos(current);
    };
    if (document.readyState === 'complete') afterLoad();
    else window.addEventListener('load', afterLoad, { once: true });

    if (!reducedMotion.matches) {
        if (!CSS.supports('animation-timeline: view()')) scrubWithScroll(track, spots);
        const flow = () => import('/assets/modules/flow.js').then(({ startFlow }) => startFlow(hero, track, spots)).catch(() => {});
        if (document.readyState === 'complete') flow();
        else window.addEventListener('load', flow, { once: true });
    }

    // Máy nghiêng nhẹ theo con trỏ trên thiết bị có chuột.
    if (reducedMotion.matches || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    let frame = 0;
    hero.addEventListener(
        'pointermove',
        (event) => {
            if (frame) return;
            frame = requestAnimationFrame(() => {
                frame = 0;
                const box = hero.getBoundingClientRect();
                hero.style.setProperty('--look-x', ((event.clientX - box.left) / box.width - 0.5).toFixed(3));
                hero.style.setProperty('--look-y', ((event.clientY - box.top) / box.height - 0.5).toFixed(3));
            });
        },
        { passive: true },
    );
    hero.addEventListener('pointerleave', () => {
        hero.style.setProperty('--look-x', '0');
        hero.style.setProperty('--look-y', '0');
    });
}

/** Safari trước bản 26 chưa có animation-timeline: cùng các khung hình trong effects.css nhưng tua theo vị trí cuộn. */
function scrubWithScroll(track, spots) {
    const text = (drift) => [
        { translate: drift + '% 0', opacity: 0 },
        { translate: '0 0', opacity: 1 },
        { translate: -drift + '% 0', opacity: 0 },
    ];
    const reels = spots.map((spot) =>
        [
            ['.spot-figure', [{ translate: '46% 6%', scale: 0.68 }, { translate: '0 0', scale: 1 }, { translate: '-34% 4%', scale: 1.22 }]],
            ['h2', text(26)],
            ['.spot-copy > p', text(55)],
            ['.spot-actions', text(85)],
        ].map(([selector, keyframes]) => {
            const reel = spot.querySelector(selector).animate(keyframes, { duration: 1000, fill: 'both' });
            reel.pause();
            return reel;
        }),
    );
    let frame = 0;
    const sync = () => {
        frame = 0;
        const position = track.scrollLeft / track.clientWidth;
        reels.forEach((group, index) => {
            const at = Math.max(0, Math.min(999, 500 + (position - index) * 500));
            group.forEach((reel) => { reel.currentTime = at; });
        });
    };
    track.addEventListener('scroll', () => { frame ||= requestAnimationFrame(sync); }, { passive: true });
    sync();
}
