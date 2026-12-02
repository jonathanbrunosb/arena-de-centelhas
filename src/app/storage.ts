/** Preferências locais (opcionais): o jogo funciona mesmo sem armazenamento. */
const PREFIX = 'arena-centelhas:';

export function load<T> (key: string, fallback: T): T
{
    try
    {
        const raw = localStorage.getItem(PREFIX + key);
        return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
    }
    catch
    {
        return fallback;
    }
}

export function save (key: string, value: unknown): void
{
    try
    {
        localStorage.setItem(PREFIX + key, JSON.stringify(value));
    }
    catch
    {
        // Navegação privada ou armazenamento bloqueado: ignora.
    }
}
