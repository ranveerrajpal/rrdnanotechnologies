/* RRD Nanotechnologies — shared behaviour */
(function(){
  "use strict";
  var root = document.documentElement;
  var reduce = false; // animations always on (the OS "reduce motion" setting is ignored)
  root.classList.add("js");

  /* theme */
  var themeBtn = document.getElementById("themeBtn");
  if(themeBtn) themeBtn.addEventListener("click", function(){
    var cur = root.getAttribute("data-theme");
    if(!cur) cur = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    var next = cur === "dark" ? "light" : "dark";
    root.setAttribute("data-theme", next);
    try{ localStorage.setItem("rrd-theme", next); }catch(e){}
    window.dispatchEvent(new Event("themechange"));
  });

  /* mobile menu */
  var menuBtn = document.getElementById("menuBtn"), nav = document.getElementById("nav");
  if(menuBtn && nav) menuBtn.addEventListener("click", function(){
    var open = nav.getAttribute("data-open") === "true";
    if(open) nav.removeAttribute("data-open"); else nav.setAttribute("data-open","true");
    menuBtn.setAttribute("aria-expanded", String(!open));
  });
  if(menuBtn && nav){
    nav.querySelectorAll("a").forEach(function(link){
      link.addEventListener("click",function(){
        nav.removeAttribute("data-open");
        menuBtn.setAttribute("aria-expanded","false");
      });
    });
    document.addEventListener("keydown",function(e){
      if(e.key==="Escape" && nav.getAttribute("data-open")==="true"){
        nav.removeAttribute("data-open");
        menuBtn.setAttribute("aria-expanded","false");
        menuBtn.focus();
      }
    });
  }

  var yr = document.getElementById("yr"); if(yr) yr.textContent = new Date().getFullYear();

  /* reveal, counters, bars */
  function countUp(el){
    var to = parseFloat(el.getAttribute("data-count")), pre = el.getAttribute("data-prefix")||"", suf = el.getAttribute("data-suffix")||"";
    if(reduce || isNaN(to)) return;
    var t0 = null, dur = 1500;
    el.textContent = pre + "0" + suf;
    function step(ts){
      if(t0 === null) t0 = ts;
      var p = Math.min((ts - t0)/dur, 1), e = 1 - Math.pow(1-p, 3);
      el.textContent = pre + Math.round(to*e) + suf;
      if(p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  var targets = document.querySelectorAll("[data-reveal],.ix,[data-count]");
  if("IntersectionObserver" in window){
    var io = new IntersectionObserver(function(entries){
      entries.forEach(function(en){
        if(!en.isIntersecting) return;
        var el = en.target; io.unobserve(el);
        el.classList.add("in");
        if(el.hasAttribute("data-count")) countUp(el);
      });
    },{threshold:.15, rootMargin:"0px 0px -5% 0px"});
    targets.forEach(function(t){ io.observe(t); });
  } else {
    targets.forEach(function(t){ t.classList.add("in"); });
  }

  /* Carbon aggregate animation: homepage hero, dark bands, and the true-black
     (non-alt) content sections. Lighter alternate sections stay clean. */
  var motionQuery = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  var reduceMotion = !!(motionQuery && motionQuery.matches);
  function cssRgb(value){
    value=String(value||"").trim();
    var h=value.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if(h){var hex=h[1];if(hex.length===3)hex=hex.replace(/(.)/g,"$1$1");return [parseInt(hex.slice(0,2),16),parseInt(hex.slice(2,4),16),parseInt(hex.slice(4,6),16)];}
    var m=value.match(/([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/);
    return m?[+m[1],+m[2],+m[3]]:null;
  }
  function isDarkPageBackground(){
    var c=cssRgb(getComputedStyle(root).getPropertyValue("--bg"));
    return !!(c && (.2126*c[0]+.7152*c[1]+.0722*c[2])<75);
  }
  var latticeSurfaces = Array.prototype.slice.call(document.querySelectorAll(".lattice"));
  var animationSurfaces = Array.prototype.slice.call(document.querySelectorAll(".hero, .band:not(.lattice)"));
  if(isDarkPageBackground()){
    Array.prototype.forEach.call(document.querySelectorAll(".section:not(.alt):not(.lt):not(.band)"),function(section){
      section.classList.add("carbon-surface");
      animationSurfaces.push(section);
    });
  }

  /* Hexagonal carbon surfaces use their own fine-particle field.
     The old aggregate/connecting-line animation is intentionally disabled on these surfaces. */
  latticeSurfaces.forEach(function(surface){
    var cv=document.createElement("canvas");
    cv.className="lattice-particles-canvas";
    cv.setAttribute("aria-hidden","true");
    surface.insertBefore(cv,surface.firstChild);
    if(!cv.getContext)return;
    var ctx=cv.getContext("2d");if(!ctx)return;
    var W=0,H=0,particles=[],raf=0,visible=true,pageVisible=!document.hidden;
    function resize(){
      var r=surface.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,2);
      var nw=Math.max(1,Math.round(r.width)),nh=Math.max(1,Math.round(r.height));
      /* Phones fire resize events while scrolling (address bar showing/hiding). If this surface did not
         really change size, keep the particles exactly as they are instead of re-creating them. */
      if(particles.length&&Math.abs(nw-W)<2&&Math.abs(nh-H)<2)return;
      W=nw;H=nh;
      cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr);
      ctx.setTransform(dpr,0,0,dpr,0,0);
      var count=Math.max(24,Math.min(58,Math.round(W*H/18000)));
      particles=[];
      for(var i=0;i<count;i++){
        particles.push({
          x:Math.random()*W,y:Math.random()*H,
          r:.65+Math.random()*1.15,
          vx:(Math.random()-.5)*.105,
          vy:-.045-Math.random()*.105,
          phase:Math.random()*Math.PI*2,
          alpha:.22+Math.random()*.34,
          teal:Math.random()<.58
        });
      }
      draw();
    }
    function draw(){
      ctx.clearRect(0,0,W,H);
      for(var i=0;i<particles.length;i++){
        var p=particles[i];
        var pulse=.72+.28*Math.sin(p.phase);
        ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);
        ctx.fillStyle=p.teal?"rgba(63,208,187,"+(p.alpha*pulse)+")":"rgba(202,220,215,"+(p.alpha*.72*pulse)+")";
        ctx.shadowBlur=p.teal?4:2;
        ctx.shadowColor=p.teal?"rgba(63,208,187,.28)":"rgba(210,230,224,.16)";
        ctx.fill();
      }
      ctx.shadowBlur=0;
    }
    function step(){
      raf=0;if(!visible||!pageVisible||reduceMotion)return;
      for(var i=0;i<particles.length;i++){
        var p=particles[i];p.x+=p.vx;p.y+=p.vy;p.phase+=.012;
        if(p.y<-4){p.y=H+4;p.x=Math.random()*W;}
        if(p.x<-4)p.x=W+4;if(p.x>W+4)p.x=-4;
      }
      draw();raf=requestAnimationFrame(step);
    }
    function start(){if(!raf&&visible&&pageVisible&&!reduceMotion)raf=requestAnimationFrame(step);}
    function stop(){if(raf){cancelAnimationFrame(raf);raf=0;}}
    if("ResizeObserver" in window){var ro=new ResizeObserver(function(){resize();start();});ro.observe(surface);}
    else window.addEventListener("resize",resize);
    if("IntersectionObserver" in window){
      var io=new IntersectionObserver(function(entries){visible=entries[0].isIntersecting;if(visible)start();else stop();});
      io.observe(surface);
    }
    document.addEventListener("visibilitychange",function(){pageVisible=!document.hidden;if(pageVisible)start();else stop();});
    if(motionQuery){
      var onMotion=function(e){reduceMotion=e.matches;if(reduceMotion){stop();draw();}else start();};
      if(motionQuery.addEventListener)motionQuery.addEventListener("change",onMotion);
      else if(motionQuery.addListener)motionQuery.addListener(onMotion);
    }
    resize();start();
  });

  animationSurfaces.forEach(function(surface){
    var cv = surface.querySelector("#heroCanvas, .carbon-canvas");
    if(!cv){
      cv = document.createElement("canvas");
      cv.className = "carbon-canvas";
      cv.setAttribute("aria-hidden", "true");
      surface.insertBefore(cv, surface.firstChild);
    }
    if(!cv.getContext) return;
    var ctx = cv.getContext("2d");
    if(!ctx) return;
    var isBand = surface.classList.contains("band");
    var W=0,H=0,bodies=[],mouse={x:-999,y:-999},raf=0,visible=true,pageVisible=!document.hidden;
    var col={fg:isBand?"#eef3f1":"#101514",ac:"#3fd0bb"};
    function readCol(){
      var cs=getComputedStyle(root);
      col.fg=cs.getPropertyValue(isBand?"--band-fg":"--fg").trim()||col.fg;
      col.ac=cs.getPropertyValue(isBand?"--band-accent":"--accent").trim()||col.ac;
    }
    function draw(move){
      ctx.clearRect(0,0,W,H);
      var i,j,b,d,dx,dy;
      if(move){
        for(i=0;i<bodies.length;i++){
          b=bodies[i];dx=b.x-mouse.x;dy=b.y-mouse.y;d=Math.sqrt(dx*dx+dy*dy);
          if(d<130&&d>0){b.vx+=dx/d*.02;b.vy+=dy/d*.02;}
          b.vx*=.995;b.vy*=.995;b.x+=b.vx;b.y+=b.vy;b.rot+=b.vr;
          if(b.x < -80)b.x=W+80;if(b.x>W+80)b.x=-80;
          if(b.y < -80)b.y=H+80;if(b.y>H+80)b.y=-80;
        }
      }
      ctx.lineWidth=1;ctx.strokeStyle=col.ac;
      for(i=0;i<bodies.length;i++)for(j=i+1;j<bodies.length;j++){
        dx=bodies[i].x-bodies[j].x;dy=bodies[i].y-bodies[j].y;d=Math.sqrt(dx*dx+dy*dy);
        if(d<165){ctx.globalAlpha=(1-d/165)*(isBand?.30:.27);ctx.beginPath();ctx.moveTo(bodies[i].x,bodies[i].y);ctx.lineTo(bodies[j].x,bodies[j].y);ctx.stroke();}
      }
      for(i=0;i<bodies.length;i++){
        b=bodies[i];ctx.save();ctx.translate(b.x,b.y);ctx.rotate(b.rot);
        for(j=0;j<b.parts.length;j++){
          var part=b.parts[j];ctx.beginPath();ctx.arc(part.x,part.y,part.r,0,6.2832);
          ctx.globalAlpha=b.hl?.29:.16;ctx.fillStyle=b.hl?col.ac:col.fg;ctx.fill();
          ctx.globalAlpha=b.hl?.86:.48;ctx.strokeStyle=b.hl?col.ac:col.fg;ctx.stroke();
        }
        ctx.restore();
      }
      ctx.globalAlpha=1;
    }
    function build(){
      var rect=surface.getBoundingClientRect();
      var dpr=Math.min(window.devicePixelRatio||1,2);
      var nw=Math.max(1,Math.round(rect.width)),nh=Math.max(1,Math.round(rect.height));
      /* Phones fire resize events while scrolling (address bar showing/hiding). If this surface did not
         really change size, keep the particles exactly as they are instead of re-creating them. */
      if(bodies.length&&Math.abs(nw-W)<2&&Math.abs(nh-H)<2)return;
      W=nw;H=nh;
      cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr);
      ctx.setTransform(dpr,0,0,dpr,0,0);bodies=[];
      var n;
      if(surface.classList.contains("carbon-surface")) n=W<700?10:18;
      else if(isBand) n=W<700?8:14;
      else n=W<700?14:30;
      for(var i=0;i<n;i++){
        var cnt=3+Math.floor(Math.random()*5),r=6+Math.random()*9,a=Math.random()*6.28,px=0,py=0,parts=[];
        for(var k=0;k<cnt;k++){
          parts.push({x:px,y:py,r:r*(.7+Math.random()*.5)});
          a+=(Math.random()-.5)*1.6;px+=Math.cos(a)*r*1.3;py+=Math.sin(a)*r*1.3;
        }
        bodies.push({x:Math.random()*W,y:Math.random()*H,vx:(Math.random()-.5)*.32,vy:(Math.random()-.5)*.32,rot:Math.random()*6.28,vr:(Math.random()-.5)*.005,parts:parts,hl:Math.random()<.28});
      }
      readCol();draw(false);
    }
    function loop(){raf=0;if(!visible||!pageVisible||reduceMotion)return;draw(true);raf=requestAnimationFrame(loop);}
    function start(){readCol();if(!W||!H)build();if(visible&&pageVisible&&!reduceMotion&&!raf)raf=requestAnimationFrame(loop);}
    function stop(){if(raf){cancelAnimationFrame(raf);raf=0;}}
    /* Touchscreens: keep the structure's autonomous movement, but do not let
       finger gestures disturb the particle field on mobile/coarse-pointer devices. */
    var touchOrCoarseDevice = !!(window.matchMedia && window.matchMedia("(hover: none), (pointer: coarse)").matches);
    if(!touchOrCoarseDevice){
      surface.addEventListener("pointermove",function(e){
        if(e.pointerType === "touch") return;
        var r=cv.getBoundingClientRect();mouse.x=e.clientX-r.left;mouse.y=e.clientY-r.top;
      });
      surface.addEventListener("pointerleave",function(){mouse.x=-999;mouse.y=-999;});
    }
    window.addEventListener("themechange",function(){readCol();draw(false);});
    window.addEventListener("resize",function(){build();start();});
    document.addEventListener("visibilitychange",function(){pageVisible=!document.hidden;if(pageVisible)start();else stop();});
    if("ResizeObserver" in window){var ro=new ResizeObserver(function(){build();start();});ro.observe(surface);}
    if("IntersectionObserver" in window){var io=new IntersectionObserver(function(entries){visible=entries[0].isIntersecting;if(visible)start();else stop();});io.observe(surface);}
    if(motionQuery){
      var onMotionChange=function(e){reduceMotion=e.matches;if(reduceMotion){stop();draw(false);}else start();};
      if(motionQuery.addEventListener)motionQuery.addEventListener("change",onMotionChange);
      else if(motionQuery.addListener)motionQuery.addListener(onMotionChange);
    }
    requestAnimationFrame(function(){build();start();});
  });

  /* application filter */
  var fbtns = document.querySelectorAll(".fbtn");
  if(fbtns.length){
    fbtns.forEach(function(btn){
      btn.addEventListener("click", function(){
        var f = btn.getAttribute("data-f");
        fbtns.forEach(function(x){ x.setAttribute("aria-pressed", String(x === btn)); });
        document.querySelectorAll("[data-grades]").forEach(function(c){
          c.hidden = !(f === "all" || c.getAttribute("data-grades").split(" ").indexOf(f) > -1);
        });
      });
    });
  }

  /* copy buttons */
  document.querySelectorAll("[data-copy]").forEach(function(b){
    b.addEventListener("click", function(){
      var text = b.getAttribute("data-copy"), old = b.textContent;
      function done(){ b.textContent = "Copied"; setTimeout(function(){ b.textContent = old; }, 1600); }
      function sel(){
        var host = b.previousElementSibling; if(!host) return;
        var r = document.createRange(); r.selectNodeContents(host);
        var s = window.getSelection(); s.removeAllRanges(); s.addRange(r); b.textContent = "Selected";
      }
      try{ navigator.clipboard.writeText(text).then(done, sel); }catch(e){ sel(); }
    });
  });

  /* Secure enquiry submission: Supabase Edge Function validates and stores submissions in the private database. */
  var form = document.getElementById("enquiry");
  if(form){
    var status = document.getElementById("formStatus");
    var setErr = function(id, msg){ var el = form.querySelector('[data-for="'+id+'"]'); if(el) el.textContent = msg || ""; };
    form.addEventListener("submit", function(e){
      e.preventDefault();
      var d = {
        name: form.elements.name.value.trim(),
        org: form.elements.org.value.trim(),
        email: form.elements.email.value.trim(),
        phone: form.elements.phone.value.trim(),
        type: form.elements.type.value,
        message: form.elements.message.value.trim(),
        website: form.elements.website ? form.elements.website.value.trim() : ""
      };
      var ok = true;
      setErr("f-name", d.name ? "" : "Enter your name."); if(!d.name) ok = false;
      var emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email);
      setErr("f-email", emailOk ? "" : "Enter a valid email address."); if(!emailOk) ok = false;
      setErr("f-msg", d.message ? "" : "Describe your enquiry."); if(!d.message) ok = false;
      if(!ok) return;
      if(!window.RRD_CONFIG || !window.RRD_CONFIG.functionsUrl || !window.RRD_CONFIG.supabaseAnonKey || window.RRD_CONFIG.functionsUrl.indexOf("YOUR_PROJECT_REF") !== -1){ status.textContent = "The enquiry service is not configured yet. Please try again later."; return; }
      var submit = form.querySelector('button[type="submit"]');
      var original = submit.innerHTML;
      submit.disabled = true;
      submit.textContent = "Submitting…";
      status.textContent = "";
      fetch((window.RRD_CONFIG && window.RRD_CONFIG.functionsUrl ? window.RRD_CONFIG.functionsUrl : "") + "/submit-enquiry", {
        method: "POST",
        headers: {"Content-Type":"application/json", "Accept":"application/json", "apikey": (window.RRD_CONFIG && window.RRD_CONFIG.supabaseAnonKey) || ""},
        body: JSON.stringify(d)
      }).then(function(response){
        return response.json().catch(function(){ return {}; }).then(function(body){
          if(!response.ok || !body.ok) throw new Error(body.error || "We could not submit your application. Please try again.");
          status.textContent = "Submitted successfully. We will get back to you shortly.";
          form.reset();
          ["f-name","f-email","f-msg"].forEach(function(id){ setErr(id, ""); });
        });
      }).catch(function(error){
        status.textContent = error.message || "Submission failed. Please try again later.";
      }).finally(function(){
        submit.disabled = false;
        submit.innerHTML = original;
      });
    });
  }

})();