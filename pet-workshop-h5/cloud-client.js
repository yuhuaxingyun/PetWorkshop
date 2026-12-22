// Generated from client/cloud-client.ts by npm run build. Edit client/cloud-client.ts instead.
"use strict";
/* Same-origin account and server-authoritative state adapter. No credentials in web storage. */
(function () {
    'use strict';
    const HTTP = /^https?:$/.test(location.protocol), OUTBOX = 'little-paw-cloud-outbox:';
    const C = {
        mode: HTTP ? 'loading' : 'local',
        user: null,
        revision: 0,
        updatedAt: 0,
        pending: null,
        sending: false,
        serverTime: 0,
        clockAt: 0,
        usesCloud() {
            return this.mode !== 'local';
        },
        now() {
            return this.serverTime + Math.max(0, performance.now() - this.clockAt);
        },
    };
    window.CloudGame = C;
    let authTab = 'login', securityMode = 'password', poll;
    async function api(path, method = 'GET', body) {
        const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 10000);
        try {
            const res = await fetch(path, {
                method,
                credentials: 'same-origin',
                headers: method === 'POST' ? { 'Content-Type': 'application/json' } : {},
                body: body === undefined ? undefined : JSON.stringify(body),
                signal: controller.signal,
            });
            const data = await res.json();
            if (!res.ok) {
                const err = new Error(data.error?.message || '请求未完成');
                err.code = data.error?.code;
                err.status = res.status;
                throw err;
            }
            return data;
        }
        finally {
            clearTimeout(timer);
        }
    }
    function status(text, error = false) {
        const cloud = C.usesCloud();
        $('#save-heading').textContent = cloud ? '云存档' : '本地存档';
        $('#import-heading').textContent = cloud ? '试玩备份导入' : '恢复试玩备份';
        $('#import-description').textContent = cloud
            ? '云端不接受本地文件覆盖。退出账号后可导入试玩备份。'
            : '导入从这里导出的 JSON 文件，替换当前试玩进度。';
        $('#import-save').disabled = cloud;
        $('#reset').disabled = cloud;
        $('#reset-description').textContent = cloud
            ? '云端进度不能在本地重置。需要清除账号时，请使用上方删除账号入口。'
            : '清空当前浏览器里的试玩进度，重新遇见麦麦。';
        $('#cloud-status').textContent = text;
        $('#cloud-status').classList.toggle('error', error);
        $('#cloud-status').classList.toggle('pending', !!C.pending);
        $('#account-label').textContent = C.user
            ? '☁ ' + C.user.username
            : '登录 / 云存档';
        $('#account-summary').textContent = C.user
            ? `账号 ${C.user.username} · 服务端存档 v${C.revision}`
            : '本地试玩与云端进度独立。首次注册会创建新庭院。';
        $('#cloud-user-actions').hidden = !C.user;
        $('#cloud-login').hidden = !!C.user && C.mode !== 'expired';
        $('#cloud-retry').hidden = !C.pending;
        document.body.classList.toggle('cloud-busy', C.sending);
    }
    const localSave = save;
    save = function () {
        if (!C.usesCloud())
            return localSave();
        if (C.user) {
            try {
                localStorage.setItem('little-paw-cloud-cache:' + C.user.id, JSON.stringify({
                    state,
                    revision: C.revision,
                    updatedAt: C.updatedAt,
                }));
            }
            catch {
                /* Cache is optional; server remains authoritative. */
            }
        }
        $('#save-status').textContent = C.user
            ? `云存档版本 ${C.revision}；${C.pending ? '有待确认操作，请重试。' : '以服务端确认结果为准。'}本地缓存不作为资产来源。`
            : '连接账号服务后可启用云存档。';
    };
    const localRollover = rollover;
    rollover = function () {
        if (!C.usesCloud())
            return localRollover();
    };
    function apply(data) {
        if (!data || !valid(data.state) || !Number.isInteger(data.revision))
            throw Error('服务器返回的存档不完整');
        if (data.revision < C.revision && C.user)
            throw Error('收到旧版本存档，已停止覆盖');
        state = normalizeState(data.state);
        C.revision = data.revision;
        C.updatedAt = data.updatedAt;
        C.serverTime = data.serverTime;
        C.clockAt = performance.now();
        C.mode = 'cloud';
        render();
        status(C.pending ? '有操作待确认' : '已同步 · 云存档 v' + C.revision);
    }
    function persist() {
        if (!C.user)
            return;
        try {
            if (C.pending)
                localStorage.setItem(OUTBOX + C.user.id, JSON.stringify(C.pending));
            else
                localStorage.removeItem(OUTBOX + C.user.id);
        }
        catch {
            /* On reload, a fresh server snapshot still recovers committed results. */
        }
    }
    async function refresh(force = false) {
        if (!C.user || (C.sending && force !== true))
            return;
        try {
            const data = await api('/api/save');
            if (force === true || !C.sending)
                apply(data);
        }
        catch (err) {
            const e = err;
            if (e.status === 401) {
                C.mode = 'expired';
                status('登录已过期，请重新登录', true);
            }
            else
                status('暂时离线 · 云操作等待连接', true);
        }
    }
    C.command = async function (type, payload = {}) {
        if (!C.user || C.mode !== 'cloud') {
            openAccount();
            toast('请先登录，联网确认后才能操作云端进度');
            return false;
        }
        if (C.pending) {
            toast('还有一笔操作待确认，请点击顶部重试');
            return false;
        }
        const requestId = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : typeof crypto !== 'undefined' &&
                typeof crypto.getRandomValues === 'function'
                ? (() => {
                    const b = new Uint8Array(16);
                    crypto.getRandomValues(b);
                    b[6] = (b[6] & 0x0f) | 0x40;
                    b[8] = (b[8] & 0x3f) | 0x80;
                    const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
                    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
                })()
                : '';
        if (!requestId) {
            toast('当前浏览器不支持安全请求标识，请使用 HTTPS 或本机地址');
            return false;
        }
        C.pending = {
            requestId,
            expectedRevision: C.revision,
            type,
            payload,
        };
        persist();
        return sendPending();
    };
    async function sendPending() {
        if (!C.pending || C.sending)
            return false;
        C.sending = true;
        status('正在保存…');
        try {
            const data = await api('/api/commands', 'POST', C.pending);
            C.pending = null;
            persist();
            apply(data);
            const coins = data.effects?.coins || 0, bread = data.effects?.bread || 0;
            toast(data.replayed
                ? '上次操作已确认，未重复扣费或领奖'
                : bread > 0
                    ? `已入库 ${bread} 个面包`
                    : coins > 0
                        ? `操作完成，获得 ${coins} 金币`
                        : '已保存到云端');
            return true;
        }
        catch (err) {
            const e = err;
            if (e.status) {
                C.pending = null;
                persist();
                if (e.status === 401) {
                    C.mode = 'expired';
                    status('登录已过期，请重新登录', true);
                }
                else {
                    await refresh(true);
                    status(e.code === 'REVISION_CONFLICT'
                        ? '进度版本已更新 · 已拉取最新存档'
                        : '操作未完成，可调整后重试', true);
                }
                toast(e.message);
            }
            else {
                status('结果待确认 · 点击重试', true);
                toast('连接中断，操作结果待确认；重试会使用原请求标识');
            }
            return false;
        }
        finally {
            C.sending = false;
            document.body.classList.remove('cloud-busy');
            $('#cloud-retry').hidden = !C.pending;
        }
    }
    const localInteract = interact;
    interact = async function (type) {
        if (!C.usesCloud())
            return localInteract(type);
        const ok = await C.command('pet.interact', { kind: type });
        if (ok) {
            window.PetWorld?.act(type === 'feed' ? 'eat' : type);
            animatePet();
            const careLine = type in CARE_TEXT ? CARE_TEXT[type].line : undefined;
            say(careLine || (type === 'feed' ? '开饭啦，慢慢吃～' : '一起玩一会儿！'));
        }
    };
    const localBusiness = business;
    business = function () {
        if (!C.usesCloud())
            return localBusiness();
        return C.command(state.workStart === null ? 'production.start' : 'production.collect');
    };
    const localIncome = income;
    income = function () {
        if (!C.usesCloud())
            return localIncome();
        if (state.workStart === null)
            return { cycles: 0, amount: 0, elapsed: 0, bread: 0 };
        const elapsed = Math.min(CAP, Math.max(0, C.now() - state.workStart)), cycles = Math.floor(elapsed / CYCLE);
        return { cycles, amount: 0, elapsed, bread: cycles * 3 };
    };
    const localBusinessRender = renderBusiness;
    renderBusiness = function () {
        if (!C.usesCloud())
            return localBusinessRender();
        const working = state.workStart !== null, { cycles, elapsed, bread } = income();
        const btn = $('#business-btn');
        btn.disabled = C.sending;
        btn.classList.toggle('is-working', working);
        $('#earnings').textContent = bread ? String(bread) : '';
        const label = !working
            ? '开始烘焙'
            : cycles > 0
                ? '面包出炉'
                : '烘焙 ' +
                    Math.max(1, Math.ceil((CYCLE - (elapsed % CYCLE)) / 1000)) +
                    's';
        $('#business-label').textContent = label;
        btn.setAttribute('aria-label', label);
        $('#pet-actor').classList.toggle('work-wiggle', working);
    };
    const localDetails = businessDetails;
    businessDetails = function () {
        if (!C.usesCloud())
            return localDetails();
        if (state.workStart === null) {
            business();
            return;
        }
        const { cycles, bread } = income();
        openModal('面包烘焙', cycles > 0
            ? `预估可领取 ${bread} 个面包，最终数量以服务端为准。面包通过交付订单兑换金币，生产不再重复发放销售收入。`
            : '每 45 秒生产 3 个面包，离线最多累计 8 小时。提前结束会放弃尚未领取的产物。', () => {
            C.command(cycles > 0 ? 'production.collect' : 'production.stop');
        });
        $('#modal-confirm').textContent = cycles > 0 ? '入库并收工' : '提前收工';
    };
    $('#business-btn').onclick = () => businessDetails();
    const localOrders = openOrders;
    openOrders = function () {
        if (!C.usesCloud())
            return localOrders();
        const order = ORDER_POOL[state.ordersDone % ORDER_POOL.length], orderId = 'order-' + state.ordersDone;
        openModal(order.name + '的订单', `需要 ${order.qty} 个面包，交付可得 ${order.reward} 金币。当前库存 ${state.bread} 个。库存与奖励由服务器校验。`, () => C.command('order.deliver', { orderId }));
        $('#modal-confirm').textContent = '交付订单';
    };
    $('#order-toggle').onclick = () => openOrders();
    const localBuy = buy;
    buy = function (id) {
        if (!C.usesCloud())
            return localBuy(id);
        clearPreview();
        return C.command('decor.apply', {
            itemId: id,
            equip: !state.placed.includes(id),
        });
    };
    const localRename = rename;
    rename = function () {
        if (!C.usesCloud())
            return localRename();
        openModal('伙伴的名字', '输入 1—8 个字，确认后保存至云端。', () => {
            C.command('pet.rename', {
                name: $('#modal-input').value.trim(),
            });
        }, true);
    };
    $('#rename').onclick = () => rename();
    $('#rename-settings').onclick = () => rename();
    const localUpgrade = $('#upgrade').onclick;
    $('#upgrade').onclick = (e) => C.usesCloud()
        ? C.command('shop.upgrade')
        : localUpgrade?.call($('#upgrade'), e);
    const localExport = $('#export-save').onclick;
    $('#export-save').onclick = async (e) => {
        if (!C.usesCloud())
            return localExport?.call($('#export-save'), e);
        try {
            const data = await api('/api/save/export');
            download(JSON.stringify(data, null, 2), 'application/json', 'little-paw-cloud-save.json');
            toast('已导出服务端存档副本；不能上传修改其中的资产');
        }
        catch (err) {
            toast(err.message || '导出未完成');
        }
    };
    const localImport = $('#import-save').onclick;
    $('#import-save').onclick = (e) => C.usesCloud()
        ? toast('云存档以服务端为准，不接受本地 JSON 覆盖。请先退出账号再恢复试玩备份。')
        : localImport?.call($('#import-save'), e);
    const localFileChange = $('#import-file').onchange;
    $('#import-file').onchange = (e) => {
        if (C.usesCloud()) {
            $('#import-file').value = '';
            toast('云存档不接受本地文件覆盖');
            return;
        }
        return localFileChange?.call($('#import-file'), e);
    };
    const localReset = $('#reset').onclick;
    $('#reset').onclick = (e) => C.usesCloud()
        ? toast('云端不提供重置金币接口；账号设置中可申请删除账号。')
        : localReset?.call($('#reset'), e);
    function openAccount() {
        if (!HTTP) {
            toast('云存档需要服务端，请运行 npm start 后访问 http://127.0.0.1:8767');
            return;
        }
        setTab('login');
        $('#auth-error').textContent = '';
        $('#account-dialog').showModal();
        if (window.matchMedia?.('(pointer: fine)').matches) {
            $('#auth-username').focus();
        }
    }
    function setTab(tab) {
        authTab = tab;
        $('#auth-submit').textContent =
            tab === 'register' ? '创建账号并开启云存档' : '登录并读取云存档';
        $('#auth-password').autocomplete =
            tab === 'register' ? 'new-password' : 'current-password';
        $$('[data-auth-tab]').forEach((b) => b.classList.toggle('active', b.dataset.authTab === tab));
        $('#auth-error').textContent = '';
    }
    $('#account-open').onclick = () => C.user && C.mode !== 'expired' ? navigate('settings') : openAccount();
    $('#cloud-login').onclick = openAccount;
    $('#account-cancel').onclick = () => $('#account-dialog').close();
    $('#account-dialog').addEventListener('close', () => {
        $('#auth-password').value = '';
    });
    $$('[data-auth-tab]').forEach((b) => (b.onclick = () => setTab(b.dataset.authTab)));
    $('#account-form').onsubmit = async (e) => {
        e.preventDefault();
        if (C.sending)
            return;
        $('#auth-submit').disabled = true;
        $('#auth-error').textContent = '';
        try {
            const data = await api('/api/auth/' + authTab, 'POST', {
                username: $('#auth-username').value.trim(),
                password: $('#auth-password').value,
            });
            C.user = data.user;
            C.revision = 0;
            C.pending = null;
            try {
                const raw = localStorage.getItem(OUTBOX + C.user.id);
                if (raw) {
                    const op = JSON.parse(raw);
                    if (typeof op.requestId === 'string' && typeof op.type === 'string')
                        C.pending = op;
                }
            }
            catch { }
            window.PetWorld?.reset();
            apply(data);
            $('#account-dialog').close();
            $('#auth-password').value = '';
            if (C.pending)
                toast('有待确认操作，点击顶部“重试”确认上次结果');
            else
                toast(authTab === 'register'
                    ? '云端庭院已创建，本地试玩进度仍保留'
                    : '已读取云端进度，欢迎回来');
        }
        catch (err) {
            $('#auth-error').textContent =
                err.message || '连接未完成，请稍后重试';
        }
        finally {
            $('#auth-submit').disabled = false;
        }
    };
    function restoreLocal() {
        C.user = null;
        C.pending = null;
        C.mode = 'local';
        C.revision = 0;
        state = initial();
        try {
            const raw = localStorage.getItem(KEY);
            const s = raw && JSON.parse(raw);
            if (valid(s))
                state = normalizeState(s);
        }
        catch { }
        window.PetWorld?.reset();
        render();
        status('本地试玩 · 登录后使用云存档');
    }
    $('#cloud-logout').onclick = async () => {
        if (C.sending || C.pending) {
            toast('请先确认待保存操作，再退出账号');
            return;
        }
        try {
            await api('/api/auth/logout', 'POST', {});
            restoreLocal();
            toast('已退出账号，云端进度保留');
        }
        catch {
            toast('退出未确认，请联网后重试');
        }
    };
    $('#cloud-refresh').onclick = () => refresh();
    $('#cloud-retry').onclick = () => (C.user ? sendPending() : openAccount());
    function openSecurity(mode) {
        securityMode = mode;
        $('#security-title').textContent =
            mode === 'delete' ? '删除账号与云存档' : '修改密码';
        $('#security-description').textContent =
            mode === 'delete'
                ? '删除后账号、云进度和所有会话将被清除。输入当前密码与 DELETE 确认。'
                : '需验证当前密码。修改后所有旧设备会话失效，当前设备使用新会话。';
        $('#security-new-row').hidden = mode === 'delete';
        $('#security-confirm-row').hidden = mode !== 'delete';
        $('#security-new').required = mode !== 'delete';
        $('#security-confirm').required = mode === 'delete';
        $('#security-error').textContent = '';
        $('#security-dialog').showModal();
    }
    $('#cloud-password').onclick = () => openSecurity('password');
    $('#cloud-delete').onclick = () => openSecurity('delete');
    $('#security-cancel').onclick = () => $('#security-dialog').close();
    $('#security-dialog').addEventListener('close', () => {
        $('#security-current').value = '';
        $('#security-new').value = '';
        $('#security-confirm').value = '';
    });
    $('#security-form').onsubmit = async (e) => {
        e.preventDefault();
        if (C.pending) {
            $('#security-error').textContent = '请先确认待保存操作，再修改账号。';
            return;
        }
        $('#security-submit').disabled = true;
        try {
            if (securityMode === 'password') {
                await api('/api/auth/password', 'POST', {
                    currentPassword: $('#security-current').value,
                    newPassword: $('#security-new').value,
                });
                toast('密码已修改，其他设备需重新登录');
            }
            else {
                await api('/api/auth/delete', 'POST', {
                    password: $('#security-current').value,
                    confirmation: $('#security-confirm').value,
                });
                const id = C.user.id;
                try {
                    localStorage.removeItem(OUTBOX + id);
                    localStorage.removeItem('little-paw-cloud-cache:' + id);
                }
                catch { }
                restoreLocal();
                toast('账号与云端进度已删除');
            }
            $('#security-dialog').close();
        }
        catch (err) {
            $('#security-error').textContent = err.message || '连接未完成';
        }
        finally {
            $('#security-submit').disabled = false;
        }
    };
    async function init() {
        if (!HTTP) {
            status('离线试玩 · 启动服务后可登录');
            return;
        }
        status('正在检查云存档…');
        try {
            const config = await api('/api/config');
            if (config.rules?.version !== 'cloud-v1')
                throw Error('客户端与服务器规则版本不兼容');
            GOODS.splice(0, GOODS.length, ...config.catalog.goods);
            ORDER_POOL.splice(0, ORDER_POOL.length, ...config.catalog.orders);
            try {
                const data = await api('/api/session');
                C.user = data.user;
                try {
                    const raw = localStorage.getItem(OUTBOX + C.user.id);
                    if (raw)
                        C.pending = JSON.parse(raw);
                }
                catch { }
                apply(data);
            }
            catch (err) {
                const e = err;
                if (e.status === 401) {
                    C.mode = 'local';
                    render();
                    status('本地试玩 · 登录后开启云存档');
                }
                else
                    throw e;
            }
        }
        catch {
            C.mode = 'local';
            render();
            status('云服务暂不可用 · 当前为本地试玩', true);
        }
        poll = setInterval(() => {
            if (C.user && !document.hidden && !C.pending)
                refresh();
        }, 20000);
    }
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden && C.user && !C.pending)
            refresh();
    });
    window.addEventListener('pagehide', () => {
        persist();
    });
    init();
})();
