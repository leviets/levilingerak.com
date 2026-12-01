// Designed project pages (Projects/<folder>/layout.json).
// Used by the site (script.js) AND by the Site Editor, so both draw a page the same way.
//
// layout.json:
// { "version": 2,
//   "bands": [
//     { "type": "split", "rows": 12, "left": [block, ...], "right": [block, ...] },
//     { "type": "full",  "rows": 8,  "blocks": [block, ...] } ] }
// block: { "kind": "title" | "text" | "picture",
//          "col": 1, "row": 1, "w": 6, "h": 4,          (cells: 6 columns in a half, 12 in a full band)
//          "size": "s" | "m" | "l" | "xl",              (titles and texts)
//          "title": "...", "text": "...",               (a text: its title, optional, and its words, together in one
//                                                        block; a title on its own: "text")
//          "photo": "chair1.jpg", "ratio": 0.75 }        (pictures: which photo, and its proportion)
// The project's name, short description and facts are not blocks: they always stand at the top of the page,
// above the bands. Version 1 had a title and its text as two blocks, and a "story" block with its words in
// project.txt: upgrade() turns those into the texts above (the Site Editor saves them like that).
// Texts always stand in the right half (or across a full band), never in the left one; pictures can stand in both.
window.PageLayout = (() => {
    const TITLE_KINDS = ['title'];
    const TEXT_KINDS = ['text'];

    // Text with links to other projects: *Drawers Chair*[drawers-chair] shows "Drawers Chair" as a link to that
    // project (the Site Editor writes the [folder] part when you put two stars around a project's name).
    // Words in stars without a project stay plain words, without the stars.
    function richText(el, text) {
        const re = /\*([^*\n]+)\*(?:\[([a-z0-9][a-z0-9_\-]*)\])?/g;
        let at = 0, m;
        while ((m = re.exec(text))) {
            if (m.index > at) el.append(text.slice(at, m.index));
            if (m[2]) {
                const a = document.createElement('a');
                a.className = 'project-link';
                a.href = '#project/' + m[2];
                a.textContent = m[1];
                el.append(a);
            } else el.append(m[1]);
            at = re.lastIndex;
        }
        if (at < text.length) el.append(text.slice(at));
        return el;
    }

    // How many rows a band's halves have: at least its own "rows", and enough for every block.
    function rowsOf(band) {
        const blocks = band.type === 'full' ? band.blocks : [...band.left, ...band.right];
        return Math.max(band.rows || 1, ...blocks.map(b => b.row + b.h - 1));
    }

    // Texts never in the left half. A section with a text there swaps its two halves, so everything keeps its place
    // beside the rest. Only when that would be wrong (the right half has a text too, or the text is empty and stands
    // with pictures) the halves stay: the texts go under what is in the right half, and empty ones are left out.
    function textsRight(layout) {
        const isText = b => TEXT_KINDS.includes(b.kind) || TITLE_KINDS.includes(b.kind);
        const isEmpty = b => !(b.title || '').trim() && !(b.text || '').trim();
        (layout.bands || []).forEach(band => {
            if (band.type === 'full') return;
            const texts = band.left.filter(isText);
            if (!texts.length) return;
            const onlyEmpty = texts.every(isEmpty);
            if (!band.right.some(isText) && !(onlyEmpty && texts.length < band.left.length)) {
                [band.left, band.right] = [band.right, band.left];
                return;
            }
            band.left = band.left.filter(b => !isText(b));
            let row = Math.max(0, ...band.right.map(b => b.row + b.h - 1)) + 1;
            texts.filter(b => !isEmpty(b)).sort((a, b) => a.row - b.row).forEach(b => {
                b.row = row;
                row += b.h;
                band.right.push(b);
            });
        });
        // (a section where only empty texts stood is gone)
        layout.bands = (layout.bands || []).filter(b => b.type === 'full' || b.left.length || b.right.length);
        return layout;
    }

    // Any saved layout in today's form: a version 1 layout as version 2 (see the top), and the texts on the right.
    // storyText and storyTitle: from project.txt. Changes and returns the layout; one in today's form stays the same.
    function upgrade(layout, storyText, storyTitle) {
        if ((layout.version || 1) < 2) joinTexts(layout, storyText, storyTitle);
        return textsRight(layout);
    }
    function joinTexts(layout, storyText, storyTitle) {
        const end = list => Math.max(0, ...list.map(b => b.row + b.h - 1));
        (layout.bands || []).forEach(band => (band.type === 'full' ? ['blocks'] : ['left', 'right']).forEach(side => {
            const list = band[side];
            list.filter(b => b.kind === 'story').forEach(b =>
                Object.assign(b, { kind: 'text', title: storyTitle || '', text: storyText || '', entry: 'main' }));
            // A title and the text right under it (or made together in the Text tab): one block.
            list.filter(b => b.kind === 'text').forEach(b => {
                const above = list.find(t => t.kind === 'title' && t.row < b.row &&
                    ((t.entry && t.entry === b.entry) || (t.row + t.h === b.row && t.col === b.col)));
                if (!above) return;
                b.title = above.text || '';
                b.h = b.row + b.h - above.row;
                b.row = above.row;
                list.splice(list.indexOf(above), 1);
            });
            // The only text in its half: as high as the room beside the pictures of the other half.
            if (band.type === 'full') return;
            const texts = list.filter(b => b.kind === 'text'), b = texts[0];
            if (texts.length !== 1 || list.some(k => k.kind === 'title')) return;
            if (list.some(k => k !== b && k.row < b.row + b.h && b.row < k.row + k.h)) return;   // (beside or over a picture: left as it is)
            const beside = end(side === 'left' ? band.right : band.left);
            const before = end(list.filter(k => k !== b && k.row < b.row));
            const after = list.filter(k => k.row > b.row).map(k => k.row);
            const last = after.length ? Math.min(...after) - 1 : beside;
            if (!beside || last - before < 8) return;
            b.row = before + 1;
            b.h = last - before;
        }));
        layout.version = 2;
    }

    // ---- Where everything stands, exactly ----
    // A block's place is kept in whole rows, so a picture's rows are always a little more than the picture itself
    // (up to one row). Drawn like that, the gaps under pictures would differ. So only the lines where blocks start or
    // end are used, and their real heights are worked out: a picture takes exactly its own height plus one picture
    // gap, a text the height of its rows, and free rows stay free rows. Both halves of a piece use the same lines, so
    // what stands beside each other in the design stays beside each other.
    // Returns { keys: the rows where a line is, at: row -> its height from the top }, in u (1% of a half's width).
    const GAP = 4.4;                    // (the picture gap: layout.css --lp-gap)
    function linesOf(band) {
        const full = band.type === 'full', cols = full ? 12 : 6, width = full ? 200 + GAP : 100;
        const col = (width - (cols - 1) * GAP) / cols, row = col / 8;
        const blocks = full ? band.blocks : [...band.left, ...band.right];
        const keys = new Set([1, rowsOf(band) + 1]);
        if (band.rows) keys.add(band.rows + 1);
        blocks.forEach(b => { keys.add(b.row); keys.add(b.row + b.h); });
        const sorted = [...keys].sort((a, b) => a - b), at = new Map([[sorted[0], 0]]);
        const isPicture = b => b.kind === 'picture' && b.ratio > 0;
        const height = b => isPicture(b) ? (b.w * col + (b.w - 1) * GAP) / b.ratio + GAP : b.h * row;
        sorted.slice(1).forEach((line, i) => {
            const before = sorted[i], ending = blocks.filter(b => b.row + b.h === line);
            // (where pictures end, they decide: a text beside them ends with them)
            const deciding = ending.some(isPicture) ? ending.filter(isPicture) : ending;
            const y = deciding.length ? Math.max(...deciding.map(b => at.get(b.row) + height(b)))
                : at.get(before) + (line - before) * row;
            at.set(line, Math.max(y, at.get(before)));
        });
        return { keys: sorted, at };
    }

    // A title or text with something in it (an empty one doesn't show).
    const hasWords = b => !!((b.title || '').trim() || (b.text || '').trim());

    // ctx: { name, photoUrl(photo), caption(photo), evenRows: the plain grid of rows (the Site Editor, while dragging) }
    function blockElement(block, ctx) {
        const el = document.createElement('div');
        el.className = `lp-block lp-${block.kind}`;
        el.style.gridColumn = `${block.col} / span ${block.w}`;
        el.style.gridRow = `${block.row} / span ${block.h}`;
        if (block.row === 1) el.classList.add('lp-top-row');   // (at the top of its section: layout.css)
        if (TITLE_KINDS.includes(block.kind)) {
            el.classList.add('lp-size-' + (block.size || 'l'));
            const h = document.createElement('h2');
            h.textContent = block.text || '';
            el.append(h);
        } else if (TEXT_KINDS.includes(block.kind)) {
            el.classList.add('lp-size-' + (block.size || 'm'));
            if (!hasWords(block)) el.classList.add('is-blank');   // (takes no room on a phone)
            if ((block.title || '').trim()) {
                const h = document.createElement('h2');
                h.textContent = block.title;
                el.append(h);
            }
            const body = document.createElement('div');
            body.className = 'lp-text-body';
            (block.text || '').split(/\n{2,}/).filter(Boolean).forEach(part => {
                const p = document.createElement('p');
                richText(p, part);
                body.append(p);
            });
            el.append(body);
        } else if (block.kind === 'picture') {
            if (block.ratio) el.style.setProperty('--ratio', String(block.ratio));   // its exact proportion
            const url = block.photo ? ctx.photoUrl(block.photo) : '';
            if (url) {
                const img = document.createElement('img');
                img.src = url;
                img.alt = (ctx.caption && ctx.caption(block.photo)) || ctx.name;
                img.loading = 'lazy';
                img.decoding = 'async';
                el.append(img);
            } else {
                el.classList.add('is-empty');
            }
        } else {
            return null;      // (older kinds: the name, short description and facts are at the top now)
        }
        return el;
    }

    function render(container, layout, ctx) {
        container.innerHTML = '';
        container.classList.add('lp-page');
        (layout.bands || []).forEach((band, bandIndex) => {
            const bandEl = document.createElement('div');
            bandEl.className = 'lp-band lp-' + band.type;
            bandEl.dataset.band = bandIndex;
            const halves = band.type === 'full' ? [['full', band.blocks]] : [['left', band.left], ['right', band.right]];
            if (!halves.some(([, blocks]) => blocks.some(hasWords))) bandEl.classList.add('lp-only-pictures');   // (phones: layout.css)
            const { keys, at } = linesOf(band);
            halves.forEach(([side, blocks]) => {
                const half = document.createElement('div');
                half.className = 'lp-half lp-side-' + side;
                const grid = document.createElement('div');
                grid.className = 'lp-grid';
                grid.dataset.band = bandIndex;
                grid.dataset.side = side;
                if (blocks.every(b => TEXT_KINDS.includes(b.kind))) grid.classList.add('lp-only-texts');   // (phones: layout.css)
                // Each half only as many rows as it uses (so on a phone a short half leaves no gap below it);
                // "rows" of the band adds empty rows on purpose.
                const rows = Math.max(band.rows || 1, ...blocks.map(b => b.row + b.h - 1));
                const used = keys.filter(line => line <= rows + 1);
                grid.style.gridTemplateRows = ctx.evenRows ? `repeat(${rows}, minmax(var(--lp-row), auto))`
                    : used.slice(1).map((line, k) => `minmax(calc(${(at.get(line) - at.get(used[k])).toFixed(4)} * var(--lp-unit)), auto)`).join(' ') || 'none';
                blocks.forEach((block, i) => {
                    const el = blockElement(block, ctx);
                    if (!el) return;
                    if (!ctx.evenRows) el.style.gridRow = `${keys.indexOf(block.row) + 1} / ${keys.indexOf(block.row + block.h) + 1}`;
                    el.dataset.band = bandIndex;
                    el.dataset.side = side;
                    el.dataset.index = i;
                    grid.append(el);
                });
                half.append(grid);
                bandEl.append(half);
            });
            container.append(bandEl);
        });

    }

    // The top of a project page: line up the top of the facts' first word ("CATEGORY") with the top of
    // the title's capital letter, worked out from the fonts' own measurements.
    let measure = null;
    // From the top of an element's first line to the top of its capital letters.
    function capTop(el, letter) {
        measure = measure || document.createElement('canvas').getContext('2d');
        const cs = getComputedStyle(el);
        measure.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        const m = measure.measureText(letter);
        const size = parseFloat(cs.fontSize);
        const lineHeight = cs.lineHeight === 'normal' ? size * 1.2 : parseFloat(cs.lineHeight);
        const ascent = m.fontBoundingBoxAscent, descent = m.fontBoundingBoxDescent;
        return parseFloat(cs.paddingTop) + (lineHeight - (ascent + descent)) / 2 + ascent - m.actualBoundingBoxAscent;
    }
    // The picture at the top of a project page: the top of the title's capital stands a little below the picture's
    // top, as much as the titles of the texts below stand under the top of their pictures (5% of the half's width).
    function alignPicture(title, picture) {
        const text = title.parentElement;
        text.style.marginTop = '';
        if (!picture || picture.hidden || !title.textContent) return;
        const p = picture.getBoundingClientRect(), t = title.getBoundingClientRect();
        if (t.right > p.left + 4 && t.left < p.right - 4) return;  // stacked (phone): nothing to line up
        const cap = t.top + capTop(title, title.textContent.trim()[0]);
        text.style.marginTop = (p.top - cap + 0.05 * p.width).toFixed(1) + 'px';
    }
    function alignFacts(title, facts) {
        facts.style.marginTop = '';
        const first = facts.querySelector('dt');
        if (!title.textContent || !first) return;
        const t = title.getBoundingClientRect(), f = facts.getBoundingClientRect();
        if (f.left < t.right - 4 && f.top > t.top) return;          // stacked (phone): nothing to line up
        const titleCap = t.top + capTop(title, title.textContent.trim()[0]);
        const factsCap = first.getBoundingClientRect().top + capTop(first, (first.textContent.trim()[0] || 'C').toUpperCase());
        facts.style.marginTop = Math.max(0, titleCap - factsCap).toFixed(1) + 'px';
    }

    return { render, linesOf, upgrade, rowsOf, alignFacts, alignPicture, richText, TITLE_KINDS, TEXT_KINDS };
})();
