'use strict';
(() => {
const $ = id => document.getElementById(id);
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi,n));
const fmt = f => f >= 1000 ? (f/1000).toLocaleString('en-US',{maximumFractionDigits:2})+' kHz' : f+' Hz';
const random = a => a[Math.floor(Math.random()*a.length)];
const shuffle = a => {a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
const modes = {
 beginner:{seconds:3,sets:[[100,400,1600],[125,500,2000],[250,1000,4000],[160,630,2500],[200,800,3150],[315,1250,5000],[400,1600,6300]]},
 intermediate:{seconds:2,sets:[[125,250,500],[250,500,1000],[500,1000,2000],[1000,2000,4000],[160,315,630],[630,1250,2500],[1600,3150,6300]]},
 advanced:{seconds:1,sets:[[160,200,250],[315,400,500],[500,630,800],[800,1000,1250],[1250,1600,2000],[2000,2500,3150],[3150,4000,5000]]},
 legendary:{seconds:.5}
};
let context, master, active=null, token=0, scopeFrame=0, noiseBuffers={}, pendingAudio=0;
const Context=window.AudioContext||window.webkitAudioContext;
const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
function audioError(e){$('audio-error').hidden=false;$('audio-error').textContent='Audio could not start. Try a current browser and tap Play again.';console.warn(e);}
function setVolume(){const v=+$('volume').value/100;$('volume-value').textContent=Math.round(v*100)+'%';if(master)master.gain.setTargetAtTime(v*.12,context.currentTime,.025);}
$('volume').addEventListener('input',setVolume);
async function ready(){
 pendingAudio++;try{
 if(!Context)throw Error('Web Audio unavailable');
 if(!context){context=new Context();master=context.createGain();master.gain.value=+$('volume').value/100*.12;master.connect(context.destination);}
 if(context.state!=='running')await context.resume();
 if(context.state!=='running')throw Error('Audio context suspended');
 $('audio-error').hidden=true;
 }finally{pendingAudio--;}
}
function uiStopped(){
 cancelAnimationFrame(scopeFrame);$('trace').setAttribute('d','M0 80 H400');
 for(const id of ['signal-state','eq-state']){$(id).classList.remove('playing');$(id).innerHTML='<i class="lamp"></i> STANDBY';}
 $('play-tone').textContent='▷ PLAY TEST TONE';$('play-eq').textContent='▷ PLAY SIGNAL';resetExtraUI();
}
function stop(){
 token++; const old=active;active=null;uiStopped();
 if(old&&context){const t=context.currentTime;if(old.fade.gain.cancelAndHoldAtTime)old.fade.gain.cancelAndHoldAtTime(t);else old.fade.gain.cancelScheduledValues(t);old.fade.gain.setTargetAtTime(0,t,.008);for(const src of old.sources){try{src.stop(t+.06);}catch{}}setTimeout(()=>{for(const n of old.nodes)try{n.disconnect();}catch{}},100);}
}
$('stop-all').addEventListener('click',stop);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
window.addEventListener('pagehide',stop);
function makePlayback(kind,sources,nodes,fade){
 const entry={kind,sources,nodes,fade};active=entry;
 const id=kind==='tone'?'signal-state':'eq-state';$(id).classList.add('playing');$(id).innerHTML='<i class="lamp"></i> SIGNAL';
 return entry;
}
function scope(){
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 function draw(t){if(active?.kind!=='tone')return;let d='';for(let x=0;x<=400;x+=3){const y=80+41*Math.sin(x/400*Math.PI*8-(reduced?0:t/160));d+=(x?'L':'M')+x+' '+y.toFixed(2)+' ';}$('trace').setAttribute('d',d);if(!reduced)scopeFrame=requestAnimationFrame(draw);}
 draw(performance.now());
}
const legendaryMin=60,legendaryMax=8000,legendaryTolerance=.15;
const legendaryFrequency=position=>Math.round(legendaryMin*Math.pow(legendaryMax/legendaryMin,clamp(position,0,1000)/1000));
const legendaryError=(guess,target)=>(guess-target)/target;
function readLegendary(){
 const guess=legendaryFrequency(+$('legendary-slider').value);
 $('legendary-value').textContent=guess.toLocaleString('en-US')+' Hz';
 $('legendary-slider').setAttribute('aria-valuetext',guess.toLocaleString('en-US')+' Hz');
 return guess;
}
let difficulty='beginner',questions=[],index=0,score=0,answered=false,heard=false,finished=false;
function best(){try{const v=localStorage.getItem('pmc-ear-best-'+difficulty);return v===null?'—':v+'/10';}catch{return '—';}}
function saveBest(){try{const key='pmc-ear-best-'+difficulty;localStorage.setItem(key,String(Math.max(score,Number(localStorage.getItem(key)||0))));}catch{}}
function round(){
 stop();difficulty=$('difficulty').value;index=0;score=0;finished=false;questions=[];
 for(let i=0;i<10;i++){if(difficulty==='legendary'){let correct;do{correct=legendaryFrequency(Math.random()*1000);}while(questions.some(q=>q.correct===correct));questions.push({correct,options:[]});}else{const options=random(modes[difficulty].sets);const correct=random(options.filter(f=>f!==questions.at(-1)?.correct));questions.push({correct,options:shuffle(options)});}}
 show();
}
function show(){
 answered=false;heard=false;$('question-count').textContent=String(index+1).padStart(2,'0')+' / 10';$('score').textContent=score;$('best').textContent=best();$('scope-freq').textContent='???';$('prompt').textContent='What frequency do you hear?';$('feedback').textContent='Play the tone when you’re ready.';$('next').disabled=true;$('next').textContent=index===9?'Finish round →':'Next question →';$('play-tone').disabled=false;
 const legendary=difficulty==='legendary';
 $('answers').hidden=legendary;$('legendary-controls').hidden=!legendary;
 $('legendary-slider').value='500';readLegendary();$('legendary-slider').disabled=true;$('legendary-submit').disabled=true;
 $('legendary-submit').classList.remove('correct');$('legendary-submit').classList.remove('wrong');$('legendary-submit').textContent='SUBMIT ANSWER';$('feedback').classList.remove('legendary-result');
 $('answers').replaceChildren();for(const f of questions[index].options){const b=document.createElement('button');b.className='answer';b.type='button';b.textContent=fmt(f);b.disabled=true;b.dataset.frequency=f;b.addEventListener('click',()=>answer(f));$('answers').append(b);}
}
async function playTone(){
 if(finished)return;if(active?.kind==='tone'){stop();return;}
 stop();const ticket=token;
 try{await ready();if(ticket!==token)return;
 const t=context.currentTime,d=modes[difficulty].seconds,osc=context.createOscillator(),fade=context.createGain();osc.type='sine';osc.frequency.value=questions[index].correct;fade.gain.setValueAtTime(0,t);fade.gain.linearRampToValueAtTime(.50,t+.045);fade.gain.setValueAtTime(.50,t+d-.055);fade.gain.linearRampToValueAtTime(0,t+d);osc.connect(fade).connect(master);
 const entry=makePlayback('tone',[osc],[osc,fade],fade);osc.onended=()=>{if(active===entry){active=null;uiStopped();}osc.disconnect();fade.disconnect();};osc.start(t);osc.stop(t+d+.005);$('play-tone').textContent='■ STOP TONE';scope();heard=true;if(!answered){for(const b of $('answers').children)b.disabled=false;if(difficulty==='legendary'){$('legendary-slider').disabled=false;$('legendary-submit').disabled=false;}}
 }catch(e){stop();audioError(e);}
}
function answer(f){
 if(answered||!heard||finished)return;answered=true;stop();const correct=questions[index].correct,legendary=difficulty==='legendary',error=legendaryError(f,correct),ok=legendary?Math.abs(f-correct)<=correct*legendaryTolerance+1e-9:f===correct;if(ok)score++;
 $('score').textContent=score;$('scope-freq').textContent=legendary?correct.toLocaleString('en-US')+' Hz':fmt(correct);
 if(legendary){
  $('legendary-slider').disabled=true;$('legendary-submit').disabled=true;
  $('legendary-submit').classList.add(ok?'correct':'wrong');$('legendary-submit').textContent=ok?'✓ CORRECT':'✕ INCORRECT';
  $('feedback').classList.add('legendary-result');
  const pct=(Math.abs(error)*100).toFixed(1),direction=error>0?'high':error<0?'low':'';
  $('feedback').textContent=(ok?'Correct! ':'Not quite. ')+'Target: '+correct.toLocaleString('en-US')+' Hz. Your guess: '+f.toLocaleString('en-US')+' Hz — '+(direction?pct+'% too '+direction:'exact match')+'.';
 }else $('feedback').textContent=ok?'Correct! That was '+fmt(correct)+'.':'Not quite. That was '+fmt(correct)+'.';
 for(const b of $('answers').children){b.disabled=true;if(+b.dataset.frequency===correct)b.classList.add('correct');else if(+b.dataset.frequency===f)b.classList.add('wrong');}
 $('next').disabled=false;$('next').focus();
}
$('legendary-slider').addEventListener('input',readLegendary);$('legendary-submit').addEventListener('click',()=>{if(difficulty==='legendary')answer(readLegendary());});
$('play-tone').addEventListener('click',playTone);$('difficulty').addEventListener('change',round);$('restart').addEventListener('click',round);
$('next').addEventListener('click',()=>{if(!answered)return;stop();if(index===9){finished=true;saveBest();$('best').textContent=best();$('prompt').textContent='Round complete — '+score+'/10';$('feedback').classList.remove('legendary-result');$('feedback').textContent='Keep listening. Every round is a new set of questions.';$('answers').replaceChildren();$('legendary-controls').hidden=true;$('next').disabled=true;$('play-tone').disabled=true;$('restart').focus();return;}index++;show();$('play-tone').focus();});
round();
// EQ: actual Web Audio biquad response, computed independently of the live audio context.
const configs={frequency:{label:'FREQ.',unit:'Hz',min:20,max:18000,initial:500,step:1,log:true},gain:{label:'GAIN',unit:'dB',min:-12,max:12,initial:0,step:.1},q:{label:'Q',unit:'Q',min:.3,max:8,initial:1.4,step:.01,log:true}};
const eqDefaults=()=>[
 {name:'LOW CUT',type:'highpass',frequency:80,gain:0,q:Math.SQRT1_2,enabled:false},
 {name:'BAND 1',type:'peaking',frequency:200,gain:0,q:1.4,enabled:true},
 {name:'BAND 2',type:'peaking',frequency:1000,gain:0,q:1.4,enabled:true},
 {name:'BAND 3',type:'peaking',frequency:5000,gain:0,q:1.4,enabled:true},
 {name:'HIGH CUT',type:'lowpass',frequency:12000,gain:0,q:Math.SQRT1_2,enabled:false}
];
let eqBands=eqDefaults(),eqSelected=1,bypassed=false,graphFilters=[],graphContext;const knobs={};let raf=0;
const selectedBand=()=>eqBands[eqSelected];
const isCut=b=>b.type==='highpass'||b.type==='lowpass';
const bandConfig=k=>k==='frequency'?{...configs.frequency,initial:eqDefaults()[eqSelected].frequency}:configs[k];
function ratio(k,v){const c=bandConfig(k);return c.log?Math.log(v/c.min)/Math.log(c.max/c.min):(v-c.min)/(c.max-c.min);}
function fromRatio(k,r){const c=bandConfig(k);r=clamp(r,0,1);return c.log?c.min*Math.pow(c.max/c.min,r):c.min+(c.max-c.min)*r;}
function display(k,v){return k==='frequency'?Math.round(v).toString():v.toFixed(k==='gain'?1:2);}
function controlEnabled(k){const b=selectedBand();return k==='frequency'||(k==='gain'?!isCut(b):b.type==='peaking');}
function knobGraphic(k){
 let ticks='',ridges='';
 for(let j=0;j<=10;j++){const a=(-135+j*27)*Math.PI/180,s=Math.sin(a),c=Math.cos(a),r=j%5===0?46:48;ticks+='<path d="M'+(60+43*s)+' '+(58-43*c)+' L'+(60+r*s)+' '+(58-r*c)+'" stroke-width="'+(j%5===0?1.8:1.05)+'"/>';}
 for(let j=0;j<36;j++){const a=j*Math.PI/18,s=Math.sin(a),c=Math.cos(a);ridges+='<path d="M'+(60+29*s)+' '+(58-29*c)+' L'+(60+35*s)+' '+(58-35*c)+'" stroke-width="1.8"/>';}
 return '<svg viewBox="0 0 120 119" aria-hidden="true"><defs><linearGradient id="rim-'+k+'" x1="0" y1="0" x2=".85" y2="1"><stop stop-color="var(--knob-rim-light)"/><stop offset=".45" stop-color="var(--knob-rim-mid)"/><stop offset="1" stop-color="var(--knob-rim-dark)"/></linearGradient><radialGradient id="face-'+k+'" cx=".32" cy=".25" r=".78"><stop stop-color="var(--knob-face-light)"/><stop offset=".78" stop-color="var(--knob-face-mid)"/><stop offset="1" stop-color="var(--knob-face-dark)"/></radialGradient></defs><g stroke="currentColor" fill="none" stroke-linecap="round">'+ticks+'</g><circle cx="60" cy="61" r="37" fill="#14130f" opacity=".25"/><circle cx="60" cy="58" r="36" fill="url(#rim-'+k+')" stroke="#1a1916" stroke-width="1.5"/><g class="needle"><g stroke="#121310" opacity=".8" stroke-linecap="round">'+ridges+'</g><circle cx="60" cy="58" r="29" fill="url(#face-'+k+')" stroke="#131411" stroke-width="1.3"/><circle cx="60" cy="58" r="26.8" fill="none" stroke="#e7ddc3" stroke-opacity=".18" stroke-width=".7"/><path d="M59.1 32 L60.9 32 L61.4 44 L58.6 44 Z" fill="var(--knob-pointer)" stroke="var(--knob-pointer)" stroke-width="1.3" stroke-linejoin="round"/></g></svg>';
}
for(const [k,c] of Object.entries(configs)){
 const wrapper=document.createElement('div');wrapper.className='knob-unit';wrapper.innerHTML='<label for="num-'+k+'">'+c.label+'</label><div class="knob" role="slider" tabindex="0" aria-label="'+(k==='q'?'Q bandwidth':k==='gain'?'Gain':'Frequency')+'" aria-valuemin="'+c.min+'" aria-valuemax="'+c.max+'">'+knobGraphic(k)+'</div><input class="knob-num" id="num-'+k+'" type="number" aria-label="'+c.label+' exact value" min="'+c.min+'" max="'+c.max+'" step="'+c.step+'" inputmode="decimal"><span class="unit">'+c.unit+'</span>';
 $('knob-bank').append(wrapper);const knob=wrapper.querySelector('.knob'),input=wrapper.querySelector('input'),needle=wrapper.querySelector('.needle');knobs[k]={knob,input,needle};
 let drag=null;
 knob.addEventListener('pointerdown',e=>{if(!controlEnabled(k)||e.button!==0)return;e.preventDefault();knob.focus();knob.setPointerCapture(e.pointerId);drag={id:e.pointerId,y:e.clientY,r:ratio(k,selectedBand()[k])};});
 knob.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;const delta=drag.y-e.clientY;drag.y=e.clientY;drag.r=clamp(drag.r+delta/(e.shiftKey?1300:150),0,1);setValue(k,fromRatio(k,drag.r));});
 for(const event of ['pointerup','pointercancel','lostpointercapture'])knob.addEventListener(event,()=>{drag=null;});
 knob.addEventListener('dblclick',()=>{if(controlEnabled(k))setValue(k,bandConfig(k).initial);});
 knob.addEventListener('wheel',e=>{if(document.activeElement!==knob||!controlEnabled(k))return;e.preventDefault();setValue(k,fromRatio(k,ratio(k,selectedBand()[k])-Math.sign(e.deltaY)*(e.shiftKey?.005:.025)));},{passive:false});
 knob.addEventListener('keydown',e=>{if(!controlEnabled(k))return;const dir=['ArrowUp','ArrowRight'].includes(e.key)?1:['ArrowDown','ArrowLeft'].includes(e.key)?-1:0;if(dir){e.preventDefault();setValue(k,fromRatio(k,ratio(k,selectedBand()[k])+dir*(e.shiftKey?.005:.025)));}else if(e.key==='Home'||e.key==='End'){e.preventDefault();setValue(k,e.key==='Home'?c.min:c.max);}});
 input.addEventListener('change',()=>{if(input.value.trim()&&Number.isFinite(+input.value))setValue(k,+input.value);else syncKnobs();});
}
function syncKnobs(){
 const b=selectedBand(),cut=isCut(b);
 $('eq-selected-name').textContent=b.name;$('eq-type-wrap').hidden=cut;$('eq-cut-note').hidden=!cut;
 if(!cut)$('filter').value=b.type;
 $('eq-band-enable').setAttribute('aria-checked',String(b.enabled));$('eq-band-enable').textContent=b.enabled?'BAND ON':'BAND OFF';
 for(let i=0;i<eqBands.length;i++){const key=$('eq-band-'+i),band=eqBands[i];key.setAttribute('aria-pressed',String(i===eqSelected));key.textContent=band.name+'\n'+fmt(band.frequency)+'\n'+(band.enabled?(isCut(band)?'ON':(band.gain>=0?'+':'')+display('gain',band.gain)+' dB'):'OFF');if(band.enabled)key.classList.remove('band-off');else key.classList.add('band-off');}
 for(const [k,{knob,input,needle}] of Object.entries(knobs)){const v=b[k],enabled=controlEnabled(k);needle.setAttribute('transform','rotate('+(-135+270*ratio(k,v))+' 60 58)');knob.setAttribute('aria-valuenow',v);knob.setAttribute('aria-valuetext',display(k,v)+' '+configs[k].unit);knob.setAttribute('aria-disabled',String(!enabled));knob.tabIndex=enabled?0:-1;input.disabled=!enabled;input.value=display(k,v);}
}
function setValue(k,v){if(!controlEnabled(k))return;const c=bandConfig(k),band=selectedBand();band[k]=clamp(Math.round(clamp(v,c.min,c.max)/c.step)*c.step,c.min,c.max);band.enabled=true;syncKnobs();updateEQ();}
const ns='http://www.w3.org/2000/svg',left=46,right=549,top=15,bottom=235;
const X=f=>left+(right-left)*Math.log10(f/20)/3;
const Y=db=>top+(bottom-top)*(24-clamp(db,-36,24))/60;
function svgEl(tag,attrs,text){const el=document.createElementNS(ns,tag);Object.entries(attrs).forEach(([k,v])=>el.setAttribute(k,v));if(text!==undefined)el.textContent=text;return el;}
for(const db of [24,12,6,0,-6,-12,-24,-36]){$('graph-grid').append(svgEl('line',{x1:left,x2:right,y1:Y(db),y2:Y(db),stroke:'currentColor',opacity:db===0?.6:.22,'stroke-dasharray':db===0?'':'3 4'}),svgEl('text',{x:left-8,y:Y(db)+4,'text-anchor':'end',fill:'currentColor','font-size':12,'font-family':'monospace'},db>0?'+'+db:db));}
for(const f of [20,50,100,200,500,1000,2000,5000,10000,20000]){$('graph-grid').append(svgEl('line',{x1:X(f),x2:X(f),y1:top,y2:bottom,stroke:'currentColor',opacity:.23}),svgEl('text',{x:X(f),y:bottom+17,'text-anchor':f===20?'start':f===20000?'end':'middle',fill:'currentColor','font-size':12,'font-family':'monospace'},f>=1000?f/1000+'k':f));}
function setFilter(node,band,live=false){
 if(node.type!==band.type)node.type=band.type;
 const sr=live?context.sampleRate:graphContext.sampleRate;
 const set=(param,v)=>live?param.setTargetAtTime(v,context.currentTime,.018):param.value=v;
 set(node.frequency,Math.min(band.frequency,sr*.49));set(node.gain,band.gain);set(node.Q,isCut(band)?20*Math.log10(Math.SQRT1_2):band.q);
}
const eqFreqs=Float32Array.from({length:450},(_,i)=>20*Math.pow(1000,i/449));
function combinedEQ(freqs){
 const result=new Float64Array(freqs.length),mag=new Float32Array(freqs.length),phase=new Float32Array(freqs.length);
 if(bypassed)return result;
 for(let i=0;i<eqBands.length;i++){const band=eqBands[i];if(!band.enabled)continue;const filter=graphFilters[i];setFilter(filter,band);filter.getFrequencyResponse(freqs,mag,phase);for(let n=0;n<freqs.length;n++)result[n]+=20*Math.log10(Math.max(1e-8,mag[n]));}
 return result;
}
function drawEQ(){
 try{
 const sr=context?.sampleRate||48000;if(!graphContext||graphContext.sampleRate!==sr){graphContext=new Offline(1,1,sr);graphFilters=eqBands.map(()=>graphContext.createBiquadFilter());}
 const db=combinedEQ(eqFreqs);let path='';for(let i=0;i<db.length;i++)if(Number.isFinite(db[i]))path+=(path?'L':'M')+X(eqFreqs[i]).toFixed(2)+' '+Y(db[i]).toFixed(2)+' ';
 $('eq-line').setAttribute('d',path);$('eq-markers').replaceChildren();
 if(!bypassed){const centers=Float32Array.from(eqBands,b=>b.frequency),centerDb=combinedEQ(centers);eqBands.forEach((b,i)=>{if(b.enabled&&Number.isFinite(centerDb[i]))$('eq-markers').append(svgEl('circle',{cx:X(b.frequency),cy:Y(centerDb[i]),r:i===eqSelected?5.5:3.5,fill:i===eqSelected?'#e8985e':'var(--signal)',stroke:'#212622','stroke-width':1.2}));});}
 $('eq-graph').setAttribute('aria-label',bypassed?'EQ bypassed, flat response':'Combined response of '+eqBands.filter(b=>b.enabled).length+' active filters; selected '+selectedBand().name);
 }catch(e){$('graph-desc').textContent='The response graph is unavailable in this browser.';}
}
function eqHeadroom(){return Math.max(0,eqBands.reduce((sum,b)=>sum+(b.enabled&&!isCut(b)?Math.max(0,b.gain):0),0)-12);}
function updateEQ(){
 cancelAnimationFrame(raf);raf=requestAnimationFrame(drawEQ);
 const headroom=eqHeadroom();$('eq-headroom').hidden=headroom===0;$('eq-headroom').textContent=headroom>0?'Output protection: −'+headroom.toFixed(1)+' dB headroom (not included in the filter graph).':'';
 if(active?.kind==='eq'){const t=context.currentTime;active.stages.forEach((stage,i)=>{const b=eqBands[i];setFilter(stage.filter,b,true);stage.dry.gain.setTargetAtTime(b.enabled?0:1,t,.014);stage.wet.gain.setTargetAtTime(b.enabled?1:0,t,.014);});active.dry.gain.setTargetAtTime(bypassed?1:0,t,.014);active.wet.gain.setTargetAtTime(bypassed?0:1,t,.014);active.trim.gain.setTargetAtTime(Math.pow(10,-headroom/20),t,.014);}
 $('filter-status').textContent=bypassed?'BYPASSED':eqBands.filter(b=>b.enabled).length+' / 5 BANDS ON';$('bypass').setAttribute('aria-checked',String(bypassed));
}
function bufferFor(type){
 if(noiseBuffers[type])return noiseBuffers[type];const sr=context.sampleRate,len=sr*8,b=context.createBuffer(1,len,sr),a=b.getChannelData(0);let b0=0,b1=0,b2=0,b3=0,b4=0,b5=0,b6=0,peak=0;
 for(let i=0;i<len;i++){let v;if(type==='white')v=Math.random()*2-1;else if(type==='pink'){const w=Math.random()*2-1;b0=.99886*b0+w*.0555179;b1=.99332*b1+w*.0750759;b2=.969*b2+w*.153852;b3=.8665*b3+w*.3104856;b4=.55*b4+w*.5329522;b5=-.7616*b5-w*.016898;v=b0+b1+b2+b3+b4+b5+b6+w*.5362;b6=w*.115926;}else{v=0;for(let h=1;h<=24;h++)v+=Math.sin(2*Math.PI*110*h*i/sr)/h;}
 a[i]=v;peak=Math.max(peak,Math.abs(v));}
 // Normalize to a modest peak and fade loop edges (harmonic loop is also periodic).
 for(let i=0;i<len;i++)a[i]*=.22/peak*Math.min(1,i/128,(len-1-i)/128);
 noiseBuffers[type]=b;return b;
}
async function playEQ(){
 if(active?.kind==='eq'){stop();return;}
 stop();const ticket=token;
 try{await ready();if(ticket!==token)return;
 if(graphContext?.sampleRate!==context.sampleRate)drawEQ();
 const src=context.createBufferSource(),dry=context.createGain(),wet=context.createGain(),fade=context.createGain(),trim=context.createGain();
 src.buffer=bufferFor($('source').value);src.loop=true;dry.gain.value=bypassed?1:0;wet.gain.value=bypassed?0:1;fade.gain.value=0;trim.gain.value=Math.pow(10,-eqHeadroom()/20);
 const stages=[],nodes=[src,dry,wet,fade,trim];let previous=src;
 for(const band of eqBands){const filter=context.createBiquadFilter(),stageDry=context.createGain(),stageWet=context.createGain(),out=context.createGain();
  setFilter(filter,band,true);stageDry.gain.value=band.enabled?0:1;stageWet.gain.value=band.enabled?1:0;
  previous.connect(stageDry).connect(out);previous.connect(filter).connect(stageWet).connect(out);previous=out;
  stages.push({filter,dry:stageDry,wet:stageWet});nodes.push(filter,stageDry,stageWet,out);
 }
 src.connect(dry).connect(fade);previous.connect(wet).connect(fade);fade.connect(trim).connect(master);
 const entry=makePlayback('eq',[src],nodes,fade);Object.assign(entry,{stages,dry,wet,trim});const t=context.currentTime;fade.gain.setValueAtTime(0,t);fade.gain.linearRampToValueAtTime(1,t+.055);src.start(t);$('play-eq').textContent='■ STOP SIGNAL';
 }catch(e){stop();audioError(e);}
}
for(let i=0;i<eqBands.length;i++)$('eq-band-'+i).addEventListener('click',()=>{eqSelected=i;syncKnobs();updateEQ();});
$('eq-band-enable').addEventListener('click',()=>{selectedBand().enabled=!selectedBand().enabled;syncKnobs();updateEQ();});
$('filter').addEventListener('change',()=>{const b=selectedBand();if(isCut(b))return;if(['peaking','lowshelf','highshelf'].includes($('filter').value))b.type=$('filter').value;b.enabled=true;syncKnobs();updateEQ();});
$('source').addEventListener('change',()=>{if(active?.kind==='eq'){stop();playEQ();}});
$('bypass').addEventListener('click',()=>{bypassed=!bypassed;updateEQ();});
$('reset-eq').addEventListener('click',()=>{eqBands=eqDefaults();eqSelected=1;bypassed=false;syncKnobs();updateEQ();});
$('play-eq').addEventListener('click',playEQ);syncKnobs();updateEQ();
/* Shared scored exercise lifecycle. Each tool has its own difficulty and best score. */
function resetExtraUI(){
 for(const id of ['match','gain','pan','interval']){
  const el=$(id+'-state');el.classList.remove('playing');el.innerHTML='<i class="lamp"></i> STANDBY';
 }
 for(const id of ['match-a','match-b','gain-a','gain-b'])$(id).setAttribute('aria-pressed','false');
 $('pan-play').textContent='▷ PLAY SIGNAL';$('interval-play').textContent='▷ PLAY INTERVAL';
 for(const id of ['interval-stage-1','interval-stage-2','interval-stage-3'])$(id).classList.remove('lit');
}
function markExtra(kind){const el=$(kind+'-state');el.classList.add('playing');el.innerHTML='<i class="lamp"></i> SIGNAL';}
function clearResult(id,label){const b=$(id);b.classList.remove('correct');b.classList.remove('wrong');b.textContent=label;b.disabled=true;}
function resultButton(id,ok){const b=$(id);b.classList.add(ok?'correct':'wrong');b.textContent=ok?'✓ CORRECT':'✕ INCORRECT';b.disabled=true;}
const exercises={};
function getExtraBest(s){try{const v=localStorage.getItem('pmc-ear-best-'+s.id+'-'+s.mode);return v===null?'—':v+'/10';}catch{return '—';}}
function saveExtraBest(s){try{const key='pmc-ear-best-'+s.id+'-'+s.mode;localStorage.setItem(key,String(Math.max(s.score,Number(localStorage.getItem(key)||0))));}catch{}}
function extraStats(s){$(s.id+'-count').textContent=String(s.index+1).padStart(2,'0')+' / 10';$(s.id+'-score').textContent=s.score;$(s.id+'-best').textContent=getExtraBest(s);}
function newExtraQuestion(s){
 stop();s.answered=false;s.heard=false;s.listens=new Set();s.question=s.generate(s.mode);extraStats(s);
 $(s.id+'-next').disabled=true;$(s.id+'-next').textContent=s.index===9?'Finish round →':'Next question →';
 $(s.id+'-feedback').textContent='Listen when you’re ready.';s.render();
}
function resetExtra(s){stop();s.mode=$(s.id+'-difficulty').value;s.index=0;s.score=0;s.finished=false;newExtraQuestion(s);}
function gradeExtra(s,ok,message){if(s.answered||s.finished)return false;stop();s.answered=true;if(ok)s.score++;extraStats(s);$(s.id+'-feedback').textContent=message;$(s.id+'-next').disabled=false;$(s.id+'-next').focus();return true;}
function attachExercise(id,generate,render,finish){
 const s={id,generate,render,finish,mode:'beginner',index:0,score:0,finished:false,answered:false,heard:false,listens:new Set()};exercises[id]=s;
 $(id+'-difficulty').addEventListener('change',()=>resetExtra(s));$(id+'-restart').addEventListener('click',()=>resetExtra(s));
 $(id+'-next').addEventListener('click',()=>{if(!s.answered||s.finished)return;if(s.index===9){stop();s.finished=true;saveExtraBest(s);extraStats(s);s.finish();$(id+'-feedback').textContent='Round complete — '+s.score+'/10. Restart for a new round.';$(id+'-next').disabled=true;$(id+'-restart').focus();return;}s.index++;newExtraQuestion(s);});
 return s;
}
function choicesFor(s,options,label,chosen){
 const container=$(s.id+'-answers');container.replaceChildren();
 for(const option of options){const b=document.createElement('button');b.type='button';b.className='answer';b.textContent=label(option);b.dataset.choice=String(option);b.disabled=true;b.addEventListener('click',()=>chosen(option));container.append(b);}
}
function enableChoices(s){if(!s.answered&&!s.finished)for(const b of $(s.id+'-answers').children)b.disabled=false;}
function revealChoices(s,answer,guess){for(const b of $(s.id+'-answers').children){b.disabled=true;if(b.dataset.choice===String(answer))b.classList.add('correct');else if(b.dataset.choice===String(guess))b.classList.add('wrong');}}
function finiteAudio(kind,sources,nodes,fade,last){
 const entry={kind,sources,nodes,fade};active=entry;markExtra(kind);
 last.onended=()=>{if(active===entry){active=null;uiStopped();}for(const n of nodes)try{n.disconnect();}catch{}};
 return entry;
}
function envelope(g,t,d,level){g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(level,t+.025);g.gain.setValueAtTime(level,t+d-.04);g.gain.linearRampToValueAtTime(0,t+d);}
async function playSample(kind,source,seconds,scale,pan,started){
 if(active?.kind===kind){stop();return;}
 stop();const ticket=token;
 try{
  await ready();if(ticket!==token)return;
  const src=context.createBufferSource(),fade=context.createGain();src.buffer=bufferFor(source);fade.gain.value=0;
  let nodes=[src,fade];if(pan!==null){const panner=context.createStereoPanner();panner.pan.value=pan/100;src.connect(panner).connect(fade);nodes.push(panner);}else src.connect(fade);
  fade.connect(master);const t=context.currentTime;envelope(fade,t,seconds,scale);
  finiteAudio(kind,[src],nodes,fade,src);src.start(t);src.stop(t+seconds+.005);started();
 }catch(e){stop();audioError(e);}
}
const randBetween=(lo,hi)=>lo+(hi-lo)*Math.random();
const randInt=(lo,hi)=>Math.floor(randBetween(lo,hi+1));
const logBetween=(lo,hi)=>lo*Math.pow(hi/lo,Math.random());
const signDb=v=>(v>0?'+':'')+v.toFixed(1)+' dB';

