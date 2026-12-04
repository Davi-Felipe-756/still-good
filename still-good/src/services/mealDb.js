
import { mealDbApi } from './api'

// Converte alguns ingredientes do StillGood
// para os nomes utilizados pela TheMealDB.
const equivalencias = {
    ovo: 'egg',
    ovos: 'egg',
    egg: 'egg',
    eggs: 'egg',
    leite: 'milk',
    milk: 'milk',
    frango: 'chicken',
    chicken: 'chicken',
    'peito de frango': 'chicken_breast',
    'chicken breast': 'chicken_breast',
    chicken_breast: 'chicken_breast',
    arroz: 'rice',
    rice: 'rice',
    tomate: 'tomato',
    tomato: 'tomato',
    batata: 'potato',
    potatoes: 'potato',
    potato: 'potato',
    salsicha: 'sausage',
    sausage: 'sausage',
    fuba: 'cornmeal',
    cornmeal: 'cornmeal',
    'fuba de milho': 'cornmeal',
    sal: 'salt',
    salt: 'salt',
    cebola: 'onion',
    onion: 'onion',
    alho: 'garlic',
    garlic: 'garlic',
    acucar: 'sugar',
    sugar: 'sugar',
    farinha: 'flour',
    flour: 'flour',
    manteiga: 'butter',
    butter: 'butter',
    queijo: 'cheese',
    cheese: 'cheese',
    oleo: 'oil',
    oil: 'oil',
    azeite: 'olive oil',
    'olive oil': 'olive oil',
    pimenta: 'pepper',
    pepper: 'pepper',
    agua: 'water',
    water: 'water',
    fermento: 'baking powder',
    'fermento biologico': 'yeast',
    'farinha de trigo': 'wheat flour',
}

const cacheIngredientes = new Map()
const cacheDetalhes = new Map()
const cacheResultados = new Map()
const buscasEmAndamento = new Map()
const intervaloEntreRequisicoes = 500
const chaveCachePersistente = 'still-good-receitas-cache-v1'
let proximaRequisicaoEm = 0

export function normalizarIngrediente(nome = '') {
    const ingrediente = nome
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase()
        .replace(/[_-]+/g, ' ')
        .replace(/\s+/g, ' ')

    return (equivalencias[ingrediente] || ingrediente).replace(/\s+/g, '_')
}

function assinaturaIngredientes(alimentos) {
    return JSON.stringify([...new Set(
        alimentos
            .map((alimento) => alimento.nome?.trim())
            .filter(Boolean)
            .map(normalizarIngrediente)
    )].sort())
}

function lerCachePersistente(assinatura) {
    try {
        const cacheSalvo = JSON.parse(
            sessionStorage.getItem(chaveCachePersistente) || 'null'
        )

        if (
            cacheSalvo?.assinatura === assinatura &&
            Array.isArray(cacheSalvo.receitas) &&
            cacheSalvo.receitas.every((receita) => receita?.idMeal && receita?.strMeal)
        ) {
            return cacheSalvo.receitas
        }
    } catch (erro) {
        console.error('Não foi possível ler o cache de receitas.', erro)
    }

    return null
}

function salvarCachePersistente(assinatura, receitas) {
    try {
        sessionStorage.setItem(
            chaveCachePersistente,
            JSON.stringify({ assinatura, receitas })
        )
    } catch (erro) {
        console.error('Não foi possível salvar o cache temporário de receitas.', erro)
    }
}

function contarIngredientesDisponiveis(receita, ingredientesDisponiveis) {
    const ingredientesEncontrados = new Set()

    for (let i = 1; i <= 20; i++) {
        const ingrediente = receita[`strIngredient${i}`]?.trim()

        if (!ingrediente) continue

        const ingredienteNormalizado = normalizarIngrediente(ingrediente)
        if (ingredientesDisponiveis.has(ingredienteNormalizado)) {
            ingredientesEncontrados.add(ingredienteNormalizado)
        }
    }

    return ingredientesEncontrados.size
}

function extrairReceitas(resposta, endpoint) {
    const meals = resposta?.data?.meals

    if (meals == null) return []
    if (Array.isArray(meals)) return meals

    if (typeof meals === 'string' && /no data|no results|no meals/i.test(meals)) {
        return []
    }

    const mensagem = typeof meals === 'string' ? meals : JSON.stringify(meals)
    throw new Error(`Resposta inesperada da TheMealDB em ${endpoint}: ${mensagem}`)
}

