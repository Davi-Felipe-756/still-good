import { useEffect, useState } from 'react'
import Header from '../../components/Header/index.jsx'
import Resumo from '../../components/Resumo/index.jsx'
import Busca from '../../components/Busca/index.jsx'
import Listaalimentos from '../../components/Lista-alimentos/index.jsx'
import BottomNav from '../../components/BottomNav/index.jsx'
import { montarReceitas, normalizarIngrediente } from '../../services/mealDb'
import { estaPertoDeVencer } from '../../services/foodUtils'
import { backend } from '../../services/backend'
import './index.css'

function buscarAlimentosPertoDeVencer(alimentos) {
    return alimentos
        .filter((alimento) => estaPertoDeVencer(alimento.validade))
        .sort((alimentoA, alimentoB) => alimentoA.validade.localeCompare(alimentoB.validade))
}

export default function Home() {
    const [busca, setBusca] = useState('')
    const [formAberto, setFormAberto] = useState(false)
    const [alimentoEmEdicao, setAlimentoEmEdicao] = useState(null)
    const [usuarioAtual, setUsuarioAtual] = useState(null)
    const [alimentos, setAlimentos] = useState([])
    const [carregando, setCarregando] = useState(true)
    const usuarioLogadoId = localStorage.getItem('usuarioLogadoId')
    const assinaturaIngredientes = JSON.stringify([...new Set(
        alimentos
            .map((alimento) => normalizarIngrediente(alimento.nome ?? ''))
            .filter(Boolean)
    )].sort())

    useEffect(() => {
        if (!usuarioLogadoId) {
            window.location.href = '/login'
            return
        }

        Promise.all([
            backend.getProfile(usuarioLogadoId),
            backend.getFoods(usuarioLogadoId),
        ])
            .then(([profile, foods]) => {
                setUsuarioAtual(profile)
                setAlimentos(foods)
            })
            .catch((error) => {
                window.alert(error.message)
                if (error.message === 'Não autorizado.') {
                    window.location.href = '/login'
                }
            })
            .finally(() => setCarregando(false))
    }, [usuarioLogadoId])

    useEffect(() => {
        const ingredientes = JSON.parse(assinaturaIngredientes)
        if (!ingredientes.length) return

        montarReceitas(ingredientes.map((nome) => ({ nome }))).catch((erro) => {
            console.error('Não foi possível pré-carregar as receitas.', erro)
        })
    }, [assinaturaIngredientes, usuarioLogadoId])

    useEffect(() => {
        if (!alimentoEmEdicao) return

        function fecharComEscape(event) {
            if (event.key === 'Escape') setAlimentoEmEdicao(null)
        }

        window.addEventListener('keydown', fecharComEscape)
        return () => window.removeEventListener('keydown', fecharComEscape)
    }, [alimentoEmEdicao])

    async function adicionarAlimento(event) {
        event.preventDefault()
        const formData = new FormData(event.currentTarget)
        const nome = formData.get('nome').trim()
        try {
            const food = await backend.createFood(usuarioLogadoId, {
                nome,
                local: formData.get('local'),
                validade: formData.get('validade'),
            })
            setAlimentos((atuais) => [...atuais, food])
            event.currentTarget.reset()
            setFormAberto(false)
        } catch (error) {
            window.alert(error.message)
        }
    }

    async function removerAlimento(id) {
        try {
            await backend.removeFood(usuarioLogadoId, id)
            setAlimentos((atuais) => atuais.filter((alimento) => alimento.id !== id))
        } catch (error) {
            window.alert(error.message)
        }
    }

    function iniciarEdicao(alimento) {
        setFormAberto(false)
        setAlimentoEmEdicao(alimento)
    }

    async function editarAlimento(event) {
        event.preventDefault()
        const formData = new FormData(event.currentTarget)
        try {
            const food = await backend.updateFood(usuarioLogadoId, alimentoEmEdicao.id, {
                nome: formData.get('nome').trim(),
                local: formData.get('local'),
                validade: formData.get('validade'),
            })
            setAlimentos((atuais) =>
                atuais.map((alimento) => alimento.id === food.id ? food : alimento)
            )
            setAlimentoEmEdicao(null)
        } catch (error) {
            window.alert(error.message)
        }
    }

    if (carregando) {
        return <div className="home">Carregando...</div>
    }

    if (!usuarioAtual) {
        return <div className="home">Nenhum usuário encontrado.</div>
    }

    return (
        <div className="home">
            <Header />

            <main className="home-content">
                <section className="profile-summary" aria-labelledby="profile-title">
                    <div className="profile-avatar" aria-hidden="true">
                        {usuarioAtual.nome.slice(0, 1).toUpperCase()}
                    </div>
                    <div className="profile-details">
                        <span className="profile-eyebrow">Seu perfil</span>
                        <h2 id="profile-title">{usuarioAtual.nome}</h2>
                        <p>@{usuarioAtual.username}</p>
                        <p>{usuarioAtual.email}</p>
                        <span className="profile-id">ID: {usuarioAtual.id}</span>
                    </div>
                </section>

                <Resumo
                    totalAlimentos={alimentos.length}
                    alimentosPertoDeVencer={buscarAlimentosPertoDeVencer(alimentos)}
                />

                <Busca value={busca} onChange={setBusca} />
                <div className="add-food-actions">
                    <button
                        className="add-food-button"
                        type="button"
                        aria-expanded={formAberto}
                        aria-controls="add-food-form"
                        onClick={() => setFormAberto((aberto) => !aberto)}
                    >
                        {formAberto ? 'Cancelar' : '+ Adicionar alimento'}
                    </button>
                </div>

                {formAberto && (
                    <form id="add-food-form" className="add-food-form" onSubmit={adicionarAlimento}>
                        <h2>Adicionar alimento</h2>
                        <label>
                            Nome do alimento
                            <input name="nome" type="text" required autoFocus />
                        </label>
                        <label>
                            Local de armazenamento
                            <select name="local" defaultValue="" required>
                                <option value="" disabled>Selecione um local</option>
                                <option value="Despensa">Despensa</option>
                                <option value="Geladeira">Geladeira</option>
                                <option value="Freezer">Freezer</option>
                            </select>
                        </label>
                        <label>
                            Validade
                            <input name="validade" type="date" required />
                        </label>
                        <button className="save-food-button" type="submit">Salvar alimento</button>
                    </form>
                )}

                {alimentoEmEdicao && (
                    <div
                        className="food-modal-backdrop"
                        onMouseDown={(event) => {
                            if (event.target === event.currentTarget) setAlimentoEmEdicao(null)
                        }}
                    >
                        <form
                            className="food-modal"
                            onSubmit={editarAlimento}
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="edit-food-title"
                        >
                            <h2 id="edit-food-title">Editar alimento</h2>
                            <label>
                                Nome do alimento
                                <input name="nome" type="text" defaultValue={alimentoEmEdicao.nome} required autoFocus />
                            </label>
                            <label>
                                Local de armazenamento
                                <select name="local" defaultValue={alimentoEmEdicao.local} required>
                                    <option value="Despensa">Despensa</option>
                                    <option value="Geladeira">Geladeira</option>
                                    <option value="Freezer">Freezer</option>
                                </select>
                            </label>
                            <label>
                                Validade
                                <input name="validade" type="date" defaultValue={alimentoEmEdicao.validade} required />
                            </label>
                            <div className="edit-food-actions">
                                <button className="save-food-button" type="submit">Salvar alterações</button>
                                <button
                                    className="cancel-food-button"
                                    type="button"
                                    onClick={() => setAlimentoEmEdicao(null)}
                                >
                                    Cancelar
                                </button>
                            </div>
                        </form>
                    </div>
                )}

                <Listaalimentos
                    alimentos={alimentos}
                    busca={busca}
                    onEditar={iniciarEdicao}
                    onRemover={removerAlimento}
                />
            </main>

            <BottomNav active="home" />
        </div>
    )
}