// Match the EQ change. Both A and B are fed by exactly the same looped source.
const matchConfigs={...configs,frequency:{...configs.frequency,min:60,max:10000},gain:{...configs.gain,min:-12,max:12},q:{...configs.q,min:.3,max:8}};
let matchUser=[],matchKnobs={},matchGraphContext=null,matchRAF=0;
function randomBell(lo,hi,mode){
 const frequency=Math.round(logBetween(lo,hi)),gain=Math.round(randBetween(mode==='beginner'?6:4,mode==='beginner'?10:9)*10)/10*(mode==='beginner'||Math.random()<.5?1:-1);
 const q=Math.round(logBetween(mode==='beginner'?.65:.8,mode==='beginner'?1.2:3.5)*100)/100;
 return {frequency,gain,q};
}
function matchQuestion(mode){return mode==='advanced'?[randomBell(120,850,mode),randomBell(1300,6000,mode)]:[randomBell(120,6000,mode)];}
function matchRatio(k,v){const c=matchConfigs[k];return c.log?Math.log(v/c.min)/Math.log(c.max/c.min):(v-c.min)/(c.max-c.min);}
function matchFromRatio(k,r){const c=matchConfigs[k];r=clamp(r,0,1);return c.log?c.min*Math.pow(c.max/c.min,r):c.min+(c.max-c.min)*r;}
function matchBandIndex(){return Number($('match-band').value)||0;}
function matchSync(){const band=matchUser[matchBandIndex()];if(!band)return;for(const [k,{knob,input,needle}] of Object.entries(matchKnobs)){const v=band[k];needle.setAttribute('transform','rotate('+(-135+270*matchRatio(k,v))+' 60 58)');knob.setAttribute('aria-valuenow',v);knob.setAttribute('aria-valuetext',display(k,v)+' '+matchConfigs[k].unit);knob.setAttribute('aria-disabled',String(matchState.answered||matchState.finished));knob.tabIndex=matchState.answered||matchState.finished?-1:0;input.disabled=matchState.answered||matchState.finished;input.value=display(k,v);}}
function matchSet(k,v){if(matchState.answered||matchState.finished)return;const c=matchConfigs[k];matchUser[matchBandIndex()][k]=clamp(Math.round(clamp(v,c.min,c.max)/c.step)*c.step,c.min,c.max);matchSync();updateMatch();}
for(const [k,c] of Object.entries(matchConfigs)){
 const wrapper=document.createElement('div');wrapper.className='knob-unit';wrapper.innerHTML='<label for="match-num-'+k+'">'+c.label+'</label><div class="knob" role="slider" tabindex="0" aria-label="Match '+c.label+'" aria-valuemin="'+c.min+'" aria-valuemax="'+c.max+'">'+knobGraphic('match-'+k)+'</div><input class="knob-num" id="match-num-'+k+'" type="number" aria-label="Match '+c.label+' exact value" min="'+c.min+'" max="'+c.max+'" step="'+c.step+'" inputmode="decimal"><span class="unit">'+c.unit+'</span>';
 $('match-knobs').append(wrapper);const knob=wrapper.querySelector('.knob'),input=wrapper.querySelector('input'),needle=wrapper.querySelector('.needle');matchKnobs[k]={knob,input,needle};
 let drag=null;
 knob.addEventListener('pointerdown',e=>{if(matchState.answered||matchState.finished||e.button!==0)return;e.preventDefault();knob.focus();knob.setPointerCapture(e.pointerId);drag={id:e.pointerId,y:e.clientY,r:matchRatio(k,matchUser[matchBandIndex()][k])};});
 knob.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;drag.r=clamp(drag.r+(drag.y-e.clientY)/(e.shiftKey?1300:150),0,1);drag.y=e.clientY;matchSet(k,matchFromRatio(k,drag.r));});
 for(const ev of ['pointerup','pointercancel','lostpointercapture'])knob.addEventListener(ev,()=>{drag=null;});
 knob.addEventListener('dblclick',()=>matchSet(k,c.initial));
 knob.addEventListener('wheel',e=>{if(document.activeElement!==knob||matchState.answered||matchState.finished)return;e.preventDefault();matchSet(k,matchFromRatio(k,matchRatio(k,matchUser[matchBandIndex()][k])-Math.sign(e.deltaY)*(e.shiftKey?.005:.025)));},{passive:false});
 knob.addEventListener('keydown',e=>{const dir=['ArrowUp','ArrowRight'].includes(e.key)?1:['ArrowDown','ArrowLeft'].includes(e.key)?-1:0;if(dir){e.preventDefault();matchSet(k,matchFromRatio(k,matchRatio(k,matchUser[matchBandIndex()][k])+dir*(e.shiftKey?.005:.025)));}else if(e.key==='Home'||e.key==='End'){e.preventDefault();matchSet(k,e.key==='Home'?c.min:c.max);}});
 input.addEventListener('change',()=>{if(input.value.trim()&&Number.isFinite(+input.value))matchSet(k,+input.value);else matchSync();});
}
for(const db of [24,12,6,0,-6,-12,-24,-36])$('match-grid').append(svgEl('line',{x1:left,x2:right,y1:Y(db),y2:Y(db),stroke:'currentColor',opacity:db===0?.6:.22,'stroke-dasharray':db===0?'':'3 4'}),svgEl('text',{x:left-8,y:Y(db)+4,'text-anchor':'end',fill:'currentColor','font-size':12,'font-family':'monospace'},db>0?'+'+db:db));
for(const f of [20,50,100,200,500,1000,2000,5000,10000,20000])$('match-grid').append(svgEl('line',{x1:X(f),x2:X(f),y1:top,y2:bottom,stroke:'currentColor',opacity:.23}),svgEl('text',{x:X(f),y:bottom+17,'text-anchor':f===20?'start':f===20000?'end':'middle',fill:'currentColor','font-size':12,'font-family':'monospace'},f>=1000?f/1000+'k':f));
function applyBell(node,band,live=false){node.type='peaking';for(const key of ['frequency','gain','Q']){const v=key==='Q'?band.q:band[key];if(live)node[key].setTargetAtTime(v,context.currentTime,.018);else node[key].value=v;}}
function responseFor(bands,freqs){
 const sr=context?.sampleRate||48000;if(!matchGraphContext||matchGraphContext.sampleRate!==sr)matchGraphContext=new Offline(1,1,sr);
 const result=new Float64Array(freqs.length),mag=new Float32Array(freqs.length),phase=new Float32Array(freqs.length);
 for(const band of bands){const node=matchGraphContext.createBiquadFilter();applyBell(node,band);node.getFrequencyResponse(freqs,mag,phase);for(let i=0;i<freqs.length;i++)result[i]+=20*Math.log10(Math.max(1e-8,mag[i]));}
 return result;
}
const matchFreqs=Float32Array.from({length:300},(_,i)=>20*Math.pow(1000,i/299));
function responsePath(response){let path='';for(let i=0;i<response.length;i++)if(Number.isFinite(response[i]))path+=(path?'L':'M')+X(matchFreqs[i]).toFixed(2)+' '+Y(response[i]).toFixed(2)+' ';return path;}
function drawMatch(){try{$('match-line').setAttribute('d',responsePath(responseFor(matchUser,matchFreqs)));if(matchState.answered){$('match-target-line').setAttribute('d',responsePath(responseFor(matchState.question,matchFreqs)));$('match-target-line').style.display='inline';$('match-key').hidden=false;$('match-graph').setAttribute('aria-label','Your EQ and revealed target response');}else{$('match-target-line').setAttribute('d','');$('match-target-line').style.display='none';$('match-key').hidden=true;$('match-graph').setAttribute('aria-label','Your EQ response; target hidden until submission');}}catch(e){console.warn(e);}}
function updateMatch(){cancelAnimationFrame(matchRAF);matchRAF=requestAnimationFrame(drawMatch);if(active?.kind==='match')active.userFilters.forEach((n,i)=>applyBell(n,matchUser[i],true));}
function resetMatchValues(){matchUser=matchState.question.map((_,i)=>({frequency:i?3000:400,gain:0,q:1.4}));$('match-band').value='0';matchSync();updateMatch();}
function matchReady(){if(!matchState.answered&&!matchState.finished)$('match-submit').disabled=!(matchState.listens.has('a')&&matchState.listens.has('b'));}
async function playMatch(which){
 if(matchState.finished)return;
 if(active?.kind==='match'){
  if(active.which===which){stop();return;}
  const t=context.currentTime;active.referenceGain.gain.setTargetAtTime(which==='a'?1:0,t,.014);active.userGain.gain.setTargetAtTime(which==='b'?1:0,t,.014);active.which=which;
  $('match-a').setAttribute('aria-pressed',String(which==='a'));$('match-b').setAttribute('aria-pressed',String(which==='b'));matchState.listens.add(which);matchReady();return;
 }
 stop();const ticket=token;
 try{await ready();if(ticket!==token)return;
  const src=context.createBufferSource(),referenceGain=context.createGain(),userGain=context.createGain(),fade=context.createGain();src.buffer=bufferFor($('match-source').value);src.loop=true;
  const reference=matchState.question.map(b=>{const f=context.createBiquadFilter();applyBell(f,b);return f;}),userFilters=matchUser.map(b=>{const f=context.createBiquadFilter();applyBell(f,b);return f;});
  function chain(filters,g){let last=src;for(const node of filters){last.connect(node);last=node;}last.connect(g).connect(fade);}
  chain(reference,referenceGain);chain(userFilters,userGain);referenceGain.gain.value=which==='a'?1:0;userGain.gain.value=which==='b'?1:0;fade.gain.value=0;fade.connect(master);
  active={kind:'match',sources:[src],nodes:[src,...reference,...userFilters,referenceGain,userGain,fade],fade,referenceGain,userGain,userFilters,which};markExtra('match');const t=context.currentTime;fade.gain.setValueAtTime(0,t);fade.gain.linearRampToValueAtTime(.65,t+.05);src.start(t);
  $('match-a').setAttribute('aria-pressed',String(which==='a'));$('match-b').setAttribute('aria-pressed',String(which==='b'));matchState.listens.add(which);matchReady();
 }catch(e){stop();audioError(e);}
}
function bandText(b){return fmt(b.frequency)+' / '+signDb(b.gain)+' / Q '+b.q.toFixed(2);}
function matchScore(target,guess){let energy=0,error=0;for(let i=0;i<target.length;i++)if(Number.isFinite(target[i])&&Number.isFinite(guess[i])){energy+=target[i]*target[i];error+=(target[i]-guess[i])**2;}return clamp(100*(1-Math.sqrt(error/Math.max(energy,1e-9))),0,100);}
function submitMatch(){
 if(matchState.answered||matchState.finished||$('match-submit').disabled)return;
 try{const target=responseFor(matchState.question,matchFreqs),guess=responseFor(matchUser,matchFreqs),similarity=Math.round(matchScore(target,guess)),ok=similarity>=75;
  const feedback=(ok?'Matched! ':'Not quite. ')+similarity+'% similarity.\n'+matchState.question.map((b,i)=>'Target '+(i+1)+': '+bandText(b)).join('\n')+'\n'+matchUser.map((b,i)=>'Your band '+(i+1)+': '+bandText(b)).join('\n');
  if(gradeExtra(matchState,ok,feedback)){resultButton('match-submit',ok);$('match-reset').disabled=true;matchSync();drawMatch();}
 }catch(e){audioError(e);}
}
const matchState=attachExercise('match',matchQuestion,()=>{$('match-band-wrap').hidden=matchState.mode!=='advanced';$('match-a').disabled=false;$('match-b').disabled=false;$('match-reset').disabled=false;clearResult('match-submit','SUBMIT MATCH');resetMatchValues();},()=>{$('match-a').disabled=true;$('match-b').disabled=true;$('match-reset').disabled=true;matchSync();});
$('match-band').addEventListener('change',matchSync);$('match-reset').addEventListener('click',()=>{if(!matchState.answered)resetMatchValues();});
$('match-source').addEventListener('change',()=>{stop();if(!matchState.answered){matchState.listens.clear();matchReady();}});
$('match-a').addEventListener('click',()=>playMatch('a'));$('match-b').addEventListener('click',()=>playMatch('b'));$('match-submit').addEventListener('click',submitMatch);

