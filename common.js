// Клиент Supabase и общие элементы интерфейса.
const database = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const byId = id => document.getElementById(id);

const theme = byId('theme-toggle');
theme.checked = localStorage.getItem('mm-admin-theme') === 'light';
theme.addEventListener('change', () => localStorage.setItem('mm-admin-theme', theme.checked ? 'light' : 'dark'));

function showStatus(message = '', error = false) {
    byId('status').textContent = message;
    byId('status').classList.toggle('error', error);
}

function errorMessage(error) {
    const message = error?.message || 'Не удалось выполнить запрос';
    if (message.includes('CONFLICT')) return 'Данные изменились на другом устройстве. Обновите карточку и повторите действие.';
    if (error?.code === '42501') return 'Недостаточно прав администратора.';
    if (error?.code === '23505') return 'Этот никнейм уже занят.';
    if (error?.code === 'PGRST202' || message.includes('Could not find the function')) return 'В базе ещё не установлены функции админки. Выполните supabase/admin.sql.';
    return message;
}

async function rpc(name, parameters = {}) {
    const { data, error } = await database.rpc(name, parameters);
    if (error) throw error;
    return data;
}

function displayDate(value) {
    if (!value) return '—';
    const date = new Date(typeof value === 'number' && value < 1000000000000 ? value * 1000 : value);
    return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('ru-RU');
}
