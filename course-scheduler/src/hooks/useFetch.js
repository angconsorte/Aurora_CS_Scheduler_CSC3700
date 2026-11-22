import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { authHeader, clearToken } from '../utils/auth'

export default function useFetch(path) {
    const [data, setData] = useState(null)
    const [isPending, setIsPending] = useState(true)
    const [error, setError] = useState(null)
    const navigate = useNavigate()

    useEffect(() => {
        const controller = new AbortController()

        // The token goes on every request: protected routes need it,
        // open routes (GET /api/courses) just ignore it.
        fetch(`${import.meta.env.VITE_API_BASE_URL}${path}`, {
            signal: controller.signal,
            headers: {
                'Content-Type': 'application/json',
                ...authHeader(),
            },
        })
            .then(res => {
                // Missing, invalid, or expired token -> log out and go to the login page
                if (res.status === 401 || res.status === 403) {
                    clearToken()
                    navigate('/login', { replace: true })
                    throw new Error('Please log in again')
                }
                if (!res.ok) throw new Error('Could not fetch the data')
                return res.json()
            })
            .then(json => {
                setData(json)
                setIsPending(false)
                setError(null)
            })
            .catch(err => {
                if (err.name === 'AbortError') return
                setError(err.message)
                setIsPending(false)
            })

        return () => controller.abort()
    }, [path, navigate])

    return { data, isPending, error }
}
