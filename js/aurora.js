import * as THREE from 'three';
import { CONFIG, STATE } from './config.js';
import { scene, camera, mainGroup, renderer, clock } from './scene.js';

const tau = 2 * Math.PI;
const time = { value: 0 };
const brightness = { value: 1 };
let star, sparks;

// 背景始终铺满视口，淡紫色雾光只集中在树身附近。
function createNight() {
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
        depthTest: false, depthWrite: false,
        vertexShader: `
            varying vec2 p;
            void main(){
                p = position.xy * vec2(projectionMatrix[1][1] / projectionMatrix[0][0], 1.);
                gl_Position = vec4(position.xy, 1., 1.);
            }`,
        fragmentShader: `
            varying vec2 p;
            void main(){
                float a = exp(-4.2*p.x*p.x-1.9*p.y*p.y);
                vec3 base = vec3(.00055,.00035,.0025) + vec3(.018,.003,.029)*a;
                gl_FragColor = vec4(base,1.);
            }`,
    }));
    sky.frustumCulled = false;
    sky.renderOrder = -100;
    scene.add(sky);
}

// 每个三角面有独立的颜色和亮度，中心与五个尖角形成十道折光。
function createGem() {
    const vertices = [], colors = [];
    const ring = Array.from({length:10}, (_, i) => {
        const a = Math.PI/2 + i*Math.PI/5, r = i%2 ? 0.69 : 1.52;
        return [r*Math.cos(a), r*Math.sin(a), i%2 ? 0.12 : 0];
    });
    for (let i=0; i<10; i++) {
        const k = i%2 ? 0.64 : 1.12;
        vertices.push(0,0,0.67,...ring[i],...ring[(i+1)%10]);
        colors.push(1.62*k,1.16*k,2.1*k, .45*k,.21*k,1.1*k, .32*k,.073*k,.86*k);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    const gem = new THREE.Mesh(geo,new THREE.MeshBasicMaterial({vertexColors:true, side:THREE.DoubleSide}));
    gem.position.y = CONFIG.particles.treeHeight/2 + 1.21;
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(13,13), new THREE.ShaderMaterial({
        transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
        uniforms:{time},
        vertexShader:`varying vec2 p;
            void main(){ p=uv-.5; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
        fragmentShader:`varying vec2 p; uniform float time;
            void main(){
                float r=length(p), a=atan(p.y,p.x);
                float rays=pow(abs(cos(3.*a+1.57)),56.)*.22+pow(abs(cos(5.*a+1.57)),190.)*.35;
                float glow=exp(-14.*r)*.23 + rays*exp(-9.*r)*.43;
                gl_FragColor=vec4(vec3(.83,.46,1.)*glow*(.91+.09*sin(time*1.7)),1.-smoothstep(.33,.5,r));
            }`
    }));
    halo.position.z=-0.05;
    gem.add(halo);
    return gem;
}

// 缠绕灯串、树旁星屑及底部光环共用一个点精灵着色器。
function createLights() {
    const positions=[], params=[];
    const {treeHeight:h,treeRadius:r}=CONFIG.particles;
    function add(a,rad,y,size,energy) {
        positions.push(Math.cos(a)*rad,y,Math.sin(a)*rad);
        params.push(size,energy,Math.random()*tau);
    }
    const jitter = () => Math.random()+Math.random()-1;
    for(let i=0;i<4700;i++){
        const t=Math.random(), a=-t*tau*4.55+0.7;
        const k=i%5 ? .13 : .72;
        add(a,(1-t)*r*1.09+.24+jitter()*k,(t-.5)*h+jitter()*k,
            .081+Math.random()**3*.24, .91+Math.random()*.73);
    }
    for(let i=0;i<1600;i++){
        const t=Math.random(), a=Math.random()*tau;
        add(a,(1-t)*r*(.94+Math.random()*.5)+.25,(t-.5)*h+jitter()*1.6,
            .045+Math.random()**5*.17,.22+Math.random()*.65);
    }
    for(let i=0;i<1350;i++){
        const a=Math.random()*tau;
        add(a,Math.random()**.7*r*.65,-15.02+jitter()*.14,.02+Math.random()*.10,.2+Math.random()*.46);
    }
    const geom=new THREE.BufferGeometry();
    geom.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geom.setAttribute('params',new THREE.Float32BufferAttribute(params,3));
    const mat=new THREE.ShaderMaterial({
        blending:THREE.AdditiveBlending, transparent:true, depthWrite:false,
        uniforms:{time,brightness,height:{value:1}},
        vertexShader:`attribute vec3 params;
            uniform float time,brightness,height;
            varying float power;
            void main(){
                vec4 v=modelViewMatrix*vec4(position,1.);
                float twinkle=.72+.28*sin(time*(1.3+params.z*.31)+params.z*7.);
                power=params.y*twinkle*brightness;
                gl_Position=projectionMatrix*v;
                gl_PointSize=max(1.,params.x*height*projectionMatrix[1][1]/max(1.,-v.z));
            }`,
        fragmentShader:`varying float power;
            void main(){
                vec2 d=gl_PointCoord*2.-1.;
                float r=dot(d,d);
                float center=exp(-9.*r);
                vec3 light=vec3(1.6,1.25,1.9)*center + vec3(.33,.09,.53)*exp(-3.*r);
                gl_FragColor=vec4(light*power,1.-smoothstep(.6,1.,r));
            }`
    });
    return new THREE.Points(geom,mat);
}

// 横向光斑落在树下，随视角和缩放保持在树根的位置。
function createReflection() {
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(20, 2.5), new THREE.ShaderMaterial({
        blending: THREE.AdditiveBlending, transparent:true, depthWrite:false,
        uniforms:{time,brightness},
        vertexShader:`varying vec2 p;
            void main(){
                p=uv*2.-1.;
                vec4 mv=modelViewMatrix*vec4(0.,0.,0.,1.);
                mv.xy+=position.xy;
                gl_Position=projectionMatrix*mv;
            }`,
        fragmentShader:`varying vec2 p; uniform float time,brightness;
            void main(){
                float x=p.x*p.x, y=p.y*p.y;
                float intensity=.086*exp(-5.*x-5.*y)+.18*exp(-8.*x-160.*y)
                               +.64*exp(-800.*x-100.*y);
                gl_FragColor=vec4(vec3(.69,.19,1.)*intensity,brightness*(.87+.13*sin(time*1.8)));
            }`
    }));
    plane.position.y=-15.15;
    return plane;
}

export function initAurora(){
    createNight();
    star=createGem();
    sparks=createLights();
    mainGroup.add(star,sparks,createReflection());
}

export function updateAurora(dt){
    time.value=clock.elapsedTime;
    brightness.value=THREE.MathUtils.damp(brightness.value,STATE.mode==='TREE'?1:0,4,dt);
    sparks.material.uniforms.height.value=renderer.domElement.height*.5;
    star.lookAt(camera.position);
    star.material.color.setScalar(1.15+.079*Math.sin(time.value*1.7));
    star.scale.setScalar(brightness.value);
    star.visible=sparks.visible=brightness.value>.005;
}
