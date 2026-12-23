// Состояние страницы и форматирование данных Android.
let students = [];
let selected = null;
let current = null;
let page = 0;
let dirty = false;
let working = false;
let refreshRunning = false;

const sections = ['profile', 'learning', 'portfolio', 'audit'];
const profileFields = { username: 'username', first_name: 'first-name', last_name: 'last-name', bio: 'bio' };
const lessonNames = Object.fromEntries(LESSONS);
const assetsByTicker = Object.fromEntries(Object.values(ASSETS).map(asset => [asset.ticker, asset]));
const number = value => new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 8 }).format(Number(value) || 0);
const courseProgress = ids => new Set((Array.isArray(ids) ? ids : []).filter(id => id in lessonNames));

function level(ids) {
    if (ids.size === LESSONS.length) return 'Знаток курса';
    const unlocked = ['candles', 'orders', 'risk'].every(id => ids.has(id));
    if (unlocked && ids.size >= 7) return 'Продвинутый';
    return unlocked ? 'Практикующий' : 'Начинающий';
}

function write(id, value) { byId(id).textContent = value ?? '—'; }
function fullName(profile) { return [profile.first_name, profile.last_name].filter(Boolean).join(' ') || profile.username; }
function assetName(value) { return (ASSETS[value] || assetsByTicker[value])?.name || value; }
function create(tag, text, className) {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    if (className) element.className = className;
    return element;
}
function rows(id, values, empty, columns) {
    const target = byId(id);
    target.replaceChildren();
    if (!values.length) {
        const row = create('tr');
        const cell = create('td', empty, 'muted');
        cell.colSpan = columns;
        row.append(cell); target.append(row);
        return;
    }
    for (const fields of values) {
        const row = create('tr');
        for (const field of fields) {
            const cell = create('td');
            if (field instanceof HTMLElement) cell.append(field);
            else cell.textContent = field ?? '—';
            row.append(cell);
        }
        target.append(row);
    }
}

function renderStudents() {
    const query = byId('student-search').value.trim().toLowerCase();
    const visible = students.filter(student => `${fullName(student)} ${student.username}`.toLowerCase().includes(query));
    rows('student-rows', visible.map(student => {
        const button = create('button', 'Открыть', 'button button-secondary');
        button.type = 'button';
        button.disabled = working || refreshRunning;
        button.addEventListener('click', () => selectStudent(student.user_id));
        return [fullName(student), '@' + student.username, `${courseProgress(student.lessons).size} из 10`, button];
    }), 'Пользователи не найдены.', 4);
    byId('prev-page').disabled = working || page === 0;
    byId('next-page').disabled = working || students.length < 100;
    write('page-number', `Страница ${page + 1}`);
}

function profileValues(profile) {
    return Object.fromEntries(Object.keys(profileFields).map(field => [field, profile[field] ?? '']));
}

function renderProfile(data) {
    const profile = data.profile;
    const name = fullName(profile);
    write('profile-title', `Профиль @${profile.username}`);
    write('profile-name', name);
    write('profile-role', `@${profile.username} · ${data.is_admin ? 'Администратор' : 'Ученик'}`);
    const avatar = byId('avatar');
    avatar.textContent = name.split(/\s+/).slice(0, 2).map(part => part[0] || '').join('').toUpperCase();
    if (typeof profile.avatar_jpeg === 'string' && /^[A-Za-z0-9+/=]+$/.test(profile.avatar_jpeg)) {
        const image = create('img');
        image.alt = '';
        image.src = `data:image/jpeg;base64,${profile.avatar_jpeg}`;
        avatar.replaceChildren(image);
    }
    write('user-id', profile.user_id);
    write('user-email', data.email || '—');
    write('email-confirmed', data.email_confirmed_at ? 'Подтверждена' : 'Не подтверждена');
    write('created-at', displayDate(data.created_at));
    write('last-login', displayDate(data.last_sign_in_at));
    write('privacy-status', profile.privacy_version ? `Версия ${profile.privacy_version} · ${displayDate(profile.privacy_accepted_at)}` : 'Нет сведений');
    if (!dirty) for (const [field, id] of Object.entries(profileFields)) byId(id).value = profile[field] || '';
}

