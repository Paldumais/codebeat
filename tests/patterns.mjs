import assert from 'node:assert/strict';
import {parseCode, resolve, edit, tracks} from '../assets/js/patterns.js';
import {presets, toCode} from '../assets/js/grooves.js';

for (const [name, [, ...parts]] of Object.entries(presets)) {
    const {rows, errors} = parseCode(toCode(parts));
    assert.deepEqual(errors, []);
    for (const track of tracks) {
        assert.equal(rows.get(track).steps.length, 16, name + ' ' + track);
    }
}

const original = '-- idea\nsynth:  C4:8-(G4|A4)?3\nkick: 9-9-';
const parsed = parseCode(original);
assert.deepEqual(parsed.errors, []);
assert.equal(edit(parsed, 'synth', 1, 'D4', 4), original.replace('8-', '8D4'));
assert.equal(edit(parsed, 'tom', 1, '7', 4), original + '\ntom: -7--');
for (const invalid of ['kick: x', 'bass: (Q4|D4)', 'synth: A3:0', 'tom: ?3', 'kick: 9\nkick: -']) {
    assert.ok(parseCode(invalid).errors.length, invalid);
}

const random = Math.random;
try {
    const steps = parsed.rows.get('synth').steps;
    Math.random = () => .1;
    assert.equal(resolve(steps, 3), 'G4');
    Math.random = () => .8;
    assert.equal(resolve(steps, 7), null);
    assert.equal(resolve(steps, 6), 'A4');
} finally {
    Math.random = random;
}
console.log('Patterns passed');
