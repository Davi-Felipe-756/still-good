import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import axios from 'axios'
import { FaArrowLeft, FaClock, FaHeart, FaRegHeart, FaUtensils } from 'react-icons/fa'
import BottomNav from '../../components/BottomNav/index.jsx'
import dados from '../../services/db.json'
import { montarReceitas, normalizarIngrediente } from '../../services/mealDb'
import { traduzirReceita } from '../../services/translation'
import { estaPertoDeVencer } from '../../services/foodUtils'
import './index.css'

const usuarios = Array.isArray(dados.usuarios)
    ? dados.usuarios
    : [
        { ...dados.usuario, alimentos: dados.alimentos ?? [] },
        { ...dados.usuario2, alimentos: dados.alimentos2 ?? [] }
      ].filter(Boolean)

function aguardar(ms, signal) {
    return new Promise((resolve) => {
        let timer
        const concluir = () => {
            clearTimeout(timer)
            signal.removeEventListener('abort', concluir)
            resolve()
        }

        timer = setTimeout(concluir, ms)
        signal.addEventListener('abort', concluir, { once: true })
        if (signal.aborted) concluir()
    })
}

function falhaTemporaria(erro) {
    return axios.isAxiosError(erro) &&
        (!erro.response ||
            erro.response.status === 408 ||
            erro.response.status === 429 ||
            erro.response.status >= 500)
}

function tempoAteRepetir(erro, tentativas) {
    if (axios.isAxiosError(erro)) {
        const retryAfter = erro.response?.headers?.['retry-after']
        const segundos = Number(retryAfter)

        if (retryAfter && Number.isFinite(segundos)) {
            return Math.max(0, segundos * 1000)
        }

        const dataRetryAfter = Date.parse(retryAfter)
        if (retryAfter && Number.isFinite(dataRetryAfter)) {
            return Math.max(0, dataRetryAfter - Date.now())
        }
    }

    return Math.min(1000 * (2 ** tentativas), 30000)
}

function adaptarReceita({ receita, ingredientesCorrespondentes }, alimentos) {
    const ingredientes = []
    const nomesDisponiveis = new Set(
        alimentos.map((alimento) => normalizarIngrediente(alimento.nome ?? ''))
    )
    const nomesPertoDeVencer = new Set(
        alimentos
            .filter((alimento) => estaPertoDeVencer(alimento.validade))
            .map((alimento) => normalizarIngrediente(alimento.nome ?? ''))
    )

    for (let i = 1; i <= 20; i++) {
        const nome = receita[`strIngredient${i}`]
        const quantidade = receita[`strMeasure${i}`]

        if (nome?.trim()) {
            const nomeNormalizado = normalizarIngrediente(nome)
            ingredientes.push({
                nome,
                quantidade: quantidade?.trim() || '',
                possui: nomesDisponiveis.has(nomeNormalizado),
                pertoDeVencer: nomesDisponiveis.has(nomeNormalizado) &&
                    nomesPertoDeVencer.has(nomeNormalizado),
            })
        }
    }

    return {
        id: receita.idMeal,
        nome: receita.strMeal,
        categoria: receita.strCategory || 'Receita',
        tempo: 'Tempo não informado',
        imagem: receita.strMealThumb,
        ingredientesCorrespondentes,
        totalIngredientes: new Set(
            ingredientes.map((ingrediente) => normalizarIngrediente(ingrediente.nome))
        ).size,
        ingredientesPertoDeVencer: new Set(
            ingredientes
                .filter((ingrediente) => ingrediente.pertoDeVencer)
                .map((ingrediente) => normalizarIngrediente(ingrediente.nome))
        ).size,
        ingredientes,
        preparo: receita.strInstructions
            ? receita.strInstructions.split(/\r?\n/).filter(Boolean)
            : [],
    }
}

