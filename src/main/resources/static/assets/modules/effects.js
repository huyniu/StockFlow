import { app } from '/assets/modules/context.js';

/** Hiệu ứng khi mua hàng. Tất cả chỉ là phần nhìn: tắt đi thì chức năng vẫn chạy như thường. */
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let morph = Promise.resolve();

const onScreen = (element) => {
    const box = element?.getBoundingClientRect();
    return box && box.width > 0 && box.bottom > 0 && box.top < window.innerHeight ? box : null;
};

/** Ảnh trên thẻ phóng thẳng thành ảnh của trang chi tiết. */
export function morphToProduct(link, navigate) {
    const photo = link.querySelector('.product-card-img');
    if (!document.startViewTransition || reducedMotion.matches || !onScreen(photo)) return navigate();
    let navigation;
    photo.style.viewTransitionName = 'product-photo';
    const transition = document.startViewTransition(() => {
        photo.style.viewTransitionName = '';
        // Không chờ dữ liệu: khung trang chi tiết đã có sẵn ảnh của thẻ.
        navigation = navigate();
        navigation.catch(() => {});
        document.querySelector('.skeleton-detail-image')?.style.setProperty('view-transition-name', 'product-photo');
    });
    transition.ready.catch(() => {});
    morph = transition.finished.catch(() => {});
    return transition.updateCallbackDone.then(() => navigation);
}

/** Thay nội dung giữa chừng sẽ cắt ngang chuyển cảnh, nên trang chi tiết chờ lời hứa này trước khi vẽ. */
export const morphFinished = () => morph;

/** Ảnh sản phẩm bay theo đường cong vào nút giỏ hàng đang nhìn thấy. */
export function flyToCart(id) {
    if (reducedMotion.matches) return;
    const photo = app.state.shopTab === 'product'
        ? document.querySelector('#shop-product-main-image')
        : [...document.querySelectorAll('[data-product-link][data-product-id="' + Number(id) + '"] .product-card-img')].find(onScreen);
    const button = [...document.querySelectorAll('.shop-header .cart-trigger, .bottom-nav [data-action="open-cart"]')].find(onScreen);
    const target = onScreen(button);
    const from = onScreen(photo);
    if (!from || !target) return;

    const size = Math.min(from.width, from.height, 180);
    const x = from.left + from.width / 2 - size / 2;
    const y = from.top + from.height / 2 - size / 2;
    const moveX = target.left + target.width / 2 - (x + size / 2);
    const moveY = target.top + target.height / 2 - (y + size / 2);
    const carrier = document.createElement('div');
    carrier.className = 'cart-flight';
    carrier.setAttribute('aria-hidden', 'true');
    carrier.style.cssText = `left:${x}px;top:${y}px;width:${size}px;height:${size}px`;
    const copy = document.createElement('img');
    copy.src = photo.currentSrc || photo.src;
    copy.alt = '';
    carrier.append(copy);
    document.body.append(carrier);
    // Trục ngang và trục dọc chạy khác nhịp nên đường bay cong.
    const timing = { duration: 720, fill: 'forwards' };
    carrier.animate({ transform: ['none', `translateX(${moveX}px)`] }, { ...timing, easing: 'cubic-bezier(0.3, 0, 0.6, 1)' });
    copy.animate(
        [
            { transform: 'none', opacity: 1 },
            { transform: `translateY(${moveY * 0.25 - 46}px) scale(0.72) rotate(8deg)`, opacity: 1, offset: 0.45 },
            { transform: `translateY(${moveY}px) scale(0.12) rotate(24deg)`, opacity: 0.5 },
        ],
        { ...timing, easing: 'ease-in' },
    ).finished.catch(() => {}).then(() => {
        carrier.remove();
        burst(target.left + target.width / 2, target.top + target.height / 2, { count: 22, reach: 96 });
        button.animate({ transform: ['none', 'scale(1.24)', 'scale(0.94)', 'none'] }, { duration: 420, easing: 'ease-out' });
    });
}

