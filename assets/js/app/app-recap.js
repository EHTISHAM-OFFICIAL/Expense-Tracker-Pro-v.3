// app-recap.js — One month at a glance, drawn as a picture you can save or share.
// The picture is made on this device; nothing is uploaded anywhere.
(function () {
    const EET = EnhancedExpenseTracker.prototype;
    const W = 1080, H = 1350;
    const DISPLAY = 'Sora, Manrope, sans-serif', BODY = 'Manrope, sans-serif';

    // The picture uses the colours of the current theme's banner
    const palette = () => {
        const css = getComputedStyle(document.body);
        const stops = css.getPropertyValue('--hero-bg').match(/#[0-9a-f]{6}/gi);
        return {
            stops: stops && stops.length > 1 ? stops : ['#14503f', '#0f3b43', '#102c3f'],
            accent: css.getPropertyValue('--hero-bar').trim() || '#7ff0c4'
        };
    };

    const fit = (ctx, text, width) => {
        let out = String(text);
        if (ctx.measureText(out).width <= width) return out;
        const letters = [...out];
        while (letters.length && ctx.measureText(`${letters.join('')}…`).width > width) letters.pop();
        return `${letters.join('')}…`;
    };

    // Shrinks the text until it fits, so large amounts are never cut off
    const big = (ctx, text, x, y, width, size, family = DISPLAY, weight = 800) => {
        let px = size;
        do { ctx.font = `${weight} ${px}px ${family}`; px -= 2; } while (ctx.measureText(text).width > width && px > 22);
        ctx.fillText(text, x, y);
    };

    EET.drawRecap = function (canvas, data, hideAmounts) {
        const ctx = canvas.getContext('2d');
        const { stops, accent } = palette();
        const amount = value => (hideAmounts ? '••••' : this.formatAmount(value));
        canvas.width = W;
        canvas.height = H;

        const background = ctx.createLinearGradient(0, 0, W, H);
        stops.forEach((colour, i) => background.addColorStop(i / (stops.length - 1), colour));
        ctx.fillStyle = background;
        ctx.fillRect(0, 0, W, H);

        const text = (value, x, y, size, { weight = 600, colour = '#fff', family = BODY, width = 940, align = 'left' } = {}) => {
            ctx.fillStyle = colour;
            ctx.textAlign = align;
            ctx.font = `${weight} ${size}px ${family}`;
            ctx.fillText(fit(ctx, value, width), x, y);
        };
        const panel = (x, y, width, height) => {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.11)';
            ctx.beginPath();
            ctx.roundRect ? ctx.roundRect(x, y, width, height, 28) : ctx.rect(x, y, width, height);
            ctx.fill();
        };
        const soft = 'rgba(255, 255, 255, 0.8)';

        text('Expense Tracker Pro', 70, 104, 30, { weight: 700, colour: accent });
        text(this.monthName(data.month), 70, 184, 68, { weight: 800, family: DISPLAY });
        text(data.current ? 'So far this month' : 'Your month in review', 70, 232, 32, { colour: soft });

        // The headline figure
        text('You spent', 70, 328, 34, { colour: soft });
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'left';
        big(ctx, hideAmounts ? `${data.count} ${data.count === 1 ? 'expense' : 'expenses'}` : amount(data.totals.expenses), 70, 428, 940, 100);
        const change = data.change === null ? ''
            : data.change === 0 ? 'The same as the month before'
                : `${Math.abs(data.change)}% ${data.change < 0 ? 'less' : 'more'} than the month before${data.current ? ' (full month)' : ''}`;
        if (change) text(change, 70, 486, 30, { weight: 700, colour: accent });

        // Money in, saved, no-spend days
        const rate = data.totals.rate === null ? '—' : `${Math.round(data.totals.rate)}%`;
        const tiles = [
            hideAmounts ? ['Savings rate', rate] : ['Money in', amount(data.totals.income)],
            ['Saved', hideAmounts ? (data.totals.saved > 0 ? 'Yes' : 'Not yet') : amount(data.totals.saved)],
            ['No-spend days', data.days ? `${data.noSpendDays} of ${data.days}` : '—']
        ];
        tiles.forEach(([label, value], i) => {
            const x = 70 + i * 320;
            panel(x, 530, 300, 160);
            text(label, x + 26, 582, 26, { colour: soft, width: 250 });
            ctx.fillStyle = '#fff';
            big(ctx, value, x + 26, 648, 250, 48);
        });

        // Where it went
        panel(70, 720, 940, 330);
        text('Where it went', 106, 782, 34, { weight: 800, family: DISPLAY });
        data.categories.slice(0, 3).forEach((c, i) => {
            const y = 846 + i * 72;
            const category = this.categories[c.name] || this.categories.other;
            text(`${category.icon}  ${category.name}`, 106, y, 30, { weight: 700, width: 420 });
            text(hideAmounts ? `${c.share}%` : `${amount(c.total)}  (${c.share}%)`, 974, y, 30, { align: 'right', width: 440 });
            ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
            ctx.fillRect(106, y + 18, 868, 12);
            ctx.fillStyle = accent;
            ctx.fillRect(106, y + 18, Math.max(12, 868 * c.share / 100), 12);
        });
        if (!data.categories.length) text('No expenses recorded this month.', 106, 860, 30, { colour: soft });

        // Habit and biggest purchase
        const facts = [
            ['Biggest habit', data.habit ? data.habit.name : 'Nothing repeated',
                data.habit ? `${data.habit.count} times${hideAmounts ? '' : `, ${amount(data.habit.total)}`}` : 'Every purchase was different'],
            ['Biggest expense', data.biggest ? data.biggest.name : 'None',
                data.biggest ? `${hideAmounts ? '' : `${amount(data.biggest.amount)} on `}${this.formatDate(data.biggest.date)}` : '']
        ];
        facts.forEach(([label, name, detail], i) => {
            const x = 70 + i * 480;
            panel(x, 1080, 460, 190);
            text(label, x + 30, 1132, 26, { colour: soft, width: 400 });
            text(name, x + 30, 1190, 38, { weight: 800, family: DISPLAY, width: 400 });
            text(detail, x + 30, 1236, 26, { colour: accent, weight: 700, width: 400 });
        });
        text(`Made on ${this.formatDate(localDate())}`, W / 2, 1318, 22, { colour: soft, align: 'center' });

        canvas.setAttribute('aria-label', [`Recap for ${this.monthName(data.month)}`,
            hideAmounts ? `${data.count} expenses, amounts hidden` : `spent ${amount(data.totals.expenses)}, money in ${amount(data.totals.income)}, saved ${amount(data.totals.saved)}`,
            data.days ? `${data.noSpendDays} no-spend days` : '', data.habit ? `biggest habit ${data.habit.name}` : ''].filter(Boolean).join(', '));
    };

    // Months that have something to show, newest first. The current month is always offered.
    EET.recapMonths = function () {
        const today = localDate();
        const months = new Set([today.slice(0, 7)]);
        [this.expenses, this.incomes, this.savingsTransactions].forEach(list => list.forEach(item => {
            const month = String(item.date || '').slice(0, 7);
            if (/^\d{4}-\d{2}$/.test(month) && month <= today.slice(0, 7)) months.add(month);
        }));
        return [...months].sort().reverse();
    };

    EET.openRecap = function () {
        if (!this.cloudReady) return;
        document.getElementById('recapModal')?.remove();
        const today = localDate();
        const months = this.recapMonths();
        // Early in a month the finished one is what you want to see
        const previous = Finance.shiftMonth(today.slice(0, 7), -1);
        let month = Number(today.slice(8)) <= 7 && months.includes(previous) ? previous : today.slice(0, 7);
        const esc = value => this.escapeHtml(value);

        const modal = document.createElement('div');
        modal.className = 'modal active money-modal';
        modal.id = 'recapModal';
        modal.innerHTML = `
            <div class="modal-content">
                <div class="modal-header">
                    <h2 class="modal-title">Monthly recap</h2>
                    <button type="button" class="close-btn" data-close aria-label="Close"><i class="fas fa-times"></i></button>
                </div>
                <div class="rcp-controls">
                    <label>Month<select class="form-select" id="recapMonth">${months.map(m => `<option value="${esc(m)}" ${m === month ? 'selected' : ''}>${esc(this.monthName(m))}</option>`).join('')}</select></label>
                    <label class="mf-check"><input type="checkbox" id="recapHide"> Hide amounts</label>
                </div>
                <canvas class="rcp-preview" role="img"></canvas>
                <p class="mf-error" role="alert" hidden></p>
                <div class="rcp-actions">
                    <button type="button" class="btn btn-primary" data-save><i class="fas fa-download" aria-hidden="true"></i> Save image</button>
                    <button type="button" class="btn btn-secondary" data-share hidden><i class="fas fa-share-alt" aria-hidden="true"></i> Share</button>
                </div>
            </div>`;

        const canvas = modal.querySelector('canvas');
        const hide = modal.querySelector('#recapHide');
        const draw = () => this.drawRecap(canvas, Finance.recap(this.money(), month, today), hide.checked);
        const fail = message => {
            const note = modal.querySelector('.mf-error');
            note.textContent = message;
            note.hidden = false;
        };
        const picture = () => new Promise((resolve, reject) => canvas.toBlob(
            blob => (blob ? resolve(new File([blob], `recap ${month}.png`, { type: 'image/png' })) : reject(new Error('no image'))), 'image/png'));

        modal.addEventListener('change', event => {
            if (event.target.id === 'recapMonth') month = event.target.value;
            draw();
        });
        modal.addEventListener('click', async event => {
            if (event.target === modal || event.target.closest('[data-close]')) return modal.remove();
            const share = event.target.closest('[data-share]');
            if (!share && !event.target.closest('[data-save]')) return;
            try {
                const file = await picture();
                if (share) return await navigator.share({ files: [file] });
                const link = document.createElement('a');
                link.href = URL.createObjectURL(file);
                link.download = file.name;
                link.click();
                setTimeout(() => URL.revokeObjectURL(link.href), 1000);
            } catch (error) {
                if (error.name !== 'AbortError') fail('That did not work. Try "Save image", or take a screenshot.');
            }
        });
        document.body.appendChild(modal);
        draw();
        // Draw again once the fonts are in
        document.fonts?.load(`800 40px Sora`).then(() => document.fonts.load(`600 30px Manrope`)).then(draw).catch(() => {});
        try {
            const probe = new File([''], 'recap.png', { type: 'image/png' });
            modal.querySelector('[data-share]').hidden = !navigator.canShare?.({ files: [probe] });
        } catch (error) { /* sharing files is not supported here */ }
    };

    document.addEventListener('click', event => {
        if (event.target.closest('[data-recap]')) window.tracker?.openRecap();
    });
})();
