// Редактор публикаций и черновиков.
let news = [];
let edited = null;
let newsBusy = false;
const newsForm = byId('news-form');
for (const asset of Object.values(ASSETS)) {
    const option = create('option', asset.name);
    option.value = asset.ticker;
    byId('news-ticker').append(option);
}

async function loadNews() {
    if (newsBusy) return;
    newsBusy = true;
    try {
        news = await rpc('mm_admin_news');
        rows('news-rows', news.map(article => {
            const button = create('button', 'Редактировать', 'button button-secondary');
            button.type = 'button';
            button.addEventListener('click', () => editNews(article));
            const status = !article.published_at ? 'Черновик' : new Date(article.published_at) > new Date() ? 'Запланирована' : 'Опубликована';
            return [article.title, status, displayDate(article.published_at), button];
        }), 'Новостей в базе пока нет.', 4);
    } catch (error) { showStatus(errorMessage(error), true); }
    finally { newsBusy = false; }
}

function localDate(value) {
    if (!value) return '';
    const date = new Date(value);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function editNews(article = null) {
    if (newsBusy) return;
    edited = article;
    write('news-editor-title', article ? 'Редактирование новости' : 'Новая новость');
    for (const [field,id] of Object.entries({title:'news-title',summary:'news-summary',body:'news-body',source:'news-source',source_url:'news-url',ticker:'news-ticker'})) {
        byId(id).value = article?.[field] ?? (field === 'source' ? 'MoneyMaker' : '');
    }
    byId('news-date').value = localDate(article?.published_at);
    newsForm.hidden = false;
    byId('news-title').focus();
}

async function saveNews(publishNow = false) {
    if (newsBusy || !newsForm.reportValidity()) return;
    const url = byId('news-url').value.trim();
    if (url && !url.startsWith('https://')) { showStatus('Ссылка должна начинаться с https://.', true); return; }
    const date = byId('news-date').value;
    const article = { title: byId('news-title').value.trim(), summary: byId('news-summary').value,
        body: byId('news-body').value, source: byId('news-source').value, source_url: url || null,
        ticker: byId('news-ticker').value || null,
        published_at: publishNow ? new Date().toISOString() : date ? new Date(date).toISOString() : null };
    newsBusy = true;
    try {
        await rpc('mm_admin_save_news', { p_id: edited?.id || null, p_expected: edited, p_article: article });
        newsForm.hidden = true;
        showStatus(publishNow ? 'Новость опубликована.' : 'Новость сохранена.');
    } catch (error) { showStatus(errorMessage(error), true); }
    finally { newsBusy = false; await loadNews(); }
}

byId('new-news').addEventListener('click', () => editNews());
byId('refresh-news').addEventListener('click', loadNews);
byId('cancel-news').addEventListener('click', () => { newsForm.hidden = true; edited = null; });
byId('publish-now').addEventListener('click', () => saveNews(true));
newsForm.addEventListener('submit', event => { event.preventDefault(); saveNews(); });
document.addEventListener('mm-admin-ready', loadNews);