/** Từng ký tự chuyển động nối nhau, xong thì trả lại chữ gốc. */
export function cascade(element, style) {
    if (reducedMotion.matches || !element || element.querySelector('.fx-letter')) return;
    const original = [...element.childNodes].map((node) => node.cloneNode(true));
    const letters = [];
    [...element.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE).forEach((node) => {
        const pieces = node.textContent.trim().split(/(\s+)/).map((word) => {
            if (!word.trim()) return word;
            const box = document.createElement('span');
            box.className = 'fx-word';
            box.append(...Array.from(word.normalize('NFC'), (character) => {
                const letter = document.createElement('span');
                letter.className = 'fx-letter';
                letter.textContent = character;
                letters.push(letter);
                return letter;
            }));
            return box;
        });
        node.replaceWith(...pieces);
    });
    if (!letters.length) return;
    const keyframes = style === 'wave'
        ? [{ transform: 'none' }, { transform: 'translateY(-16px) rotate(-5deg) scale(1.16)' }, { transform: 'none' }]
        : [
            { transform: 'perspective(400px) translateY(44px) rotateX(-95deg)', opacity: 0 },
            { transform: 'perspective(400px) translateY(-5px) rotateX(12deg)', opacity: 1, offset: 0.7 },
            { transform: 'none', opacity: 1 },
        ];
    const moves = letters.map((letter, index) => letter.animate(keyframes, {
        duration: style === 'wave' ? 460 : 620, delay: index * 24, fill: 'backwards', easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)',
    }));
    Promise.allSettled(moves.map((move) => move.finished)).then(() => {
        // Nội dung đã bị thay trong lúc chạy thì giữ nội dung mới.
        if (letters[0].isConnected && element.contains(letters[0])) element.replaceChildren(...original);
    });
}

/** Tia lửa và vòng sáng tỏa ra từ một điểm trên màn hình. */
function burst(x, y, { count = 12, reach = 64 } = {}) {
    const host = document.createElement('div');
    host.className = 'fx-burst';
    host.setAttribute('aria-hidden', 'true');
    host.style.cssText = `left:${x}px;top:${y}px`;
    const ring = document.createElement('b');
    const moves = [];
    host.append(ring);
    document.body.append(host);
    moves.push(ring.animate({ transform: ['scale(0.1)', 'scale(1)'], opacity: [0.9, 0] }, { duration: 560, easing: 'ease-out', fill: 'both' }));
    for (let index = 0; index < count; index++) {
        const spark = document.createElement('i');
        const angle = (index / count) * 360 + Math.random() * 18;
        const distance = reach * (0.6 + Math.random() * 0.6);
        host.append(spark);
        moves.push(spark.animate(
            [
                { transform: `rotate(${angle}deg) translateX(6px) scaleX(0.4)`, opacity: 1 },
                { transform: `rotate(${angle}deg) translateX(${distance * 0.75}px) scaleX(1.5)`, opacity: 1, offset: 0.45 },
                { transform: `rotate(${angle}deg) translateX(${distance}px) scaleX(0.1)`, opacity: 0 },
            ],
            { duration: 480 + Math.random() * 180, easing: 'cubic-bezier(0.1, 0.7, 0.3, 1)', fill: 'both' },
        ));
    }
    Promise.allSettled(moves.map((move) => move.finished)).then(() => host.remove());
}

/** Thẻ lật vào màn hình theo từng cột, rồi một vệt sáng quét qua ảnh. */
function watchArrivals(root) {
    const seen = new WeakSet();
    const order = new Map();
    // Trên máy tính, độ mờ của thẻ do .scroll-reveal lo cả lúc vào lẫn lúc ra; ở đây chỉ lật để hai bên không giành nhau.
    const fadedByCss = window.matchMedia('(hover: hover) and (min-width: 761px)');
    const arrivals = new IntersectionObserver((entries) => {
        order.clear();
        entries.filter((entry) => entry.isIntersecting).forEach((entry) => {
            const element = entry.target;
            arrivals.unobserve(element);
            if (reducedMotion.matches) return;
            if (element.matches('h2')) return cascade(element, 'fall');
            const column = order.get(Math.round(entry.boundingClientRect.top)) || 0;
            order.set(Math.round(entry.boundingClientRect.top), column + 1);
            const delay = column * 90;
            element.animate(
                {
                    transform: ['perspective(900px) translateY(90px) rotateX(-32deg) scale(0.86)', 'none'],
                    ...(fadedByCss.matches && element.matches('.product-card') ? {} : { opacity: [0, 1, 1] }),
                },
                { duration: 760, delay, easing: 'cubic-bezier(0.16, 0.9, 0.24, 1)', fill: 'backwards' },
            );
            const frame = element.querySelector('.product-card-img-wrap');
            if (!frame) return;
            const shine = document.createElement('i');
            shine.className = 'fx-shine';
            shine.setAttribute('aria-hidden', 'true');
            frame.append(shine);
            shine.animate(
                { transform: ['translateX(-120%) skewX(-18deg)', 'translateX(320%) skewX(-18deg)'] },
                { duration: 900, delay: delay + 380, easing: 'ease-in-out', fill: 'both' },
            ).finished.catch(() => {}).then(() => shine.remove());
        });
    });
    const collect = () => root.querySelectorAll('.product-card, .discovery-category, .discovery-heading h2, .shelf-heading h2').forEach((element) => {
        if (seen.has(element)) return;
        seen.add(element);
        arrivals.observe(element);
    });
    let queued = false;
    new MutationObserver(() => {
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => {
            queued = false;
            collect();
        });
    }).observe(root, { childList: true, subtree: true });
    collect();
}

