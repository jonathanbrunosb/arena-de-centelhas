import { describe, expect, it } from 'vitest';
import { stickDir } from './input';

describe('joystick de bolinha', () =>
{
    const R = 80;

    it('zona morta no meio: toque leve não move', () =>
    {
        expect(stickDir(5, -6, R, null)).toBeNull();
        expect(stickDir(0, 0, R, 'up')).toBeNull();
    });

    it('fora da zona morta vale o eixo dominante', () =>
    {
        expect(stickDir(60, 10, R, null)).toBe('right');
        expect(stickDir(-50, 5, R, null)).toBe('left');
        expect(stickDir(8, 55, R, null)).toBe('down');
        expect(stickDir(-3, -40, R, null)).toBe('up');
    });

    it('perto da diagonal mantém o eixo anterior (sem ficar alternando)', () =>
    {
        // Levemente mais vertical que horizontal, mas vindo da direita: continua direita.
        expect(stickDir(40, -45, R, 'right')).toBe('right');
        // Sem direção anterior, o mesmo ponto vira para cima.
        expect(stickDir(40, -45, R, null)).toBe('up');
        // Claramente vertical: troca mesmo vindo da direita.
        expect(stickDir(20, -60, R, 'right')).toBe('up');
        // E o contrário: vindo de cima, um pouco mais horizontal ainda é cima.
        expect(stickDir(45, -40, R, 'up')).toBe('up');
        expect(stickDir(60, -20, R, 'up')).toBe('right');
    });
});
