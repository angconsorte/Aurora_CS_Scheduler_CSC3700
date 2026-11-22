// Small helpers around the JWT stored in localStorage.
const KEY = 'accessToken'

export const getToken = () => localStorage.getItem(KEY)
export const saveToken = token => localStorage.setItem(KEY, token)
export const clearToken = () => localStorage.removeItem(KEY)

// Reads { id, name, iat, exp } from the token payload (no library needed, see Appendix B).
// Returns null if there is no token or it can't be read.
export function getUser() {
    const token = getToken()
    if (!token) return null
    try {
        const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
        return JSON.parse(atob(part))
    } catch {
        return null
    }
}

// True when a token exists and has not passed its exp time.
export function isLoggedIn() {
    const user = getUser()
    if (!user) return false
    return !user.exp || user.exp * 1000 > Date.now()
}

// Spread into fetch headers: { ...authHeader() }
export const authHeader = () => {
    const token = getToken()
    return token ? { Authorization: `Bearer ${token}` } : {}
}
