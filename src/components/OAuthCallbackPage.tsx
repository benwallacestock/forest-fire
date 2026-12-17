import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { LINEAR_CLIENT_ID, LINEAR_REDIRECT_URI } from '../lib/linear/config'
import { completeAuth } from '../lib/linear/oauth'
import { saveLinearAuth } from '../lib/storage/local-storage'
import { Icon } from './ui'

export function OAuthCallbackPage() {
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const code = params.get('code')
    const state = params.get('state')
    if (!code || !state) {
      setError('Missing code/state in callback URL.')
      return
    }
    if (!LINEAR_CLIENT_ID) {
      setError("This copy of Forest Fire isn't set up for signing in with Linear. Connect with an API key instead.")
      return
    }
    completeAuth({
      cfg: { clientId: LINEAR_CLIENT_ID, redirectUri: LINEAR_REDIRECT_URI },
      code,
      state,
    })
      .then((tok) => {
        saveLinearAuth({
          kind: 'oauth',
          token: tok.accessToken,
          refreshToken: tok.refreshToken,
          expiresAt: tok.expiresAt,
        })
        navigate('/', { replace: true })
      })
      .catch((e: Error) => setError(e.message))
  }, [navigate])

  return (
    <main className="container narrow">
      {error ? (
        <div className="empty">
          <span className="empty-icon">
            <Icon name="alert" size={20} />
          </span>
          <strong>Couldn't sign in to Linear</strong>
          <div>{error}</div>
          <Link to="/" className="btn secondary">
            Back to dashboards
          </Link>
        </div>
      ) : (
        <div className="empty">
          <span className="spinner" />
          <strong>Completing sign-in with Linear…</strong>
        </div>
      )}
    </main>
  )
}
