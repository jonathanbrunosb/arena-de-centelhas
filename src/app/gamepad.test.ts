import { describe, expect, it } from 'vitest';
import { PadReader, readPad, type PadLike } from './gamepad';

function pad (index: number, opts: { buttons?: number[]; axes?: [number, number] } = {}): PadLike
{
    const buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: !!opts.buttons?.includes(i), value: opts.buttons?.includes(i) ? 1 : 0 }));
    return { index, connected: true, mapping: 'standard', axes: [...(opts.axes ?? [0, 0]), 0, 0], buttons };
}

describe('leitura do controle', () =>
{
    it('direcional digital move nas quatro direções', () =>
    {
        expect(readPad(pad(0, { buttons: [12] })).dir).toBe('up');
        expect(readPad(pad(0, { buttons: [13] })).dir).toBe('down');
        expect(readPad(pad(0, { buttons: [14] })).dir).toBe('left');
        expect(readPad(pad(0, { buttons: [15] })).dir).toBe('right');
    });

    it('analógico usa o eixo dominante e ignora a zona morta', () =>
    {
        expect(readPad(pad(0, { axes: [0.2, -0.3] })).dir).toBeNull();
        expect(readPad(pad(0, { axes: [0.9, 0.5] })).dir).toBe('right');
        expect(readPad(pad(0, { axes: [-0.3, 0.8] })).dir).toBe('down');
    });

    it('A ou X soltam a esfera; B volta; Start pausa', () =>
    {
        expect(readPad(pad(0, { buttons: [0] })).held.has('a')).toBe(true);
        expect(readPad(pad(0, { buttons: [2] })).held.has('a')).toBe(true);
        expect(readPad(pad(0, { buttons: [1] })).held.has('b')).toBe(true);
        expect(readPad(pad(0, { buttons: [9] })).held.has('start')).toBe(true);
    });

    it('aperto conta uma vez (borda) e segurar não repete', () =>
    {
        let state = [pad(0, { buttons: [0] })];
        const r = new PadReader(() => state);
        expect(r.read()[0].down.has('a')).toBe(true);
        expect(r.read()[0].down.has('a')).toBe(false);
        state = [pad(0)];
        r.read();
        state = [pad(0, { buttons: [0] })];
        expect(r.read()[0].down.has('a')).toBe(true);
    });

    it('settle: botão já segurado ao começar não vira aperto', () =>
    {
        const state = [pad(0, { buttons: [0, 9] })];
        const r = new PadReader(() => state);
        r.settle();
        expect(r.read()[0].down.size).toBe(0);
    });

    it('controles em ordem de índice viram Jogador 1 e Jogador 2; desconectado some', () =>
    {
        const state: (PadLike | null)[] = [null, pad(3), pad(1)];
        const r = new PadReader(() => state);
        expect(r.read().map((f) => [f.order, f.index])).toEqual([[0, 1], [1, 3]]);
        state[2] = { ...pad(1), connected: false };
        expect(r.read().map((f) => [f.order, f.index])).toEqual([[0, 3]]);
    });
});
