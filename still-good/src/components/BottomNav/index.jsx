import { FaMobileAlt, FaBookOpen, FaUser } from 'react-icons/fa'
import { Link } from 'react-router-dom'
import './index.css'

export default function BottomNav({ active = 'profile' }) {
    return (
        <nav className="bottom-nav">
            <Link
                to="/home"
                className={`bottom-nav-item${active === 'home' ? ' active' : ''}`}
            >
                <FaMobileAlt />
                <span>Despensa</span>
            </Link>

            <Link
                to="/receitas"
                className={`bottom-nav-item${active === 'receitas' ? ' active' : ''}`}
            >
                <FaBookOpen />
                <span>Receitas</span>
            </Link>

            <Link
                to="/perfil"
                className={`bottom-nav-item${active === 'profile' ? ' active' : ''}`}
            >
                <FaUser />
                <span>Perfil</span>
            </Link>
        </nav>
    )
}