import {rest, presets, toCode} from './grooves.js';
import {tracks, parseCode, edit} from './patterns.js';
import * as audio from './engine.js';

const paths = {
    play:'M6 4l13 8-13 8Z', stop:'M5 5h14v14H5Z',
    help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2l-2 2v1m0 3h.01',
    download:'M12 3v12m-5-5 5 5 5-5M4 15v6h16v-6',
    save:'M4 3h13l4 4v14H3V3ZM8 3v6h8V3M7 21v-8h10v8',
    grid:'M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z',
    code:'M7 6l-6 6 6 6M17 6l6 6-6 6M14 3l-4 18',
    dice:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM7 7h.5M16 7h.5M12 12h.5M7 17h.5M16 17h.5',
    undo:'M3 10h11a7 7 0 0 1 0 14M3 10l6-6M3 10l6 6',
    trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
    bulb:'M9 17c0-3-4-4-4-9a7 7 0 0 1 14 0c0 5-4 6-4 9ZM10 21h4',
    mix:'M3 6h4m4 0h10M3 18h10m4 0h4M7 3v6h4V3ZM13 15v6h4v-6Z',
    kick:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
    snare:'M3 9h18v10H3ZM4 9l5 10 6-10 5 10M6 2l6 4m6-4-6 4',
    hihat:'M2 10l10-3 10 3ZM3 14h18M12 4v3m0 7v7m-5 0h10',
    tom:'M3 7c0-5 18-5 18 0s-18 5-18 0ZM3 7l2 11q7 4 14 0l2-11M8 11v6m8-6v6',
    synth:'M2 5h20v14H2ZM7 5v14m5-14v14m5-14v14M6 6v6h2V6M16 6v6h2V6',
    bass:'M1 12h3l3-7 4 15 4-17 3 13 2-4h3',
    volume:'M3 9h4l5-5v16l-5-5H3ZM16 8q4 4 0 8m3-11q7 7 0 14',
    muted:'M3 9h4l5-5v16l-5-5H3ZM16 9l6 6m0-6-6 6'
};
function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    const path = document.createElementNS(svg.namespaceURI,'path');
    path.setAttribute('d', paths[name]);
    svg.append(path);
    return svg;
}
document.querySelectorAll('[data-icon]').forEach(node => node.replaceWith(icon(node.dataset.icon)));
const $ = id => document.getElementById(id);
const say = message => $('status').textContent = message;
const names = ['Kick','Snare','Hi-hat','Tom','Synth','Bass'];
const colors = ['#ff8191','#ffb370','#f4d777','#60dbbc','#aa94ff','#71baff'];
const controls = ['tempo','swing','volume','reverb','delay','cutoff','resonance','wave'];
const readSettings = () => Object.fromEntries(controls.map(id => [id,id === 'wave' ? $(id).value : Number($(id).value)]));
const settings = {...readSettings(), muted:[]};
const notes = {synth:'C4', bass:'C2'};
const history = [];
const mobile = matchMedia('(max-width: 830px)');
let lastPreset = 'funk';
let song, page = 0, playing = false, position = -1;
const columns = () => mobile.matches ? 8 : 16;
const length = () => Math.max(1, ...Array.from(song.rows.values(), row => row.steps.length));
const pages = () => Math.ceil(length()/columns());
const snapshot = () => ({code:$('editor').value, settings:{...settings}, preset:$('preset').value});

function remember() {
    history.push(snapshot());
    if (history.length > 80) history.shift();
    $('undo').disabled = false;
}
function syncControls() {
    for (const id of controls) {
        $(id).value = settings[id];
        if ($(id).type === 'range') $(id).style.setProperty('--amount', settings[id] + '%');
        const label = document.querySelector('output[for="' + id + '"]');
        if (label) label.textContent = settings[id] + '%';
    }
    audio.update(settings);
}
function apply(code, preset = 'edited') {
    const parsed = parseCode(code);
    $('editor').value = code;
    lastPreset = $('preset').value = preset;
    $('error').textContent = parsed.errors[0] || '';
    if (parsed.errors.length) {
        say('Fix the indicated line to update the beat. The last valid pattern stays active.');
        return false;
    }
    song = parsed;
    page = Math.min(page, pages()-1);
    draw();
    return true;
}
function load(key) {
    page = 0;
    settings.muted = [];
    if (key === 'saved') {
        const code = localStorage.getItem('codebeat_custom');
        if (!code) throw Error('No beat saved in this browser.');
        const meta = JSON.parse(localStorage.getItem('codebeat_mix') || 'null');
        if (meta?.code === code) Object.assign(settings, meta.settings);
        apply(code, key);
    } else {
        const [tempo, ...parts] = presets[key];
        settings.tempo = tempo;
        apply(toCode(parts), key);
    }
    syncControls();
}
function addSaved() {
    if (!$('preset').querySelector('[value=saved]')) $('preset').add(new Option('My saved beat','saved'));
}
function save() {
    if (!valid()) return;
    try {
        localStorage.setItem('codebeat_mix', JSON.stringify(snapshot()));
        localStorage.setItem('codebeat_custom', $('editor').value);
        addSaved();
        lastPreset = $('preset').value = 'saved';
        say('Saved in this browser. Choose My saved beat to reopen it.');
    } catch { say('Storage unavailable. Copy your code or export a WAV instead.'); }
}
function valid() {
    if (!$('error').textContent) return true;
    view(true);
    $('editor').focus();
    say('Correct the code first. Your last valid beat is still available with Undo.');
    return false;
}

