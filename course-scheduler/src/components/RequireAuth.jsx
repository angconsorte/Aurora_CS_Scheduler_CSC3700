import { Navigate } from 'react-router-dom'
import { isLoggedIn, clearToken } from '../utils/auth'

// Sends anyone without a valid (unexpired) token to /login.
// replace: the back button won't bounce the user back into this redirect.
export default function RequireAuth({ children }) {
    if (!isLoggedIn()) {
        clearToken()
        return <Navigate to="/login" replace />
    }
    return children
}