function aguardar(ms, signal) {
    return new Promise((resolve) => {
        let timer
        const concluir = () => {
            clearTimeout(timer)
            signal?.removeEventListener('abort', concluir)
            resolve()
        }

        timer = setTimeout(concluir, ms)
        signal?.addEventListener('abort', concluir, { once: true })
        if (signal?.aborted) concluir()
    })
}

async function aguardarIntervalo(signal) {
    const agora = Date.now()
    const iniciarEm = Math.max(agora, proximaRequisicaoEm)
    proximaRequisicaoEm = iniciarEm + intervaloEntreRequisicoes
    await aguardar(iniciarEm - agora, signal)
}

async function mapearComLimite(itens, limite, executar) {
    const resultados = new Array(itens.length)
    let proximoIndice = 0

    async function worker() {
        while (proximoIndice < itens.length) {
            const indice = proximoIndice
            proximoIndice += 1
            resultados[indice] = await executar(itens[indice])
        }
    }

    const quantidadeWorkers = Math.min(limite, itens.length)
    await Promise.all(
        Array.from({ length: quantidadeWorkers }, () => worker())
    )

    return resultados
}

async function buscarPorIngrediente(ingrediente, signal) {
    if (cacheIngredientes.has(ingrediente)) {
        return cacheIngredientes.get(ingrediente)
    }

    await aguardarIntervalo(signal)
    const resposta = await mealDbApi.get('/filter.php', {
        params: { i: ingrediente },
        signal,
    })

    const meals = extrairReceitas(resposta, '/filter.php')
    if (meals.some((meal) => !meal?.idMeal || !meal?.strMeal)) {
        throw new Error('A TheMealDB retornou uma receita sem identificador ou nome.')
    }

    cacheIngredientes.set(ingrediente, meals)
    return meals
}

async function buscarDetalhes(id, signal) {
    if (cacheDetalhes.has(id)) {
        return cacheDetalhes.get(id)
    }

    await aguardarIntervalo(signal)
    const resposta = await mealDbApi.get('/lookup.php', {
        params: { i: id },
        signal,
    })

    const meal = extrairReceitas(resposta, '/lookup.php')[0] || null
    if (meal && (!meal.idMeal || !meal.strMeal)) {
        throw new Error('A TheMealDB retornou detalhes de receita inválidos.')
    }

    cacheDetalhes.set(id, meal)
    return meal
}

function ordenarReceitas(receitas, ingredientesDisponiveis) {
    return receitas
        .map((receita, indice) => ({
            receita,
            indice,
            ingredientesCorrespondentes: contarIngredientesDisponiveis(
                receita,
                ingredientesDisponiveis
            ),
        }))
        .filter(({ ingredientesCorrespondentes }) => ingredientesCorrespondentes > 0)
        .sort((a, b) =>
            b.ingredientesCorrespondentes - a.ingredientesCorrespondentes ||
            a.indice - b.indice
        )
        .map(({ receita, ingredientesCorrespondentes }) => ({
            receita,
            ingredientesCorrespondentes,
        }))
}

async function buscarReceitas(ingredientesParaBuscar, signal) {
    const resultados = await mapearComLimite(
        ingredientesParaBuscar,
        1,
        (ingrediente) => buscarPorIngrediente(ingrediente, signal)
    )

    const receitasUnicas = new Map()
    resultados.flat().forEach((receita) => {
        receitasUnicas.set(receita.idMeal, receita)
    })

    const detalhes = await mapearComLimite(
        [...receitasUnicas.values()],
        1,
        (receita) => buscarDetalhes(receita.idMeal, signal)
    )

    return detalhes.filter(Boolean)
}

export async function montarReceitas(alimentos, { signal } = {}) {
    const ingredientesDisponiveis = new Set(
        alimentos
            .map((alimento) => alimento.nome?.trim())
            .filter(Boolean)
            .map(normalizarIngrediente)
    )
    const assinatura = assinaturaIngredientes(alimentos)
    if (assinatura === '[]') return []

    let receitas = cacheResultados.get(assinatura) || lerCachePersistente(assinatura)

    if (!receitas) {
        let busca = buscasEmAndamento.get(assinatura)
        if (!busca) {
            const ingredientesParaBuscar = JSON.parse(assinatura)
            busca = buscarReceitas(ingredientesParaBuscar, signal)
                .then((resultado) => {
                    cacheResultados.set(assinatura, resultado)
                    salvarCachePersistente(assinatura, resultado)
                    return resultado
                })
                .finally(() => buscasEmAndamento.delete(assinatura))
            buscasEmAndamento.set(assinatura, busca)
        }

        receitas = await busca
    } else {
        cacheResultados.set(assinatura, receitas)
    }

    return ordenarReceitas(receitas, ingredientesDisponiveis)
}
