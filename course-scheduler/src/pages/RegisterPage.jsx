import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

const AUTH_URL = import.meta.env.VITE_AUTH_URL

export default function RegisterPage() {
    const [userName, setUserName] = useState('')
    const [password, setPassword] = useState('')
    const [error, setError] = useState(null)
    const [isPending, setIsPending] = useState(false)
    const navigate = useNavigate()

    async function handleSubmit(e) {
        e.preventDefault()
        setError(null)
        setIsPending(true)
        try {
            const res = await fetch(`${AUTH_URL}/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ userName, password }),
            })
            const data = await res.json()
            if (!res.ok) {
                setError(data.error || 'Registration failed')
                return
            }
            navigate('/login')
        } catch {
            setError('Could not reach the login server')
        } finally {
            setIsPending(false)
        }
    }

    return (
        <div className="auth-page container">
            <h1 className="home-page_title">Register</h1>
            <form className="auth-page_form" onSubmit={handleSubmit}>
                <div className="mb-3">
                    <label htmlFor="userName" className="form-label">Username</label>
                    <input id="userName" className="form-control" autoComplete="username" required maxLength={50}
                        value={userName} onChange={e => setUserName(e.target.value)} />
                </div>
                <div className="mb-3">
                    <label htmlFor="password" className="form-label">Password</label>
                    <input id="password" type="password" className="form-control" autoComplete="new-password" required
                        value={password} onChange={e => setPassword(e.target.value)} />
                </div>
                {error && <div className="alert alert-danger">{error}</div>}
                <button type="submit" className="btn btn-primary" disabled={isPending}>
                    {isPending ? 'Creating account...' : 'Register'}
                </button>
                <p className="mt-3">Already have an account? <Link to="/login">Log in</Link></p>
            </form>
        </div>
    )
}
