(() => {
  "use strict";
  const get = id => document.getElementById("solid-" + id);
  const lab = get("lab"), model = get("model"), chart = get("chart");
  const open = get("open"), play = get("play"), time = get("time");
  const speed = get("speed"), full = get("full");
  const stops = [...lab.querySelectorAll("[data-solid-time]")];
  const perBlock = 10, columns = 2 * perBlock, lastStep = 1400;
  const cold = 20, hot = 80, diffusion = .23;
  const openingMs = 900, conductionMs = 32_000;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const initial = Array.from({length:columns},(_,i) => i < perBlock ? hot : cold);
  const frames = [initial], means = [[hot,cold]];

  // Equal heat capacity per column. Exchange across every shared boundary
  // sums to zero, with no exchange at the two outer boundaries.
  for (let step = 1; step <= lastStep; step++) {
    const previous = frames[step-1], next = previous.slice();
    for (let i = 0; i < columns-1; i++) {
      const exchange = diffusion * (previous[i] - previous[i+1]);
      next[i] -= exchange;
      next[i+1] += exchange;
    }
    frames.push(next);
    let left = 0, right = 0;
    for (let i = 0; i < perBlock; i++) {
      left += next[i];
      right += next[i+perBlock];
    }
    means.push([left/perBlock,right/perBlock]);
  }

  let opened = false, running = false, frameId = 0, last = null;
  let openAge = 0, conductionAge = 0, vibration = 0;
  const colors = {hot:"#ff918b",cold:"#8bd0ff",axis:"#8294a4",ink:"#f2f5f7",flow:"#ffd166"};
  const palette = [[139,208,255],[214,229,209],[255,145,139]];
  const svgNS = "http://www.w3.org/2000/svg";
  function svg(parent,type,attrs,text) {
    const element = document.createElementNS(svgNS,type);
    for (const [name,value] of Object.entries(attrs)) element.setAttribute(name,value);
    if (text) element.textContent = text;
    parent.append(element);
    return element;
  }
  function label(parent,x,y,text,attrs={}) {
    return svg(parent,"text",{x,y,fill:colors.ink,"text-anchor":"middle","font-size":21,...attrs},text);
  }
  function rule(parent,x1,y1,x2,y2,attrs={}) {
    return svg(parent,"line",{x1,y1,x2,y2,stroke:colors.axis,...attrs});
  }
  function temperatureColor(value) {
    const scaled = Math.max(0,Math.min(2,(value-cold)/30));
    const index = Math.min(1,Math.floor(scaled));
    const blend = scaled-index;
    return "rgb(" + palette[index].map((channel,i) =>
      Math.round(channel*(1-blend)+palette[index+1][i]*blend)).join(",") + ")";
  }

  const contact = 340, slabY = 102, columnWidth = 28, slabHeight = 158, gap = 12;
  const blocks = [svg(model,"g",{}),svg(model,"g",{})];
  const bands = [], particles = [];
  for (const [side,group] of blocks.entries()) {
    const start = contact + (side-1)*perBlock*columnWidth;
    label(group,start+perBlock*columnWidth/2,94,side ? "右塊" : "左塊",
      {fill:side ? colors.cold : colors.hot,"font-size":25,"font-weight":700});
    for (let i = 0; i < perBlock; i++) {
      const x = start + i*columnWidth;
      const band = svg(group,"rect",{x,y:slabY,width:columnWidth,height:slabHeight,"fill-opacity":.20});
      bands.push(band);
      for (let row = 0; row < 5; row++) {
        const cx = x + columnWidth/2, cy = slabY + 16 + row*31;
        svg(group,"circle",{cx,cy,r:2.5,fill:"#8294a4","fill-opacity":.56});
        const bead = svg(group,"circle",{cx,cy,r:4.9,stroke:"#101823","stroke-width":.7});
        particles.push({bead,cx,cy,col:side*perBlock+i,seed:.93*i+2.05*row+.85*side});
      }
    }
    svg(group,"rect",{x:start,y:slabY,width:perBlock*columnWidth,height:slabHeight,fill:"none",
      stroke:side ? colors.cold : colors.hot,"stroke-opacity":.8,"stroke-width":2});
  }
  const divider = svg(model,"g",{});
  svg(divider,"rect",{x:contact-7,y:slabY-4,width:14,height:slabHeight+8,rx:5,fill:"#bcc9ce"});
  label(divider,contact,74,"隔板",{fill:"#d1dae0","font-size":20});
  const net = svg(model,"g",{});
  const flowText = label(net,contact,31,"",{fill:colors.flow,"font-size":23,"font-weight":700});
  const flowShaft = rule(net,contact,53,contact,53,{stroke:colors.flow,"stroke-width":4});
  const flowHead = svg(net,"path",{fill:colors.flow});
  label(model,contact,294,"粒子在格點附近振動",{fill:"#a9c0bd","font-size":21});

  const graph = {left:53,right:453,top:16,bottom:202};
  const px = step => graph.left+(graph.right-graph.left)*step/lastStep;
  const py = value => graph.bottom-(graph.bottom-graph.top)*(value-15)/70;
  rule(chart,graph.left,graph.top,graph.left,graph.bottom);
  rule(chart,graph.left,graph.bottom,graph.right,graph.bottom);
  label(chart,25,18,"°C",{"font-size":17});
  for (const tick of [20,35,50,65,80]) {
    rule(chart,graph.left,py(tick),graph.right,py(tick),{"stroke-opacity":.55,"stroke-dasharray":"4 5"});
    label(chart,42,py(tick)+6,String(tick),{"text-anchor":"end","font-size":19});
  }
  for (const tick of [0,25,50,75,100]) {
    label(chart,px(lastStep*tick/100),226,String(tick),{"font-size":18});
  }
  label(chart,graph.right,250,"模擬時間（相對刻度）",{"text-anchor":"end","font-size":17});
  const traces = [colors.hot,colors.cold].map((color,i) => ({
    path:svg(chart,"path",{fill:"none",stroke:color,"stroke-width":3.4,"stroke-linecap":"round",
      "stroke-linejoin":"round","stroke-dasharray":i ? "7 5" : ""}),
    dot:svg(chart,"circle",{r:5.7,fill:color,stroke:"#101823","stroke-width":2})
  }));

  function statusFor(contacted, step, spread, difference) {
    if (!opened) return ["隔板未抽開","抽開隔板前，兩塊固體不接觸，各自維持原本的溫度。"];
    if (!contacted) return ["抽開隔板","隔板抽開，兩塊固體靠攏。"];
    if (step < 27) return ["剛接觸","左塊靠近接觸面的區域先降溫，右塊靠近接觸面的區域先升溫。"];
    if (spread <= .05) return ["接近熱平衡","兩塊固體都接近 50 °C，已無明顯的淨熱流。粒子仍在振動。"];
    if (difference < 2) return ["溫差縮小","兩塊固體的溫差愈來愈小，接觸面的淨熱流也愈來愈弱。"];
    return ["熱傳導中","溫度變化從接觸面往兩塊固體的內部傳開。"];
  }
  function drawModel(values,opening,spread) {
    const closing = Math.max(0,(opening-.55)/.45);
    const spacing = gap*(1-closing);
    blocks[0].setAttribute("transform","translate("+(-spacing)+" 0)");
    blocks[1].setAttribute("transform","translate("+spacing+" 0)");
    divider.setAttribute("transform","translate(0 "+(-270*opening)+")");
    divider.setAttribute("visibility",opening >= 1 ? "hidden" : "visible");
    const showFlow = opening >= 1;
    net.setAttribute("visibility",showFlow ? "visible" : "hidden");
    const difference = values[perBlock-1]-values[perBlock];
    const flowing = spread > .05;
    const halfLength = 13+76*Math.sqrt(Math.max(0,difference)/(hot-cold));
    flowShaft.setAttribute("x1",contact-halfLength);
    flowShaft.setAttribute("x2",contact+halfLength-12);
    flowHead.setAttribute("d",`M ${contact+halfLength} 53 l -13 -7 v 14 Z`);
    flowShaft.setAttribute("visibility",flowing ? "inherit" : "hidden");
    flowHead.setAttribute("visibility",flowing ? "inherit" : "hidden");
    flowText.textContent = flowing ? "淨熱流向右" : "淨熱流約為零";

    const shades = values.map(temperatureColor);
    bands.forEach((band,i) => band.setAttribute("fill",shades[i]));
    for (const {bead,cx,cy,col,seed} of particles) {
      const amplitude = 2+(values[col]-cold)*.082;
      bead.setAttribute("fill",shades[col]);
      const oscillation = still.matches ? 0 : vibration*(5+(values[col]-cold)*.029);
      bead.setAttribute("cx",cx+amplitude*Math.sin(oscillation+seed));
      bead.setAttribute("cy",cy+amplitude*.76*Math.cos(oscillation*.86+seed*1.27));
    }
  }
  function drawChart(step) {
    for (const [i,trace] of traces.entries()) {
      const stride = 9;
      let path = `M ${px(0)},${py(means[0][i])}`;
      for (let sample = Math.min(stride,step); sample < step; sample += stride) {
        if (sample > 0) path += ` L ${px(sample).toFixed(2)},${py(means[sample][i]).toFixed(2)}`;
      }
      if (step > 0) path += ` L ${px(step).toFixed(2)},${py(means[step][i]).toFixed(2)}`;
      trace.path.setAttribute("d",path);
      trace.dot.setAttribute("cx",px(step));
      trace.dot.setAttribute("cy",py(means[step][i]));
    }
  }
  let renderedStep = -1;
  function render() {
    const opening = Math.min(1,openAge/openingMs);
    const fraction = Math.min(1,conductionAge/conductionMs)**2;
    const step = Math.round(fraction*lastStep), values = frames[step];
    const spread = values[0]-values[columns-1];
    drawModel(values,opening,spread);
    if (renderedStep !== step) {
      drawChart(step);
      get("left").value = means[step][0].toFixed(1)+" °C";
      get("right").value = means[step][1].toFixed(1)+" °C";
      renderedStep = step;
    }
    time.value = Math.round(fraction*1000);
    get("clock").value = (fraction*100).toFixed(1);
    time.setAttribute("aria-valuetext",get("clock").value);
    const [state,description] = statusFor(opening>=1,step,spread,means[step][0]-means[step][1]);
    if (get("state").textContent !== state) {
      get("state").textContent = state;
      get("observation").textContent = description;
    }
  }
  function setPlayback(next) {
    running = next;
    cancelAnimationFrame(frameId);
    last = null;
    play.textContent = next ? "暫停" : "繼續播放";
    if (next) frameId = requestAnimationFrame(tick);
  }
  function tick(now) {
    if (last !== null) {
      const elapsed = Math.min(100,now-last)*Number(speed.value);
      vibration += elapsed/1000;
      const openingTime = Math.min(openingMs-openAge,elapsed);
      openAge += openingTime;
      conductionAge = Math.min(conductionMs,conductionAge + elapsed-openingTime);
    }
    last = now;
    render();
    if (running) frameId = requestAnimationFrame(tick);
  }
  function syncControls() {
    open.disabled = opened;
    play.disabled = !opened;
    time.disabled = !opened;
    for (const button of stops) button.disabled = !opened;
  }
  function seek(fraction) {
    setPlayback(false);
    openAge = openingMs;
    conductionAge = Math.sqrt(fraction)*conductionMs;
    vibration = conductionAge/1000;
    render();
  }
  open.addEventListener("click",() => {
    opened = true;
    syncControls();
    setPlayback(true);
    play.focus();
  });
  play.addEventListener("click",() => setPlayback(!running));
  time.addEventListener("input",() => seek(Number(time.value)/1000));
  for (const button of stops) {
    button.addEventListener("click",() => seek(Number(button.dataset.solidTime)/lastStep));
  }
  get("reset").addEventListener("click",() => {
    opened = false;
    setPlayback(false);
    openAge = 0;
    conductionAge = 0;
    vibration = 0;
    syncControls();
    render();
  });
  lab.addEventListener("labvisibility",() => {
    if (lab.hidden && running) setPlayback(false);
  });
  document.addEventListener("visibilitychange",() => {
    if (document.hidden && running) setPlayback(false);
  });
  if (document.fullscreenEnabled && lab.requestFullscreen) {
    full.hidden = false;
    full.addEventListener("click",async () => {
      try {
        if (document.fullscreenElement === lab) await document.exitFullscreen();
        else await lab.requestFullscreen();
      } catch {
        full.textContent = "目前無法進入全螢幕";
      }
    });
    document.addEventListener("fullscreenchange",() => {
      full.textContent = document.fullscreenElement === lab ? "離開全螢幕" : "全螢幕";
    });
  }
  render();
})();
