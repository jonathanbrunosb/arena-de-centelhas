import { SLOT_STYLES } from '../content/characters';
import { dayLabel } from './daily';

/** Dados do resultado que viram texto para compartilhar (sem dados pessoais). */
export interface ShareInput {
    won: boolean;
    /** Duração da rodada em ms. */
    elapsedMs: number;
    kills: number;
    items: number;
    arenaName: string;
    botCount: number;
    botLabel: string;
    /** Desafio do dia: data AAAA-MM-DD e número da tentativa. */
    daily?: { key: string; attempt: number } | null;
    streak?: number;
    /** Série decidida: "Melhor de 3 · 2–1". */
    series?: string | null;
    /** Escada: "Escada: degrau 4 de 9". */
    ladder?: string | null;
    /** Ordem de queda, do vencedor (ou de quem ficou de pé) ao primeiro a cair. */
    order: { slot: number; state: 'won' | 'standing' | 'out' }[];
    url: string;
}

export function mmss (ms: number): string
{
    const s = Math.round(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function shareText (i: ShareInput): string
{
    const lines: string[] = [];
    const title = i.daily ? `Arena de Centelhas · Desafio de ${dayLabel(i.daily.key)}` : 'Arena de Centelhas';
    lines.push(`⚡ ${title}`);
    const level = i.botLabel.toLowerCase();
    const vs = i.botCount === 1 ? `1 bot ${level.replace(/s$/, '')}` : `${i.botCount} bots ${level}`;
    if (i.won) lines.push(`🏆 Venci ${vs} em ${mmss(i.elapsedMs)} · ${i.arenaName}`);
    else lines.push(`💥 Caí contra ${vs} em ${mmss(i.elapsedMs)} · ${i.arenaName}`);
    const extra: string[] = [];
    if (i.daily) extra.push(`tentativa ${i.daily.attempt}`);
    if (i.kills > 0) extra.push(`${i.kills} derrubada${i.kills > 1 ? 's' : ''}`);
    if (i.items > 0) extra.push(`${i.items} ${i.items > 1 ? 'itens' : 'item'}`);
    if (i.series) extra.push(`🏅 ${i.series}`);
    if (i.ladder) extra.push(`🪜 ${i.ladder}`);
    if (i.streak && i.streak > 1) extra.push(`🔥 ${i.streak} seguidas`);
    if (extra.length) lines.push(extra.join(' · '));
    const mark = { won: '🏆', standing: '✔', out: '✖' } as const;
    lines.push(i.order.map((o) => `${SLOT_STYLES[o.slot].glyph}${mark[o.state]}`).join(' '));
    lines.push(i.daily ? 'Consegue fazer melhor? Mesma partida para todos hoje:' : 'Jogue no navegador:');
    lines.push(i.url);
    return lines.join('\n');
}

/** Usa o compartilhamento nativo (celular) e, sem ele, copia o texto. */
export async function shareOrCopy (text: string): Promise<'shared' | 'copied' | 'failed'>
{
    try
    {
        if (typeof navigator.share === 'function')
        {
            await navigator.share({ text });
            return 'shared';
        }
    }
    catch (e)
    {
        if ((e as DOMException)?.name === 'AbortError') return 'failed';
    }
    try
    {
        await navigator.clipboard.writeText(text);
        return 'copied';
    }
    catch
    {
        return 'failed';
    }
}
