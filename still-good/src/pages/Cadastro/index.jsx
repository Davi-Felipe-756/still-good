import LoginHeader from '../../components/LoginHeader'
import LoginInput from '../../components/LoginInput'
import SocialLogin from '../../components/SocialLogin'
import { FaUser, FaLock  } from "react-icons/fa";
import { backend } from '../../services/backend'
import './index.css'

export default function Cadastro() {
    async function handleSubmit(event) {
        event.preventDefault()

        const formData = new FormData(event.currentTarget)
        const email = String(formData.get('email') ?? '')
        const password = String(formData.get('password') ?? '')
        const nome = String(formData.get('nome') ?? '').trim()
        const username = String(formData.get('username') ?? '').trim()

        try {
            const session = await backend.register({ nome, username, email, password })
            localStorage.setItem('still-good-token', session.token)
            localStorage.setItem('usuarioLogadoId', session.user.id)
            window.location.href = '/home'
        } catch (error) {
            window.alert(error.message)
        }
    }
    return (
        <div className="cadastro-page">

            <LoginHeader />

            <main className="cadastro-content">

               <form className="cadastro-form" onSubmit={handleSubmit}>

<LoginInput
    icon={FaUser}
    type="text"
    name="nome"
    placeholder="Seu nome"
    required
/>

<LoginInput
    icon={FaUser}
    type="text"
    name="username"
    placeholder="Nome de usuário"
    required
/>

   <LoginInput
    icon={FaUser}
    type="email"
    name="email"
    placeholder="Exemplo123@gmail.com"
    required
/>

<LoginInput
    icon={FaLock}
    type="password"
    name="password"
    placeholder="********"
    required
/>

    <a href="#" className="cadastro-forgot">
        Esqueci minha senha
    </a>

    <button
        type="submit"
        className="cadastro-button"
    >
        Criar conta
    </button>
<button
    type="button"
    className="entrar-button"
    onClick={() => window.location.href = "/login"}
>
    Conta já existente
</button>
</form>

                <SocialLogin />

            </main>

        </div>
    )
}