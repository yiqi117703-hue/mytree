/**
 * 界面：加载遮罩、上传按钮、首次引导、保存图片、快捷键、状态条。
 */
import { STATE } from './config.js';
import { handleImageUpload } from './photos.js';
import { saveImage } from './capture.js';
import { isDemoMode } from './demo.js';

import { particleSystem } from './particle.js';

let statusEl = null;
let debugEl = null;
let onboardingEl = null;

export function initUI() {
    statusEl = document.getElementById('status-info');
    debugEl = document.getElementById('debug-info');
    onboardingEl = document.getElementById('onboarding');

    document.getElementById('file-input').addEventListener('change', handleImageUpload);
    document.getElementById('folder-input').addEventListener('change', handleImageUpload);
    document.getElementById('save-btn').addEventListener('click', onSave);
    document.getElementById('help-btn').addEventListener('click', () => toggleOnboarding(true));
    document.getElementById('onboarding-close').addEventListener('click', () => toggleOnboarding(false));

    window.addEventListener('keydown', onKeyDown);

    const el = id => document.getElementById(id);
    const tools = el('tools'), menu = el('options');
    function setOpen(open) {
        tools.setAttribute('aria-expanded',String(open));
        menu.hidden = !open;
    }
    tools.onclick = () => setOpen(menu.hidden);
    document.getElementById('canvas-container').addEventListener('pointerdown', () => setOpen(false));
    el('add').onclick = () => el('file-input').click();
    el('folder').onclick = () => el('folder-input').click();
    for (const id of ['folder-input', 'file-input']) {
        el(id).addEventListener('change', () => {setOpen(false); notice('照片仅在当前页面显示');});
    }
    function change(mode, target=null) {
        STATE.mode = mode;
        STATE.focusTarget = target;
        setOpen(false);
    }
    el('scatter').onclick = () => change('SCATTER');
    el('gather').onclick = () => change('TREE');
    let next = 0;
    el('next').onclick = () => {
        const photos = particleSystem.filter(p => p.type === 'PHOTO');
        if (!photos.length) return notice('请先添加照片');
        change('FOCUS',photos[next++ % photos.length].mesh);
    };
    let stop;
    const btn = el('gesture');
    btn.onclick = async () => {
        if(stop){
            stop(); stop=null;
            btn.textContent='开启手势';
            return;
        }
        btn.disabled=true;
        btn.textContent='加载中…';
        try {
            const gestures = await import('./gestures.js');
            if (!(await gestures.initGestures())) throw Error('手势不可用');
            stop = gestures.stopGestures;
            setOpen(false);
        } catch {
            notice('手势不可用，可继续拖动或点按');
        } finally {
            btn.disabled=false;
            btn.textContent=stop?'关闭手势':'开启手势';
        }
    };
    window.addEventListener('pagehide', () => {
        stop?.(); stop=null;
        btn.textContent='开启手势';
    });
    window.addEventListener('keydown',e=>{ if(e.key==='Escape') setOpen(false); });
}

let timer;
function notice(text) {
    const output = document.getElementById('notice');
    output.textContent=text;
    clearTimeout(timer);
    timer=setTimeout(()=>{output.textContent='';},2800);
}

function toggleOnboarding(show) {
    onboardingEl.hidden = !show;
}

/* ---------- 保存图片 ---------- */

async function onSave(e) {
    const btn = e.currentTarget;
    const label = btn.textContent;
    btn.disabled = true;
    btn.textContent = '保存中';

    try {
        const ok = await saveImage();
        btn.textContent = ok ? '已保存' : '保存失败';
    } catch (err) {
        console.error('[tree] 保存图片失败', err);
        btn.textContent = '保存失败';
    }

    setTimeout(() => {
        btn.textContent = label;
        btn.disabled = false;
    }, 1600);
}

/* ---------- 快捷键 ---------- */

function onKeyDown(e) {
    // 在输入框里打字时不触发快捷键
    if (e.target instanceof HTMLInputElement) return;
    // 放过一切组合键：Cmd/Ctrl+S 是「保存网页」，不该把树炸开；
    // Cmd+H 是 macOS 的隐藏窗口，Ctrl+D 是加书签，都不该被我们截胡。
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    // 演示模式接管了形态切换，按键掺和进来只会打架
    if (isDemoMode()) return;

    if (e.key === 'Escape') {
        toggleOnboarding(false);
        return;
    }

    switch (e.key.toLowerCase()) {
        case 'h':
            // 隐藏全部 UI，方便截图 / 录屏当壁纸
            document.body.classList.toggle('ui-hidden-all');
            break;
        case 'd':
            // 手势调试数值默认藏起来，需要调阈值时按 D 打开
            document.body.classList.toggle('debug-visible');
            break;
        case 't':
            STATE.mode = 'TREE';
            STATE.focusTarget = null;
            break;
        case 's':
            STATE.mode = 'SCATTER';
            STATE.focusTarget = null;
            break;
    }
}

/* ---------- 状态显示 ---------- */

/** 面向用户的一行提示。 */
export function setStatus(text) {
    if (statusEl) statusEl.textContent = text;
}

/** 手势原始数值，只有按过 D 才可见。 */
export function setDebug(text) {
    if (debugEl) debugEl.textContent = text;
}

export function hideLoader() {
    const loader = document.getElementById('loader');
    if (!loader) return;
    loader.style.opacity = '0';
    setTimeout(() => loader.remove(), 800);
}