/** Mở sản phẩm mới: các khối thông tin trượt lên lần lượt (không trượt ngang, kẻo trang rộng ra trên điện thoại). Đổi màu hay phiên bản của cùng sản phẩm thì không lặp lại. */
function watchDetail(body) {
    let shown = '';
    new MutationObserver(() => {
        const id = body.dataset.productId || '';
        if (!id) shown = '';
        if (!id || id === shown) return;
        shown = id;
        if (reducedMotion.matches) return;
        [...body.querySelectorAll('.shop-product-summary, .shop-product-summary > *, .product-service-strip > *')].slice(0, 14).forEach((element, index) =>
            element.animate(
                { transform: ['translateY(38px)', 'none'], opacity: [0, 1] },
                { duration: 520, delay: index * 55, easing: 'cubic-bezier(0.16, 0.9, 0.24, 1)', fill: 'backwards' },
            ));
    }).observe(body, { childList: true });
}

export function initializeEffects() {
    // Bật "Giảm chuyển động" giữa chừng: hiệu ứng đang chạy về đích ngay. Cuộn phim đang tạm dừng của đầu trang giữ nguyên.
    reducedMotion.addEventListener('change', () => {
        if (!reducedMotion.matches) return;
        document.getAnimations()
            .filter((move) => !(move instanceof CSSAnimation) && !(move instanceof CSSTransition) && move.playState === 'running')
            .forEach((move) => move.finish());
    });
    if (reducedMotion.matches) return;
    watchArrivals(document.querySelector('.shop-main'));
    watchDetail(document.querySelector('#shop-product-detail-body'));

    // Chạm vào nút hoặc liên kết trong cửa hàng: tia lửa tỏa ra từ đầu ngón tay. Bàn phím có detail bằng 0.
    document.addEventListener('click', (event) => {
        const control = event.target.closest('#storefront-view :is(button, a), .bottom-nav button, .cart-dialog button');
        if (!control || !event.detail || reducedMotion.matches) return;
        burst(event.clientX, event.clientY);
        control.closest('.bottom-nav')?.contains(control) && control.querySelector('svg')?.animate(
            { transform: ['none', 'translateY(-9px) scale(1.25)', 'translateY(2px) scale(0.94)', 'none'] },
            { duration: 460, easing: 'ease-out' },
        );
    }, true);

    // Bấm tim: trái tim nảy lên khi vừa được lưu.
    document.addEventListener('click', (event) => {
        const heart = event.target.closest('[data-action="toggle-wishlist"]');
        if (!heart || reducedMotion.matches) return;
        requestAnimationFrame(() => {
            if (heart.getAttribute('aria-pressed') !== 'true') return;
            heart.querySelector('svg')?.animate(
                { transform: ['scale(0.5)', 'scale(1.45) rotate(-10deg)', 'scale(0.9)', 'scale(1)'] },
                { duration: 520, easing: 'ease-out' },
            );
        });
    });

    // Thẻ nghiêng theo con trỏ và có đốm sáng đi theo.
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    let frame = 0;
    document.addEventListener(
        'pointermove',
        (event) => {
            const card = event.target.closest?.('.product-card');
            if (!card || frame) return;
            frame = requestAnimationFrame(() => {
                frame = 0;
                const box = card.getBoundingClientRect();
                const x = (event.clientX - box.left) / box.width;
                const y = (event.clientY - box.top) / box.height;
                card.style.setProperty('--tilt-x', ((0.5 - y) * 7).toFixed(2) + 'deg');
                card.style.setProperty('--tilt-y', ((x - 0.5) * 9).toFixed(2) + 'deg');
                card.style.setProperty('--spot-x', (x * 100).toFixed(1) + '%');
                card.style.setProperty('--spot-y', (y * 100).toFixed(1) + '%');
            });
        },
        { passive: true },
    );
}