// Gain discrimination: the same buffer and time window, with only a calibrated level change.
function gainQuestion(mode){
 const magnitude=mode==='beginner'?randBetween(3,6):mode==='intermediate'?randBetween(1,3):mode==='advanced'?randBetween(.5,1):randBetween(.5,6);
 const difference=Math.random()<.18?0:Math.round(magnitude*10)/10*(Math.random()<.5?-1:1);
 const a=randBetween(.42,.7)/Math.max(1,Math.pow(10,difference/20));return {difference,a,b:a*Math.pow(10,difference/20)};
}
function gainChoice(q){return q.difference>0?'b':q.difference<0?'a':'same';}
const gainLabel={a:'A louder',b:'B louder',same:'Same level'};
function gainRead(){const v=+$('gain-slider').value;$('gain-value').textContent=signDb(v);$('gain-slider').setAttribute('aria-valuetext',signDb(v));return v;}
function gainReady(){if(!gainState.answered&&gainState.listens.size===2){if(gainState.mode==='legendary'){$('gain-slider').disabled=false;$('gain-submit').disabled=false;}else enableChoices(gainState);}}
async function playGain(which){
 if(gainState.finished)return;
 // Switching directly from A to B starts the other signal, rather than requiring an extra click.
 if(active?.kind==='gain'&&active.which!==which)stop();
 await playSample('gain','pink',1.5,gainState.question[which],null,()=>{active.which=which;$('gain-'+which).setAttribute('aria-pressed','true');gainState.listens.add(which);gainReady();});
}
function gradeGain(guess){if(gainState.listens.size!==2||gainState.answered||gainState.finished)return;const q=gainState.question,legendary=gainState.mode==='legendary',ok=legendary?Math.abs(guess-q.difference)<=.5000001:guess===gainChoice(q);
 if(gradeExtra(gainState,ok,(ok?'Correct! ':'Not quite. ')+(q.difference===0?'Both levels were equal.':'B was '+signDb(q.difference)+' relative to A.')+(legendary?'\nYour estimate: '+signDb(guess)+' · Error: '+Math.abs(guess-q.difference).toFixed(1)+' dB.':''))){if(legendary){$('gain-slider').disabled=true;resultButton('gain-submit',ok);}else revealChoices(gainState,gainChoice(q),guess);}
}
const gainState=attachExercise('gain',gainQuestion,()=>{const legendary=gainState.mode==='legendary';$('gain-prompt').textContent=legendary?'How many dB louder or quieter is B?':'Which signal is louder?';$('gain-answers').hidden=legendary;$('gain-slider-wrap').hidden=!legendary;$('gain-slider').value='0';gainRead();$('gain-slider').disabled=true;clearResult('gain-submit','SUBMIT ANSWER');$('gain-a').disabled=false;$('gain-b').disabled=false;choicesFor(gainState,['a','b','same'],o=>gainLabel[o],gradeGain);},()=>{$('gain-a').disabled=true;$('gain-b').disabled=true;});
$('gain-a').addEventListener('click',()=>playGain('a'));$('gain-b').addEventListener('click',()=>playGain('b'));$('gain-slider').addEventListener('input',gainRead);$('gain-submit').addEventListener('click',()=>gradeGain(gainRead()));

