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
const dom=Object.fromEntries(ids.map(id=>[id,new E()]));dom.volume.value='30';dom.difficulty.value='beginner';dom.source.value='pink';dom.filter.value='peaking';dom['lab-intro'].querySelector=()=>new E();for(const id of ['match','gain','pan','interval'])dom[id+'-difficulty'].value='beginner';dom['match-source'].value='pink';dom['match-band'].value='0';
const docEvents={};
const document={...new E(),hidden:false,getElementById:id=>dom[id],createElement:()=>new E(),createElementNS:()=>new E(),addEventListener(k,f){(docEvents[k]??=[]).push(f);}};
const dialog=dom['lab-feedback-dialog'];dialog.open=false;dialog.showModal=()=>{dialog.open=true};dialog.close=()=>{dialog.open=false};
const log=[],filters=[],panners=[];const param=(v=0)=>({value:v,setValueAtTime(v){this.value=v},linearRampToValueAtTime(v){this.value=v;this.peak=Math.max(this.peak||0,v)},setTargetAtTime(v){this.value=v},cancelScheduledValues(){},cancelAndHoldAtTime(){}});
class N{constructor(type){this.type=type;this.gain=param();this.Q=param(1);this.frequency=param(350);}connect(n){this.connected=n;return n}disconnect(){}start(t){this.startTime=t;log.push(this)}stop(t){this.stopTime=t}getFrequencyResponse(f,m,p){for(let i=0;i<f.length;i++){const a=Math.pow(10,this.gain.value/40),r=f[i]/this.frequency.value,q=this.Q.value,base=(1-r*r)**2,b=(r/q)**2;m[i]=this.type==='peaking'?Math.sqrt((base+b*a*a)/(base+b/(a*a))):Math.pow(10,this.gain.value/20);}}}
class C{constructor(){this.sampleRate=48000;this.state='running';this.currentTime=1;this.destination=new N('destination')}createGain(){return new N('gain')}createOscillator(){return new N('osc')}createBiquadFilter(){const f=new N('filter');filters.push(f);return f}createBufferSource(){return new N('buffer')}createStereoPanner(){const n=new N('panner');n.pan=param(0);panners.push(n);return n}createBuffer(ch,len){const data=new Float32Array(len);return{getChannelData:()=>data}}}
const saved=new Map();let queue=[];function flush(){let work=queue;queue=[];for(const f of work)f(0)}
let clock=0,wall=2000000000000;const session=new Map(),intervals=[];
const store=m=>({getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)});
const winEvents={},winHandlers={};const env={document,window:{AudioContext:C,OfflineAudioContext:C,location:{hash:''},scrollTo(){},addEventListener(k,f){(winHandlers[k]??=[]).push(f);winEvents[k]=e=>winHandlers[k].forEach(fn=>fn(e));},setInterval:f=>intervals.push(f),localStorage:store(saved),sessionStorage:store(session)},localStorage:{getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v)},requestAnimationFrame:f=>(queue.push(f),queue.length),cancelAnimationFrame(){},matchMedia:()=>({matches:true}),performance:{now:()=>clock},Date:{now:()=>wall},setTimeout:f=>f(),console,Float32Array,Math,Number,Error};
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
env.window.location.hash='#eq-playground';winEvents.hashchange();assert.equal(dom.quiz.hidden,true);assert.equal(dom.eq.hidden,false);await dom['play-eq'].fire('click');assert(dom['eq-state'].classList.contains('playing'));for(const src of ['white','harmonic','pink']){dom.source.value=src;await dom.source.fire('change');await Promise.resolve();}assert.equal(dom['filter-status'].textContent,'3 / 5 BANDS ON');
const liveFilters=filters.slice(-5);assert.deepEqual(liveFilters.map(n=>n.type),['highpass','peaking','peaking','peaking','lowpass']);
for(let b=0;b<5;b++){await dom['eq-band-'+b].fire('click');const inputs=dom['knob-bank'].children.map(el=>el.input);inputs[0].value=String([100,250,1000,5000,9000][b]);await inputs[0].fire('change');if(b>0&&b<4){inputs[1].value=String([0,4,-3,5,0][b]);await inputs[1].fire('change');inputs[2].value='2';await inputs[2].fire('change');}else{assert(inputs[1].disabled&&inputs[2].disabled);}flush();assert(dom['eq-line'].getAttribute('d').startsWith('M'));}
assert.equal(dom['filter-status'].textContent,'5 / 5 BANDS ON');
assert.deepEqual(liveFilters.map(n=>n.frequency.value),[100,250,1000,5000,9000]);assert.deepEqual(liveFilters.map(n=>n.gain.value),[0,4,-3,5,0]);assert.equal(dom['eq-markers'].children.length,5);
await dom['eq-band-0'].fire('click');assert.equal(dom['knob-bank'].children[0].input.value,'100');await dom['eq-band-enable'].fire('click');flush();assert.equal(dom['filter-status'].textContent,'4 / 5 BANDS ON');assert.equal(dom['eq-markers'].children.length,4);
await dom['eq-band-1'].fire('click');for(const type of ['lowshelf','highshelf','peaking']){dom.filter.value=type;await dom.filter.fire('change');flush();assert.equal(liveFilters[1].type,type);}
for(const b of [1,2,3]){await dom['eq-band-'+b].fire('click');const input=dom['knob-bank'].children[1].input;input.value='12';await input.fire('change');}assert.equal(dom['eq-headroom'].hidden,false);assert.match(dom['eq-headroom'].textContent,/24.0 dB/);await dom.bypass.fire('click');flush();assert.equal(dom.bypass.getAttribute('aria-checked'),'true');assert.equal(dom['eq-markers'].children.length,0);assert.match(dom['eq-graph'].getAttribute('aria-label'),/flat response/);await dom['reset-eq'].fire('click');flush();assert.equal(dom.bypass.getAttribute('aria-checked'),'false');assert.equal(dom['filter-status'].textContent,'3 / 5 BANDS ON');assert.equal(dom['eq-headroom'].hidden,true);assert.equal(dom['knob-bank'].children[0].input.value,'200');env.window.location.hash='#lab-menu';winEvents.hashchange();assert.equal(dom.launcher.hidden,false);assert.equal(dom.eq.hidden,true);assert(!dom['eq-state'].classList.contains('playing'));
async function navigate(hash,section){env.window.location.hash=hash;winEvents.hashchange();assert.equal(dom[section].hidden,false);for(const id of ['quiz','eq','match','gain','pan','interval'])if(id!==section)assert.equal(dom[id].hidden,true);}
await navigate('#eq-match','match');
for(const mode of ['beginner','intermediate','advanced']){
 dom['match-difficulty'].value=mode;await dom['match-difficulty'].fire('change');flush();assert.equal(dom['match-target-line'].style.display,'none');assert.equal(dom['match-submit'].disabled,true);
 await dom['match-a'].fire('click');const n=mode==='advanced'?2:1;const refs=filters.slice(-2*n,-n).map(f=>({frequency:f.frequency.value,gain:f.gain.value,q:f.Q.value}));
 await dom['match-b'].fire('click');assert.equal(dom['match-submit'].disabled,false);
 for(let band=0;band<n;band++){dom['match-band'].value=String(band);await dom['match-band'].fire('change');for(const [i,k] of ['frequency','gain','q'].entries()){const input=dom['match-knobs'].children[i].input;input.value=String(refs[band][k]);await input.fire('change');}}
 await dom['match-submit'].fire('click');assert.match(dom['match-feedback'].textContent,/100% similarity/);assert.equal(dom['match-target-line'].style.display,'inline');assert(dom['match-submit'].classList.contains('correct'));assert.equal(dom['match-score'].textContent,1);await dom['match-next'].fire('click');flush();assert.equal(dom['match-target-line'].style.display,'none');
}
dom['match-difficulty'].value='beginner';await dom['match-difficulty'].fire('change');await dom['match-a'].fire('click');await dom['match-b'].fire('click');await dom['match-submit'].fire('click');assert.match(dom['match-feedback'].textContent,/0% similarity/);assert(dom['match-submit'].classList.contains('wrong'));
await navigate('#gain','gain');
for(const mode of ['beginner','intermediate','advanced','legendary']){
 dom['gain-difficulty'].value=mode;await dom['gain-difficulty'].fire('change');assert.equal(dom['gain-slider-wrap'].hidden,mode!=='legendary');
 await dom['gain-a'].fire('click');const aPeak=log.at(-1).connected.gain.peak;assert.equal(dom['gain-submit'].disabled,true);await dom['gain-b'].fire('click');const bPeak=log.at(-1).connected.gain.peak;const difference=Math.round(200*Math.log10(bPeak/aPeak))/10;
 if(mode==='legendary'){assert.equal(dom['gain-submit'].disabled,false);dom['gain-slider'].value=String(difference);await dom['gain-slider'].fire('input');await dom['gain-submit'].fire('click');assert.match(dom['gain-feedback'].textContent,/Correct!/);assert.match(dom['gain-feedback'].textContent,/Error:/);}
 else{assert.equal(dom['gain-answers'].children.length,3);assert(!dom['gain-answers'].children[0].disabled);await dom['gain-answers'].children.find(b=>b.dataset.choice===(difference>0?'b':difference<0?'a':'same')).fire('click');assert.match(dom['gain-feedback'].textContent,/Correct!/);}
 assert.equal(dom['gain-next'].disabled,false);
}
await navigate('#panning','pan');
for(const mode of ['beginner','intermediate','advanced','legendary']){
 dom['pan-difficulty'].value=mode;await dom['pan-difficulty'].fire('change');assert.equal(dom['pan-target'].style.display,'none');await dom['pan-play'].fire('click');const target=Math.round(panners.at(-1).pan.value*100);
 dom['pan-slider'].value=String(target);await dom['pan-slider'].fire('input');await dom['pan-submit'].fire('click');assert.match(dom['pan-feedback'].textContent,/Correct!/);assert.equal(dom['pan-target'].style.display,'inline');assert.equal(dom['pan-score'].textContent,1);assert(dom['pan-submit'].classList.contains('correct'));
}
await navigate('#intervals','interval');
for(const [mode,count] of [['beginner',3],['intermediate',4],['advanced',5],['legendary',6]]){
 dom['interval-difficulty'].value=mode;await dom['interval-difficulty'].fire('change');let roundTargets=[];
 for(let i=0;i<10;i++){
  assert.equal(dom['interval-answers'].children.length,count);assert.equal(new Set(dom['interval-answers'].children.map(b=>b.dataset.choice)).size,count);
  await dom['interval-play'].fire('click');const [first,second,both1,both2]=log.slice(-4);assert(first.startTime<second.startTime&&second.startTime<both1.startTime);assert.equal(both1.startTime,both2.startTime);assert.equal(first.frequency.value,both1.frequency.value);assert.equal(second.frequency.value,both2.frequency.value);
  const semitones=Math.round(Math.abs(12*Math.log2(second.frequency.value/first.frequency.value)));roundTargets.push(semitones);const answer=dom['interval-answers'].children.find(b=>+b.dataset.choice===semitones);assert(answer);await answer.fire('click');assert.match(dom['interval-feedback'].textContent,/Correct!/);await dom['interval-next'].fire('click');
 }assert.equal(saved.get('pmc-ear-best-interval-'+mode),'10');
}
env.window.location.hash='#lab-menu';winEvents.hashchange();assert.equal(dom.launcher.hidden,false);
// Feedback timing: simulate a foreground clock in 500 ms ticks.
const advance=ms=>{for(let i=0;i<ms;i+=500){clock+=500;wall+=500;intervals.forEach(fn=>fn());}};
const duration=()=>Number(session.get('pmc-lab-feedback-elapsed-v1'));
const visible=hidden=>{document.hidden=hidden;for(const fn of docEvents.visibilitychange)fn();};
advance(30000);assert.equal(duration(),0);assert(!dialog.open);
await navigate('#frequency','quiz');advance(120000);assert.equal(duration(),120000);assert(!dialog.open);
visible(true);advance(300000);assert.equal(duration(),120000);assert(!dialog.open);visible(false);
env.window.location.hash='#lab-menu';winEvents.hashchange();advance(30000);assert.equal(duration(),120000);
await navigate('#eq-playground','eq');advance(179000);assert.equal(duration(),299000);assert(!dialog.open);
await dom['play-eq'].fire('click');advance(10000);assert.equal(duration(),300000);assert(!dialog.open);
await dom['stop-all'].fire('click');await navigate('#frequency','quiz');
await dom['restart'].fire('click');await dom['play-tone'].fire('click');await dom['stop-all'].fire('click');
advance(3000);assert(!dialog.open,'do not interrupt an unanswered quiz');
await dom['answers'].children[0].fire('click');advance(2000);assert(dialog.open);
assert.equal(duration(),0);assert(+saved.get('pmc-lab-feedback-shown-v1')>0);
await dom['lab-feedback-close'].fire('click');assert(!dialog.open);advance(600000);assert(!dialog.open);assert.equal(duration(),0);
assert(html.includes('mailto:peculiarmediacompany@gmail.com?subject=Ear%20Training%20Lab%20Feedback'));
assert(html.includes('https://ko-fi.com/peculiarmediaco'));
console.log('PASS: feedback timer, foreground only, cross-tool time, launcher pause, audio and unanswered quiz deferral, close and suppression.');
console.log('PASS: EQ match 3 modes, gain 4 modes, pan 4 modes, interval 40 rounds/questions and playback scheduling, six routes.');
console.log('PASS: HTML IDs, 40 randomized quiz questions including Legendary, all durations, scoring, persistence, source generation, filter switches, graph calls, bypass, reset, stop (mocked DOM and audio API).');})().catch(e=>{console.error(e);process.exitCode=1});

