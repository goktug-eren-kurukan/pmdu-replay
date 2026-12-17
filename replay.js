'use strict';

const $ = id => document.getElementById(id);
const plot = $('plot');
const seek = $('seek');
const selector = $('flight');
const descriptions = [
  'No fault was injected. The scores change as the load changes, but no warning appears.',
  'An electronic speed controller (ESC) starts oscillating. Watch the autoencoder rise while the rules score is still below its threshold.',
  'One cell develops higher internal resistance. Under load, the battery voltage sags more than expected.',
  'The camera draws more current than expected. The rule score rises first in this example.',
  'The flight controller supply rail degrades. Compare the moment of injection with the sharp increase in the rule score.',
  'Intermittent contact produces short disturbances. The warning stays visible between nearby events.',
  'The strongest evidence shifts between motor branches. Notice how the two scores change over the course of the warning.'
];

let flight, rows, end, clock, warning, cursor, points, left, span;
let playing = false;
let frame, previous;
const timestamp = seconds => {
  const tenths = Math.round(10 * seconds);
  return String(Math.floor(tenths / 600)).padStart(2, '0') + ':' +
    ((tenths % 600) / 10).toFixed(1).padStart(4, '0');
};

function draw() {
  const width = plot.clientWidth;
  const height = plot.clientHeight;
  if (width < 100) return;
  left = 38;
  span = width - left - 14;
  const top = 32, bottom = height - 28;
  const x = time => left + time / end * span;
  const peak = Math.max(...rows.map(row => Math.max(row[4], row[5], row[6])));
  const limit = Math.max(1.4, peak * 1.09);
  const scale = n => limit <= 3 || n <= 1 ? n : 1 + Math.log2(n);
  const y = score => bottom - (bottom - top) * scale(score) / scale(limit);
  const parts = [];
  const line = (x1,y1,x2,y2,color,dash='') =>
    parts.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-dasharray="${dash || 'none'}"/>`);
  const label = (x,y,text,anchor='start') =>
    parts.push(`<text x="${x}" y="${y}" text-anchor="${anchor}">${text}</text>`);

  const ticks = limit <= 3 ? [0,.5,1,1.5,2,2.5,3] : [0,.5,1,2,4,8,16,32,64,128];
  let lastY = Infinity;
  for (const tick of ticks) {
    if (tick > limit || (tick !== 1 && (lastY - y(tick) < 20 || Math.abs(y(tick) - y(1)) < 20))) continue;
    lastY = y(tick);
    line(left,lastY,x(end),lastY,tick === 1 ? '#657882' : '#dfe7ea',tick === 1 ? '5 4' : '');
    label(left-7,lastY+4,tick,'end');
  }
  for (let t = 0; t <= end; t += width < 550 ? 100 : 50) {
    if (x(t) > width-19) break;
    label(x(t),bottom+20,t+'s','middle');
  }
  if (flight.onset !== null) {
    const start = x(flight.onset);
    line(start,23,start,bottom,'#73848b','3 3');
    label(start-3,15,'Fault','end');
  }
  if (warning) {
    const alarm = x(warning[0]);
    line(alarm,23,alarm,bottom,'#af4119');
    label(alarm+3,15,'Warning');
  }

  points = [];
  for (const [col, color, weight] of [[5,'#c6752d',1.5],[4,'#3969bd',1.6],[6,'#007964',2.4]]) {
    const path = rows.map(r => x(r[0]).toFixed(2)+','+y(r[col]).toFixed(2)).join(' ');
    parts.push(`<polyline points="${path}" stroke="${color}" stroke-width="${weight}" stroke-linejoin="round" fill="none"/>`);
    points.push({col, color, y});
  }
  parts.push(`<line id="cursor" stroke="#142b37" y1="${top-4}" y2="${bottom}"/>`);
  points.forEach(p => parts.push(`<circle id="dot${p.col}" r="4" fill="${p.color}" stroke="white" stroke-width="1.5"/>`));
  plot.innerHTML = parts.join('');
  cursor = $('cursor');
  points.forEach(p => p.dot = $('dot'+p.col));
  show(clock);
}

function show(seconds) {
  clock = Math.max(0,Math.min(seconds,end));
  let i = rows.length-1;
  while (i > 0 && rows[i][0] > clock) i--;
  const sample = rows[i];
  const [t, voltage, current, charge, rules, ae, hybrid, latched, armed] = sample;
  seek.value = clock;
  $('time').textContent = timestamp(clock);
  $('volts').textContent = voltage.toFixed(2)+' V';
  $('amps').textContent = current.toFixed(1)+' A';
  $('charge').textContent = charge.toFixed(1)+' %';
  $('state').textContent = latched ? 'Warning' : armed ? 'Nominal' : 'Disarmed';
  $('state').classList.toggle('warning',Boolean(latched));
  $('r').textContent = rules.toFixed(2);
  $('a').textContent = ae.toFixed(2);
  $('h').textContent = hybrid.toFixed(2);
  if (!cursor) return;
  const x = left + t / end * span;
  cursor.setAttribute('x1',x);
  cursor.setAttribute('x2',x);
  for (const p of points) {
    p.dot.setAttribute('cx',x);
    p.dot.setAttribute('cy',p.y(sample[p.col]));
  }
}

function pause() {
  playing = false;
  cancelAnimationFrame(frame);
  $('play').textContent = clock >= end ? 'Replay' : 'Play';
}

function jump(seconds) {
  show(seconds);
  pause();
}

function advance(now) {
  const speed = parseFloat($('speed').value);
  show(clock + Math.min(now-previous,200) * speed / 1000);
  previous = now;
  if (clock >= end) pause();
  else frame = requestAnimationFrame(advance);
}

function loadFlight() {
  pause();
  flight = flights[selector.selectedIndex];
  rows = flight.samples;
  end = rows[rows.length-1][0];
  seek.max = end;
  warning = rows.find(r => r[7]);
  const events = $('events');
  events.replaceChildren();
  function eventButton(name, seconds) {
    const button = document.createElement('button');
    button.textContent = name;
    const time = document.createElement('time');
    time.textContent = timestamp(seconds);
    button.append(time);
    button.onclick = () => jump(seconds);
    events.append(button);
  }
  eventButton('Start',0);
  if (flight.onset !== null) eventButton('Fault injected',flight.onset);
  if (warning) eventButton('First warning',warning[0]);
  else eventButton('End',end);
  const delay = warning ? ' First warning after ' + (warning[0]-flight.onset).toFixed(1) + ' s.' : '';
  $('note').textContent = descriptions[selector.selectedIndex] + delay;
  clock = warning ? warning[0] : 0;
  draw();
  pause();
}

flights.forEach(f => selector.add(new Option(f.title)));
selector.selectedIndex = 1;
selector.onchange = loadFlight;
seek.oninput = () => jump(Number(seek.value));
plot.onclick = e => jump((e.clientX-plot.getBoundingClientRect().left-left)/span*end);
$('play').onclick = () => {
  if (playing) return pause();
  if (clock >= end) show(0);
  playing = true;
  $('play').textContent = 'Pause';
  previous = performance.now();
  frame = requestAnimationFrame(advance);
};
loadFlight();
new ResizeObserver(draw).observe(plot);