// Stereo placement. Use a native equal-power StereoPannerNode, no visual cue before grading.
const panTolerance={beginner:20,intermediate:12,advanced:7,legendary:4};
const panLabel=v=>v===0?'CENTER':Math.abs(v)+'% '+(v<0?'LEFT':'RIGHT');
function panPosition(el,v){el.setAttribute('cx',200+170*v/100);el.setAttribute('cy',100-82.5*(1-(v/100)**2));}
function panRead(){const v=+$('pan-slider').value;$('pan-value').textContent=panLabel(v);$('pan-slider').setAttribute('aria-valuetext',panLabel(v));panPosition($('pan-marker'),v);return v;}
async function playPan(){if(panState.finished)return;await playSample('pan','pink',1.4,.7,panState.question,()=>{$('pan-play').textContent='■ STOP SIGNAL';panState.heard=true;if(!panState.answered){$('pan-slider').disabled=false;$('pan-submit').disabled=false;}});}
function gradePan(){if(!panState.heard||panState.answered||panState.finished)return;const guess=panRead(),target=panState.question,error=Math.abs(guess-target),ok=error<=panTolerance[panState.mode];if(gradeExtra(panState,ok,(ok?'Correct! ':'Not quite. ')+'Target: '+panLabel(target)+'.\nYour guess: '+panLabel(guess)+' — '+error+' pan points off.')){panPosition($('pan-target'),target);$('pan-target').style.display='inline';$('pan-key').hidden=false;$('pan-slider').disabled=true;resultButton('pan-submit',ok);}}
const panState=attachExercise('pan',()=>randInt(-100,100),()=>{$('pan-play').disabled=false;$('pan-slider').value='0';panRead();$('pan-slider').disabled=true;clearResult('pan-submit','SUBMIT ANSWER');$('pan-target').style.display='none';$('pan-key').hidden=true;$('pan-tolerance').textContent='Within ±'+panTolerance[panState.mode]+' pan points counts as correct.';},()=>{$('pan-play').disabled=true;});
$('pan-play').addEventListener('click',playPan);$('pan-slider').addEventListener('input',panRead);$('pan-submit').addEventListener('click',gradePan);

