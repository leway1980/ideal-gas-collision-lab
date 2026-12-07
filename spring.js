(() => {
  "use strict";
  const get = name => document.getElementById("spring-" + name);
  const lab = get("lab");
  const slider = get("time");
  const play = get("play");
  const speed = get("speed");
  const stops = get("stops");
  const deformationChoices = get("deformation");
  const deformationModes = {
    compress:{sign:-1, name:"壓縮"},
    stretch:{sign:1, name:"伸長"}
  };
  let deformation = deformationModes.compress;
  const model = get("model");
  const force = get("force");
  const k = 200, amplitude = 0.10;
  const initialU = k * amplitude ** 2 / 2;
  const colors = {
    u:"var(--spring-u)", w:"var(--spring-w)", force:"var(--spring-f)",
    v:"var(--spring-v)", ink:"var(--spring-ink)", axis:"var(--spring-axis)"
  };
  const periods = {derive:10_000, motion:20_000};
  let mode = "derive", phase = 0, running = false, last = null, frame = 0;

  function motionAt(fraction) {
    const angle = 2 * Math.PI * fraction;
    const x = -amplitude * Math.cos(angle);
    const vRelative = Math.sin(angle);
    const potential = k * x ** 2 / 2;
    return {x, vRelative, potential, work:initialU - potential};
  }
  function line(x1,y1,x2,y2,color,width=2,dash="") {
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${width}" stroke-dasharray="${dash}"/>`;
  }
  function label(x,y,value,{anchor="middle",size=20,color=colors.ink}={}) {
    return `<text x="${x}" y="${y}" text-anchor="${anchor}" fill="${color}" font-size="${size}">${value}</text>`;
  }
  function dot(x,y,color,r=6) {
    return `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
  }
  function arrow(x,y,length,color) {
    if (Math.abs(length) < 2) return "";
    const end = x + length, base = end - Math.sign(length) * Math.min(13,Math.abs(length));
    return line(x,y,base,y,color,4) +
      `<path d="M ${end} ${y} L ${base} ${y-6} L ${base} ${y+6} Z" fill="${color}"/>`;
  }
  function vector(x,y,length,color,name) {
    const zero = Math.abs(length) < 0.0001;
    const leftward = length < 0 && !zero;
    const labelX = x + (leftward || zero ? 11 : -11);
    const anchor = leftward || zero ? "start" : "end";
    return arrow(x,y,length,color) +
      label(labelX,y+8,zero ? name + "＝0" : name,{anchor,size:26,color});
  }
  const joules = amount => (Math.abs(amount) < 0.0005 ? 0 : amount).toFixed(2) + " J";

  function drawModel(x, vRelative) {
    const equilibrium = 451, wall = 801, trackAmplitude = 222;
    const center = equilibrium - x / amplitude * trackAmplitude;
    const left = center - 37, right = center + 37;
    let coil = `M ${right} 84 L ${right + 9} 84`;
    const springSpan = wall - right - 18;
    for (let index = 1; index <= 32; index++) {
      const px = right + 9 + springSpan * index / 33;
      coil += ` L ${px} ${index % 2 ? 69 : 99}`;
    }
    coil += ` L ${wall - 9} 84 L ${wall} 84`;
    const hatch = Array.from({length:7},(_,i) => line(wall,51+i*10,wall+10,43+i*10,colors.axis)).join("");
    model.innerHTML =
      line(111,112,823,112,colors.axis) + line(equilibrium,46,equilibrium,118,colors.axis,2,"5 4") +
      label(equilibrium,138,"自然長（x＝0）",{size:22}) +
      line(wall,44,wall,112,colors.ink,4) + hatch +
      `<path d="${coil}" fill="none" stroke="${colors.ink}" stroke-width="3.2" stroke-linejoin="round"/>` +
      `<rect x="${left}" y="57" width="74" height="55" rx="7" fill="#263f49" stroke="${colors.v}" stroke-width="2.4"/>` +
      label(center,92,"木塊",{size:24}) + vector(center,40,134*x/amplitude,colors.force,"彈力") +
      (mode === "motion"
        ? vector(center,12,-134*vRelative,colors.v,"速度")
        : vector(center,12,-134*x/amplitude,colors.u,"外力")) +
      arrow(230,132,-57,colors.axis) + label(240,139,"x 正向",{anchor:"start",size:21,color:colors.ink});
  }

  function drawForce(q) {
    const origin = 71, floor = 222, width = 382, height = 168;
    const graphX = origin + width * q / amplitude;
    const graphY = floor - height * q / amplitude;
    force.innerHTML =
      line(origin,floor,488,floor,colors.axis) + line(origin,floor,origin,38,colors.axis) +
      label(origin,29,"外力大小 (N)",{anchor:"start"}) +
      label(287,264,"形變量 q (m)") +
      label(origin-11,floor+19,"0") + label(origin-11,60,"20",{anchor:"end"}) +
      label(origin+width,248,"0.10") +
      line(origin,54,origin+width,54,colors.axis,1,"4 5") +
      line(origin+width,54,origin+width,floor,colors.axis,1,"4 5") +
      line(origin,floor,origin+width,54,colors.axis,2,"5 5") +
      `<path d="M ${origin} ${floor} H ${graphX} V ${graphY} Z" fill="${colors.u}" fill-opacity=".22"/>` +
      line(origin,floor,graphX,graphY,colors.u,4) +
      line(graphX,graphY,graphX,floor,colors.u,2,"5 4") +
      line(origin,graphY,graphX,graphY,colors.u,1,"5 4") +
      dot(graphX,graphY,colors.u) +
      label(487,28,`q＝${q.toFixed(3)} m　 kq＝${(k*q).toFixed(1)} N`,{anchor:"end",size:19,color:colors.u});
  }

  const chart = {left:53,right:496,top:29,bottom:195};
  const chartX = fraction => chart.left + (chart.right - chart.left) * fraction;
  const chartY = amount => chart.bottom - (chart.bottom - chart.top) * amount / initialU;
  const ticks = ["0","T/4","T/2","3T/4","T"];
  function chartBase(key, color) {
    const {left,right,top,bottom} = chart;
    const grid = ticks.map((tick,index) => {
      const x = chartX(index/4);
      return line(x,top,x,bottom,colors.axis,1,"3 5") + label(x,225,tick,{size:26});
    }).join("");
    const trace = Array.from({length:129},(_,i) => {
      const t = i/128;
      return `${i ? "L" : "M"} ${chartX(t).toFixed(2)} ${chartY(motionAt(t)[key]).toFixed(2)}`;
    }).join(" ");
    return `<g fill="none">${line(left,top,right,top,colors.axis,1,"4 5")}${line(left,bottom,right,bottom,colors.axis)}${line(left,top,left,bottom,colors.axis)}</g>` +
      label(15,22,"J",{size:25}) +
      label(39,37,"1",{anchor:"end",size:25}) + label(39,202,"0",{anchor:"end",size:25}) +
      grid + `<path d="${trace}" fill="none" stroke="${color}" stroke-width="4"/>`;
  }
  const plots = [
    {node:get("energy"),key:"potential",color:colors.u},
    {node:get("work"),key:"work",color:colors.w}
  ];
  for (const plot of plots) {
    plot.node.innerHTML = chartBase(plot.key,plot.color) +
      `<line y1="${chart.top}" y2="${chart.bottom}" stroke="${colors.ink}" stroke-width="2.5" stroke-dasharray="6 5"/><circle r="8" fill="${plot.color}" stroke="#101823" stroke-width="2"/>`;
    plot.cursor = plot.node.lastElementChild.previousElementSibling;
    plot.marker = plot.node.lastElementChild;
  }

  function drawMotion(values) {
    const {x,vRelative,potential,work} = values;
    const atTurn = Math.abs(vRelative) < 1e-8;
    const atCenter = Math.abs(x) < 1e-8;
    get("position").textContent = atCenter ? "經過自然長｜速率最大" :
      atTurn ? (x < 0 ? "最大壓縮｜瞬間靜止" : "最大伸長｜瞬間靜止") :
      (x < 0 ? "壓縮側" : "伸長側") + (x*vRelative < 0 ? "｜往自然長" : "｜往轉折點");
    get("u").value = joules(potential);
    get("w").value = joules(work);
    for (const plot of plots) {
      const px = chartX(phase);
      plot.cursor.setAttribute("x1",px);
      plot.cursor.setAttribute("x2",px);
      plot.marker.setAttribute("cx",px);
      plot.marker.setAttribute("cy",chartY(values[plot.key]));
    }
    const leg = Math.max(0,Math.ceil(phase*4)-1);
    const legWork = motionAt(leg/4).potential - potential;
    get("segment").textContent = phase === 0 ? "從最大壓縮處靜止放手" :
      (leg % 2 === 0 ? "往自然長這一段：位能減少，彈力作正功" : "離開自然長這一段：位能增加，彈力作負功") +
      "（" + (legWork > 0 ? "+" : "") + joules(legWork) + "）";
  }

  function render() {
    slider.value = Math.round(phase * 1000);
    get("time-readout").value = mode === "derive" ? Math.round(phase*100) + "%" : phase.toFixed(2) + " T";
    slider.setAttribute("aria-valuetext",get("time-readout").value);
    play.textContent = running ? "暫停" : phase === 1 ? "重播" :
      phase > 0 ? "繼續播放" : mode === "derive" ? "慢慢" + deformation.name : "放手並播放";
    if (mode === "derive") {
      lab.dataset.proof = phase >= 0.65 ? "result" : phase >= 0.16 ? "area" : "start";
      const q = amplitude * phase;
      const x = deformation.sign * q;
      const signedX = (x < 0 ? "−" : x > 0 ? "+" : "") + q.toFixed(3);
      drawModel(x,0);
      drawForce(q);
      get("position").textContent = "位置 x＝" + signedX + " m　｜　增加位能 " + joules(k*q*q/2);
    } else {
      const values = motionAt(phase);
      drawModel(values.x,values.vRelative);
      drawMotion(values);
    }
  }
  function stop() {
    running = false;
    cancelAnimationFrame(frame);
    last = null;
  }
  function go(fraction) {
    stop();
    phase = fraction;
    render();
  }
  function tick(now) {
    if (last !== null) phase = Math.min(1,phase + Math.min(100,now-last)*Number(speed.value)/periods[mode]);
    last = now;
    if (phase === 1) stop();
    render();
    if (running) frame = requestAnimationFrame(tick);
  }
  function select(next) {
    if (mode === next) return;
    mode = next;
    const motion = mode === "motion";
    get("derive").setAttribute("aria-pressed",String(!motion));
    get("release").setAttribute("aria-pressed",String(motion));
    get("derivation").hidden = motion;
    get("motion").hidden = !motion;
    stops.hidden = !motion;
    deformationChoices.hidden = motion;
    get("time-label").textContent = motion ? "振盪進度" : deformation.name + "進度";
    go(0);
  }
  get("derive").addEventListener("click",() => select("derive"));
  get("release").addEventListener("click",() => select("motion"));
  for (const [key,choice] of Object.entries(deformationModes)) {
    const button = get(key);
    button.addEventListener("click",() => {
      if (choice === deformation) return;
      deformation = choice;
      for (const name of Object.keys(deformationModes)) {
        get(name).setAttribute("aria-pressed",String(key === name));
      }
      get("force-title").textContent = "慢慢" + deformation.name + "時，外力的大小";
      get("time-label").textContent = deformation.name + "進度";
      go(phase);
    });
  }
  slider.addEventListener("input",() => go(Number(slider.value)/1000));
  get("reset").addEventListener("click",() => go(0));
  for (const button of stops.querySelectorAll("[data-phase]")) {
    button.addEventListener("click",() => go(Number(button.dataset.phase)));
  }
  play.addEventListener("click",() => {
    if (running) stop();
    else {
      if (phase === 1) phase = 0;
      running = true;
      frame = requestAnimationFrame(tick);
    }
    render();
  });
  lab.addEventListener("labvisibility",() => {
    if (lab.hidden && running) {
      stop();
      render();
    }
  });
  document.addEventListener("visibilitychange",() => {
    if (document.hidden && running) {
      stop();
      render();
    }
  });
  const full = get("full");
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
