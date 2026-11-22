import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { isLoggedIn, getUser, clearToken } from '../utils/auth'

export default function NavBar() {
    const linkClass = ({ isActive }) => `nav-link${isActive ? ' active' : ''}`
    const navigate = useNavigate()
    useLocation() // re-render on every navigation so the links follow login/logout

    const loggedIn = isLoggedIn()
    const user = loggedIn ? getUser() : null

    function handleLogout() {
        clearToken()
        navigate('/login')
    }

    return (
        <nav className="navbar navbar-expand navbar-dark bg-dark">
            <div className="container">
                <NavLink className="navbar-brand" to="/">Aurora CS Scheduler</NavLink>
                <div className="navbar-nav align-items-center">
                    <NavLink className={linkClass} to="/" end>Home</NavLink>
                    <NavLink className={linkClass} to="/about">About</NavLink>
                    {loggedIn ? (
                        <>
                            <span className="navbar-text px-2">Hi, {user.name}</span>
                            <button type="button" className="nav-link btn btn-link" onClick={handleLogout}>
                                Logout
                            </button>
                        </>
                    ) : (
                        <NavLink className={linkClass} to="/login">Login</NavLink>
                    )}
                    <NavLink className={linkClass} to="/register">Register</NavLink>
                </div>
            </div>
        </nav>
    )
}
