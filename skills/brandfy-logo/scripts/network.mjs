/**
 * Acesso à rede com limite de tempo, nova tentativa e downloads em grupos.
 *
 * A skill `brandfy-logo` mantém uma cópia idêntica, porque cada skill é
 * instalada sozinha. Um teste compara as duas.
 */

const TIMEOUT_MS = 15_000;
const ATTEMPTS = 3;

/**
 * Baixa a resposta inteira dentro do limite de tempo. Conexão que trava, queda
 * de rede e resposta 429 ou 5xx recebem nova tentativa.
 *
 * @param {string} url Endereço consultado.
 * @param {RequestInit} [init] Opções do fetch.
 * @param {{ fetchImpl?: typeof fetch, timeoutMs?: number, attempts?: number }} [settings]
 * @returns {Promise<Response>} Resposta com o corpo já em memória.
 */
export async function fetchWithRetry(url, init = {}, settings = {}) {
  const { fetchImpl = fetch, timeoutMs = TIMEOUT_MS, attempts = ATTEMPTS } = settings;

  for (let attempt = 1; ; attempt += 1) {
    const last = attempt === attempts;
    try {
      const response = await fetchImpl(url, {
        ...init,
        signal: AbortSignal.timeout(timeoutMs),
      });
      const retryable = response.status === 429 || response.status >= 500;
      if (last || !retryable) {
        const body = await response.arrayBuffer();
        return new Response(body, {
          status: response.status,
          headers: response.headers,
        });
      }
      await response.body?.cancel();
    } catch {
      if (last) {
        throw new Error(
          `Sem resposta de ${new URL(url).hostname} após ${attempts} tentativas. Confira a conexão e rode de novo.`,
        );
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 300 * attempt));
  }
}

/**
 * Executa a tarefa para cada item, com poucos em andamento ao mesmo tempo, e
 * devolve os resultados na ordem original.
 *
 * @template T, R
 * @param {Iterable<T>} items Itens de entrada.
 * @param {(item: T) => Promise<R>} task Tarefa de cada item.
 * @param {number} [limit] Máximo de tarefas simultâneas.
 * @returns {Promise<R[]>}
 */
export async function mapLimit(items, task, limit = 6) {
  const list = [...items];
  const results = new Array(list.length);
  let next = 0;
  async function worker() {
    while (next < list.length) {
      const index = next;
      next += 1;
      results[index] = await task(list[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, list.length) }, worker));
  return results;
}
