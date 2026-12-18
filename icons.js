// Small monochrome artwork rendered from paths so controls retain their text colour.
const shapes = {
  expand:'M3 9V3H9 M15 3H21V9 M21 15V21H15 M9 21H3V15',
  shrink:'M9 3V9H3 M21 9H15V3 M15 21V15H21 M3 15H9V21',
  pause:'M7.5 4H9V20H7.5Z M15 4H16.5V20H15Z',
  run:'M14 4A2 2 0 1 0 18 4A2 2 0 1 0 14 4 M5 11L8 7L13 8L16 12L21 11 M13 8L10 14L15 16L16 22 M10 14L7 18L2 18',
  crouch:'M14 6A2 2 0 1 0 18 6A2 2 0 1 0 14 6 M12 9L7 13L8 16L14 21H6 M9 15L16 14L18 20H21 M12 9L15 12L21 11',
  jump:'M12 4V15 M6 10L12 4L18 10 M4 20Q12 17 20 20',
  interact:'M7.5 12V5Q9 2.5 10.5 5V11V3Q12 .5 13.5 3V11V4Q15 2 16.5 4V12V7Q18 5 19.5 7V15Q19.5 22 13 22H11Q7 22 5 17L2 12Q3 9 5.5 11L7.5 14Z',
  light:'M7 3H17V7L15 10V21H9V10L7 7Z M7 6H17 M9 10H15 M12 13V15',
  use:'M20 8V5H17 M7 5H4V8 M4 16V19H7 M17 19H20V16 M8 12L11 15L16 9',
  reload:'M3 6H19V18H3Z M21 10V14 M11 9V15 M8 12H14',
  drop:'M12 3V15 M7 10L12 15L17 10 M3 16V20H21V16',
  voice:'M9 5A3 3 0 0 1 15 5V12A3 3 0 0 1 9 12Z M5 10V12A7 7 0 0 0 19 12V10 M12 19V22 M8 22H16',
  chat:'M3 4H21V17H11L5 21V17H3Z M7 9H17 M7 12H13',
  battery:'M7 5H17V21H7Z M10 3H14 M10 13H14 M12 11V15',
  tablet:'M5 2H19V22H5Z M5 17H19 M11 19.5H13',
  nightcam:'M2 6H16V18H2Z M16 10L22 7V17L16 14 M6 12A3 3 0 1 1 12 12A3 3 0 1 1 6 12',
  key:'M3 9A5 5 0 1 1 8 14A5 5 0 0 1 3 9Z M12 12L20 20 M17 17L20 14 M20 20L22 18',
  sensor:'M10 12A2 2 0 1 0 14 12A2 2 0 1 0 10 12 M8 8Q4 12 8 16 M16 8Q20 12 16 16 M5 5Q-2 12 5 19 M19 5Q26 12 19 19',
  radio:'M6 7H18V22H6Z M9 7V2 M9 11H15 M9 14H15 M9 18H11',
  fuse:'M7 3H17V21H7Z M7 7H17 M7 17H17 M12 7L10 13H14L12 17',
  document:'M5 2H14L19 7V22H5Z M14 2V7H19 M8 11H16 M8 15H16 M8 18H12',
  volume:'M3 9H7L12 5V19L7 15H3Z M15 8Q20 12 15 16 M18 5Q25 12 18 19',
  settings:'M10 3H14L14.8 5.6L17 6.8L19.8 6.2L21.5 9.5L19.5 11.4V13L21.5 14.8L19.8 18L17 17.5L14.8 18.7L14 21H10L9.2 18.7L7 17.4L4.2 18L2.5 14.8L4.5 13V11.3L2.5 9.5L4.2 6.2L7 6.8L9.2 5.5Z M15.4 12A3.4 3.4 0 1 1 8.6 12A3.4 3.4 0 1 1 15.4 12Z',
  play:'M6 3.5L20 12L6 20.5Z',
  team:'M13.5 8A3.5 3.5 0 1 1 6.5 8A3.5 3.5 0 1 1 13.5 8Z M3 20V18.5Q3 14 9.8 14Q16.6 14 16.6 18.5V20 M16 4.8Q21 5.2 19.5 9.6Q18.9 11 17 11.5 M18.7 14.5Q22 15.5 22 19',
  user:'M16 7.5A4 4 0 1 1 8 7.5A4 4 0 1 1 16 7.5Z M4.3 21V19Q4.3 14.2 12 14.2Q19.7 14.2 19.7 19V21',
  map:'M2.5 6L9 3.4L15.2 6.4L21.5 3.8V18L15.2 20.6L8.8 17.7L2.5 20.2Z M9 3.5V17.6 M15.2 6.4V20.5',
  book:'M3 4.5Q8.5 3 12 6.3Q16 3 21 4.5V18.8Q16.6 17.5 12 20.5Q7 17.5 3 18.8Z M12 6.5V20',
  film:'M3 5H21V19H3Z M7 5V19 M17 5V19 M3 9H7 M3 15H7 M17 9H21 M17 15H21',
  pin:'M19.4 10C19.4 15 12 21.5 12 21.5S4.6 15 4.6 10A7.4 7.4 0 1 1 19.4 10Z M14.6 10A2.6 2.6 0 1 1 9.4 10A2.6 2.6 0 1 1 14.6 10Z',
  layers:'M2.5 8L12 3.5L21.5 8L12 12.5Z M3 12L12 16.4L21 12 M3 16L12 20.4L21 16'
};
const iconCache = new Map();
function draw(el) {
  const name = el.dataset.i;
  if (!shapes[name]) return;
  if (!iconCache.has(name)) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 72;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(3,3);
    ctx.strokeStyle = ctx.fillStyle = '#fff';
    ctx.lineWidth = 1.6;
    ctx.lineJoin = ctx.lineCap = 'round';
    const shape = new Path2D(shapes[name]);
    if (name === 'play') ctx.fill(shape); else ctx.stroke(shape);
    iconCache.set(name,'url("' + canvas.toDataURL() + '")');
  }
  el.style.setProperty('--icon',iconCache.get(name));
  el.setAttribute('aria-hidden','true');
}
function scan(node) {
  if (node.nodeType !== 1) return;
  if (node.matches('i[data-i]')) draw(node);
  node.querySelectorAll('i[data-i]').forEach(draw);
}
scan(document.documentElement);
new MutationObserver(changes => {
  for (const change of changes) {
    if (change.type === 'attributes') draw(change.target);
    else change.addedNodes.forEach(scan);
  }
}).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['data-i']});
