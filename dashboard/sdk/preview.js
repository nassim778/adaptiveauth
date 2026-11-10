var k=class{apiUrl;publicKey;constructor(e,n){this.apiUrl=e.replace(/\/+$/,""),this.publicKey=n}async request(e,n){let r=await fetch(`${this.apiUrl}${e}`,{method:"POST",headers:{"x-public-key":this.publicKey,"Content-Type":"application/json"},body:JSON.stringify(n)}),a=await r.json().catch(()=>({}));if(!r.ok){let s=a.error||`HTTP ${r.status}: Request failed`,i=new Error(s);throw i.status=r.status,i.data=a,i}return a}async enrollStart(e,n){return this.request("/enroll-start",{sessionId:e,factor:n})}async enrollComplete(e,n,r){return this.request("/enroll-complete",{sessionId:e,factor:n,...r})}async verifyStart(e){return this.request("/verify-start",{sessionId:e})}async verifyComplete(e,n){return this.request("/verify-complete",{sessionId:e,...n})}};function M(t){let e=typeof t=="string"?document.querySelector(t):t;if(!e)throw new Error(`AdaptiveAuth: container '${t}' not found in DOM`);e.innerHTML="";let n=document.createElement("div");n.className="adaptive-auth-root",e.appendChild(n);let r=n.attachShadow({mode:"open"}),a=document.createElement("style");return a.textContent=`
    :host {
      display: block;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #1e293b;
      box-sizing: border-box;
    }
    *, *::before, *::after {
      box-sizing: inherit;
    }
    .aa-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -2px rgba(0, 0, 0, 0.05);
      padding: 20px;
      max-width: 360px;
      margin: 0 auto;
      text-align: center;
    }
    .aa-header {
      margin-bottom: 16px;
    }
    .aa-title {
      font-size: 1.1rem;
      font-weight: 600;
      margin: 0 0 6px 0;
      color: #0f172a;
    }
    .aa-subtitle {
      font-size: 0.85rem;
      color: #64748b;
      margin: 0;
      line-height: 1.4;
    }
    .aa-canvas-wrapper {
      position: relative;
      margin: 12px auto;
      display: inline-block;
      border: 2px dashed #cbd5e1;
      border-radius: 8px;
      background: #f8fafc;
      overflow: hidden;
      touch-action: none;
      cursor: crosshair;
    }
    .aa-canvas-wrapper.active {
      border-color: #3b82f6;
      background: #ffffff;
    }
    canvas {
      display: block;
      touch-action: none;
    }
    .aa-actions {
      display: flex;
      gap: 10px;
      justify-content: center;
      margin-top: 14px;
    }
    .aa-btn {
      appearance: none;
      border: none;
      border-radius: 6px;
      padding: 9px 16px;
      font-size: 0.875rem;
      font-weight: 500;
      cursor: pointer;
      transition: all 0.15s ease;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
    }
    .aa-btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    .aa-btn-primary {
      background: #2563eb;
      color: #ffffff;
    }
    .aa-btn-primary:hover:not(:disabled) {
      background: #1d4ed8;
    }
    .aa-btn-secondary {
      background: #f1f5f9;
      color: #475569;
    }
    .aa-btn-secondary:hover:not(:disabled) {
      background: #e2e8f0;
      color: #1e293b;
    }
    .aa-status {
      margin-top: 12px;
      font-size: 0.825rem;
      min-height: 20px;
    }
    .aa-status.error {
      color: #dc2626;
      font-weight: 500;
    }
    .aa-status.success {
      color: #16a34a;
      font-weight: 500;
    }
    .aa-status.info {
      color: #3b82f6;
    }
    .aa-indicator {
      display: flex;
      justify-content: center;
      gap: 6px;
      margin-bottom: 12px;
    }
    .aa-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #e2e8f0;
      transition: background 0.2s ease;
    }
    .aa-dot.completed {
      background: #16a34a;
    }
    .aa-dot.current {
      background: #2563eb;
      transform: scale(1.2);
    }
    .aa-badge {
      display: inline-block;
      font-size: 0.75rem;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      padding: 3px 8px;
      border-radius: 9999px;
      background: #eff6ff;
      color: #1d4ed8;
      margin-bottom: 8px;
    }
    .aa-passkey-icon {
      width: 32px;
      height: 32px;
      margin: 0 auto 10px auto;
      color: #2563eb;
    }
  `,r.appendChild(a),{host:n,shadow:r}}var w=class{canvas;ctx;wrapper;strokes=[];currentStroke=null;isDrawing=!1;clearBtn;submitBtn;options;constructor(e,n){this.options=n;let r=n.width||300,a=n.height||200;this.wrapper=document.createElement("div"),this.wrapper.className="aa-canvas-wrapper",this.canvas=document.createElement("canvas"),this.canvas.width=r,this.canvas.height=a,this.canvas.style.width=`${r}px`,this.canvas.style.height=`${a}px`;let s=this.canvas.getContext("2d");if(!s)throw new Error("Could not get 2D canvas context");this.ctx=s,this.ctx.lineCap="round",this.ctx.lineJoin="round",this.ctx.lineWidth=3.5,this.ctx.strokeStyle="#1e293b",this.wrapper.appendChild(this.canvas),e.appendChild(this.wrapper);let i=document.createElement("div");i.className="aa-actions",this.clearBtn=document.createElement("button"),this.clearBtn.className="aa-btn aa-btn-secondary",this.clearBtn.textContent="Clear",this.clearBtn.type="button",this.clearBtn.addEventListener("click",()=>this.clear()),this.submitBtn=document.createElement("button"),this.submitBtn.className="aa-btn aa-btn-primary",this.submitBtn.textContent=n.isEnrollment?`Save Sample (${(n.sampleIndex||0)+1}/${n.totalSamples||3})`:"Verify Drawing",this.submitBtn.type="button",this.submitBtn.disabled=!0,this.submitBtn.addEventListener("click",()=>this.submit()),i.appendChild(this.clearBtn),i.appendChild(this.submitBtn),e.appendChild(i),this.bindEvents()}bindEvents(){this.canvas.addEventListener("pointerdown",e=>this.onPointerDown(e)),this.canvas.addEventListener("pointermove",e=>this.onPointerMove(e)),this.canvas.addEventListener("pointerup",e=>this.onPointerUp(e)),this.canvas.addEventListener("pointerleave",e=>this.onPointerUp(e)),this.canvas.addEventListener("pointercancel",e=>this.onPointerUp(e))}getCanvasPoint(e){let n=this.canvas.getBoundingClientRect(),r=this.canvas.width/n.width,a=this.canvas.height/n.height;return{x:(e.clientX-n.left)*r,y:(e.clientY-n.top)*a,t:Date.now()}}onPointerDown(e){e.preventDefault();try{this.canvas.setPointerCapture(e.pointerId)}catch{}this.isDrawing=!0,this.wrapper.classList.add("active");let n=this.getCanvasPoint(e);this.currentStroke=[n],this.strokes.push(this.currentStroke),this.ctx.beginPath(),this.ctx.moveTo(n.x,n.y)}onPointerMove(e){if(!this.isDrawing||!this.currentStroke)return;e.preventDefault();let n=this.getCanvasPoint(e);this.currentStroke.push(n),this.ctx.lineTo(n.x,n.y),this.ctx.stroke(),this.submitBtn.disabled&&this.strokes.length>0&&(this.submitBtn.disabled=!1)}onPointerUp(e){if(this.isDrawing){this.isDrawing=!1;try{this.canvas.releasePointerCapture(e.pointerId)}catch{}}}clear(){this.ctx.clearRect(0,0,this.canvas.width,this.canvas.height),this.strokes=[],this.currentStroke=null,this.submitBtn.disabled=!0,this.clearBtn.disabled=!1,this.wrapper.classList.remove("active"),this.options.onClear&&this.options.onClear()}setSampleIndex(e){this.options.sampleIndex=e,this.submitBtn.textContent=`Save Sample (${e+1}/${this.options.totalSamples||3})`}getStrokes(){return JSON.parse(JSON.stringify(this.strokes))}setDisabled(e){this.clearBtn.disabled=e,this.submitBtn.disabled=e||this.strokes.length===0}submit(){this.strokes.length!==0&&(this.setDisabled(!0),this.options.onSubmit(this.getStrokes()))}};var v=class{button;statusEl;constructor(e,n){let r=document.createElement("div");r.style.margin="20px 0";let a=document.createElement("div");a.className="aa-passkey-icon",a.innerHTML=`
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M2 12C2 6.5 6.5 2 12 2a10 10 0 0 1 8 4"/>
        <path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2"/>
        <path d="M8.65 22A8 8 0 0 1 9 12a3 3 0 0 1 3-3c2 0 4 1.5 4 4v3"/>
        <path d="M14 18a2 2 0 0 0 4 0v-4a6 6 0 0 0-4-5.66"/>
        <path d="M12 12v3"/>
      </svg>
    `,r.appendChild(a),this.button=document.createElement("button"),this.button.className="aa-btn aa-btn-primary",this.button.style.width="100%",this.button.textContent="Use Face ID / Fingerprint",this.button.type="button",this.button.addEventListener("click",()=>{this.button.disabled=!0,n.onAuthenticate()}),r.appendChild(this.button),this.statusEl=document.createElement("div"),this.statusEl.className="aa-status info",this.statusEl.textContent=n.statusText||"Click to verify with your device passkey",r.appendChild(this.statusEl),e.appendChild(r)}setStatus(e,n="info"){this.statusEl.className=`aa-status ${n}`,this.statusEl.textContent=e}setDisabled(e){this.button.disabled=e}};function E(t){return Uint8Array.from(atob(t.replace(/-/g,"+").replace(/_/g,"/")),e=>e.charCodeAt(0))}var B={async register(t){let e=await navigator.credentials.create({publicKey:{...t,challenge:E(t.challenge),user:{...t.user,id:E(t.user.id)}}});return H(e)},async authenticate(t){let e=await navigator.credentials.get({publicKey:{...t,challenge:E(t.challenge),allowCredentials:(t.allowCredentials||[]).map(n=>({...n,id:E(n.id)}))}});return O(e)}},C=class{config=null;api=null;passkeys;constructor(e={}){this.api=e.api??null,this.passkeys=e.passkeys??B}init(e){this.config={apiUrl:e.apiUrl||"http://localhost:54321/functions/v1",publicKey:e.publicKey},this.api=new k(this.config.apiUrl,this.config.publicKey)}getApi(){if(!this.api)throw new Error("YourSec has not been initialized. Please call YourSec.init({ publicKey, apiUrl }) first.");return this.api}async enroll(e){let n=this.getApi(),{shadow:r}=M(e.container),a=document.createElement("div");a.className="aa-card",r.appendChild(a);let s=document.createElement("span");s.className="aa-badge",s.textContent="Security Setup",a.appendChild(s);let i=document.createElement("h3");i.className="aa-title",i.textContent="Enroll Second Factor",a.appendChild(i);let l=document.createElement("p");l.className="aa-subtitle",l.textContent="Choose your preferred second factor authentication method.",a.appendChild(l);let c=document.createElement("div");if(c.className="aa-status",a.appendChild(c),e.factor)e.factor==="face"?this.renderEnrollFace(r,a,i,l,c,e):this.renderEnrollDrawing(r,a,i,l,c,e);else{let p=document.createElement("div");p.className="aa-actions",p.style.flexDirection="column";let o=document.createElement("button");o.className="aa-btn aa-btn-primary",o.textContent="Use Face ID / Passkey",o.type="button",o.addEventListener("click",()=>{p.remove(),this.renderEnrollFace(r,a,i,l,c,e)});let u=document.createElement("button");u.className="aa-btn aa-btn-secondary",u.textContent="Use Personal Drawing",u.type="button",u.addEventListener("click",()=>{p.remove(),this.renderEnrollDrawing(r,a,i,l,c,e)}),p.appendChild(o),p.appendChild(u),a.appendChild(p)}}async renderEnrollFace(e,n,r,a,s,i){let l=this.getApi();r.textContent="Passkey Enrollment",a.textContent="Register your device biometrics (Face ID / Fingerprint / Windows Hello).",new v(n,{statusText:"Click below to register your device authenticator",onAuthenticate:async()=>{try{s.className="aa-status info",s.textContent="Requesting device registration...";let c=await l.enrollStart(i.sessionId,"face"),p=await this.passkeys.register(c);s.textContent="Finalizing enrollment...";let o=await l.enrollComplete(i.sessionId,"face",{credential:p});s.className="aa-status success",s.textContent="Face ID registered successfully!",setTimeout(()=>i.onDone({success:!0,token:o.token}),800)}catch(c){let p=c instanceof Error?c.message:String(c);s.className="aa-status error",s.textContent=`Enrollment failed: ${p}`,i.onDone({success:!1,error:p})}}})}async renderEnrollDrawing(e,n,r,a,s,i){let l=this.getApi();r.textContent="Personal Drawing Setup",a.textContent="Draw your unique secret pattern 3 times to establish your biometric template.";let c=[],p=3,o=document.createElement("div");o.className="aa-indicator";let u=[];for(let f=0;f<p;f++){let x=document.createElement("div");x.className=`aa-dot ${f===0?"current":""}`,o.appendChild(x),u.push(x)}n.appendChild(o);let d;(f=>{d=new w(n,{isEnrollment:!0,sampleIndex:f,totalSamples:p,onSubmit:async x=>{c.push(x);let y=c.length;if(u[y-1].className="aa-dot completed",y<p)u[y].className="aa-dot current",s.className="aa-status success",s.textContent=`Sample ${y} captured! Draw it once more.`,d.clear(),d.setSampleIndex(y),setTimeout(()=>{s.className="aa-status info",s.textContent=`Drawing sample ${y+1} of ${p}`},600);else{s.className="aa-status info",s.textContent="Analyzing stroke dynamics and building template...";try{let b=await l.enrollComplete(i.sessionId,"drawing",{samples:c});s.className="aa-status success",s.textContent="Pattern enrolled successfully!",setTimeout(()=>i.onDone({success:!0,token:b.token}),800)}catch(b){let N=b instanceof Error?b.message:String(b);s.className="aa-status error",s.textContent=`Enrollment failed: ${N}`,i.onDone({success:!1,error:N})}}}})})(0)}async verify(e){let n=this.getApi(),{shadow:r}=M(e.container),a=document.createElement("div");a.className="aa-card",r.appendChild(a);let s=document.createElement("span");s.className="aa-badge",s.textContent="Adaptive Challenge",a.appendChild(s);let i=document.createElement("h3");i.className="aa-title",i.textContent="Security Verification",a.appendChild(i);let l=document.createElement("p");l.className="aa-subtitle",l.textContent="Unfamiliar login location detected. Please verify your second factor.",a.appendChild(l);let c=document.createElement("div");c.className="aa-status info",c.textContent="Initializing step-up verification...",a.appendChild(c);try{let p=await n.verifyStart(e.sessionId);if(c.textContent="",p.method==="face")i.textContent="Verify with Face ID / Fingerprint",l.textContent="Touch your sensor or look at your camera to confirm login.",new v(a,{onAuthenticate:async()=>{try{c.className="aa-status info",c.textContent="Authenticating...";let o=await this.passkeys.authenticate(p.options),u=await n.verifyComplete(e.sessionId,{credential:o,location:e.location});c.className="aa-status success",c.textContent="Verified!",setTimeout(()=>e.onSuccess(u.token,u),600)}catch(o){let u=o instanceof Error?o.message:String(o);c.className="aa-status error",c.textContent=u,e.onFail(u)}}});else{i.textContent="Draw Your Secret Pattern",l.textContent="Please draw the personal pattern you registered at setup.";let o=new w(a,{onSubmit:async u=>{c.className="aa-status info",c.textContent="Verifying drawing...";try{let d=await n.verifyComplete(e.sessionId,{drawing:u,location:e.location});d.success?(c.className="aa-status success",c.textContent=`Pattern verified! (Score: ${(d.score*100).toFixed(0)}%)`,setTimeout(()=>e.onSuccess(d.token,d),600)):(c.className="aa-status error",c.textContent=d.error||"Verification failed",o.clear(),e.onFail(d.error||"Verification failed",d))}catch(d){let m=d,f=m.data?.error||m.message;c.className="aa-status error",c.textContent=f,o.clear(),e.onFail(f,m.data)}}})}}catch(p){let o=p instanceof Error?p.message:String(p);c.className="aa-status error",c.textContent=o,e.onFail(o)}}},W=new C;function g(t){if(!t)return;let e=t instanceof ArrayBuffer?new Uint8Array(t):new Uint8Array(t.buffer,t.byteOffset,t.byteLength),n="";for(let r=0;r<e.length;r++)n+=String.fromCharCode(e[r]);return btoa(n).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")}function H(t){let e=t.response;return{id:t.id,rawId:g(t.rawId),type:t.type,authenticatorAttachment:t.authenticatorAttachment??void 0,clientExtensionResults:t.getClientExtensionResults(),response:{clientDataJSON:g(e.clientDataJSON),attestationObject:g(e.attestationObject),transports:typeof e.getTransports=="function"?e.getTransports():void 0}}}function O(t){let e=t.response;return{id:t.id,rawId:g(t.rawId),type:t.type,authenticatorAttachment:t.authenticatorAttachment??void 0,clientExtensionResults:t.getClientExtensionResults(),response:{clientDataJSON:g(e.clientDataJSON),authenticatorData:g(e.authenticatorData),signature:g(e.signature),userHandle:g(e.userHandle)}}}function T(t){if(!t||!Array.isArray(t)||t.length===0)return{valid:!1,reason:"Drawing must contain at least one stroke"};let e=0,n=0,r=1/0,a=-1/0,s=1/0,i=-1/0;for(let o of t)if(!(!Array.isArray(o)||o.length===0)){e+=o.length;for(let u=0;u<o.length;u++){let d=o[u];if(typeof d.x!="number"||typeof d.y!="number"||isNaN(d.x)||isNaN(d.y))return{valid:!1,reason:"Invalid point coordinates in stroke"};if(r=Math.min(r,d.x),a=Math.max(a,d.x),s=Math.min(s,d.y),i=Math.max(i,d.y),u>0){let m=o[u-1];n+=Math.hypot(d.x-m.x,d.y-m.y)}}}if(e<15)return{valid:!1,reason:"Drawing too simple: minimum 15 points required"};if(n<50)return{valid:!1,reason:"Drawing too short: cumulative path length is too small"};let l=Math.max(1,a-r),c=Math.max(1,i-s);return l<15&&c<15?{valid:!1,reason:"Drawing too small: resembles a dot or tap"}:Math.max(l/c,c/l)>7&&t.length===1?{valid:!1,reason:"Drawing lacks complexity: simple straight line detected"}:{valid:!0}}function F(t,e=64){if(t.length===0)return[];if(t.length===1)return Array.from({length:e},()=>({x:t[0].x,y:t[0].y}));let n=[0],r=0;for(let p=1;p<t.length;p++){let o=Math.hypot(t[p].x-t[p-1].x,t[p].y-t[p-1].y);r+=o,n.push(r)}if(r===0)return Array.from({length:e},()=>({x:t[0].x,y:t[0].y}));let a=r/(e-1),s=[{x:t[0].x,y:t[0].y}],i=a,l=0;for(let p=1;p<e-1;p++){for(;l<n.length-1&&n[l+1]<i;)l++;let o=n[l],u=n[l+1]??o,d=t[l],m=t[l+1]??d,f=u>o?(i-o)/(u-o):0;s.push({x:d.x+f*(m.x-d.x),y:d.y+f*(m.y-d.y)}),i+=a}let c=t[t.length-1];return s.push({x:c.x,y:c.y}),s}function A(t,e=64){let n=t.filter(o=>Array.isArray(o)&&o.length>0);if(n.length===0)return[];let r=0,a=0,s=0;for(let o of n)for(let u of o)r+=u.x,a+=u.y,s++;let i=s>0?r/s:0,l=s>0?a/s:0,c=0;for(let o of n)for(let u of o){let d=Math.abs(u.x-i),m=Math.abs(u.y-l);c=Math.max(c,d,m)}let p=c>0?1/c:1;return n.map(o=>{let u=o.map(d=>({x:(d.x-i)*p,y:(d.y-l)*p}));return F(u,e)})}function _(t,e,n=10){let r=t.length,a=e.length;if(r===0||a===0)return 1;let s=Array.from({length:r+1},()=>Array(a+1).fill(1/0));s[0][0]=0;let i=Math.max(n,Math.abs(r-a));for(let l=1;l<=r;l++){let c=Math.max(1,l-i),p=Math.min(a,l+i);for(let o=c;o<=p;o++){let u=t[l-1],d=e[o-1],m=Math.hypot(u.x-d.x,u.y-d.y);s[l][o]=m+Math.min(s[l-1][o],s[l][o-1],s[l-1][o-1])}}return s[r][a]/Math.max(r,a)}function S(t,e){if(t.length===0||e.length===0)return 1;let n=Math.abs(t.length-e.length);if(n>1)return 1;let r=0,a=Math.min(t.length,e.length);for(let i=0;i<a;i++){let l=_(t[i],e[i]);r+=l}let s=r/a;return n===1&&(s+=.25),Math.min(1,s)}function I(t){if(!t||t.length!==3)return{template:null,error:"Enrollment requires exactly 3 drawing samples"};let e=[];for(let d=0;d<t.length;d++){let m=T(t[d]);if(!m.valid)return{template:null,error:`Sample ${d+1} rejected: ${m.reason}`};e.push(A(t[d]))}let n=e[0].length;for(let d=1;d<e.length;d++)if(Math.abs(e[d].length-n)>1)return{template:null,error:"Enrollment samples have inconsistent stroke counts"};let r=S(e[0],e[1]),a=S(e[1],e[2]),s=S(e[0],e[2]),i=[r,a,s],l=i.reduce((d,m)=>d+m,0)/3,c=i.reduce((d,m)=>d+Math.pow(m-l,2),0)/3,p=Math.sqrt(c),o=l+2*p,u=Math.max(.2,Math.min(.4,o));return{template:{samples:e,threshold:u,strokeCount:n}}}function L(t,e){let n=T(t);if(!n.valid)return{matched:!1,score:0,distance:1,threshold:e.threshold,reason:n.reason};let r=A(t),a=1/0;for(let l of e.samples){let c=S(r,l);a=Math.min(a,c)}let s=Math.max(0,Math.min(1,Math.exp(-a/.25))),i=a<=e.threshold;return{matched:i,score:parseFloat(s.toFixed(4)),distance:parseFloat(a.toFixed(4)),threshold:e.threshold,reason:i?void 0:`Distance (${a.toFixed(3)}) exceeded threshold (${e.threshold.toFixed(3)})`}}var R=3,P="cHJldmlldw";function D(t){let e=new Error(t);return e.data={error:t},e}var h={template:null,faceEnrolled:!1,attempts:0};function te(){h.template=null,h.faceEnrolled=!1,h.attempts=0}function ne(){return{drawingEnrolled:!!h.template,faceEnrolled:h.faceEnrolled}}function z(t){return{async enrollStart(e,n){return n==="face"?{challenge:P,rp:{name:"Your app",id:"preview"},user:{id:P,name:"user@example.com",displayName:"user@example.com"},pubKeyCredParams:[{alg:-7,type:"public-key"}]}:{factor:"drawing",requiredSamples:3}},async enrollComplete(e,n,r){if(n==="face")return h.faceEnrolled=!0,h.attempts=0,{success:!0,factor:"face",token:"preview-token"};let{template:a,error:s}=I(r.samples||[]);if(!a)throw D(s||"Could not build a template from these drawings");return h.template=a,h.attempts=0,{success:!0,factor:"drawing",threshold:a.threshold,token:"preview-token"}},async verifyStart(e){return t==="face"?{method:"face",options:{challenge:P,rpId:"preview",allowCredentials:[]}}:{method:"drawing",canvasDimensions:{width:300,height:200}}},async verifyComplete(e,n){if(t==="face")return{success:!0,method:"face",token:"preview-token",score:1};if(!h.template)throw D("No pattern enrolled yet: run the Enrollment preview first.");if(h.attempts>=R)throw D("Maximum verification attempts exceeded. Account temporarily locked.");let r=L(n.drawing||[],h.template);if(r.matched)return h.attempts=0,{success:!0,method:"drawing",token:"preview-token",score:r.score};h.attempts++;let a=R-h.attempts,s=r.reason||"Drawing does not match the enrolled pattern";throw D(a>0?`${s}. ${a} attempt${a===1?"":"s"} left.`:"Maximum verification attempts exceeded. Account temporarily locked.")}}}function U(t){let e=n=>new Promise(r=>{let a=document.createElement("div");a.setAttribute("role","dialog"),a.setAttribute("aria-label","Simulated device prompt"),a.style.cssText="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(15,23,42,.45);border-radius:12px;z-index:5;";let s=document.createElement("div");s.style.cssText="background:#fff;color:#0f172a;border-radius:16px;padding:22px 26px;width:230px;text-align:center;box-shadow:0 12px 40px rgba(0,0,0,.25);font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;",s.innerHTML='<svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true" style="display:block;margin:0 auto 10px"><g fill="none" stroke="#0f766e" stroke-width="3" stroke-linecap="round"><path d="M8 20V12a4 4 0 0 1 4-4h8M44 8h8a4 4 0 0 1 4 4v8M56 44v8a4 4 0 0 1-4 4h-8M20 56h-8a4 4 0 0 1-4-4v-8"/><path d="M22 24v4M42 24v4M32 26v10h-3M24 44c4 3 12 3 16 0"/></g></svg><div style="font-weight:600;font-size:15px" data-role="title"></div><div style="font-size:12px;color:#64748b;margin-top:4px" data-role="sub">Simulated device prompt</div>',s.querySelector('[data-role="title"]').textContent=n,a.appendChild(s),t.appendChild(a),setTimeout(()=>{s.querySelector('[data-role="title"]').textContent="\u2713 Recognized",s.querySelector('[data-role="sub"]').textContent="Face ID / fingerprint"},1100),setTimeout(()=>{a.remove(),r({id:"preview-credential",type:"public-key",response:{}})},1700)});return{register:()=>e("Set up Face ID"),authenticate:()=>e("Face ID")}}function ae(t){let{container:e,flow:n,factor:r,onResult:a}=t;e.style.position=e.style.position||"relative";let s=document.createElement("div");e.replaceChildren(s);let i=new C({api:z(r),passkeys:U(e)});n==="enroll"?i.enroll({sessionId:"preview",container:s,factor:r,onDone:l=>a?.(l.success?{ok:!0,message:r==="drawing"?"Pattern enrolled. Now try the Verification preview.":"Face ID set up."}:{ok:!1,message:l.error||"Enrollment failed"})}):i.verify({sessionId:"preview",container:s,onSuccess:()=>a?.({ok:!0,message:"Verified: your backend would now receive a one-time token."}),onFail:l=>a?.({ok:!1,message:l})})}export{ae as mountPreview,ne as previewStatus,te as resetPreview};
