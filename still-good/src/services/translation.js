import axios from 'axios'

const translationApi = axios.create({
    baseURL: 'https://translate.googleapis.com/translate_a/single',
    timeout: 15000,
})
const traducoesEmCache = new Map()
const traducoesEmAndamento = new Map()
const maximoCaracteresPorLote = 1800

function dividirTexto(texto) {
    const frases = texto.match(/[^.!?]+[.!?]?\s*/g) || [texto]
    const partes = []
    let parteAtual = ''

    frases.forEach((frase) => {
        if (parteAtual.length + frase.length > maximoCaracteresPorLote && parteAtual) {
            partes.push(parteAtual.trim())
            parteAtual = ''
        }

        if (frase.length > maximoCaracteresPorLote) {
            const palavras = frase.split(/\s+/)
            palavras.forEach((palavra) => {
                if (parteAtual.length + palavra.length + 1 > maximoCaracteresPorLote && parteAtual) {
                    partes.push(parteAtual.trim())
                    parteAtual = ''
                }
                parteAtual += `${parteAtual ? ' ' : ''}${palavra}`
            })
        } else {
            parteAtual += frase
        }
    })

    if (parteAtual.trim()) partes.push(parteAtual.trim())
    return partes
}

async function traduzirLote(textos, signal) {
    const resposta = await translationApi.get('', {
        params: {
            client: 'gtx',
            sl: 'en',
            tl: 'pt',
            dt: 't',
            q: textos.join('\n'),
        },
        signal,
    })
    const segmentos = resposta.data?.[0]

    if (!Array.isArray(segmentos)) {
        throw new Error('O serviço de tradução retornou uma resposta inválida.')
    }

    return segmentos.map((segmento) => segmento?.[0] || '').join('')
}

async function traduzirLinhas(linhas, signal) {
    const partesPorLinha = linhas.map((linha) => dividirTexto(linha))
    const partes = partesPorLinha.flat()
    const resultado = new Array(partes.length)
    let inicio = 0

    while (inicio < partes.length) {
        let fim = inicio
        let tamanho = 0
        while (
            fim < partes.length &&
            (tamanho + partes[fim].length <= maximoCaracteresPorLote || fim === inicio)
        ) {
            tamanho += partes[fim].length + 1
            fim += 1
        }

        const lote = partes.slice(inicio, fim)
        const traduzido = await traduzirLote(lote, signal)
        const linhasTraduzidas = traduzido.split(/\r?\n/)

        if (linhasTraduzidas.length === lote.length) {
            linhasTraduzidas.forEach((linha, indice) => {
                resultado[inicio + indice] = linha
            })
        } else if (lote.length === 1) {
            resultado[inicio] = traduzido
        } else {
            for (let indice = 0; indice < lote.length; indice += 1) {
                resultado[inicio + indice] = await traduzirLote([lote[indice]], signal)
            }
        }

        inicio = fim
    }

    let indiceParte = 0
    return partesPorLinha.map((partesDaLinha) =>
        partesDaLinha
            .map(() => resultado[indiceParte++])
            .join(' ')
            .trim()
    )
}

export async function traduzirReceita(receita, { signal } = {}) {
    const chaveCache = `still-good-traducao-${receita.id}`
    const traducaoMemoria = traducoesEmCache.get(receita.id)
    if (traducaoMemoria) return traducaoMemoria

    let traducaoPersistida
    try {
        traducaoPersistida = JSON.parse(sessionStorage.getItem(chaveCache) || 'null')
    } catch (erro) {
        console.error('Não foi possível ler a tradução salva.', erro)
    }
    if (
        typeof traducaoPersistida?.nome === 'string' &&
        typeof traducaoPersistida.categoria === 'string' &&
        Array.isArray(traducaoPersistida.ingredientes) &&
        Array.isArray(traducaoPersistida.preparo)
    ) {
        traducoesEmCache.set(receita.id, traducaoPersistida)
        return traducaoPersistida
    }

    if (traducoesEmAndamento.has(receita.id)) {
        return traducoesEmAndamento.get(receita.id)
    }

    const traducao = (async () => {
        const indiceIngredientes = 2
        const indicePreparo = indiceIngredientes + receita.ingredientes.length
        const linhasTraduzidas = await traduzirLinhas([
            receita.nome,
            receita.categoria,
            ...receita.ingredientes,
            ...receita.preparo,
        ], signal)
        const resultado = {
            nome: linhasTraduzidas[0],
            categoria: linhasTraduzidas[1],
            ingredientes: linhasTraduzidas.slice(indiceIngredientes, indicePreparo),
            preparo: linhasTraduzidas.slice(indicePreparo),
        }

        traducoesEmCache.set(receita.id, resultado)
        try {
            sessionStorage.setItem(chaveCache, JSON.stringify(resultado))
        } catch (erro) {
            console.error('Não foi possível salvar a tradução temporariamente.', erro)
        }
        return resultado
    })()

    traducoesEmAndamento.set(receita.id, traducao)
    try {
        return await traducao
    } finally {
        traducoesEmAndamento.delete(receita.id)
    }
}