function button(label, handler, symbol) {
    const el = document.createElement('button');
    el.title = label;
    el.setAttribute('aria-label', label);
    if (symbol) el.append(icon(symbol));
    el.onclick = handler;
    return el;
}
async function audition(name) {
    try {
        await audio.unlock(settings);
        audio.preview(name, notes[name] || '8', settings);
    } catch { say('Audio unavailable. Check the sound permissions for this tab.'); }
}
function trackLabel(name, i) {
    const label = document.createElement('div');
    label.className = 'track';
    const play = button('Preview ' + names[i], () => audition(name), name);
    play.append(names[i]);
    label.append(play);
    if (notes[name]) {
        const pick = document.createElement('select');
        pick.setAttribute('aria-label', names[i] + ' note for new pads');
        for (const octave of (name === 'bass' ? [1,2,3] : [3,4,5])) {
            for (const pitch of ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B']) pick.add(new Option(pitch+octave));
        }
        pick.value = notes[name];
        pick.onchange = () => {
            notes[name] = pick.value;
            audition(name);
            say('Tap an empty ' + names[i] + ' pad to add ' + pick.value + '.');
        };
        label.append(pick);
    }
    const muted = settings.muted.includes(name);
    const mute = button('Mute ' + names[i], () => {
        remember();
        settings.muted = muted ? settings.muted.filter(n => n !== name) : [...settings.muted,name];
        draw();
        $(name).querySelector('.mute').focus({preventScroll:true});
        say(names[i] + (muted ? ' unmuted.' : ' muted.'));
    }, muted ? 'muted' : 'volume');
    mute.className = 'mute';
    mute.setAttribute('aria-pressed', muted);
    label.append(mute);
    return label;
}
function pad(name, i, index) {
    const steps = song.rows.get(name)?.steps;
    const value = steps?.[index];
    const active = !!value && !/^[-. ]$/.test(value);
    const el = button(names[i] + ' step ' + (index+1) + (active ? ', ' + value : ''), () => {
        remember();
        apply(edit(song, name, index, active ? '-' : notes[name] || '8', Math.max(16,length())));
        $('pad-'+i+'-'+index).focus({preventScroll:true});
        if (!active && !playing && !settings.muted.includes(name)) audition(name);
        say('Changes play on the next pass. Use Undo to step back.');
    });
    el.id = 'pad-'+i+'-'+index;
    el.className = 'pad' + (index % 8 >= 4 ? ' alt' : '');
    el.setAttribute('aria-pressed',active);
    if ((steps && index >= steps.length) || (!steps && index >= Math.max(16,length()))) {
        el.disabled = true;
        el.title = 'Extend this track in Code to add more steps.';
    }
    if (active) el.textContent = value.startsWith('(') ? '↝' : value.startsWith('?') ? value : notes[name] ? value.split(':')[0] : '';
    el.onkeydown = e => {
        const dir = {ArrowLeft:[0,-1],ArrowRight:[0,1],ArrowDown:[1,0],ArrowUp:[-1,0]}[e.key];
        if (!dir) return;
        e.preventDefault();
        const target = index + dir[1];
        if (target < 0 || target >= pages()*columns()) return;
        if (Math.floor(target/columns()) !== page) { page = Math.floor(target/columns()); draw(); }
        $('pad-'+(i+dir[0])+'-'+target)?.focus();
    };
    return el;
}
function draw() {
    const box = $('pads');
    box.replaceChildren();
    box.style.setProperty('--columns',columns());
    $('pages').hidden = pages() === 1;
    $('prev').disabled = !page;
    $('next').disabled = page === pages()-1;
    const start = page * columns();
    $('range').textContent = 'Steps ' + (start+1) + '–' + (start+columns());
    ['ticks', ...tracks].forEach((name, n) => {
        const row = document.createElement('div');
        row.id = name;
        row.className = 'row' + (settings.muted.includes(name) ? ' muted' : '');
        if (n) row.style.setProperty('--color',colors[n-1]);
        row.append(n ? trackLabel(name,n-1) : document.createElement('span'));
        if (!n) row.firstChild.className = 'number';
        for (let j = start; j < start + columns(); j++) {
            const el = n ? pad(name,n-1,j) : document.createElement('span');
            if (!n) {
                el.textContent = j+1;
                el.className = 'number' + (j%4 ? '' : ' beat');
            }
            if (j > start && j%4 === 0) el.classList.add('group');
            row.append(el);
        }
        box.append(row);
    });
    paint(position);
}
function paint(index) {
    position = index;
    document.querySelectorAll('.current').forEach(el => el.classList.remove('current'));
    if (index < 0) return;
    for (const row of $('pads').children) {
        const count = song.rows.get(row.id)?.steps.length || length();
        const col = index % count - page * columns();
        if (col >= 0) row.children[col+1]?.classList.add('current');
    }
}
function view(code) {
    $('source').hidden = !code;
    $('visual').hidden = code;
    $('code').setAttribute('aria-pressed', code);
    $('grid').setAttribute('aria-pressed', !code);
}
async function toggle() {
    if ($('play').disabled || (!playing && !valid())) return;
    $('play').disabled = true;
    try {
        if (playing) {
            audio.stop();
            paint(-1);
        } else {
            await audio.unlock(settings);
            audio.start(() => ({rows:song.rows,settings}), paint);
        }
        playing = !playing;
        $('play').replaceChildren(icon(playing ? 'stop' : 'play'), playing ? 'Stop' : 'Play');
        $('play').classList.toggle('active',playing);
        say(playing ? 'Playing · Tap a pad to add or remove a sound.' : 'Stopped. Tap a track name to preview its sound.');
    } catch {
        audio.stop();
        say('Could not start audio. Check your browser’s sound permissions.');
    } finally { $('play').disabled = false; }
}

$('play').onclick = toggle;
$('save').onclick = save;
$('help').onclick = () => document.querySelector('dialog').showModal();
$('grid').onclick = () => { if (valid()) view(false); };
$('code').onclick = () => view(true);
$('prev').onclick = () => { page--; draw(); };
$('next').onclick = () => { page++; draw(); };
mobile.addEventListener('change', () => { page = 0; draw(); });
$('editor').onbeforeinput = remember;
$('editor').oninput = () => {
    const start = $('editor').selectionStart;
    if (apply($('editor').value)) say('Pattern updated.');
    $('editor').setSelectionRange(start,start);
};
$('undo').onclick = () => {
    const previous = history.pop();
    Object.assign(settings, previous.settings);
    syncControls();
    if (!apply(previous.code, previous.preset)) view(true);
    $('undo').disabled = !history.length;
    say('Previous edit restored.');
};
$('clear').onclick = () => {
    remember();
    page = 0;
    settings.muted = [];
    apply(toCode(tracks.map(() => rest)));
    say('Grid cleared. Tap a kick pad to start, or Undo to restore your groove.');
};
$('remix').onclick = () => {
    remember();
    const pick = list => list[Math.floor(Math.random()*list.length)];
    const parts = presets[pick(['funk','house','trap','chill'])].slice(1,5);
    parts[3] = pick(['------6-------7-', '---5-------6----','-------------678']);
    const chords = ['C','D','E','G','A'];
    const roots = Array.from({length:4}, () => pick(chords));
    parts.push(roots.map(n => n + '4-' + pick(['-',pick(chords)+'4']) + '-').join(''));
    parts.push(roots.map(n => n+'2:8---').join(''));
    page = 0;
    apply(toCode(parts));
    say('New groove generated. Press Undo to bring back the last one.');
};
$('preset').onchange = () => {
    const key = $('preset').value;
    remember();
    history[history.length-1].preset = lastPreset;
    try {
        load(key);
        if ($('error').textContent) view(true);
        else say('Groove loaded. Try changing the tempo or muting a track.');
    } catch { say('Could not load this beat. Check your browser storage.'); }
};
for (const id of controls) {
    const change = () => {
        if (id === 'tempo') $(id).value = Math.min(240,Math.max(40,Math.round(Number($(id).value) || settings.tempo)));
        settings[id] = id === 'wave' ? $(id).value : Number($(id).value);
        syncControls();
    };
    $(id).addEventListener(id === 'tempo' ? 'change' : 'input', change);
}
$('slower').onclick = () => { $('tempo').stepDown(); $('tempo').dispatchEvent(new Event('change')); };
$('faster').onclick = () => { $('tempo').stepUp(); $('tempo').dispatchEvent(new Event('change')); };
$('export').onclick = async () => {
    if (!valid()) return;
    if (!settings.volume || !Array.from(song.rows).some(([name,row]) =>
        !settings.muted.includes(name) && row.steps.some(s => !/^[-. ]$/.test(s)))) {
        say('Add an audible hit, unmute a track and turn up the volume before exporting.');
        return;
    }
    const mix = {...settings};
    $('export').disabled = true;
    say('Rendering four loops…');
    try {
        const blob = await audio.render(song.rows, mix, length()*4);
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = 'CodeBeat-' + mix.tempo + 'bpm.wav';
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
        say('WAV ready. Check your downloads for ' + link.download + '.');
    } catch (error) { say('Export failed. ' + error.message); }
    finally { $('export').disabled = false; }
};
document.addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey) || document.querySelector('dialog').open) return;
    if (e.key === 'Enter' || e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (!e.repeat) e.key === 'Enter' ? toggle() : save();
    }
});
try { if (localStorage.getItem('codebeat_custom')) addSaved(); }
catch { say('Browser storage is unavailable. WAV export still works.'); }
load('funk');
