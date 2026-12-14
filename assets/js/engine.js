import { resolve } from './patterns.js';

function frequency(note) {
    const semitone = {C:0,D:2,E:4,F:5,G:7,A:9,B:11}[note[0]];
    const accidental = note.includes('#') ? 1 : note.includes('b') ? -1 : 0;
    return 440 * 2 ** ((semitone + accidental - 9 + 12 * (Number(note.slice(-1)) - 4)) / 12);
}

// Live playback and offline rendering use the same voices and effects.
function engine(ctx) {
    const filter = ctx.createBiquadFilter();
    const echo = ctx.createDelay();
    const feedback = ctx.createGain();
    const room = ctx.createConvolver();
    const wet = ctx.createGain();
    const out = ctx.createGain();
    const limiter = ctx.createDynamicsCompressor();
    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const impulse = ctx.createBuffer(2, ctx.sampleRate * 1.6, ctx.sampleRate);
    function fill(buffer, channel, decay) {
        const data = buffer.getChannelData(channel);
        for (let i = 0; i < data.length; i++) data[i] = (2 * Math.random() - 1) * (1 - i/data.length) ** decay;
    }
    fill(noise, 0, 0);
    fill(impulse, 0, 3);
    fill(impulse, 1, 3);
    room.buffer = impulse;
    filter.connect(out);
    filter.connect(room).connect(wet).connect(out);
    filter.connect(echo).connect(feedback);
    feedback.connect(echo);
    feedback.connect(out);
    limiter.threshold.value = -10;
    limiter.knee.value = 6;
    out.connect(limiter).connect(ctx.destination);

    function update(s) {
        const smooth = (param, value) => param.setTargetAtTime(value, ctx.currentTime, .012);
        smooth(filter.frequency, 40 * 500 ** (s.cutoff / 100));
        smooth(filter.Q, s.resonance / 8);
        smooth(echo.delayTime, 30 / s.tempo);
        smooth(feedback.gain, s.delay * .006);
        smooth(wet.gain, s.reverb / 100);
        smooth(out.gain, s.volume / 100);
    }

    function hit(name, token, t, s) {
        const level = token === '*' ? .7 : Number(token) / 9 || .9;
        function voice(type, hz, end, duration, gain) {
            const env = ctx.createGain();
            let source;
            if (type === 'noise') {
                source = ctx.createBufferSource();
                source.buffer = noise;
                const hp = ctx.createBiquadFilter();
                hp.type = 'highpass';
                hp.frequency.value = hz;
                source.connect(hp).connect(env);
            } else {
                source = ctx.createOscillator();
                source.type = type;
                source.frequency.setValueAtTime(hz, t);
                if (end) source.frequency.exponentialRampToValueAtTime(end, t + .07);
                source.connect(env);
            }
            env.connect(filter);
            env.gain.setValueAtTime(0, t);
            env.gain.linearRampToValueAtTime(gain, t + .004);
            env.gain.exponentialRampToValueAtTime(.0001, t + duration);
            source.start(t);
            source.stop(t + duration + .005);
        }
        switch (name) {
            case 'kick': voice('sine', 152, 46, .56, level); break;
            case 'tom': voice('sine', 242, 106, .48, .65 * level); break;
            case 'hihat': voice('noise', 7500, 0, .115, .4 * level); break;
            case 'snare':
                voice('noise', 1300, 0, .31, .65 * level);
                voice('triangle', 195, 132, .23, .4 * level);
                break;
            default: {
                const [note, duration = 16] = token.split(':');
                const bass = name === 'bass';
                voice(bass ? 'triangle' : s.wave, frequency(note), 0,
                    240 / s.tempo / Number(duration) * 1.7, bass ? .68 : .31);
            }
        }
    }

    function step(rows, index, t, settings) {
        for (const [name, row] of rows) {
            if (settings.muted.includes(name)) continue;
            const value = resolve(row.steps, index);
            if (value) hit(name, value, t, settings);
        }
    }
    return { update, hit, step };
}

function interval(index, s) {
    return 15 / s.tempo * (1 + (index % 2 ? -1 : 1) * s.swing / 300);
}

let context, live, timer, next, index;
const draws = new Set();

export async function unlock(settings) {
    if (!context) {
        context = new AudioContext();
        live = engine(context);
    }
    live.update(settings);
    await context.resume();
}

export function update(settings) { live?.update(settings); }
export function preview(name, value, settings) {
    live.hit(name, value, context.currentTime + .01, settings);
}

export function start(getSong, paint) {
    index = 0;
    next = context.currentTime + .025;
    function schedule() {
        // Avoid a burst of missed notes after a suspended tab resumes.
        if (next < context.currentTime) next = context.currentTime + .01;
        while (next < context.currentTime + .085) {
            const { rows, settings } = getSong();
            const pos = index++;
            live.step(rows, pos, next, settings);
            const draw = setTimeout(() => {
                draws.delete(draw);
                paint(pos);
            }, (next - context.currentTime) * 1000);
            draws.add(draw);
            next += interval(pos, settings);
        }
    }
    schedule();
    timer = setInterval(schedule, 20);
}

export function stop() {
    clearInterval(timer);
    draws.forEach(clearTimeout);
    draws.clear();
    // Drop the graph so queued hits and delay tails stop with the transport.
    context?.close();
    context = live = null;
}

export async function render(rows, settings, count) {
    const rate = 44100;
    const frames = Math.round(count * 15 / settings.tempo * rate);
    if (frames > rate * 120) throw Error('Shorten the pattern to export up to two minutes.');
    const ctx = new OfflineAudioContext(2, frames, rate);
    const audio = engine(ctx);
    audio.update(settings);
    let t = 0;
    for (let i = 0; i < count; i++) {
        audio.step(rows, i, t, settings);
        t += interval(i, settings);
    }
    const buffer = await ctx.startRendering();
    const wav = new ArrayBuffer(44 + frames * 4);
    const view = new DataView(wav);
    function tag(offset, text) {
        for (let i = 0; i < text.length; i++) view.setUint8(offset+i, text.charCodeAt(i));
    }
    const word = (offset, value) => view.setUint16(offset, value, true);
    const long = (offset, value) => view.setUint32(offset, value, true);
    tag(0, 'RIFF'); long(4, wav.byteLength - 8); tag(8, 'WAVEfmt ');
    long(16, 16); word(20, 1); word(22, 2); long(24, rate); long(28, rate * 4);
    word(32, 4); word(34, 16); tag(36, 'data'); long(40, frames * 4);
    for (let channel = 0; channel < 2; channel++) {
        const samples = buffer.getChannelData(channel);
        for (let i = 0; i < frames; i++) {
            view.setInt16(44 + i * 4 + channel * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
        }
    }
    return new Blob([wav], {type: 'audio/wav'});
}
