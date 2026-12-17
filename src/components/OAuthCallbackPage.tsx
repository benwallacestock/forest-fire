import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { LINEAR_CLIENT_ID, LINEAR_REDIRECT_URI } from '../lib/linear/config'
import { completeAuth } from '../lib/linear/oauth'
import { saveLinearAuth } from '../lib/storage/local-storage'
import { buttonClass, Container, cx, EmptyState, Spinner } from './ui'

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
    <Container narrow>
      {error ? (
        <EmptyState icon="alert" title="Couldn't sign in to Linear">
          <div>{error}</div>
          <Link to="/" className={cx(buttonClass('secondary'), 'mt-3')}>
            Back to dashboards
          </Link>
        </EmptyState>
      ) : (
        <EmptyState
          title={
            <span className="flex flex-col items-center gap-2">
              <Spinner />
              Completing sign-in with Linear…
            </span>
          }
        />
      )}
    </Container>
  )
}