// Intervals: equal-tempered note pairs, randomized root and (at higher levels) direction.
const intervalNames={0:'Unison',1:'Minor second',2:'Major second',3:'Minor third',4:'Major third',5:'Perfect fourth',6:'Tritone',7:'Perfect fifth',8:'Minor sixth',9:'Major sixth',10:'Minor seventh',11:'Major seventh',12:'Octave',13:'Minor ninth',14:'Major ninth',15:'Minor tenth',16:'Major tenth',17:'Perfect eleventh',19:'Perfect twelfth'};
const intervalModes={beginner:{pool:[3,4,5,7,12],choices:3,time:.75,chord:.85},intermediate:{pool:[2,3,4,5,7,8,9,12],choices:4,time:.55,chord:.7},advanced:{pool:[0,1,2,3,4,5,6,7,8,9,10,11,12],choices:5,time:.4,chord:.6},legendary:{pool:[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,19],choices:6,time:.28,chord:.45}};
const midiHz=n=>440*Math.pow(2,(n-69)/12);
function intervalQuestion(mode){
 const m=intervalModes[mode],semitones=random(m.pool),direction=(mode==='advanced'||mode==='legendary')&&Math.random()<.5?-1:1,root=randInt(52,68);
 const options=shuffle([semitones,...shuffle(m.pool.filter(n=>n!==semitones)).slice(0,m.choices-1)]);
 return {semitones,first:midiHz(root),second:midiHz(root+direction*semitones),options};
}
function intervalStages(ticket,t,d,chord,gap){const starts=[0,d+gap,2*(d+gap)];for(let i=0;i<3;i++){setTimeout(()=>{if(token!==ticket||active?.kind!=='interval')return;for(let j=0;j<3;j++)$('interval-stage-'+(j+1)).classList.remove('lit');$('interval-stage-'+(i+1)).classList.add('lit');},Math.round(starts[i]*1000));}}
async function playInterval(){
 if(intervalState.finished)return;if(active?.kind==='interval'){stop();return;}stop();const ticket=token;
 try{await ready();if(ticket!==token)return;const q=intervalState.question,m=intervalModes[intervalState.mode],t=context.currentTime+.02,gap=.15,fade=context.createGain();fade.gain.value=1;fade.connect(master);
 const specs=[[q.first,0,m.time,.30],[q.second,m.time+gap,m.time,.30],[q.first,2*(m.time+gap),m.chord,.15],[q.second,2*(m.time+gap),m.chord,.15]],sources=[],nodes=[fade];
 for(const [hz,offset,d,level] of specs){const osc=context.createOscillator(),g=context.createGain();osc.type='triangle';osc.frequency.value=hz;envelope(g,t+offset,d,level);osc.connect(g).connect(fade);sources.push(osc);nodes.push(osc,g);}
 finiteAudio('interval',sources,nodes,fade,sources.at(-1));for(let i=0;i<sources.length;i++){sources[i].start(t+specs[i][1]);sources[i].stop(t+specs[i][1]+specs[i][2]+.005);}
 $('interval-play').textContent='■ STOP INTERVAL';intervalStages(ticket,t,m.time,m.chord,gap);intervalState.heard=true;enableChoices(intervalState);
 }catch(e){stop();audioError(e);}
}
function gradeInterval(guess){if(!intervalState.heard||intervalState.answered||intervalState.finished)return;const answer=intervalState.question.semitones,ok=guess===answer;if(gradeExtra(intervalState,ok,(ok?'Correct! ':'Not quite. ')+intervalNames[answer]+' — '+answer+' semitone'+(answer===1?'':'s')+'.'+(ok?'':'\nYour answer: '+intervalNames[guess]+'.'))){$('interval-reveal').textContent=intervalNames[answer];revealChoices(intervalState,answer,guess);}}
const intervalState=attachExercise('interval',intervalQuestion,()=>{$('interval-play').disabled=false;$('interval-reveal').textContent='???';choicesFor(intervalState,intervalState.question.options,v=>intervalNames[v],gradeInterval);},()=>{$('interval-play').disabled=true;});
$('interval-play').addEventListener('click',playInterval);
for(const s of Object.values(exercises))resetExtra(s);

