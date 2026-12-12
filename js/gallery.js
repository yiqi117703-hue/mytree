import * as THREE from 'three';
import { camera, renderer } from './scene.js';
import { isDemoMode } from './demo.js';

// Retain the decoded images for a full-size, uncropped viewer. GPU textures
// can then use smaller thumbnails, even on high-DPI phones.
const entries = [];
const dialog = document.getElementById('gallery');
const counter = document.getElementById('counter');
const openButton = document.getElementById('album-open');
const stage = document.getElementById('photo-stage');
let current = 0;

export function registerPhoto(group, image) {
    entries.push({group,image});
    openButton.hidden = false;
    openButton.textContent = '相册 · ' + entries.length;
    if (dialog.open) showPhoto(current);
}

export function showPhoto(index=0) {
    if (!entries.length) return false;
    current = (index + entries.length) % entries.length;
    const {image} = entries[current];
    image.alt = '第 ' + (current+1) + ' 张照片';
    stage.replaceChildren(image);
    counter.textContent = (current + 1) + ' / ' + entries.length;
    if (!dialog.open) dialog.showModal();
    return true;
}

export function initGallery() {
    if (isDemoMode()) return;
    openButton.onclick = () => showPhoto();
    document.getElementById('gallery-close').onclick = () => dialog.close();
    document.getElementById('prev-photo').onclick = () => showPhoto(current-1);
    document.getElementById('next-photo').onclick = () => showPhoto(current+1);
    dialog.addEventListener('click', e => {
        if (e.target === dialog || e.target === stage) dialog.close();
    });
    dialog.addEventListener('keydown', e => {
        e.stopPropagation();
        if (e.key === 'ArrowRight') showPhoto(current+1);
        if (e.key === 'ArrowLeft') showPhoto(current-1);
    });
    let touch;
    stage.addEventListener('touchstart', e => { touch = e.touches.length === 1 ? e.touches[0] : null; }, {passive:true});
    stage.addEventListener('touchend', e => {
        if (!touch) return;
        const dx = e.changedTouches[0].clientX - touch.clientX;
        const dy = e.changedTouches[0].clientY - touch.clientY;
        if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy)*1.4) showPhoto(current + (dx<0?1:-1));
        touch = null;
    });

    const ray = new THREE.Raycaster();
    const canvas = renderer.domElement;
    let start;
    canvas.addEventListener('pointerdown', e => {
        start = e.isPrimary && e.button===0 ? {id:e.pointerId,x:e.clientX,y:e.clientY} : null;
    });
    canvas.addEventListener('pointercancel', () => { start = null; });
    canvas.addEventListener('pointermove', e => {
        if (start && Math.hypot(e.clientX-start.x,e.clientY-start.y)>8) start=null;
    });
    canvas.addEventListener('pointerup', e => {
        if (!start || start.id !== e.pointerId || !entries.length) return;
        start=null;
        const rect=canvas.getBoundingClientRect();
        ray.setFromCamera({
            x:2*(e.clientX-rect.left)/rect.width - 1,
            y:1-2*(e.clientY-rect.top)/rect.height
        },camera);
        const hit = ray.intersectObjects(entries.map(item => item.group),true)[0];
        if (hit) showPhoto(entries.findIndex(item => item.group===hit.object.parent));
    });
}
