import { FaUser, FaLock } from "react-icons/fa";
import LoginInput from '../LoginInput'
import { backend } from '../../services/backend.js'
import './index.css'

export default function LoginForm() {
    async function handleSubmit(event) {
        event.preventDefault()

        const formData = new FormData(event.currentTarget)
        const email = String(formData.get('email') ?? '')
        const password = String(formData.get('password') ?? '')

        try {
            const session = await backend.login(email, password)
            localStorage.setItem('still-good-token', session.token)
            localStorage.setItem('usuarioLogadoId', session.user.id)
            window.location.href = '/home'
        } catch (error) {
            window.alert(error.message)
        }
    }

    return (
        <form className="login-form" onSubmit={handleSubmit}>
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

            <a href="#" className="forgot-password">
                Esqueci minha senha
            </a>

            <button type="submit" className="login-button">
                Entrar
            </button>

            <button
                type="button"
                className="entrar-button"
                onClick={() => window.location.href = "/Cadastro"}
            >
                Criar conta
            </button>
        </form>
    )
}