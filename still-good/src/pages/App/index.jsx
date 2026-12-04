import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import PWABadge from '../../components/PWABadge/index.jsx'
import './index.css'
import logo from '../../../public/assets/still good.png'

export default function App() {
  const navigate = useNavigate()
  const [verificandoAtualizacao, setVerificandoAtualizacao] = useState(true)
  const [atualizacaoDisponivel, setAtualizacaoDisponivel] = useState(false)

  useEffect(() => {
    if (!atualizacaoDisponivel) return undefined

    const timeout = window.setTimeout(() => {
      navigate('/login', { replace: true })
    }, 15000)

    return () => window.clearTimeout(timeout)
  }, [atualizacaoDisponivel, navigate])

  useEffect(() => {
    if (!verificandoAtualizacao) return undefined

    const timeout = window.setTimeout(() => {
      console.warn('A verificação de atualizações excedeu o tempo limite.')
      setVerificandoAtualizacao(false)
      navigate('/login', { replace: true })
    }, 10000)

    return () => window.clearTimeout(timeout)
  }, [navigate, verificandoAtualizacao])

  function concluirVerificacao(temAtualizacao) {
    setVerificandoAtualizacao(false)
    if (temAtualizacao) {
      setAtualizacaoDisponivel(true)
    } else {
      navigate('/login', { replace: true })
    }
  }

  function continuarParaLogin() {
    navigate('/login', { replace: true })
  }

  return (
    <main className="app-home">
      <PWABadge
        onCheckComplete={concluirVerificacao}
        onDismiss={continuarParaLogin}
      />
      <div className="logo">
        <img src={logo} alt="Still Good" />
        {verificandoAtualizacao && (
          <p className="app-update-check" role="status">Verificando atualizações...</p>
        )}
      </div>
    </main>
  )
}