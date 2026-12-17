const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('ear-training/index.html','utf8'),js=fs.readFileSync('ear-training/lab.js','utf8');
const ids=[...html.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length);for(const [,id] of js.matchAll(/\$\('([^']+)'\)/g))assert(ids.includes(id),id);
class E{
 constructor(){this.children=[];this.attrs={};this.events={};this.dataset={};this.style={};this.value='';this.disabled=false;this.textContent='';this._classes=new Set();this.classList={add:c=>this._classes.add(c),remove:c=>this._classes.delete(c),contains:c=>this._classes.has(c)};this.selectedOptions=[{text:'filter'}];}
 set innerHTML(v){this._html=v;if(v.includes('class="knob"')){this.knob=new E();this.input=new E();this.needle=new E();}}
 get innerHTML(){return this._html}
 querySelector(s){return s==='.knob'?this.knob:s==='input'?this.input:this.needle}
 setAttribute(k,v){this.attrs[k]=String(v)}
 getAttribute(k){return this.attrs[k]}
 addEventListener(k,f){(this.events[k]??=[]).push(f)}
 async fire(k,e={}){for(const f of this.events[k]||[])await f(e)}
 append(...c){this.children.push(...c)}
 replaceChildren(){this.children=[]}
 focus(){document.activeElement=this}
}
const dom=Object.fromEntries(ids.map(id=>[id,new E()]));dom.volume.value='30';dom.difficulty.value='beginner';dom.source.value='pink';dom.filter.value='peaking';dom['lab-intro'].querySelector=()=>new E();
const document={...new E(),getElementById:id=>dom[id],createElement:()=>new E(),createElementNS:()=>new E(),addEventListener(){}};
const log=[],filters=[];const param=(v=0)=>({value:v,setValueAtTime(v){this.value=v},linearRampToValueAtTime(v){this.value=v},setTargetAtTime(v){this.value=v},cancelScheduledValues(){},cancelAndHoldAtTime(){}});
class N{constructor(type){this.type=type;this.gain=param();this.Q=param(1);this.frequency=param(350);}connect(n){return n}disconnect(){}start(t){this.startTime=t;log.push(this)}stop(t){this.stopTime=t}getFrequencyResponse(f,m,p){for(let i=0;i<f.length;i++)m[i]=Math.pow(10,this.gain.value/20);}}
class C{constructor(){this.sampleRate=48000;this.state='running';this.currentTime=1;this.destination=new N('destination')}createGain(){return new N('gain')}createOscillator(){return new N('osc')}createBiquadFilter(){const f=new N('filter');filters.push(f);return f}createBufferSource(){return new N('buffer')}createBuffer(ch,len){const data=new Float32Array(len);return{getChannelData:()=>data}}}
const saved=new Map();let queue=[];function flush(){let work=queue;queue=[];for(const f of work)f(0)}
const winEvents={};const env={document,window:{AudioContext:C,OfflineAudioContext:C,location:{hash:''},scrollTo(){},addEventListener(k,f){winEvents[k]=f;}},localStorage:{getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v)},requestAnimationFrame:f=>(queue.push(f),queue.length),cancelAnimationFrame(){},matchMedia:()=>({matches:true}),performance:{now:()=>0},setTimeout:f=>f(),console,Float32Array,Math,Number,Error};
vm.runInNewContext(js,env);flush();
(async()=>{assert.equal(dom.launcher.hidden,false);assert.equal(dom.quiz.hidden,true);assert.equal(dom.eq.hidden,true);env.window.location.hash='#frequency';winEvents.hashchange();assert.equal(dom.launcher.hidden,true);assert.equal(dom.quiz.hidden,false);assert.equal(dom.eq.hidden,true);for(const [mode,seconds] of [['beginner',3],['intermediate',2],['advanced',1]]){dom.difficulty.value=mode;await dom.difficulty.fire('change');let prior=null;for(let i=0;i<10;i++){assert.equal(dom.answers.children.length,3);assert.equal(new Set(dom.answers.children.map(b=>b.dataset.frequency)).size,3);await dom['play-tone'].fire('click');const osc=log.at(-1);assert.equal(osc.type,'sine');assert(Math.abs(osc.stopTime-osc.startTime-seconds)<.01);assert.notEqual(osc.frequency.value,prior);prior=osc.frequency.value;await dom.answers.children.find(b=>b.dataset.frequency===prior).fire('click');assert.match(dom.feedback.textContent,/Correct/);await dom.next.fire('click');}assert.equal(saved.get('pmc-ear-best-'+mode),'10');}dom.difficulty.value='legendary';await dom.difficulty.fire('change');
assert.equal(dom['legendary-controls'].hidden,false);assert.equal(dom.answers.hidden,true);assert.equal(dom['legendary-submit'].disabled,true);
let unique=new Set();
for(let i=0;i<10;i++){
 await dom['play-tone'].fire('click');const osc=log.at(-1),target=osc.frequency.value;
 assert(Math.abs(osc.stopTime-osc.startTime-.5)<.01);assert(target>=60&&target<=8000);assert(!unique.has(target));unique.add(target);
 assert.equal(dom['legendary-submit'].disabled,false);
 assert.equal(dom['legendary-submit'].textContent,'SUBMIT ANSWER');assert(!dom['legendary-submit'].classList.contains('correct'));assert(!dom['legendary-submit'].classList.contains('wrong'));
 const guess=i===0?target*(target<1000?1.2:.8):i===1?target*(target<1000?1.12:.88):target;
 dom['legendary-slider'].value=String(Math.round(Math.log(guess/60)/Math.log(8000/60)*1000));
 await dom['legendary-slider'].fire('input');assert.match(dom['legendary-value'].textContent,/Hz/);
 await dom['legendary-submit'].fire('click');
 assert.match(dom.feedback.textContent,i===0?/Not quite\./:/Correct!/);assert.match(dom.feedback.textContent,/Target:/);assert.equal(dom['legendary-submit'].disabled,true);assert(dom['legendary-submit'].classList.contains(i===0?'wrong':'correct'));assert.equal(dom['legendary-submit'].textContent,i===0?'✕ INCORRECT':'✓ CORRECT');assert(dom.feedback.classList.contains('legendary-result'));
 await dom.next.fire('click');
}
assert.equal(saved.get('pmc-ear-best-legendary'),'9');assert.equal(dom['legendary-controls'].hidden,true);
dom.difficulty.value='advanced';await dom.difficulty.fire('change');assert.equal(dom['legendary-controls'].hidden,true);assert.equal(dom.answers.hidden,false);
env.window.location.hash='#eq-playground';winEvents.hashchange();assert.equal(dom.quiz.hidden,true);assert.equal(dom.eq.hidden,false);await dom['play-eq'].fire('click');assert(dom['eq-state'].classList.contains('playing'));for(const src of ['white','harmonic','pink']){dom.source.value=src;await dom.source.fire('change');await Promise.resolve();}for(const type of ['highpass','lowpass','lowshelf','highshelf','peaking']){dom.filter.value=type;await dom.filter.fire('change');flush();assert(dom['eq-line'].getAttribute('d').startsWith('M'));}await dom.bypass.fire('click');assert.equal(dom.bypass.getAttribute('aria-checked'),'true');await dom['reset-eq'].fire('click');assert.equal(dom.bypass.getAttribute('aria-checked'),'false');env.window.location.hash='#lab-menu';winEvents.hashchange();assert.equal(dom.launcher.hidden,false);assert.equal(dom.eq.hidden,true);assert(!dom['eq-state'].classList.contains('playing'));console.log('PASS: HTML IDs, 40 randomized quiz questions including Legendary, all durations, scoring, persistence, source generation, filter switches, graph calls, bypass, reset, stop (mocked DOM and audio API).');})().catch(e=>{console.error(e);process.exitCode=1});
