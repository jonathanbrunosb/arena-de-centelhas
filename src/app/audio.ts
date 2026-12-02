/**
 * Efeitos sonoros sintetizados com Web Audio (nenhum arquivo de som).
 * O contexto só é criado depois de uma interação do jogador (exigência dos
 * navegadores móveis).
 */
export type SfxName = 'drop' | 'boom' | 'out' | 'win' | 'lose' | 'draw' | 'click' | 'tick' | 'go' | 'pick' | 'alarm' | 'thud' | 'record' | 'ghost' | 'whoosh';

export class Sfx
{
    private ctx: AudioContext | null = null;
    private master: GainNode | null = null;
    private noise: AudioBuffer | null = null;
    muted = false;

    unlock (): void
    {
        try
        {
            if (!this.ctx)
            {
                const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
                if (!Ctor) return;
                this.ctx = new Ctor();
                this.master = this.ctx.createGain();
                this.master.gain.value = this.muted ? 0 : 0.5;
                this.master.connect(this.ctx.destination);
                const len = Math.floor(this.ctx.sampleRate * 0.5);
                this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
                const data = this.noise.getChannelData(0);
                for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
            }
            if (this.ctx.state === 'suspended') void this.ctx.resume();
        }
        catch
        {
            this.ctx = null;
        }
    }

    setMuted (m: boolean): void
    {
        this.muted = m;
        if (this.master && this.ctx) this.master.gain.setValueAtTime(m ? 0 : 0.5, this.ctx.currentTime);
    }

    get ready (): boolean
    {
        return !!this.ctx && this.ctx.state === 'running';
    }

    private tone (type: OscillatorType, f0: number, f1: number, dur: number, vol: number, delay = 0): void
    {
        const ctx = this.ctx!;
        const t = ctx.currentTime + delay;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = type;
        o.frequency.setValueAtTime(f0, t);
        o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
        g.gain.setValueAtTime(vol, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g).connect(this.master!);
        o.start(t);
        o.stop(t + dur + 0.02);
    }

    play (name: SfxName): void
    {
        if (!this.ctx || !this.master || this.muted || this.ctx.state !== 'running') return;
        switch (name)
        {
            case 'drop': this.tone('triangle', 260, 520, 0.09, 0.35); break;
            case 'click': this.tone('sine', 660, 700, 0.05, 0.2); break;
            case 'tick': this.tone('sine', 880, 880, 0.04, 0.15); break;
            case 'go': this.tone('square', 440, 880, 0.15, 0.12); break;
            case 'out': this.tone('square', 440, 90, 0.4, 0.15); break;
            case 'draw': this.tone('triangle', 392, 392, 0.18, 0.25); this.tone('triangle', 330, 330, 0.3, 0.25, 0.18); break;
            case 'lose': [392, 330, 262].forEach((f, i) => this.tone('triangle', f, f * 0.98, 0.16, 0.25, i * 0.14)); break;
            case 'win': [523, 659, 784, 1046].forEach((f, i) => this.tone('triangle', f, f, 0.14, 0.25, i * 0.1)); break;
            case 'boom': this.boom(); break;
            case 'pick': this.tone('square', 660, 990, 0.06, 0.12); this.tone('square', 990, 1320, 0.08, 0.12, 0.06); break;
            case 'alarm': [0, 0.28, 0.56].forEach((d) => this.tone('sawtooth', 520, 380, 0.22, 0.1, d)); break;
            case 'ghost': this.tone('sine', 220, 660, 0.35, 0.18); this.tone('triangle', 330, 990, 0.3, 0.1, 0.08); break;
            case 'whoosh': this.tone('sawtooth', 900, 200, 0.18, 0.08); break;
            case 'thud': this.tone('sine', 140, 60, 0.12, 0.25); break;
            case 'record': [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone('square', f, f, 0.1, 0.12, 0.5 + i * 0.08)); break;
        }
    }

    private boom (): void
    {
        const ctx = this.ctx!;
        const t = ctx.currentTime;
        const src = ctx.createBufferSource();
        src.buffer = this.noise;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1800, t);
        filter.frequency.exponentialRampToValueAtTime(160, t + 0.4);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.9, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
        src.connect(filter).connect(g).connect(this.master!);
        src.start(t);
        src.stop(t + 0.5);
        this.tone('sine', 110, 40, 0.35, 0.5);
    }
}
