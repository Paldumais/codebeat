// Each match is exactly one sixteenth note. Keep the original tokens and
// source offsets so a pad edit never rewrites comments or other tracks.
export const tracks = ['kick', 'snare', 'hihat', 'tom', 'synth', 'bass'];
const pitch = /^[A-G][b#]?[0-8](?::(?:1|2|4|8|16|32|64))?$/;
const token = /\([^)]*\)|[A-G][b#]?\d(?::\d+)?|\?[1-9]?|./g;

export function parseCode(code) {
    const rows = new Map();
    const errors = [];
    const lines = code.split('\n');
    lines.forEach((line, i) => {
        if (!line.trim() || line.trimStart().startsWith('--')) return;
        const error = msg => errors.push('Line ' + (i + 1) + ': ' + msg);
        const colon = line.indexOf(':');
        if (colon < 0) return error('Add a colon after the instrument.');
        const name = line.slice(0, colon).trim().toLowerCase();
        if (!tracks.includes(name)) return error('Unknown instrument. Try kick or synth.');
        if (rows.has(name)) return error('Use one line per instrument.');
        const pattern = line.slice(colon + 1).trim();
        const steps = pattern.match(token) || [];
        if (!steps.length) return error('Add notes or rests (-).');
        const melodic = name === 'synth' || name === 'bass';
        const valid = melodic ? pitch : /^[1-9*oO]$/;
        for (const [index, step] of steps.entries()) {
            if (/^[-. ]$/.test(step)) continue;
            if (step.startsWith('?') && index && !steps[index-1].startsWith('?')) continue;
            const choices = step.startsWith('(') ? step.slice(1,-1).split('|').map(s => s.trim()) : [step];
            if (!choices.every(s => valid.test(s))) {
                return error('Check step ' + (index + 1) + '. Try ' + (melodic ? 'C4 or C4:8.' : 'a hit from 1 to 9.'));
            }
        }
        rows.set(name, {steps, line: i, offset: line.indexOf(pattern, colon + 1)});
    });
    return {rows, lines, errors};
}

export function edit(parsed, name, index, value, length) {
    const row = parsed.rows.get(name);
    const lines = parsed.lines.slice();
    if (!row) {
        const steps = Array(length).fill('-');
        steps[index] = value;
        lines.push(name + ': ' + steps.join(''));
    } else {
        const steps = row.steps.slice();
        steps[index] = value;
        const line = lines[row.line];
        lines[row.line] = line.slice(0, row.offset) + steps.join('') +
            line.slice(row.offset + row.steps.join('').length);
    }
    return lines.join('\n');
}

export function resolve(steps, position) {
    const index = position % steps.length;
    let value = steps[index];
    if (value.startsWith('?')) {
        if (Math.random() >= Number(value[1] || 5) / 10) return null;
        value = steps[index - 1];
    }
    if (value.startsWith('(')) {
        const choices = value.slice(1, -1).split('|');
        value = choices[Math.floor(Math.random() * choices.length)].trim();
    }
    return /^[-. ]$/.test(value) ? null : value;
}