// A hash-addressable application launcher; keep the running tools in one document.
const routes={'#frequency':'quiz','#eq-playground':'eq','#eq-match':'match','#gain':'gain','#panning':'pan','#intervals':'interval'};
function showRoute(moveFocus=false){
 stop();
 const target=routes[window.location.hash]||null;
 $('launcher').hidden=!!target;$('lab-intro').hidden=!!target;
 $('back-bar').hidden=!target;$('lab-safety').hidden=!target;$('lab-note').hidden=!target;
 for(const id of Object.values(routes))$(id).hidden=target!==id;
 if(moveFocus){window.scrollTo(0,0);if(target)$('back-link').focus({preventScroll:true});else $('lab-intro').querySelector('h1').focus?.({preventScroll:true});}
}
$('lab-intro').querySelector('h1').setAttribute('tabindex','-1');
window.addEventListener('hashchange',()=>showRoute(true));
showRoute();

// Count only foreground time inside a tool, not on the launcher or elsewhere on the site.
function initFeedback(){
 const dialog=$('lab-feedback-dialog');
 if(typeof dialog.showModal!=='function')return;
 const delay=5*60*1000,cooldown=30*24*60*60*1000;
 const elapsedKey='pmc-lab-feedback-elapsed-v1',shownKey='pmc-lab-feedback-shown-v1';
 const read=(kind,key)=>{try{return Math.max(0,Number(window[kind].getItem(key))||0);}catch{return 0;}};
 const write=(kind,key,value)=>{try{window[kind].setItem(key,String(value));}catch{}};
 let elapsed=Math.min(delay,read('sessionStorage',elapsedKey)),shownHere=false,last=performance.now(),lastInput=last;
 let counting=Boolean(routes[window.location.hash])&&!document.hidden;
 const pointers=new Set();
 const interaction=()=>{lastInput=performance.now();};
 const save=()=>write('sessionStorage',elapsedKey,elapsed);
 function accumulate(){
  const now=performance.now();
  // Limit elapsed deltas so a suspended tab/device cannot count its sleep time.
  if(counting)elapsed=Math.min(delay,elapsed+Math.min(1500,Math.max(0,now-last)));
  last=now;counting=Boolean(routes[window.location.hash])&&!document.hidden;
  save();
 }
 function suppressed(){
  const shown=read('localStorage',shownKey);
  return shownHere||(shown>0&&Date.now()-shown<cooldown);
 }
 function safeMoment(){
  const route=routes[window.location.hash];
  if(!route||active||pendingAudio||pointers.size||performance.now()-lastInput<1500)return false;
  if(route==='quiz')return finished||answered||!heard;
  if(route==='eq')return true;
  const s=exercises[route];return !!s&&(s.finished||s.answered||(!s.heard&&!s.listens.size));
 }
 function tick(){
  if(suppressed()){if(elapsed){elapsed=0;save();}last=performance.now();return;}
  accumulate();
  if(!counting||elapsed<delay||!safeMoment()||dialog.open)return;
  try{dialog.showModal();}catch{return;}
  shownHere=true;write('localStorage',shownKey,Date.now());elapsed=0;save();
 }
 function close(){if(dialog.open)dialog.close();}
 $('lab-feedback-close').addEventListener('click',close);
 $('lab-feedback-email').addEventListener('click',close);
 $('lab-feedback-support').addEventListener('click',close);
 document.addEventListener('pointerdown',e=>{pointers.add(e.pointerId);interaction();},true);
 for(const type of ['pointerup','pointercancel'])window.addEventListener(type,e=>{pointers.delete(e.pointerId);interaction();},true);
 for(const type of ['keydown','input','wheel','click'])document.addEventListener(type,interaction,true);
 window.addEventListener('blur',()=>{pointers.clear();interaction();});
 document.addEventListener('visibilitychange',()=>{accumulate();pointers.clear();interaction();});
 window.addEventListener('hashchange',()=>{accumulate();interaction();close();});
 window.addEventListener('pagehide',()=>{accumulate();counting=false;});
 window.addEventListener('pageshow',()=>{last=performance.now();counting=Boolean(routes[window.location.hash])&&!document.hidden;});
 window.setInterval(tick,500);
}
initFeedback();
})();