function renderLearning(data) {
    const ids = courseProgress(data.snapshot?.lessons);
    const unlocked = ['candles','orders','risk'].every(id => ids.has(id));
    write('progress-label', `Пройдено ${ids.size} из 10 тем · ${level(ids)} · Симуляция ${unlocked ? 'доступна' : 'закрыта'}`);
    byId('progress').value = ids.size;
    const target = byId('lesson-rows');
    target.replaceChildren();
    for (const [id, title] of LESSONS) {
        const passed = ids.has(id);
        const row = create('li', undefined, 'lesson');
        row.append(create('span', title));
        const button = create('button', passed ? 'Снять зачёт' : 'Зачесть', `button${passed ? ' button-secondary' : ''}`);
        button.type = 'button';
        button.disabled = working;
        button.addEventListener('click', () => changeLesson(id, !passed));
        row.append(button);
        target.append(row);
    }
}

function parseStoredJson(value) {
    if (!value) return null;
    try { return typeof value === 'string' ? JSON.parse(value) : value; }
    catch { return null; }
}

function renderPortfolio(snapshot) {
    write('favorites', (snapshot?.favorites || []).map(assetName).join(', ') || 'Нет избранного');
    const notes = [], sessions = [];
    for (const [ticker, asset] of Object.entries(snapshot?.assets || {})) {
        if (asset.note) notes.push(`${assetName(ticker)}: ${asset.note}`);
        const session = parseStoredJson(asset.session);
        const attempts = parseStoredJson(asset.attempts);
        if (session) {
            const currency = assetsByTicker[ticker]?.currency || '';
            const scenario = SCENARIOS[session.scenario] || 'Историческая сессия';
            sessions.push(`${assetName(ticker)} · ${scenario}: ${number(session.units)} ед., баланс ${number(session.cash)} ${currency}`);
        }
        if (Array.isArray(attempts) && attempts.length) sessions.push(`${assetName(ticker)} · сохранённых попыток: ${attempts.length}`);
    }
    write('notes', notes.join('\n') || 'Нет заметок');
    write('sessions', sessions.join('\n') || 'Нет сессий');
    const fills = Array.isArray(snapshot?.fills) ? snapshot.fills : [];
    write('fills-count', String(fills.length));
    rows('fill-rows', fills.slice().reverse().map(fill => [assetName(fill.asset), fill.side === 'BUY' ? 'Покупка' : fill.side === 'SELL' ? 'Продажа' : fill.side,
        number(fill.quantity), `${number(fill.price)} ${ASSETS[fill.asset]?.currency || ''}`]), 'Нет учебных сделок.', 4);
}

function renderAudit(data) {
    write('audit-title', `Аудит действий @${data.profile.username}`);
    const actions = { 'profile.updated': 'Изменение профиля', 'lessons.changed': 'Изменение прогресса', 'favorites.changed': 'Изменение избранного', 'trades.changed': 'Обновление сделок', login: 'Вход', logout: 'Выход', user_signedup: 'Регистрация', user_recovery_requested: 'Запрос восстановления пароля', user_updated: 'Обновление аккаунта', user_password_updated: 'Смена пароля', user_confirmation_requested: 'Запрос подтверждения почты', user_confirmed: 'Подтверждение почты', user_email_changed: 'Изменение почты' };
    rows('audit-rows', (data.audit || []).slice().sort((a,b) => new Date(b.created_at) - new Date(a.created_at)).map(event => {
        const before = courseProgress(event.details?.before), after = courseProgress(event.details?.after);
        const result = event.action === 'lessons.changed' ? `${before.size}/10 → ${after.size}/10` : 'Записано';
        return [displayDate(event.created_at), event.actor, actions[event.action] || event.action, result];
    }), 'В журнале пока нет записей.', 4);
}

function renderDetail(data) {
    renderProfile(data); renderLearning(data); renderPortfolio(data.snapshot); renderAudit(data);
    for (const section of sections) byId(section).hidden = false;
}

// Получение актуального снимка и обновление страницы с сохранением несохранённых полей.
async function refreshData({ manual = false } = {}) {
    if (refreshRunning || working) return;
    refreshRunning = true;
    try {
        students = await rpc('mm_admin_students', { p_offset: page * 100 });
        if (!selected && students.length) selected = students[0].user_id;
        if (selected && !dirty) {
            current = await rpc('mm_admin_student', { p_user_id: selected });
            renderDetail(current);
        }
        write('refresh-info', `Обновлено: ${new Date().toLocaleTimeString('ru-RU')} · автообновление каждые 5 секунд`);
        if (manual) showStatus('Данные обновлены.');
    } catch (error) {
        showStatus(errorMessage(error), true);
        if (error?.code === '42501') { byId('dashboard').hidden = true; byId('logout').hidden = false; }
    } finally { refreshRunning = false; renderStudents(); }
}