export default function Receitas() {
    const { id } = useParams()
    const navigate = useNavigate()
    const usuarioId = localStorage.getItem('usuarioLogadoId') || usuarios[0]?.id || 'visitante'
    const chaveFavoritas = `still-good-favoritas:${usuarioId}`
    const [favoritas, setFavoritas] = useState(() => {
        try {
            const salvas = JSON.parse(localStorage.getItem(chaveFavoritas) || '[]')
            return Array.isArray(salvas) ? salvas : []
        } catch {
            return []
        }
    })
    const [categoriaAtiva, setCategoriaAtiva] = useState('Todas')
    const [categoriasAbertas, setCategoriasAbertas] = useState(false)
    const [receitaImproviso, setReceitaImproviso] = useState(null)
    const [receitas, setReceitas] = useState([])
    const [carregando, setCarregando] = useState(true)
    const [falha, setFalha] = useState('')
    const [semAlimentos, setSemAlimentos] = useState(false)
    const [classificacao, setClassificacao] = useState('disponiveis')
    const [traducao, setTraducao] = useState(null)
    const [traduzindo, setTraduzindo] = useState(false)
    const [falhaTraducao, setFalhaTraducao] = useState('')
    const [tentativaTraducao, setTentativaTraducao] = useState(0)

    useEffect(() => {
        let ativo = true
        const controller = new AbortController()

        async function carregarReceitas() {
            setCarregando(true)
            setFalha('')
            setSemAlimentos(false)

            let alimentos
            try {
                const chaveAlimentos = `still-good-alimentos-${usuarioId}`
                alimentos = JSON.parse(
                    localStorage.getItem(chaveAlimentos) || '[]'
                )
                if (!Array.isArray(alimentos)) {
                    throw new TypeError('A lista de alimentos armazenada é inválida.')
                }
            } catch (erro) {
                console.error(erro)
                if (ativo) {
                    setFalha('permanente')
                    setCarregando(false)
                }
                return
            }

            if (!alimentos.length) {
                if (ativo) {
                    setReceitas([])
                    setSemAlimentos(true)
                    setCarregando(false)
                }
                return
            }

            let tentativas = 0
            while (ativo) {
                const tentativaController = new AbortController()
                const cancelarTentativa = () => tentativaController.abort()
                controller.signal.addEventListener('abort', cancelarTentativa, { once: true })

                try {
                    const resultado = await montarReceitas(alimentos, {
                        signal: tentativaController.signal,
                    })

                    if (ativo) {
                        setReceitas(resultado.map((item) => adaptarReceita(item, alimentos)))
                        setFalha('')
                        setCarregando(false)
                    }
                    return
                } catch (erro) {
                    tentativaController.abort()
                    if (!ativo || controller.signal.aborted) return

                    console.error(erro)
                    if (!falhaTemporaria(erro)) {
                        setFalha('permanente')
                        setCarregando(false)
                        return
                    }

                    setFalha('reconectando')
                    const atraso = tempoAteRepetir(erro, tentativas)
                    await aguardar(atraso, controller.signal)
                    tentativas += 1
                } finally {
                    controller.signal.removeEventListener('abort', cancelarTentativa)
                }
            }
        }

        carregarReceitas()

        return () => {
            ativo = false
            controller.abort()
        }
    }, [usuarioId])

    const receitaSelecionada = id
        ? receitas.find((item) => item.id === id)
        : null

    useEffect(() => {
        if (!receitaSelecionada) return

        let ativo = true
        setTraduzindo(true)
        setFalhaTraducao('')

        traduzirReceita({
            id: receitaSelecionada.id,
            nome: receitaSelecionada.nome,
            categoria: receitaSelecionada.categoria,
            ingredientes: receitaSelecionada.ingredientes.map((item) => item.nome),
            preparo: receitaSelecionada.preparo,
        })
            .then((conteudo) => {
                if (ativo) setTraducao({ id: receitaSelecionada.id, conteudo })
            })
            .catch((erro) => {
                if (!ativo) return
                if (!axios.isCancel(erro)) {
                    console.error('Não foi possível traduzir a receita.', erro)
                    setFalhaTraducao('Não foi possível traduzir a receita agora.')
                }
            })
            .finally(() => {
                if (ativo) setTraduzindo(false)
            })

        return () => {
            ativo = false
        }
    }, [receitaSelecionada, tentativaTraducao])

    useEffect(() => {
        localStorage.setItem(chaveFavoritas, JSON.stringify(favoritas))
    }, [chaveFavoritas, favoritas])

    function alternarFavorita(receitaId) {
        setFavoritas((atuais) => atuais.includes(receitaId)
            ? atuais.filter((favoritaId) => favoritaId !== receitaId)
            : [...atuais, receitaId])
    }

    function escolherCategoria(categoria) {
        setCategoriaAtiva(categoria)
        if (categoria === 'Improviso') {
            const opcoes = receitas.filter((item) => item.id !== receitaImproviso?.id)
            setReceitaImproviso(opcoes[Math.floor(Math.random() * opcoes.length)])
        }
    }

    const receitasOrdenadas = [...receitas].sort((a, b) => {
        if (classificacao === 'vencimento') {
            return b.ingredientesPertoDeVencer - a.ingredientesPertoDeVencer ||
                b.ingredientesCorrespondentes - a.ingredientesCorrespondentes ||
                a.nome.localeCompare(b.nome, 'pt-BR')
        }

        return b.ingredientesCorrespondentes - a.ingredientesCorrespondentes ||
            a.nome.localeCompare(b.nome, 'pt-BR')
    })
    const receitasVisiveis = categoriaAtiva === 'Favoritas'
        ? receitasOrdenadas.filter((item) => favoritas.includes(item.id))
        : categoriaAtiva === 'Improviso'
            ? (receitaImproviso ? [receitaImproviso] : [])
            : receitasOrdenadas

  if (id) {
    if (carregando) {
        return (
            <main className="recipes-page">
                <p role="status">
                    {falha === 'reconectando'
                        ? 'Falha de conexão. Tentando buscar receitas novamente...'
                        : 'Carregando receita...'}
                </p>
            </main>
        )
    }

    if (falha === 'permanente') {
        return (
            <main className="recipes-page recipes-not-found">
                <button className="recipe-back" type="button" onClick={() => navigate('/receitas')}>
                    <FaArrowLeft aria-hidden="true" /> Voltar às receitas
                </button>
                <p role="alert">Não foi possível carregar as receitas. Verifique os dados e tente novamente.</p>
            </main>
        )
    }

    const receita = receitaSelecionada

    if (!receita) {
            return (
                <main className="recipes-page recipes-not-found">
                    <button className="recipe-back" type="button" onClick={() => navigate('/receitas')}>
                        <FaArrowLeft aria-hidden="true" /> Voltar às receitas
                    </button>
                    <h1>Receita não encontrada</h1>
                </main>
            )
        }

        const traducaoAtiva = traducao?.id === receita.id
            ? traducao.conteudo
            : null

        return (
            <main className="recipes-page">
                <div className="recipe-detail-shell">
                    <button className="recipe-back" type="button" onClick={() => navigate('/receitas')}>
                        <FaArrowLeft aria-hidden="true" /> Voltar às receitas
                    </button>
                    <article className="recipe-detail">
                        <img className="recipe-detail-image" src={receita.imagem} alt={receita.nome} />
                        <div className="recipe-detail-content">
                            <span className="recipe-kicker">{traducaoAtiva?.categoria || receita.categoria}</span>
                            <span className="recipe-match-count">
                                {receita.ingredientesCorrespondentes}{' '}
                                {receita.ingredientesCorrespondentes === 1
                                    ? 'ingrediente da sua lista'
                                    : 'ingredientes da sua lista'}
                            </span>
                            <h1>{traducaoAtiva?.nome || receita.nome}</h1>
                            {traduzindo && <p className="recipe-translation-status" role="status">Traduzindo receita...</p>}
                            {falhaTraducao && (
                                <p className="recipe-translation-error" role="alert">
                                    {falhaTraducao}{' '}
                                    <button type="button" onClick={() => setTentativaTraducao((tentativa) => tentativa + 1)}>
                                        Tentar novamente
                                    </button>
                                </p>
                            )}
                            <button
                                className={`recipe-favorite recipe-detail-favorite${favoritas.includes(receita.id) ? ' is-favorite' : ''}`}
                                type="button"
                                aria-label={favoritas.includes(receita.id) ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
                                aria-pressed={favoritas.includes(receita.id)}
                                onClick={() => alternarFavorita(receita.id)}
                            >
                                {favoritas.includes(receita.id) ? <FaHeart aria-hidden="true" /> : <FaRegHeart aria-hidden="true" />}
                                {favoritas.includes(receita.id) ? 'Favorita' : 'Adicionar aos favoritos'}
                            </button>
                            <p className="recipe-time"><FaClock aria-hidden="true" /> Preparo aproximado: {receita.tempo}</p>
                            <section className="recipe-section">
                                <h2>Ingredientes</h2>
                                <p className="recipe-ingredient-legend" aria-label="Legenda dos ingredientes">
                                    <span><span className="is-owned" aria-hidden="true">✓</span> Você possui</span>
                                    <span><span className="is-missing" aria-hidden="true">×</span> Faltante</span>
                                </p>
                                <ul className="recipe-ingredient-list">
                                    {receita.ingredientes.map((ingrediente, index) => (
                                        <li className={`recipe-ingredient ${ingrediente.possui ? 'is-owned' : 'is-missing'}`} key={`${ingrediente.nome}-${index}`}>
                                            <span className="recipe-ingredient-status" aria-label={ingrediente.possui ? 'Você possui este ingrediente' : 'Ingrediente faltante'}>
                                                {ingrediente.possui ? '✓' : '×'}
                                            </span>
                                            <span>
                                                {[ingrediente.quantidade, traducaoAtiva?.ingredientes[index] || ingrediente.nome].filter(Boolean).join(' ')}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            </section>
                            <section className="recipe-section">
                                <h2>Modo de preparo</h2>
                                <ol>{receita.preparo.map((passo, index) => <li key={`${passo}-${index}`}>{traducaoAtiva?.preparo[index] || passo}</li>)}</ol>
                            </section>
                        </div>
                    </article>
                </div>
            </main>
        )
    }

    return (
        <div className="recipes-page">
            <main className="recipes-content">
                <header className="recipes-header">
                    <span className="recipes-eyebrow"><FaUtensils aria-hidden="true" /> Cozinha do dia a dia</span>
                    <h1>Receitas</h1>
                    <p>Escolha uma receita e descubra como preparar!</p>
                </header>
                <div className="recipe-category-control">
                    <button
                        className={`recipe-category-toggle${categoriasAbertas ? ' is-open' : ''}`}
                        type="button"
                        aria-expanded={categoriasAbertas}
                        aria-controls="recipe-categories"
                        onClick={() => setCategoriasAbertas((abertas) => !abertas)}
                    >
                        Categorias <span aria-hidden="true">{categoriasAbertas ? '−' : '+'}</span>
                    </button>
                    {categoriasAbertas && (
                        <div className="recipe-category-options" id="recipe-categories" aria-label="Categorias de receitas">
                            {['Todas', 'Favoritas', 'Improviso'].map((categoria) => (
                                <button
                                    className={`recipe-category-option${categoriaAtiva === categoria ? ' is-selected' : ''}`}
                                    type="button"
                                    key={categoria}
                                    aria-pressed={categoriaAtiva === categoria}
                                    onClick={() => escolherCategoria(categoria)}
                                >
                                    {categoria}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
                <label className="recipe-sort-control">
                    Ordenar receitas
                    <select value={classificacao} onChange={(event) => setClassificacao(event.target.value)}>
                        <option value="disponiveis">Mais ingredientes disponíveis</option>
                        <option value="vencimento">Mais ingredientes perto do vencimento</option>
                    </select>
                </label>
                {categoriaAtiva === 'Improviso' && receitaImproviso && (
                    <p className="recipe-improvise-message" aria-live="polite">Que tal preparar {receitaImproviso.nome}?</p>
                )}
                <section className="recipe-grid" aria-label={`Lista de receitas: ${categoriaAtiva}`}>
                    {carregando && (
                        <p role="status">
                            {falha === 'reconectando'
                                ? 'Falha de conexão. Tentando buscar receitas novamente...'
                                : 'Buscando receitas...'}
                        </p>
                    )}
                    {receitasVisiveis.map((item, index) => (
                        <article className="recipe-card" key={item.id} style={{ '--card-order': index }}>
                            <Link className="recipe-card-link" to={`/receitas/${item.id}`}>
                                <div className="recipe-card-image-wrap">
                                    <img src={item.imagem} alt={item.nome} loading={index > 2 ? 'lazy' : 'eager'} />
                                    <span className="recipe-card-time"><FaClock aria-hidden="true" /> {item.tempo}</span>
                                </div>
                                <div className="recipe-card-info">
                                    <span>{item.categoria}</span>
                                    <span className="recipe-match-count">
                                        {item.ingredientesCorrespondentes} disponíveis ·{' '}
                                        {item.totalIngredientes - item.ingredientesCorrespondentes} faltantes
                                    </span>
                                    {item.ingredientesPertoDeVencer > 0 && (
                                        <span className="recipe-expiry-count">
                                            {item.ingredientesPertoDeVencer} perto do vencimento
                                        </span>
                                    )}
                                    <h2>{item.nome}</h2>
                                    <span className="recipe-card-action">Ver receita <span aria-hidden="true">↗</span></span>
                                </div>
                            </Link>
                            <button
                                className={`recipe-favorite recipe-card-favorite${favoritas.includes(item.id) ? ' is-favorite' : ''}`}
                                type="button"
                                aria-label={favoritas.includes(item.id) ? `Remover ${item.nome} dos favoritos` : `Adicionar ${item.nome} aos favoritos`}
                                aria-pressed={favoritas.includes(item.id)}
                                onClick={() => alternarFavorita(item.id)}
                            >
                                {favoritas.includes(item.id) ? <FaHeart aria-hidden="true" /> : <FaRegHeart aria-hidden="true" />}
                            </button>
                        </article>
                    ))}
                    {categoriaAtiva === 'Favoritas' && favoritas.length === 0 && (
                        <p className="recipe-empty-state">Você ainda não adicionou receitas aos favoritos.</p>
                    )}
                    {falha === 'permanente' && (
                        <p className="recipe-empty-state" role="alert">
                            Não foi possível carregar as receitas. Verifique os dados e recarregue a página.
                        </p>
                    )}
                    {!carregando && !falha && receitas.length === 0 && (
                        <p className="recipe-empty-state">
                            {semAlimentos
                                ? 'Adicione alimentos à sua lista para encontrar receitas.'
                                : 'Não encontramos receitas para os alimentos cadastrados.'}
                        </p>
                    )}
                </section>
            </main>
            <BottomNav active="receitas" />
        </div>
    )
}