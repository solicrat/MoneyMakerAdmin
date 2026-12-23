// Авторизация администратора и восстановление доступа.
const loginForm = byId('login-form');
const recoveryForm = byId('recovery-form');
let recovering = false;

database.auth.onAuthStateChange((event) => {
    if (event === 'PASSWORD_RECOVERY') {
        recovering = true;
        byId('login').hidden = true;
        byId('recovery').hidden = false;
        showStatus('Введите новый пароль.');
    }
});

loginForm.addEventListener('submit', async event => {
    event.preventDefault();
    byId('login-button').disabled = true;
    showStatus('Вход…');
    try {
        const { error } = await database.auth.signInWithPassword({
            email: byId('login-email').value.trim(), password: byId('login-password').value
        });
        if (error) throw error;
        if (!(await rpc('mm_admin_access'))) {
            await database.auth.signOut({ scope: 'local' });
            throw new Error('Вход выполнен, но этому аккаунту не назначена роль администратора.');
        }
        location.replace('index.html');
    } catch (error) {
        showStatus(errorMessage(error), true);
    } finally {
        byId('login-password').value = '';
        byId('login-button').disabled = false;
    }
});

recoveryForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (!recovering) { showStatus('Откройте свежую ссылку из письма.', true); return; }
    const password = byId('new-password').value;
    if (password !== byId('confirm-password').value || new TextEncoder().encode(password).length > 72) {
        showStatus('Пароли должны совпадать, длина — от 8 символов и до 72 байт.', true);
        return;
    }
    const button = recoveryForm.querySelector('button');
    button.disabled = true;
    try {
        const { error } = await database.auth.updateUser({ password });
        if (error) throw error;
        await database.auth.signOut({ scope: 'local' });
        recovering = false;
        recoveryForm.reset();
        byId('recovery').hidden = true;
        byId('login').hidden = false;
        showStatus('Пароль изменён. Теперь можно войти с новым паролем.');
    } catch (error) { showStatus(errorMessage(error), true); }
    finally { button.disabled = false; }
});
