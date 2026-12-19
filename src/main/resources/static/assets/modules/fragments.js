export async function loadFragments() {
    const placeholders = [...document.querySelectorAll('template[data-fragment]')];
    const contents = await Promise.all(placeholders.map(async placeholder => {
        // Giữ credentials mặc định để khớp thẻ preload trong index.html; đổi sang 'omit' sẽ làm file tải hai lần.
        const response = await fetch(placeholder.dataset.fragment, { signal: AbortSignal.timeout(15000) });
        if (!response.ok) throw new Error('Không tải được giao diện.');
        return response.text();
    }));
    placeholders.forEach((placeholder, index) => {
        const fragment = document.createElement('template');
        fragment.innerHTML = contents[index];
        placeholder.replaceWith(fragment.content);
    });
    window.StockFlowTheme?.refresh();
    document.querySelector('#boot-status')?.remove();
}
