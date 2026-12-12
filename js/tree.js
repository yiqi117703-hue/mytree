/**
 * 树身：装饰物（方块 / 球 / 拐杖糖）、顶端的星星、悬浮金尘。
 *
 * 装饰物和金尘全部走 InstancedMesh：同一种「几何体 + 材质」的组合只提交一次
 * draw call。合起来 3500 个粒子从 3500 次 draw call 降到 6 次，
 * 这是中低端设备能跑满帧的关键。
 */
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { mainGroup } from './scene.js';
import { Particle, particleSystem, registerInstancedMesh } from './particle.js';
import { createCaneTexture } from './utils.js';



export function createTree() {
    const caneCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.5, 0),
        new THREE.Vector3(0, 0.3, 0),
        new THREE.Vector3(0.1, 0.5, 0),
        new THREE.Vector3(0.3, 0.4, 0),
    ]);

    const geo = {
        sphere: new THREE.SphereGeometry(0.5, 16, 12),
        box: new THREE.BoxGeometry(0.55, 0.55, 0.55),
        cane: new THREE.TubeGeometry(caneCurve, 16, 0.08, 8, false),
    };

    // 同一套环境反射下，保留深色切面和亮色高光。
    const jewel = (color, glow, metalness, roughness) => new THREE.MeshStandardMaterial({
        color, emissive: glow, metalness, roughness, envMapIntensity: 1.25,
    });
    const violet = jewel(CONFIG.colors.violet, 0x0c0211, 0.82, 0.17);
    const amethyst = jewel(CONFIG.colors.amethyst, 0x170124, 0.86, 0.12);
    const lilac = jewel(CONFIG.colors.crystal, 0x200d36, 0.65, 0.13);
    const plum = jewel(0x661086, 0x090011, 0.92, 0.1);
    const crystal = new THREE.IcosahedronGeometry(0.54, 1);
    const cane = new THREE.MeshStandardMaterial({ map: createCaneTexture(), roughness: 0.24 });
    const kinds = [
        {type:'BOX', geo:geo.box, mat:violet, weight:0.347},
        {type:'FACET', geo:crystal, mat:amethyst, weight:0.17},
        {type:'PLUM', geo:geo.sphere, mat:plum, weight:0.20},
        {type:'AMETHYST', geo:geo.sphere, mat:amethyst, weight:0.17},
        {type:'LILAC', geo:geo.sphere, mat:lilac, weight:0.10},
        {type:'CANE', geo:geo.cane, mat:cane, weight:0.013},
    ];

    // InstancedMesh 的容量必须提前确定，所以先掷骰子决定每种各有几个
    const assignments = rollKinds(kinds, CONFIG.particles.count);

    kinds.forEach((kind, k) => {
        const total = assignments[k];
        if (!total) return;

        const instanced = makeInstancedMesh(kind.geo, kind.mat, total);

        for (let i = 0; i < total; i++) {
            const holder = new THREE.Object3D();
            holder.scale.setScalar(kind.type === 'CANE' ? 1.24 : 0.14 + Math.pow(Math.random(), 2.2) * 0.81);
            holder.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
            particleSystem.push(new Particle(holder, kind.type, false, { mesh: instanced, index: i }));
        }
    });

}

/** 按权重把 total 个名额分配给各种装饰物。 */
function rollKinds(kinds, total) {
    const counts = new Array(kinds.length).fill(0);

    for (let i = 0; i < total; i++) {
        let r = Math.random();
        let k = 0;
        while (k < kinds.length - 1 && (r -= kinds[k].weight) >= 0) k++;
        counts[k]++;
    }

    return counts;
}

function makeInstancedMesh(geometry, material, count) {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // 粒子散开后会远超初始包围球，交给 GPU 画就好，不值得每帧重算
    mesh.frustumCulled = false;
    mainGroup.add(mesh);
    return registerInstancedMesh(mesh);
}

/** 悬浮的金色尘埃，只在「散开」状态下可见。 */
export function createDust() {
    const count = CONFIG.particles.dustCount;
    if (!count) return;

    const geometry = new THREE.TetrahedronGeometry(0.08, 0);
    const material = new THREE.MeshBasicMaterial({ color: 0xeeb9ff, transparent: true, opacity: 0.8 });
    const instanced = makeInstancedMesh(geometry, material, count);

    for (let i = 0; i < count; i++) {
        const holder = new THREE.Object3D();
        holder.scale.setScalar(0.5 + Math.random());
        particleSystem.push(new Particle(holder, 'DUST', true, { mesh: instanced, index: i }));
    }
}
