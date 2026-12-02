// Calcula a base pública (subcaminho) usada pelo Vite e pelo carregador do Phaser.
// Prioridade: BASE_PATH (definido no workflow a partir do actions/configure-pages)
// → GITHUB_REPOSITORY (owner/repo → /repo/) → './' (funciona em qualquer subcaminho).
export function resolveBase (env = process.env)
{
    let base = env.BASE_PATH;
    if (base === undefined && env.GITHUB_REPOSITORY) base = `/${env.GITHUB_REPOSITORY.split('/')[1]}/`;
    if (base === undefined || base === '') return './';
    if (base === './' || base === '/') return base;
    if (!base.startsWith('/')) base = `/${base}`;
    if (!base.endsWith('/')) base = `${base}/`;
    return base;
}