async function selectStudent(id) {
    if (working || refreshRunning) return;
    if (dirty && !confirm('Отменить несохранённые изменения профиля?')) return;
    dirty = false;
    selected = id;
    current = null;
    for (const section of sections) byId(section).hidden = true;
    await refreshData();
    if (current) location.hash = 'profile';
}

// Запись через защищённые RPC. При конфликте повторная правка требуется вручную.
async function mutate(operation, success) {
    if (working || refreshRunning || !current) return;
    working = true;
    byId('save-profile').disabled = true;
    byId('reset-password').disabled = true;
    byId('lesson-rows').querySelectorAll('button').forEach(button => button.disabled = true);
    try {
        await operation();
        current = await rpc('mm_admin_student', { p_user_id: selected });
        renderDetail(current);
        showStatus(success);
    } catch (error) {
        showStatus(errorMessage(error), true);
    } finally {
        working = false;
        byId('save-profile').disabled = false;
        byId('reset-password').disabled = false;
        if (current) renderLearning(current);
        if (!dirty) await refreshData();
    }
}

function changeLesson(id, completed) {
    if (dirty) { showStatus('Сначала сохраните изменения профиля.', true); return; }
    mutate(() => rpc('mm_admin_set_lesson', { p_user_id: selected, p_lesson: id, p_completed: completed, p_version: current.version }),
        completed ? 'Тема зачтена.' : 'Зачёт снят.');
}

for (const id of Object.values(profileFields)) byId(id).addEventListener('input', () => { dirty = true; });
byId('save-profile').addEventListener('click', () => {
    if (!current) return;
    const changes = Object.fromEntries(Object.entries(profileFields).map(([field, id]) => [field, byId(id).value.trim()]));
    if (!changes.first_name || !changes.last_name || !/^[a-z0-9_]{3,36}$/.test(changes.username)) {
        showStatus('Укажите имя, фамилию и корректный никнейм (3–36 латинских букв, цифр или подчёркиваний).', true); return;
    }
    const expected = profileValues(current.profile);
    mutate(async () => {
        await rpc('mm_admin_update_profile', { p_user_id: selected, p_expected: expected, p_changes: changes });
        dirty = false;
    }, 'Профиль сохранён.');
});

byId('reset-password').addEventListener('click', async () => {
    if (!current?.email || working || !confirm('Отправить пользователю письмо для восстановления пароля?')) return;
    const button = byId('reset-password');
    button.disabled = true;
    try {
        const { error } = await database.auth.resetPasswordForEmail(current.email, { redirectTo: new URL('account.html', location.href).href });
        if (error) throw error;
        showStatus('Запрос восстановления отправлен.');
    } catch (error) { showStatus(errorMessage(error), true); }
    finally { button.disabled = false; }
});

byId('student-search').addEventListener('input', renderStudents);
byId('refresh').addEventListener('click', async () => {
    if (working || refreshRunning) return;
    if (dirty && !confirm('Отменить несохранённые изменения профиля и загрузить свежие данные?')) return;
    dirty = false; await refreshData({ manual: true });
});
byId('prev-page').addEventListener('click', () => { if (!working && !refreshRunning && page > 0) { page--; refreshData(); } });
byId('next-page').addEventListener('click', () => { if (!working && !refreshRunning && students.length === 100) { page++; refreshData(); } });
byId('logout').addEventListener('click', async () => { await database.auth.signOut({ scope: 'local' }); location.replace('account.html'); });

// Доступ проверяется сервером перед показом личных данных; каждый RPC повторяет проверку роли.
async function start() {
    try {
        const { data: { user }, error } = await database.auth.getUser();
        if (error || !user) { location.replace('account.html'); return; }
        if (!(await rpc('mm_admin_access'))) { showStatus('У аккаунта нет прав администратора.', true); byId('logout').hidden = false; return; }
        write('admin-identity', user.email || 'Администратор');
        byId('logout').hidden = false;
        byId('dashboard').hidden = false;
        showStatus();
        document.dispatchEvent(new Event('mm-admin-ready'));
        await refreshData();
        setInterval(() => { if (!document.hidden) refreshData(); }, 5000);
        document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshData(); });
    } catch (error) { showStatus(errorMessage(error), true); byId('logout').hidden = false; }
}
database.auth.onAuthStateChange(event => {
    if (event === 'SIGNED_OUT') location.replace('account.html');
});
document.addEventListener('DOMContentLoaded', start);
